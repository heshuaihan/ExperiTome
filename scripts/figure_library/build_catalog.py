"""Merge the registered collections into the existing catalog without changing legacy IDs."""
import argparse
import csv
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

from fetch_sources import HERE, PROJECT, REVISION, selections

ROOT = HERE.parents[1] / "assets/scientific-elements"
LIBRARY = "ExperiVisualization"
SITE = "https://github.com/heshuaihan/ExperiTome"
MIT = "https://opensource.org/license/mit"
LICENSES = {
    "cc-0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "cc-by-3.0": ("CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"),
    "cc-by-4.0": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def author_key(name):
    return re.sub(r"[\s_-]+", "", name.casefold())


def write_catalog(catalog, items):
    catalog.update(source=LIBRARY, sourceUrl=SITE, bioiconsRevision=REVISION,
                   revision=hashlib.sha256(compact(items).encode()).hexdigest(), items=items)
    (ROOT / 'catalog.json').write_text(compact(catalog) + "\n", encoding="utf-8")
    (ROOT / "catalog.js").write_text("window.ExperiElementCatalog = " + compact(catalog) + ";\n", encoding="utf-8")
    lines = ["# ExperiVisualization artwork", "", "Original SVGs: Copyright (c) 2026 Shuaihan He, MIT.",
             "Bioicons revision: " + PROJECT + "/tree/" + REVISION,
             "Third-party SVGs retain their original licenses. Static adaptations are identified below.", ""]
    for i in items:
        lines.append(f"{i['id']} | {i['originalName']} | {i['author']} ({i['authorUrl']}) | "
                     f"{i['license']} ({i['licenseUrl']}) | {i['url']}" +
                     (" | " + i["modification"] if i.get("modification") else ""))
    (ROOT / "NOTICE.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(cache):
    catalog_path = ROOT / "catalog.json"
    catalog = json.loads(catalog_path.read_bytes())
    legacy = [i for i in catalog["items"] if "collection" not in i]
    existing = {i["gitBlob"]: i for i in legacy}
    registration = json.loads((cache / "selected.json").read_bytes())
    authors = json.loads((cache / registration["authors"]["sha"]).read_bytes())
    author_index = {author_key(name): (name, url) for name, url in authors.items()}
    additions = []
    vectors = {}

    def register(item, raw):
        item["svg"] = "icons/" + item["id"] + ".svg"
        item["sha256"] = hashlib.sha256(raw).hexdigest()
        item["bytes"] = len(raw)
        root = ET.fromstring(raw)
        if root.tag != "{http://www.w3.org/2000/svg}svg":
            raise ValueError("Expected SVG: " + item["id"])
        item["viewBox"] = root.get("viewBox", "")
        additions.append(item)
        vectors[item["id"]] = raw.decode("utf-8-sig")

    with (HERE / "originals.tsv").open(encoding="utf-8") as source:
        for row in csv.DictReader(source, delimiter="\t"):
            row.update(tags=row["tags"].split(), collection=LIBRARY, author=LIBRARY,
                       authorUrl=SITE, license="MIT", licenseUrl=MIT, url=SITE,
                       upstreamCategory=row["category"])
            register(row, (ROOT / "icons" / (row["id"] + ".svg")).read_bytes())

    for row, source in zip(selections(), registration["icons"], strict=True):
        path = source["path"]
        directory, licence, group, contributor, filename = path.removeprefix("static/").split("/")
        if (directory != "icons" or group != row["upstream"] or filename != row["originalName"] + ".svg"
                or (row.get("sourcePath") and row["sourcePath"] != path)):
            raise ValueError("Selection manifest and cache disagree: " + path)
        raw = (cache / source["sha"]).read_bytes()
        if hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest() != source["sha"]:
            raise ValueError("Source artwork changed: " + path)
        tags = [row["category"], *row["tags"].split()]
        if source["sha"] in existing:
            prior = existing[source["sha"]]
            prior["tags"] = list(dict.fromkeys([*prior["tags"], *tags]))
            continue
        name = row["originalName"]
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        identifier = slug + "-" + source["sha"][:8]
        link = PROJECT + "/blob/" + REVISION + "/" + quote(path)
        author, author_url = author_index.get(author_key(contributor), (
            contributor, PROJECT + "/tree/" + REVISION + "/" + quote(path.rsplit("/", 1)[0])))
        license_name, license_url = LICENSES[licence]
        item = dict(id=identifier, name=row["name"], originalName=name, category=row["category"],
                    tags=tags, collection="Bioicons", author=author, authorUrl=author_url,
                    license=license_name, licenseUrl=license_url, url=link, upstreamCategory=group,
                    gitBlob=source["sha"])
        register(item, raw)
        (ROOT / item["svg"]).write_bytes(raw)

    # New offline bundles live above the range allocated to the original release.
    for start in range(0, len(additions), 8):
        group = additions[start:start + 8]
        name = f"data/{100 + start // 8:03}.js"
        for item in group:
            item["bundle"] = name
        packed = compact({i["id"]: vectors[i["id"]] for i in group})
        (ROOT / name).write_text("Object.assign(window.ExperiElementSVGs || "
            "(window.ExperiElementSVGs = Object.create(null)), " + packed + ");\n", encoding="utf-8")
    items = [*additions, *legacy]
    featured = ["ev-leaf-stoma", "b-cell-1-af22026a", "ev-capillary-section", "2c-embryo-25d361e6",
                "ev-field-quadrat", "ev-petri-colony-count", "dihedral-e159a543", "ev-chloroplast-section",
                "ev-optical-cuvette", "human-heart-0eb52101", "ev-sediment-core", "plasma-cell-a8c63e08"]
    order = {identifier: rank for rank, identifier in enumerate(featured)}
    items.sort(key=lambda item: order.get(item["id"], len(order)))
    if len({i["id"] for i in items}) != len(items):
        raise ValueError("Duplicate scientific icon ID")
    write_catalog(catalog, items)
    print(f"{len(items)} assets, {len({i['category'] for i in items})} categories, "
          f"{sum(i.get('collection') == LIBRARY for i in items)} original SVGs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    main(parser.parse_args().cache)
