# ExperiVisualization 科研绘图工作台

解压后双击根目录的 `index.html`。素材、模板和导出均在浏览器本地运行。点击或拖入素材，使用模板、箭头和文字排版。用「导出 SVG」保存可重开的文件，关闭标签页前请导出需要留存的作品。

## 源码与许可

- `assets/figure-composer/` 是画布实现，`assets/scientific-elements/` 包含目录、图库代码、SVG 原件和供直接打开本地 HTML 时加载的素材包。两个页面的主本在 `visualization/`。
- 原创 JavaScript、CSS 和项目原创 SVG 使用 MIT 许可。Bioicons 素材的原作者、固定版本链接、许可与哈希见 `assets/scientific-elements/catalog.json`，可读署名见同目录的 `NOTICE.txt`。各图的许可随素材保留。
- 工作台只解析自己导出的 SVG 中的构图数据。SVG 中包含图形和署名，可以用其他矢量工具打开。素材目录需包含对应对象才能在此画布中继续编辑。

## 增添素材

项目原创图保存为 `assets/scientific-elements/icons/ev-名称.svg`，在 `scripts/figure_library/originals.tsv` 登记。精选素材的双语名称与检索词见 `selections.tsv`、`collections.tsv`。其余候选使用上游原名、中文学科与同义词。完整覆盖清单在 `assets/scientific-elements/coverage.json`，包含每条上游路径、原始 Git 哈希、收录状态和可用画布 ID。署名清单和七份上游许可文本随包提供。部分图形经过静态化处理，其原始校验值及修改说明保存在目录条目中。

在 BioRender 制作并发表含其素材的成图时，按账号适用许可导出并保留该图专属引用链接。[BioRender 官方引用说明](https://help.biorender.com/hc/en-gb/articles/17605511350685-How-to-cite-your-BioRender-figure) · [单个素材的使用条款](https://www.biorender.com/individual-terms)

从项目根目录运行以下命令。首次取得上游素材需要网络；已有缓存时可以离线重建目录和打包。

```sh
python scripts/figure_library/fetch_sources.py .figure-cache
python scripts/figure_library/fetch_complete.py .figure-cache
python scripts/figure_library/build_catalog.py .figure-cache
python scripts/figure_library/extend_catalog.py .figure-cache
python scripts/figure_library/package_studio.py dist/ExperiVisualization-studio.zip
```
