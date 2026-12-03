"""Verify the complete Bioicons tree and cache individual files by immutable Git blob ID."""
import argparse
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import quote

from fetch_sources import REVISION, fetch


def tree_files(tree):
    if tree.get("truncated") or tree["sha"] != REVISION:
        raise ValueError("Unexpected Bioicons Git tree")
    return [row for row in tree["tree"] if row["type"] == "blob" and row["path"].startswith("static/icons/")
            and (row["path"].lower().endswith((".svg", "/license", "/icons.json", "/authors.json")))]


def verified(raw, sha):
    return hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest() == sha


def main(cache):
    cache.mkdir(parents=True, exist_ok=True)
    tree_path = cache / "tree.json"
    if not tree_path.exists():
        tree_path.write_bytes(fetch("https://api.github.com/repos/duerrsimon/bioicons/git/trees/" + REVISION + "?recursive=1"))
    entries = tree_files(json.loads(tree_path.read_bytes()))
    unique = {row["sha"]: row for row in entries}
    local = Path(__file__).resolve().parents[2] / "assets/scientific-elements"
    prior = json.loads((local / "catalog.json").read_bytes())
    installed = {item["gitBlob"]: local / item["svg"] for item in prior["items"] if item.get("gitBlob")}

    def obtain(row):
        dest = cache / row["sha"]
        if dest.is_file() and verified(dest.read_bytes(), row["sha"]):
            return
        prior_file = installed.get(row["sha"])
        raw = prior_file.read_bytes() if prior_file and prior_file.is_file() else b""
        if not verified(raw, row["sha"]):
            raw = fetch("https://raw.githubusercontent.com/duerrsimon/bioicons/" + REVISION + "/" + quote(row["path"]))
        if not verified(raw, row["sha"]):
            raise ValueError("Unexpected artwork hash for " + row["path"])
        dest.write_bytes(raw)

    errors = []
    with ThreadPoolExecutor(max_workers=14) as pool:
        tasks = {pool.submit(obtain, row): row for row in unique.values()}
        for done, task in enumerate(as_completed(tasks), 1):
            try:
                task.result()
            except (ValueError, OSError) as exc:
                errors.append((tasks[task]["path"], str(exc)))
            if done % 300 == 0:
                print(f"Checked {done}/{len(tasks)} source files", flush=True)
    if errors:
        raise RuntimeError(str(errors[:5]) + f" ({len(errors)} files). Rerun to retry.")
    print(f"Verified all {len(entries)} source records with {len(unique)} distinct Git blobs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    main(parser.parse_args().cache)
