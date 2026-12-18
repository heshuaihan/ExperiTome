# ExperiTome

Experi 引自 Experiment（实验）与 Experience（经验），Tome 意为厚书。ExperiTome 是面向生命科学的开放工作台，汇集实验方法、实验工具、序列项目、图像处理、数据分析、科研资源、通路和可视化。

**v0.9.0** 新增 [ExperiSequence 序列工作台](https://heshuaihan.github.io/ExperiTome/sequence/map.html)、[胶图泳道标注](https://heshuaihan.github.io/ExperiTome/image/gel.html)和[科研画布](https://heshuaihan.github.io/ExperiTome/visualization/compose.html)更新。[ExperiNote](https://heshuaihan.github.io/ExperiTome/note/) 展示本地个人实验工作站的设计愿景。

**v0.8.2** 在官网内提供[加密随手记](https://heshuaihan.github.io/ExperiTome/assets/notebook/index.html)，随时记录文字、照片和语音。默认仅在当前浏览器保存，维护者可连接私人收件箱，换设备前请导出加密备份。另可使用[引物与序列库](https://heshuaihan.github.io/ExperiTome/tools/sequences.html)和[质粒库](https://heshuaihan.github.io/ExperiTome/tools/plasmids.html)，两库的访客数据只在当前标签页暂存。

**[打开 ExperiTome](https://heshuaihan.github.io/ExperiTome/)** · [提交实验方法](https://heshuaihan.github.io/ExperiTome/protocols/submit.html) · [更新记录](https://heshuaihan.github.io/ExperiTome/maintenance/index.html)

![ExperiTome 概念图：展开的实验记录本连接实验步骤、数据表与分析图](assets/experitome-hero.webp)

## 从你的研究任务开始

| 工作区 | 可以做什么 | 直接使用 |
|---|---|---|
| **ExperiProtocol** | 按线虫实验、蛋白质组学、蛋白检测和显微成像浏览七条实验路线，查样品、编号步骤、操作条件和判断标准。 | [浏览实验路线](https://heshuaihan.github.io/ExperiTome/protocols/index.html) · [下载方法模板](https://heshuaihan.github.io/ExperiTome/protocols/index.html#protocol-template) |
| **ExperiTool** | 计算配液、稀释和分装用量，按货号查询实验里的 DNA 或蛋白 Marker，保留自己拍摄的照片。 | [配液计算器](https://heshuaihan.github.io/ExperiTome/tools/calculators.html) · [Marker 图卡](https://heshuaihan.github.io/ExperiTome/tools/markers.html) |
| **ExperiSequence** | 在图谱和双链序列之间切换，把质粒、引物、测序结果和来源记录放进同一份构建档案。 | [资料库](https://heshuaihan.github.io/ExperiTome/sequence/) · [序列工作台](https://heshuaihan.github.io/ExperiTome/sequence/map.html) |
| **ExperiAtlas** | 导入带有基因或蛋白标识及 log₂FC 的结果表，与发表研究逐行比较覆盖、变化方向和效应量。也可查询线虫、小鼠和人的同源关系。 | [整表比对](https://heshuaihan.github.io/ExperiTome/data/study-compare.html) · [研究目录](https://heshuaihan.github.io/ExperiTome/data/paper-datasets.html) · [跨物种查询](https://heshuaihan.github.io/ExperiTome/atlas/) |
| **ExperiImage** | 批量判读显微图像、测量矩形 ROI、记录离散亮点和弥散信号。同一个体的多个视野可一起复核，分组统计保留分子、分母和原图依据。 | [开始阅图](https://heshuaihan.github.io/ExperiTome/assets/experiimage/index.html) · [判读与统计说明](https://heshuaihan.github.io/ExperiTome/image/index.html) |
| **ExperiAnalysis** | 先复核缺失值、技术重复和样本设计，再从 VCF、bulk RNA-seq 计数或 DIA-NN 定量结果做分析。 | [组学工作台](https://heshuaihan.github.io/ExperiTome/analysis/app/) · [输入与方法](https://heshuaihan.github.io/ExperiTome/analysis/browser-workbench.html) |
| **ExperiPathway** | 按物种、通路名或成员查找完整通路图，在同一布局上并排查看两份数据，选择分子核对效应量和来源行。 | [通路工作台](https://heshuaihan.github.io/ExperiTome/assets/experipathway/index.html) · [图库与导入说明](https://heshuaihan.github.io/ExperiTome/pathway/index.html) |
| **ExperiVisualization** | 用结果表制作统计图，从 6,229 件插图与 44 张模板中挑选部件，编辑示意图和论文图版。 | [科研绘图](https://heshuaihan.github.io/ExperiTome/visualization/index.html) · [生命科学插图库](https://heshuaihan.github.io/ExperiTome/visualization/elements.html) |

**第一次使用可以从真实数据试起。** 在整表比对页点击「用真实海马全表试比对」，以 Tsumagari 等发表的 6,910 条小鼠海马蛋白记录对照 Adler 等独立研究。选定昼夜时点后，可查看两边共同测得的蛋白，再点「将此对比送入通路图」检查变化落在哪些节点上。[试用海马蛋白组实例](https://heshuaihan.github.io/ExperiTome/data/study-compare.html)

本版通路图库收录 WikiPathways 2026 年 11 月发布的 **1,405 张三物种原图**，其中线虫 60 张、小鼠 214 张、人类 1,131 张。**1,275 张**带可匹配的基因或蛋白节点，可叠加测量数据；其余 **130 张**可浏览完整布局。另可检索 6,137 条 Reactome 成员通路记录，或用 KEGG 编号打开对应的官方图。[人类突触囊泡通路实例](https://heshuaihan.github.io/ExperiTome/assets/experipathway/index.html?map=WP2267) · [图库来源与版本](https://heshuaihan.github.io/ExperiTome/assets/experipathway/NOTICE.txt)

## 提交实验方法

欢迎新方法、已有条目的修订和使用经验。在投稿页填写方法名称、适用样品、编号步骤和来源，也可先下载 Word 或 Markdown 模板整理。预览后前往 GitHub，登录并点击 **Create** 发布公开 Issue。长稿可复制正文，或按页面提示附上下载的 Markdown。创建后可用 Issue 编号补充信息、查看维护者反馈和跟进收录进度。请只提交有权公开的内容，并保留原作者署名。[开始投稿](https://heshuaihan.github.io/ExperiTome/protocols/submit.html) · [项目 Issues](https://github.com/heshuaihan/ExperiTome/issues) · [贡献指南](CONTRIBUTING.md)

## 数据、运行与维护

- 组学表和显微图像由浏览器在当前设备读取。ExperiAtlas 的跨物种参考查询使用固定快照 `public-20261023-v021`，按需读取参考分片。各研究的数据版本、测量单位和适用范围见相应工作区。[Atlas 数据说明](https://heshuaihan.github.io/ExperiTome/data/index.html)
- ExperiAnalysis 浏览器版支持每个表达文件最多 250 MiB、每份 DIA-NN 报告最多 500 万行。处理更大的报告或使用原生 R 分析时，可安装 Windows 本机辅助器。ExperiAnalysis 的源码仓库由维护者私有维护，发布包的使用范围见随包许可。[工作台说明](https://heshuaihan.github.io/ExperiTome/analysis/browser-workbench.html) · [下载本机辅助器 0.2.0](https://github.com/heshuaihan/ExperiTome/releases/download/experianalysis-v0.2.0/ExperiAnalysis-0.2.0-local.zip)
- 复核实验条件时，可按方法版本查历史，也可从材料和仪器目录回查试剂、配液及设备设置。[方法版本](https://heshuaihan.github.io/ExperiTome/review/versions/index.html) · [材料与配液](https://heshuaihan.github.io/ExperiTome/materials/index.html) · [仪器](https://heshuaihan.github.io/ExperiTome/instruments/index.html)
- 维护者用 Python 3 和 Quarto 1.10.18 构建此静态站点。完整本地构建依次运行以下命令，最后浏览 `http://127.0.0.1:8000/`。GitHub Actions 在拉取请求中构建并检查站点，在主分支更新或手动运行时部署至 GitHub Pages。[发布工作流](.github/workflows/publish.yml)

```sh
python -m pip install openpyxl==3.1.5 python-docx==1.2.0
python scripts/build_public_protocol_exports.py
python scripts/build_public_study_assets.py --site .
python scripts/build_public.py
quarto render
python scripts/fetch_atlas_reference.py --destination _site/atlas/reference
python scripts/verify_atlas_methods.py --directory _site/atlas/method-support
python scripts/check_site.py _site --public
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

文档导出使用 Quarto 随附的工具及中文字体。在 Ubuntu 上可安装 `fonts-noto-cjk`。Word 和 PDF 均由仓库内的 Markdown 模板生成，论文数据从固定版本的出版方补充表重新提取，并在构建时复核行数和摘要。

## 作者、引用与许可

本项目由**何帅涵（Shuaihan He）**个人维护。引用方法、数据集或通路图时，请引用原作者和相应版本；引用本项目的整理或说明时，请注明 ExperiTome、条目名称、版本或访问日期。[作者简介](https://heshuaihan.github.io/ExperiTome/profile/index.html) · [作者与贡献者](AUTHORS.md) · [引用信息](CITATION.cff)

项目原创文档与整理注释采用 **CC BY 4.0**，原创软件、样式和构建配置采用 **MIT**。数据集、第三方材料及随包组件沿用各自的许可与署名要求。[许可范围](https://heshuaihan.github.io/ExperiTome/licensing/index.html) · [项目许可](LICENSE) · [许可文本](LICENSES/)
