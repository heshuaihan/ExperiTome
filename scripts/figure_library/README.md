# ExperiVisualization 科研绘图工作台

完整解压后双击根目录的 `index.html`。推荐使用近期版本的 Edge、Chrome、Firefox 或 Safari。素材、模板和导出均在浏览器本地运行。点击或拖入素材，使用模板、箭头和文字排版。用「导出 SVG」保存可重开的文件，关闭标签页前请导出需要留存的作品。

## 挑选插图

- 本版收录 6,229 件素材和 44 张可拆分模板。120 件新绘插图采用统一的细轮廓和分层配色，另有通路图形、医学符号和原有图库。搜索中文、英文或素材编号。专题、作者来源和许可可以一起筛选。
- 打开详情可切换配色、查看同类部件和下载单张 SVG 或 PNG。用加号选取最多 30 件，一次放入画布或打包下载。素材包内含署名和清单，修改过配色的 SVG 与原库哈希不同。
- 画布可以添加文字、连线、箭头与底板。拖动虚线框角点缩放，方向键微调，按住 Shift 以 10 个单位为一步。使用图层页选中被遮住的对象。模板提供构图示例，标签、方向和比例仍需按实际内容核对。
- 离线版直接从随附文件读取素材，不依赖服务器。部分浏览器对本地文件之间的收藏、临时画布或文件下载有限制。请保留完整目录，打开压缩包内的单页可能导致读图失败。跨工作区的图版与记录功能仅在站内版显示。

## 选中并替换部件

在「模板」中选择构图。画布下方按图层顺序列出实际使用的部件，点击即可定位、查看许可或选择替换。新部件沿用原来的位置、尺寸和角度，文字标签需另行核对。可从「素材署名与来源」下载署名文件。PNG 不含可编辑图层，请与署名文件和 SVG 源图一同保存。复杂的第三方矢量图作为独立 SVG 嵌入，其他部件可在支持的矢量软件中继续编辑路径。开启新图、载入模板或打开本工具的 SVG 后，撤销会一起恢复旧稿和图稿名称。撤销记录只保留在当前页面。

## 源码与许可

- `assets/figure-composer/` 是画布实现，`assets/scientific-elements/` 包含目录、图库代码、SVG 原件和供直接打开本地 HTML 时加载的素材包。两个页面的主本在 `visualization/`。
- 原创 JavaScript、CSS 和项目原创 SVG 使用 MIT 许可。Bioicons 素材的原作者、固定版本链接、许可与哈希见 `assets/scientific-elements/catalog.json`，可读署名见同目录的 `NOTICE.txt`。各图的许可随素材保留。
- 工作台可读回自己导出的 SVG 构图数据，也可打开网页版从 ExperiNote 下载的绘图画布 JSON 附件。SVG 中包含图形和署名，可以用其他矢量工具打开。素材目录需包含对应对象才能在此画布中继续编辑。

## 增添素材

项目原创图保存为 `assets/scientific-elements/icons/ev-名称.svg`，在 `scripts/figure_library/originals.tsv` 登记。精选素材的双语名称与检索词见 `selections.tsv`、`collections.tsv`。其余候选使用上游原名、中文学科与同义词。完整覆盖清单在 `assets/scientific-elements/coverage.json`，包含每条上游路径、原始 Git 哈希、收录状态和可用画布 ID。原有素材与新增插图的署名、许可文本随包提供。部分图形经过静态化处理，其原始校验值及修改说明保存在目录条目中。

新增图形的来源和固定摘要见 `assets/scientific-elements/illustration-origins.json`。[Reactome](https://reactome.org/icon-lib) 2,257 件及 [Health Icons](https://healthicons.org/licenses) 996 件均保留各自出处，使用前请查看具体条目和随附许可。插图库的浏览方式参考 [BioRender](https://www.biorender.com/library)，未打包其素材。

模板可选中文、英文、中英对照或保留初始标注。按住 Shift 或打开「多选」，点选需要一起移动或排列的部件。按 Ctrl / ⌘ + A 可选择所有未锁定的对象，方向键微调，按住 Shift 移动 10 个单位，Esc 结束多选。对齐和分布按中心点计算，成组调整支持一步撤销。请导出 SVG 保存可编辑图稿，使用 PNG 请另存适用的署名。

对现成目录执行离线检查和打包，只需运行下方最后两行。在空的构建目录里重建时，请先将来源清单中对应摘要的两个上游 ZIP 存为 `.figure-cache/reactome.zip` 和 `.figure-cache/healthicons.zip`，并保留本版项目源文件。上游的最新压缩包可能已更新，摘要不符时应先重新审阅来源。

```sh
python scripts/figure_library/fetch_sources.py .figure-cache
python scripts/figure_library/fetch_complete.py .figure-cache
python scripts/figure_library/build_catalog.py .figure-cache
python scripts/figure_library/extend_catalog.py .figure-cache
python scripts/figure_library/expand_illustrations.py --reactome .figure-cache/reactome.zip --health .figure-cache/healthicons.zip
python scripts/figure_library/expand_illustrations.py --check
python scripts/figure_library/package_studio.py dist/ExperiVisualization-studio.zip
```
