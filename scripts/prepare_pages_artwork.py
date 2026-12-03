"""Publish versioned SVG links and avoid serving a second copy of the offline library."""
import argparse
import hashlib
import json
import re
from pathlib import Path


def prepare(site, revision):
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("An exact publishing commit is required")
    source = Path(__file__).resolve().parents[1]
    if site.resolve() != (source / "_site").resolve():
        raise ValueError("Expected the generated public _site directory")
    relative = Path("assets/scientific-elements")
    original, output = source / relative, site / relative
    catalog = json.loads((original / "catalog.json").read_bytes())
    raw = f"https://raw.githubusercontent.com/heshuaihan/ExperiTome/{revision}/{relative.as_posix()}/"
    omitted = set()
    hosted = 0
    for item in catalog["items"]:
        icon, bundle = item["svg"], item["bundle"]
        if (not re.fullmatch(r"icons/[a-z0-9_-]+\.svg", icon)
                or not re.fullmatch(r"data/[0-9]+\.js", bundle)):
            raise ValueError("Invalid catalog path")
        if hashlib.sha256((original / icon).read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError("Source SVG differs from its catalog entry: " + icon)
        if not item.get("collection") or item["collection"] == "ExperiVisualization":
            hosted += 1
        else:
            item["svg"] = raw + icon
            omitted.add(icon)
        item["bundle"] = raw + bundle
        omitted.add(bundle)

    for name in sorted(omitted):
        target = output / name
        if target.exists():
            if target.is_symlink() or target.read_bytes() != (original / name).read_bytes():
                raise ValueError("Generated copy differs from source: " + name)
            target.unlink()
    compact = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    (output / "catalog.json").write_text(compact + "\n", encoding="utf-8")
    (output / "catalog.js").write_text("window.ExperiElementCatalog = " + compact + ";\n", encoding="utf-8")
    print(f"{hosted} on-site SVGs, {len(catalog['items']) - hosted} pinned repository SVGs")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("site", type=Path)
    cli.add_argument("revision")
    args = cli.parse_args()
    prepare(args.site, args.revision)
