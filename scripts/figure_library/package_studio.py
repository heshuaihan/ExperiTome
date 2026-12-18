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
    body = body.replace('href="index.html" id="el-home"', 'href="../index.html" id="el-home"')
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · ExperiVisualization</title><link rel="stylesheet" href="../assets/{css}">
<link rel="stylesheet" href="../assets/site-motion.css"><script defer src="../assets/site-motion.js"></script>
<style>*{{box-sizing:border-box}}body{{margin:0 auto;max-width:1400px;padding:clamp(12px,2vw,36px);font:16px/1.5 system-ui,sans-serif;color:#223e45}}
nav{{display:flex;gap:1em;align-items:center;flex-wrap:wrap;margin-bottom:1em}}a{{color:#165f63}}h1{{font-size:clamp(23px,4vw,35px)}}
.viz-primary{{border:0;border-radius:.4rem;background:#1a6564;color:white;padding:.48rem .8rem}}button,input,select{{font:inherit}}</style></head>
<body><main>{body}</main></body></html>"""


def welcome(count):
    return """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>离线绘图室 · ExperiVisualization</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f9f9;color:#193842;font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif}
main{margin:auto;padding:clamp(22px,6vw,82px) 20px 40px;max-width:1150px}
header,footer,nav{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
header{font-weight:700;color:#145e5c}small{color:#506975;font-weight:500}
section{display:grid;grid-template-columns:1.3fr 1fr;align-items:center;margin:28px 0;border-radius:24px;padding:clamp(24px,5vw,68px);background:linear-gradient(120deg,#d9f2ef,#e7eff7 68%,#f9ebdc);gap:28px}
h1{font-size:clamp(28px,4.1vw,50px);line-height:1.2;margin:0 0 .36em}
p{color:#385560;line-height:1.85;margin:0}section p{max-width:27em}
a{color:#115f5c;text-underline-offset:.2em}nav{margin:26px 0 0;justify-content:flex-start;gap:10px}
nav a{display:inline-flex;padding:10px 16px;background:white;border-radius:10px;text-decoration:none;font-weight:650}
nav a:first-child{background:#106860;color:white}a:hover{filter:brightness(.92);text-decoration:underline}
figure{display:grid;grid-template-columns:1.8fr 1fr;gap:12px;margin:0;align-items:center;justify-items:center}
figure img{width:85%;filter:drop-shadow(0 8px 10px #1b405313)}
figure img:first-child{grid-row:span 2;width:105%}
h2{margin:1.7em 0 .75em;font-size:1.2em}
article{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
article a{display:grid;grid-template-columns:1fr 1fr;gap:12px;text-decoration:none;border:1px solid #dce6e8;padding:22px;background:#fff;border-radius:14px}
article img{width:100%;height:120px;object-fit:contain}article b{grid-column:1/-1}
footer{margin-top:30px;padding-top:18px;border-top:1px solid #dae4e6;font-size:14px}
@media(max-width:745px){section,article{grid-template-columns:1fr}figure{display:none}article a{grid-template-columns:55px 55px 1fr;align-items:center;padding:14px}article img{height:55px}article b{grid-column:auto}}
</style></head>
<body><main>
<header>ExperiVisualization <small>离线绘图室</small></header>
<section><div><h1>生命科学插图与画布</h1>
<p>从 COUNT 件矢量素材中挑选部件，或打开一张可编辑的构图。导出 SVG 保存图层与署名，下次可以继续修改。</p>
<nav><a href="visualization/elements.html">浏览插图库 →</a><a href="visualization/compose.html">打开画布</a></nav></div>
<figure aria-hidden="true"><img alt="" src="assets/scientific-elements/icons/evf-animal-cell.svg"><img alt="" src="assets/scientific-elements/icons/evf-mitochondrion.svg"><img alt="" src="assets/scientific-elements/icons/evf-nucleus.svg"></figure></section>
<h2>从模板开始</h2>
<article>
<a href="visualization/compose.html?example=neural-closeup"><img alt="" src="assets/scientific-elements/icons/evf-neuron.svg"><img alt="" src="assets/scientific-elements/icons/evf-synapse.svg"><b>神经元与突触 →</b></a>
<a href="visualization/compose.html?example=recognition"><img alt="" src="assets/scientific-elements/icons/evf-igg.svg"><img alt="" src="assets/scientific-elements/icons/evf-bound-igg.svg"><b>抗体的结构与识别 →</b></a>
<a href="visualization/compose.html?example=study-overview"><img alt="" src="assets/scientific-elements/icons/evf-mouse.svg"><img alt="" src="assets/scientific-elements/icons/evf-scope.svg"><b>从研究对象到图形摘要 →</b></a>
</article><footer><p>本地打开即可使用。请在关闭标签页前导出需要保留的作品。</p>
<a href="visualization/elements.html?view=templates">查看全部模板</a><a href="assets/scientific-elements/NOTICE.txt">素材署名</a></footer>
</main></body></html>""".replace("COUNT", f"{count:,}")


def package(target):
    elements = Path("assets/scientific-elements")
    catalog = json.loads((ROOT / elements / "catalog.json").read_bytes())
    files = {elements / name for name in ["catalog.json","catalog.js","library.css","library.js","workshop.js","NOTICE.txt","illustration-origins.json"]}
    files.update([Path("assets/site-motion.css"),Path("assets/site-motion.js"), elements / "coverage.json"])
    files.update(p.relative_to(ROOT) for p in (ROOT / elements / "upstream-licenses").glob("*.txt"))
    for item in catalog["items"]:
        files.update([elements / item["svg"], elements / item["bundle"]])
    files.update(Path("assets/figure-composer") / name for name in ["composer.js","composer.css","templates.js","blueprints.js","drawing.js"])
    files.update(map(Path,["assets/experiimage/processor.js","assets/lab/core.js","assets/lab/plate.js"]))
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
        archive.writestr("index.html", welcome(len(catalog["items"])))
        archive.write(Path(__file__).with_name("README.md"),"README.md")
    print(f"{target} · {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    package(parser.parse_args().output)
