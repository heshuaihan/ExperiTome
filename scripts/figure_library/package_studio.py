"""Package a self-contained, editable ExperiVisualization studio for offline use."""
import argparse
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAGES = {"compose": ("科研绘图画布", "figure-composer/composer.css"),
         "elements": ("科研素材目录", "scientific-elements/library.css")}


def html_page(name, title, css):
    source = (ROOT / "visualization" / (name + ".qmd")).read_text(encoding="utf-8")
    body, = re.findall(r"```\{=html\}\n(.*?)\n```", source, re.S)
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · ExperiVisualization</title><link rel="stylesheet" href="../assets/{css}">
<link rel="stylesheet" href="../assets/site-motion.css"><script defer src="../assets/site-motion.js"></script>
<style>*{{box-sizing:border-box}}body{{margin:0 auto;max-width:1400px;padding:clamp(12px,2vw,36px);font:16px/1.5 system-ui,sans-serif;color:#223e45}}
nav{{display:flex;gap:1em;align-items:center;flex-wrap:wrap;margin-bottom:1em}}a{{color:#165f63}}h1{{font-size:clamp(23px,4vw,35px)}}
.viz-primary{{border:0;border-radius:.4rem;background:#1a6564;color:white;padding:.48rem .8rem}}button,input,select{{font:inherit}}</style></head>
<body><nav aria-label="工作区"><b>ExperiVisualization</b><a href="compose.html">绘图画布</a><a href="elements.html">素材目录</a>
<a href="../assets/scientific-elements/NOTICE.txt">素材署名</a></nav><main><h1>{title}</h1>{body}</main></body></html>"""


def package(target):
    elements = Path("assets/scientific-elements")
    catalog = json.loads((ROOT / elements / "catalog.json").read_bytes())
    files = {elements / name for name in ["catalog.json","catalog.js","library.css","library.js","NOTICE.txt"]}
    files.update([Path("assets/site-motion.css"),Path("assets/site-motion.js"), elements / "coverage.json"])
    files.update(p.relative_to(ROOT) for p in (ROOT / elements / "upstream-licenses").glob("*.txt"))
    for item in catalog["items"]:
        files.update([elements / item["svg"], elements / item["bundle"]])
    files.update(Path("assets/figure-composer") / name for name in ["composer.js","composer.css"])
    files.update(Path("visualization") / (name + ".qmd") for name in PAGES)
    files.update(p.relative_to(ROOT) for p in Path(__file__).resolve().parent.iterdir()
                 if p.suffix in {".tsv",".py",".md"})
    files.update(map(Path,["LICENSE","LICENSES/MIT.txt","LICENSES/CC-BY-4.0.txt"]))
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(files):
            archive.write(ROOT / path, path.as_posix())
        for name, (title, css) in PAGES.items():
            archive.writestr("visualization/" + name + ".html", html_page(name, title, css))
        archive.writestr("index.html", '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                         '<meta http-equiv="refresh" content="0;url=visualization/compose.html">'
                         '<title>ExperiVisualization</title><a href="visualization/compose.html">打开绘图画布</a></html>')
        archive.write(Path(__file__).with_name("README.md"),"README.md")
    print(f"{target} · {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    package(parser.parse_args().output)
