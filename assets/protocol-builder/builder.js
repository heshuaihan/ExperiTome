(() => {
  "use strict";

  const root = document.getElementById("protocol-builder");
  if (!root) return;
  const byId = id => document.getElementById("pb-" + id);

  // Each card points to the method that owns the operating conditions.
  function method(id, group, title, input, output, page) {
    return {id, group, title, input, output, page};
  }
  const methods = [
    method("MOD-WORM-001", "蛋白质组制样", "线虫收集与裂解", "按设计收集的虫体，或已完成标记后洗涤的 TurboID 样品。", "澄清裂解液与样品回收记录。", "modules/MOD-WORM-001_线虫收集与裂解.html"),
    method("MOD-PROT-001", "蛋白质组制样", "BCA 蛋白定量", "取澄清裂解液或还原前复溶蛋白的独立小份。", "原样浓度与剩余可用蛋白量。", "modules/MOD-PROT-001_蛋白定量与留样.html"),
    method("MOD-PROT-002", "蛋白质组制样", "蛋白沉淀与复溶", "澄清裂解液或亲和富集洗脱物，附样品量与体积。", "复溶蛋白。取独立小份复测 BCA，记录剩余可用量。", "modules/MOD-PROT-002_蛋白沉淀.html"),
    method("MOD-PROT-003", "蛋白质组制样", "还原、烷基化与消化", "按方法复溶的蛋白、BCA 结果与剩余样品量。", "已酸化的肽段消化液及 pH 记录。", "modules/MOD-PROT-003_胰酶消化.html"),
    method("MOD-PROT-004", "蛋白质组制样", "C18 脱盐", "已酸化、上柱前澄清的肽段消化液。", "脱盐并复溶的肽段及回收体积。", "modules/MOD-PROT-004_C18-StageTip脱盐.html"),
    method("MOD-PROT-005", "蛋白质组制样", "肽段定量与上样", "C18 脱盐后复溶的肽段及独立定量小份。", "肽段浓度、目标上样量对应的体积和送样记录。", "modules/MOD-PROT-005_肽段定量与上样.html"),
    method("worm-isotope", "蛋白质组制样", "¹⁵N 代谢标记与质控", "目标虫株、轻重氮源和匹配的食物。", "重标虫体及轻、重单跑和已知混合比的质控记录。", "worm/isotope-15n.html"),
    method("MOD-TURBOID-002", "亲和富集与验证", "TurboID 生物素标记", "同步化的目标线虫及对应标记条件。", "洗涤后的虫体。WB 或 IF 用样按设计独立留存。", "modules/MOD-TURBOID-002_TurboID标记与验证.html"),
    method("MOD-TURBOID-001", "亲和富集与验证", "链霉亲和素富集与热洗脱", "已定量的澄清裂解液与方法中指定的亲和树脂。", "分别编号的输入留样、流穿液与热洗脱物，洗脱物可进入蛋白沉淀。", "modules/MOD-TURBOID-001_链霉亲和素富集.html"),
    method("on-beads", "亲和富集与验证", "磁珠上酶解（文献分支）", "已完成亲和捕获、仍带蛋白的链霉亲和素磁珠。", "酸化、去除磁珠的肽段上清，可进入 C18 脱盐。", "turboid/on-beads-digestion.html"),
    method("validation-wb", "亲和富集与验证", "链霉亲和素 HRP-WB", "专供 WB 的独立蛋白样与对照。", "原始全膜图、泳道样品身份和曝光记录。", "worm/turboid-wb-if.html#step-1"),
    method("whole-worm-if", "亲和富集与验证", "整虫 IF 制片", "独立留出的整虫样与染色对照。", "可拍摄的玻片和探针、对照、染色批次记录。", "worm/turboid-wb-if.html#step-4"),
    method("worm-culture", "线虫培养与表型", "线虫培养与传代", "来源虫板、培养基原料和食物。", "可追踪批次的培养板和新传代板。", "worm/culture.html"),
    method("worm-cryopreservation", "线虫培养与表型", "线虫冻存与复苏", "以新近饥饿 L1/L2 为主的清洁虫板。", "编码冻存管、试复苏板及可用库位记录。", "worm/cryopreservation.html"),
    method("worm-cohort", "线虫培养与表型", "同步与队列分配", "健康亲本、同批培养板和预先分配的实验终点。", "带成年起点、批次、板号和用途的日龄队列。", "worm/aging-cohort.html#step-1"),
    method("worm-survival", "线虫培养与表型", "寿命随访", "为连续寿命观察分配的日龄队列。", "逐板在险数、死亡、删失及原因。", "worm/aging-cohort.html#step-4"),
    method("worm-age-harvest", "线虫培养与表型", "定龄收样", "独立分配的取样板及计划采样日龄。", "单独编号的定龄虫样及回收记录。", "worm/aging-cohort.html#step-5"),
    method("worm-movement", "线虫培养与表型", "爬行与体弯测量", "已分期的活虫和原始图像或视频。", "每虫一行的运动读数与可回查的图像或计时记录。", "worm/locomotion.html"),
    method("lsm980", "显微成像", "共聚焦采集", "准备好的活体或固定样本和匹配的单标、无标对照。", "带采集配置、样品身份和 QC 记录的原始 CZI。", "worm/microscopy-lsm980.html"),
    method("da9-scoring", "显微成像", "DA9 双通道逐虫判读", "可辨认 DA9 形态的双通道 Z-stack、匿名虫号及采集批次。", "每虫评分、Z 层 ROI 及各组可判读分母。", "worm/da9-rab3-scoring.html")
  ];
  const library = new Map(methods.map(item => [item.id, item]));
  const proteomics = ["MOD-WORM-001", "MOD-PROT-001", "MOD-PROT-002", "MOD-PROT-003", "MOD-PROT-004", "MOD-PROT-005"];
  const presets = new Map([
    ["blank", {title:"空白流程", ids:[]}],
    ["proteomics", {title:"线虫总蛋白质组制样", ids:proteomics}],
    ["turboid", {title:"TurboID 热洗脱制样", ids:["MOD-TURBOID-002", ...proteomics.slice(0, 2), "MOD-TURBOID-001", ...proteomics.slice(2)]}],
    ["survival", {title:"同步队列与寿命随访", ids:["worm-cohort", "worm-survival"]}],
    ["imaging", {title:"DA9 双通道成像与判读", ids:["lsm980", "da9-scoring"]}]
  ]);
  const key = "ExperiProtocol.builder.v1";
  const dragType = "application/x-experiprotocol-card";
  const format = "ExperiProtocol";
  const edits = [];
  let draft = {title:"", steps:[]};

  function node(tag, text, className) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    if (className) result.className = className;
    return result;
  }
  function button(text, callback, label) {
    const result = node("button", text);
    result.type = "button";
    result.addEventListener("click", callback);
    if (label) result.setAttribute("aria-label", label);
    return result;
  }
  function message(text) { byId("status").textContent = text; }
  function pack() {
    return {format, version:1, title:draft.title, steps:draft.steps};
  }
  function validate(file) {
    const stringAtMost = (value, max) => typeof value === "string" && value.length <= max;
    if (!file || file.format !== format || file.version !== 1 ||
        !stringAtMost(file.title, 160) || !Array.isArray(file.steps) || file.steps.length > 500) {
      throw Error("文件格式或版本不受支持。");
    }
    const steps = file.steps.map(step => {
      if (!step || !stringAtMost(step.id, 160) || !stringAtMost(step.title, 160) || !step.title.trim() ||
          !stringAtMost(step.input, 500) || !stringAtMost(step.output, 500) || !stringAtMost(step.note, 2000)) {
        throw Error("有步骤缺少有效的名称、交接信息或备注。");
      }
      const {id, title, input, output, note} = step;
      return {id, title, input, output, note};
    });
    return {title:file.title, steps};
  }
  function persist() {
    try { sessionStorage.setItem(key, JSON.stringify(pack())); }
    catch { message("浏览器暂存不可用，请保存草稿 JSON。"); }
  }
  function remember() {
    edits.push(structuredClone(draft));
    if (edits.length > 30) edits.shift();
  }
  function editText(control, update) {
    let started = false;
    control.addEventListener("focus", () => { started = false; });
    control.addEventListener("input", () => {
      if (!started) { remember(); started = true; }
      update(control.value); byId("undo").disabled = false; persist();
    });
  }
  function fromCard(card) {
    return {id:card.id, title:card.title, input:card.input, output:card.output, note:""};
  }
  function io(step) {
    const dl = node("dl", undefined, "pb-io");
    dl.append(node("dt", "输入"), node("dd", step.input), node("dt", "输出"), node("dd", step.output));
    return dl;
  }
  function sourceLink(card) {
    const a = node("a", "方法原文");
    a.href = "../" + card.page;
    a.setAttribute("aria-label", card.title + "的方法原文");
    return a;
  }
  function enableDrag(target, data) {
    target.draggable = true;
    target.addEventListener("dragstart", event => {
      if (event.target.closest("input,textarea,a,summary")) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = data.id ? "copy" : "move";
      event.dataTransfer.setData(dragType, JSON.stringify(data));
    });
    target.addEventListener("dragend", clearGuide);
  }
  function add(step, at = draft.steps.length) {
    if (draft.steps.length >= 500) { message("当前草稿最多容纳 500 步。"); return; }
    remember(); draft.steps.splice(at, 0, step);
    renderPlan();
    message("已将「" + step.title + "」加入第 " + (at + 1) + " 步。");
  }
  function renderLibrary() {
    const query = byId("search").value.trim().normalize("NFKC").toLowerCase().split(/\s+/);
    const group = byId("group").value;
    const matches = methods.filter(card => (!group || card.group === group) &&
      query.every(word => [card.title, card.group, card.input, card.output, card.id].join(" ").normalize("NFKC").toLowerCase().includes(word)));
    byId("found").textContent = matches.length ? matches.length + " 张方法卡片" : "没有匹配卡片，可更换关键词或实验方向。";
    byId("cards").replaceChildren(...matches.map(card => {
      const article = node("article", undefined, "pb-library-card");
      article.dataset.method = card.id;
      article.dataset.motionCard = "";
      const top = node("div", undefined, "pb-card-top");
      top.append(node("strong", card.title), button("添加", () => add(fromCard(card)), "添加" + card.title));
      const details = node("details");
      details.className = "pb-card-meta";
      details.append(node("summary", "输入与输出"), io(card), sourceLink(card));
      article.append(top, details);
      enableDrag(article, {id:card.id});
      return article;
    }));
  }
  function move(from, to, focus = false) {
    if (to === from || !draft.steps[from] || to < 0 || to >= draft.steps.length) return;
    remember();
    const [step] = draft.steps.splice(from, 1);
    draft.steps.splice(to, 0, step);
    renderPlan();
    if (focus) byId("steps").children[to].focus();
    message("「" + step.title + "」已移至第 " + (to + 1) + " 步。");
  }
  function renderPlan() {
    byId("title").value = draft.title;
    const hasSteps = draft.steps.length > 0;
    byId("order").textContent = hasSteps ? "步骤顺序 · " + draft.steps.length + " 步" : "步骤顺序";
    byId("empty").hidden = hasSteps;
    byId("save").disabled = !hasSteps; byId("text").disabled = !hasSteps;
    byId("undo").disabled = !edits.length;
    byId("steps").replaceChildren(...draft.steps.map((step, index) => {
      const article = node("li", undefined, "pb-step");
      article.dataset.index = index;
      article.tabIndex = -1;
      const heading = node("strong");
      const grip = node("span", "⠿", "pb-grip");
      grip.setAttribute("aria-hidden","true");
      grip.title = "拖动以调整顺序";
      heading.append(node("span", index + 1, "pb-number"), document.createTextNode(step.title));
      const actions = node("div", undefined, "pb-card-actions");
      const source = library.get(step.id);
      if (source) actions.append(sourceLink(source));
      else actions.append(node("small", step.id ? "已保存的历史步骤" : "自写步骤"));
      const up = button("上移", () => move(index, index - 1, true), "上移" + step.title);
      const down = button("下移", () => move(index, index + 1, true), "下移" + step.title);
      up.disabled = index === 0; down.disabled = index === draft.steps.length - 1;
      actions.append(up, down, button("移除", () => {
        remember(); draft.steps.splice(index, 1); renderPlan();
        (byId("steps").children[Math.min(index, draft.steps.length - 1)] || byId("undo")).focus();
        message("已移除「" + step.title + "」。");
      }, "移除" + step.title));
      const detail = node("details");
      const note = node("textarea");
      note.value = step.note; note.maxLength = 2000;
      note.setAttribute("aria-label", "第 " + (index + 1) + " 步备注");
      editText(note, value => { step.note = value; });
      detail.append(node("summary", step.note ? "查看或编辑备注" : "添加备注"), note);
      article.append(grip, heading, io(step), actions, detail);
      enableDrag(article, {index});
      return article;
    }));
    persist();
  }
  function clearGuide() {
    byId("drop").classList.remove("pb-over");
    byId("steps").querySelectorAll("[data-side]").forEach(el => delete el.dataset.side);
  }
  function dropTarget(event) {
    const card = event.target.closest(".pb-step");
    if (!card) return {index:draft.steps.length};
    const bounds = card.getBoundingClientRect();
    const after = event.clientY >= bounds.top + bounds.height / 2;
    return {card, side:after ? "after" : "before", index:Number(card.dataset.index) + Number(after)};
  }
  const drop = byId("drop");
  drop.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes(dragType)) return;
    event.preventDefault(); clearGuide();
    const {card, side} = dropTarget(event);
    if (card) card.dataset.side = side;
    drop.classList.add("pb-over");
  });
  drop.addEventListener("dragleave", event => {
    if (!drop.contains(event.relatedTarget)) clearGuide();
  });
  drop.addEventListener("drop", event => {
    if (!event.dataTransfer.types.includes(dragType)) return;
    event.preventDefault(); clearGuide();
    let data;
    try { data = JSON.parse(event.dataTransfer.getData(dragType)); } catch { return; }
    if (!data || typeof data !== "object") return;
    const at = dropTarget(event).index;
    if (library.has(data.id)) add(fromCard(library.get(data.id)), at);
    else if (Number.isInteger(data.index)) move(data.index, data.index < at ? at - 1 : at);
  });
  function applyPreset(id, ask) {
    if (ask && (draft.steps.length || draft.title) && !window.confirm("用所选路线替换当前草稿？可以撤销。")) return;
    if (ask) remember();
    const preset = presets.get(id);
    draft = {title:id === "blank" ? "" : preset.title, steps:preset.ids.map(id => fromCard(library.get(id)))};
    renderPlan();
    message("已载入" + preset.title + "。");
  }
  function download(content, filetype, extension) {
    const url = URL.createObjectURL(new Blob([content], {type:filetype}));
    const a = node("a");
    a.href = url;
    a.download = (draft.title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_") || "ExperiProtocol-草稿") + extension;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  editText(byId("title"), value => { draft.title = value; });
  byId("search").addEventListener("input", renderLibrary);
  byId("group").addEventListener("change", renderLibrary);
  byId("undo").addEventListener("click", () => {
    if (!edits.length) return;
    draft = edits.pop(); renderPlan(); message("已撤销上一步编辑。");
  });
  byId("load").addEventListener("click", () => applyPreset(byId("preset").value, true));
  byId("custom-form").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.currentTarget, fields = new FormData(form);
    const step = {id:"", title:fields.get("title").trim(), input:fields.get("input").trim(), output:fields.get("output").trim(), note:""};
    if (!step.title || !step.input || !step.output) { message("请填写步骤名称、输入和输出。"); return; }
    if (draft.steps.length >= 500) { message("当前草稿最多容纳 500 步。"); return; }
    add(step); form.reset();
  });
  byId("save").addEventListener("click", () => {
    download(JSON.stringify(pack(), null, 2), "application/json", ".json"); message("已导出可重开的草稿文件。");
  });
  byId("text").addEventListener("click", () => {
    const lines = [draft.title || "我的实验流程", "ExperiProtocol · 个人流程草稿", ""];
    draft.steps.forEach((step, index) => {
      lines.push((index + 1) + ". " + step.title, "输入  " + step.input, "输出  " + step.output);
      const source = library.get(step.id);
      if (source) lines.push("方法原文  " + new URL(source.page, "https://heshuaihan.github.io/ExperiTome/protocols/").href);
      if (step.note) lines.push("备注  " + step.note);
      lines.push("");
    });
    download(lines.join("\n"), "text/plain;charset=utf-8", ".txt"); message("已导出流程文本。");
  });
  byId("open").addEventListener("click", () => byId("file").click());
  byId("file").addEventListener("change", async event => {
    const input = event.target, file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 12 * 1024 * 1024) throw Error("草稿文件过大。");
      const next = validate(JSON.parse(await file.text()));
      if ((draft.steps.length || draft.title) && !window.confirm("打开文件并替换当前草稿？可以撤销。")) return;
      remember(); draft = next; renderPlan(); message("已打开草稿，共 " + draft.steps.length + " 步。");
    } catch { message("无法打开该草稿，请使用本编辑器保存的 JSON 文件。"); }
    finally { input.value = ""; }
  });
  for (const [id, preset] of presets) byId("preset").add(new Option(preset.title, id));
  for (const group of new Set(methods.map(x => x.group))) byId("group").add(new Option(group, group));
  let restored = false;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) { draft = validate(JSON.parse(raw)); restored = true; }
  } catch { /* Imports remain available when tab storage is disabled. */ }
  const suggested = new URLSearchParams(location.search).get("route");
  if (presets.has(suggested)) byId("preset").value = suggested;
  root.hidden = false;
  renderLibrary();
  if (presets.has(suggested) && !restored) applyPreset(suggested, false);
  else {
    renderPlan();
    if (restored && presets.has(suggested)) message("已保留当前草稿。选择「载入路线」即可采用所选模板。");
  }
})();
