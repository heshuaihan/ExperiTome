"""Cache the selected Bioicons artwork from a pinned public Git tree."""
import argparse
import csv
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import sleep
from urllib.parse import quote
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
REVISION = "30f1dd71314bf99d22668318769e5f91834660ee"
PROJECT = "https://github.com/duerrsimon/bioicons"


def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "ExperiVisualization-library"}), timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise
            sleep(1 + attempt)


def selections():
    rows = []
    for name in ("selections.tsv", "collections.tsv"):
        with (HERE / name).open(encoding="utf-8") as source:
            rows.extend(csv.DictReader(source, delimiter="\t"))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--tree", type=Path, help="Use an already downloaded Git tree")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    tree = json.loads(args.tree.read_bytes() if args.tree else fetch(
        "https://api.github.com/repos/duerrsimon/bioicons/git/trees/" + REVISION + "?recursive=1"))
    if tree["sha"] != REVISION or tree.get("truncated"):
        raise ValueError("Expected the complete pinned tree")
    entries = tree["tree"]
    by_path = {entry["path"]: entry for entry in entries}
    chosen = []
    for row in selections():
        if row.get("sourcePath"):
            path = row["sourcePath"]
            parts = path.split("/")
            if (len(parts) != 6 or parts[:2] != ["static","icons"] or
                    parts[2] not in {"cc-0","cc-by-3.0","cc-by-4.0"} or
                    parts[3] != row["upstream"] or parts[5] != row["originalName"] + ".svg"):
                raise ValueError("Unrecognized artwork path: " + path)
            chosen.append(by_path[path])
            continue
        matches = [x for x in entries if x["path"].startswith(("static/icons/cc-0/", "static/icons/cc-by-4.0/"))
                   and x["path"].split("/")[3:4] == [row["upstream"]]
                   and Path(x["path"]).name == row["originalName"] + ".svg"]
        if not matches:
            raise ValueError(row)
        chosen.append(min(matches, key=lambda x: (x["path"], x["size"])))
    authors = next(x for x in entries if x["path"] == "static/icons/authors.json")

    def download(entry):
        dest = args.cache / entry["sha"]
        for cached in (True, False):
            data = dest.read_bytes() if cached and dest.exists() else fetch(
                "https://raw.githubusercontent.com/duerrsimon/bioicons/" + REVISION + "/" + quote(entry["path"]))
            digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
            if digest == entry["sha"]:
                if not cached or not dest.exists():
                    dest.write_bytes(data)
                return
        raise ValueError("Git blob hash mismatch: " + entry["path"])

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, [authors, *chosen]))
    (args.cache / "selected.json").write_text(
        json.dumps({"authors": authors, "icons": chosen}, indent=2), encoding="utf-8")
    print(f"Verified {len(chosen)} source SVGs and the contributor register")


if __name__ == "__main__":
    main()
