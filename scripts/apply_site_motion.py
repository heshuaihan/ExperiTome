"""Apply the ExperiTome presentation layer to rendered pages and verified embedded apps."""
import hashlib
import json
import os
import posixpath
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("site-motion.css", "site-motion.js")
START = b"<!-- ExperiTome motion:begin -->"
END = b"<!-- ExperiTome motion:end -->"
APP_PAGES = {
    "assets/experiimage/index.html", "assets/experiimage/phenotype.html",
    "assets/experipathway/index.html", "atlas/index.html",
    "data/study-compare.html", "data/paper-reader.html", "visualization/plot.html",
    "analysis/app/index.html", "analysis/app/plot.html",
    "analysis/app/figure-styles.html", "analysis/app/phenotype.html",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def original_html(data):
    if START not in data:
        return data
    before, _, marked = data.partition(START)
    _, closed, after = marked.partition(END)
    if not closed or START in after:
        raise ValueError("Malformed or repeated site-motion annotation")
    return before + after


def inline_assets(folder):
    css, js = ((folder / name).read_bytes() for name in ASSETS)
    return b"<style data-experi-motion>" + css + b"</style><script data-experi-motion>" + js + b"</script>"


def decorate(data, assets):
    head = re.search(br"</head\s*>", data, re.IGNORECASE)
    if head:
        offset = head.start()
    else:
        # Some standalone exports use the standard HTML implied head element.
        title = re.search(br"</title\s*>", data, re.IGNORECASE)
        if not title:
            raise ValueError("Expected an HTML head or title")
        offset = title.end()
    return data[:offset] + START + assets + END + data[offset:]


def apply_site_motion(site, additional_assets=None):
    site = Path(site)
    if not site.is_dir():
        raise ValueError(f"Rendered site folder does not exist: {site}")
    inline = inline_assets(site / "assets")
    # Static app pages can also be opened on their own. Inlining the small layer
    # keeps those pages portable, including the separately packaged Analysis app.
    installed_manifest = site / "analysis/app/public-manifest.json"
    upstream_copy = installed_manifest.with_name("public-manifest.upstream.json")
    if installed_manifest.is_file():
        upstream_bytes = installed_manifest.read_bytes()
        installed = json.loads(upstream_bytes)
        if "experitomePresentation" in installed:
            upstream_bytes = upstream_copy.read_bytes()
            if digest(upstream_bytes) != installed["experitomePresentation"]["upstreamManifestSha256"]:
                raise ValueError("The preserved Analysis upstream manifest does not match its recorded digest")
        manifest = json.loads(upstream_bytes)
        html_entries = {row["path"]:row for row in manifest["files"] if row["path"].endswith(".html")}
        for rel, row in html_entries.items():
            data = original_html((installed_manifest.parent / rel).read_bytes())
            if len(data) != row["bytes"] or digest(data) != row["sha256"]:
                raise ValueError(f"Analysis upstream HTML differs from its verified manifest: {rel}")

    project_pages = {
        "sequence/map.html", "image/gel.html", "visualization/compose.html",
        "visualization/plot.html", "assets/experiimage/index.html",
        "assets/experipathway/index.html", "data/study-compare.html",
    }
    for page in site.rglob("*.html"):
        relative = page.relative_to(site).as_posix()
        data = page.read_bytes()
        if relative in APP_PAGES:
            assets = inline
        elif b'name="generator" content="quarto-' in data[:4096]:
            base = posixpath.relpath("assets", page.relative_to(site).parent.as_posix()).encode()
            assets = (b'<link rel="stylesheet" href="' + base + b'/site-motion.css">'
                      b'<script defer src="' + base + b'/site-motion.js"></script>'
                      b'<script defer src="' + base + b'/launchpad.js"></script>'
                      b'<script defer src="' + base + b'/research-record.js"></script>')
        elif additional_assets and re.search(br'</(?:head|title)\s*>', data, re.I):
            assets = b''
        else:
            continue
        if relative in project_pages:
            base = posixpath.relpath("assets", page.relative_to(site).parent.as_posix()).encode()
            assets += b'<script defer src="' + base + b'/project-return.js"></script>'
        if additional_assets:
            assets += additional_assets(page.relative_to(site))
        result = decorate(original_html(data), assets)
        if result != data:
            page.write_bytes(result)

    if installed_manifest.is_file():
        upstream_copy.write_bytes(upstream_bytes)
        for rel, row in html_entries.items():
            result = (installed_manifest.parent / rel).read_bytes()
            row.update(bytes=len(result), sha256=digest(result))
        manifest["experitomePresentation"] = {"upstreamManifest":upstream_copy.name,
                                             "upstreamManifestSha256":digest(upstream_bytes)}
        installed_manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    apply_site_motion(os.environ.get("QUARTO_PROJECT_OUTPUT_DIR", ROOT / "_site"))
