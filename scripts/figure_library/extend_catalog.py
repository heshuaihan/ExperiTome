"""Incorporate verified, passive artwork from the pinned Bioicons release."""
import argparse
import base64
import csv
import gzip
import hashlib
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import quote, unquote

from build_catalog import HERE, ROOT, LICENSES, author_key, compact, write_catalog
from fetch_complete import tree_files, verified
from fetch_sources import PROJECT, REVISION

LICENSE_INFO = {
    **LICENSES,
    "cc-by-sa-3.0": ("CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/"),
    "cc-by-sa-4.0": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"),
    "bsd": ("BSD 3-Clause", PROJECT + "/blob/" + REVISION + "/static/icons/bsd/LICENSE"),
    "mit": ("MIT", PROJECT + "/blob/" + REVISION + "/static/icons/mit/LICENSE"),
}
# These identical source files have conflicting subject labels in the upstream tree.
AMBIGUOUS = {"insitu-cancer.svg", "invasive-cancer.svg", "Polyomaviridae.svg", "SARS-CoV-2.svg", "virus.svg"}
REVIEW = re.compile(r"lentivir(?:us|al).*(?:librar|vector|packag)|(?:aav|adenovir).*(?:vector|packag)|viral[_ -]vector", re.I)


def static_art(raw):
    try:
        root = ET.fromstring(raw)
    except (ET.ParseError, ValueError, LookupError):
        return None, None
    if root.tag != "{http://www.w3.org/2000/svg}svg":
        return None, None
    changed = False
    for parent in root.iter():
        for child in list(parent):
            tag = child.tag.rsplit("}", 1)[-1].lower()
            if tag == "script" or (tag == "foreignobject" and
                    (not len(child) or "AdobeIllustrator" in child.get("requiredExtensions",""))):
                parent.remove(child)
                changed = True
    for node in root.iter():
        tag = node.tag.rsplit("}", 1)[-1].lower()
        if tag in {"script", "foreignobject", "iframe", "object", "embed"}:
            return None, None
        for attr, value in list(node.attrib.items()):
            key = attr.rsplit("}", 1)[-1].lower()
            if key.startswith("on") and len(key) > 2:
                del node.attrib[attr]
                changed = True
            if key == "href" and tag == "a" and (not value or value.startswith(("https://","http://"))):
                continue  # Attribution hyperlinks are not external image dependencies.
            if key == "href" and tag in {"image","use","feimage","a"} and not (
                    value.startswith("#") or value.lower().startswith(("data:image/png","data:image/jpeg","data:image/gif","data:image/webp"))):
                return None, None
    if changed:
        ET.register_namespace("", "http://www.w3.org/2000/svg")
        ET.register_namespace("xlink", "http://www.w3.org/1999/xlink")
        return root, ET.tostring(root,encoding="utf-8",xml_declaration=True)
    return root, raw


def document_edit(item, raw):
    item["sourceSha256"] = hashlib.sha256(raw).hexdigest()
    item["modification"] = "ExperiVisualization 静态化处理（移除交互脚本、事件属性或编辑器回退内容）。"


def extend(cache):
    records = tree_files(json.loads((cache / "tree.json").read_bytes()))
    lookup = {row["path"]: row for row in records}

    def read(row):
        raw = (cache / row["sha"]).read_bytes()
        if not verified(raw, row["sha"]):
            raise ValueError("Corrupt cache file: " + row["path"])
        return raw

    authors = json.loads(read(lookup["static/icons/authors.json"]))
    authors = {author_key(name): (name,url) for name,url in authors.items()}
    with (HERE / "areas.tsv").open(encoding="utf-8-sig") as f:
        areas = {row["upstream"]:row for row in csv.DictReader(f,delimiter="\t")}
    catalog = json.loads((ROOT / "catalog.json").read_bytes())
    items = [i for i in catalog["items"] if not i.get("extended")]
    upstream_prefix = PROJECT + "/blob/" + REVISION + "/"
    by_path = {unquote(i["url"][len(upstream_prefix):]):i for i in items if i["url"].startswith(upstream_prefix)}
    by_digest = {i["gitBlob"]:i for i in items if i.get("gitBlob")}
    ids = {i["id"] for i in items}
    notices = ROOT / "upstream-licenses"
    notices.mkdir(exist_ok=True)
    catalog["licenseTexts"] = {}
    for key in LICENSE_INFO:
        raw = read(lookup["static/icons/" + key + "/LICENSE"])
        (notices / (key + ".txt")).write_bytes(raw)
        if key in {"bsd","mit"}:
            catalog["licenseTexts"][key] = raw.decode("utf-8-sig")
    coverage = []
    batches = defaultdict(dict)
    repaired_bundles = set()
    batch = 1000
    size = 0
    for row in records:
        path = row["path"]
        if not path.lower().endswith(".svg"):
            continue
        parts = path.split("/")
        name = parts[-1]
        raw = read(row)
        identifier = ""
        if path in by_path:
            item = by_path[path]
            identifier = item["id"]
            _, static = static_art(raw)
            if static is None:
                raise ValueError("Previously included artwork needs manual review: " + path)
            if static != raw:
                document_edit(item, raw)
                (ROOT / item["svg"]).write_bytes(static)
                item.update(bytes=len(static),sha256=hashlib.sha256(static).hexdigest())
                repaired_bundles.add(item["bundle"])
            state = "available"
        elif len(parts) != 6 or parts[2] not in LICENSE_INFO:
            state = "review-source"
        elif name in AMBIGUOUS or REVIEW.search(name):
            state = "review-subject"
        elif row["sha"] in by_digest:
            state = "alias"
            identifier = by_digest[row["sha"]]["id"]
        else:
            root, static = static_art(raw)
            if root is None:
                coverage.append(dict(path=path,gitBlob=row["sha"],status="review-svg",id=""))
                continue
            _, _, license_key, category, contributor, _ = parts
            area = areas[category]
            title = name[:-4]
            english = re.sub(r"[_-]+"," ",title).strip()
            source = upstream_prefix + quote(path)
            ascii_name = unicodedata.normalize("NFKD",title).encode("ascii","ignore").decode().lower()
            slug = re.sub(r"[^a-z0-9]+","-",ascii_name).strip("-") or "figure"
            identifier = slug + "-" + row["sha"][:8]
            if identifier in ids:
                raise ValueError("ID collision: " + identifier)
            ids.add(identifier)
            author, author_url = authors.get(author_key(contributor), (
                contributor, PROJECT + "/tree/" + REVISION + "/" + quote(path.rsplit("/",1)[0])))
            b64 = base64.b64encode(gzip.compress(static, compresslevel=6, mtime=0)).decode("ascii")
            if size and size + len(b64) > 650_000:
                batch += 1
                size = 0
            batches[batch][identifier] = b64
            size += len(b64)
            license_name, license_url = LICENSE_INFO[license_key]
            item = dict(id=identifier,name=english,originalName=title,category=area["category"],
                        tags=area["tags"].split(),collection="Bioicons",extended=True,author=author,
                        authorUrl=author_url,license=license_name,licenseUrl=license_url,url=source,
                        upstreamCategory=category,gitBlob=row["sha"],sha256=hashlib.sha256(static).hexdigest(),
                        svg="icons/"+identifier+".svg",bundle=f"data/{batch}.js",viewBox=root.get("viewBox",""),bytes=len(static))
            if static != raw:
                document_edit(item,raw)
            if license_key in catalog["licenseTexts"]:
                item["noticeKey"] = license_key
            (ROOT / item["svg"]).write_bytes(static)
            by_digest[row["sha"]] = item
            items.append(item)
            state = "available"
        coverage.append(dict(path=path,gitBlob=row["sha"],status=state,id=identifier))
    for bundle in repaired_bundles:
        values = {i["id"]:(ROOT / i["svg"]).read_text(encoding="utf-8-sig") for i in items if i["bundle"] == bundle}
        prefix = "Object.assign(window.ExperiElementSVGs || (window.ExperiElementSVGs = Object.create(null)), "
        (ROOT / bundle).write_text(prefix + compact(values) + ");\n",encoding="utf-8")
    for number, values in batches.items():
        script = "Object.assign(window.ExperiElementGzip || (window.ExperiElementGzip = Object.create(null)), "
        (ROOT / "data" / f"{number}.js").write_text(script + compact(values) + ");\n",encoding="utf-8")
    (ROOT / "coverage.json").write_text(compact(dict(revision=REVISION,records=coverage))+"\n",encoding="utf-8")
    with (HERE / "search_terms.tsv").open(encoding="utf-8-sig") as f:
        terms = [(" " + row["token"] + " ", row["zh"]) for row in csv.DictReader(f,delimiter="\t")]
    for item in items:
        name = re.sub(r"([a-z])([A-Z])", r"\1 \2", item["originalName"])
        words = " " + re.sub(r"[^a-z0-9]+"," ",name.lower()).strip() + " "
        item["tags"] = list(dict.fromkeys([*item["tags"], *(zh for token,zh in terms if token in words)]))
    write_catalog(catalog,items)
    print(len(items), "artwork entries;", len(coverage), "source paths;", dict(Counter(i["status"] for i in coverage)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    extend(parser.parse_args().cache)
