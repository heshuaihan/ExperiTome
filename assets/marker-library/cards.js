(() => {
  "use strict";
  const element = (id) => document.getElementById(id);
  const list = element("marker-list");
  const search = element("marker-query");
  const kind = element("marker-kind");
  const form = element("marker-form");
  const message = element("marker-message");
  const addPanel = element("marker-add");
  if (!list) return;

  const catalog = window.ExperiTomeMarkerCatalog || [];
  const library = element("marker-library");
  const model = element("marker-model");
  const detail = element("marker-model-detail");
  const archive = library.dataset.markerArchive;
  const manufacturer = "https://store.sangon.com";
  let selectedCode = "B500352";
  const requestedCode = location.hash.slice(1).toUpperCase();
  if (catalog.some((item) => item.id === requestedCode)) selectedCode = requestedCode;

  function node(tag, value, className) {
    const item = document.createElement(tag);
    item.textContent = value;
    if (className) item.className = className;
    return item;
  }

  function link(label, url) {
    const anchor = node("a", label);
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    return anchor;
  }

  function renderModel(item) {
    detail.replaceChildren();
    const registered = item.id === "B500352";
    const info = node("div", "", "marker-spec");
    info.append(node("p", [item.brand === "BBI" ? "BBI · 生工商城" : "Sangon Biotech · 生工", item.id].join("  /  "), "marker-brand"), node("h2", item.name));
    const identity = registered ? "实验室材料登记 MAT-033，瓶签批次待核。" :
      item.guide ? "收录自生工蛋白 Marker 选购指南，供型号对照。" : "收录自生工自营分类，供型号对照。";
    info.append(node("p", identity, "marker-source"));
    const unit = item.kind === "dna" ? "bp" : "kDa";
    if (item.bands) {
      const title = node("p", (item.kind === "dna" ? "条带" : "厂家标称条带") + " · " + unit + "（从大到小）", "marker-band-title");
      const sizes = node("ul", "", "marker-bands");
      sizes.setAttribute("aria-label", "标称条带，单位 " + unit);
      for (const size of [...item.bands].reverse()) {
        const strong = item.strong?.includes(size);
        const value = node("li", String(size), strong ? "marker-reference" : "");
        if (strong) value.setAttribute("aria-label", size + " " + unit + "，增强带");
        sizes.append(value);
      }
      info.append(title, sizes);
      if (item.strong?.length) info.append(node("p", "增强带　" + item.strong.join("、") + " bp", "marker-source"));
    }
    if (item.landmarks) info.append(node("p", "定位带　" + item.landmarks + "。"));
    if (item.kind === "protein") info.append(node("p", "不同胶与缓冲体系可有不同的表观分子量。按原图标出的体系选择泳道。", "marker-source"));
    if (item.packages.length) info.append(node("p", "包装订货号　" + item.packages.join("、"), "marker-source"));

    const remotePdf = item.pdf ? manufacturer + "/productImage/DOC/" + item.id + "/" + item.pdf + "#page=" + item.page : "";
    const remoteImage = item.image ? manufacturer + "/productImage/PIC/" + item.id + "/" + item.image : "";
    const remoteFigure = remoteImage || remotePdf;
    const links = node("div", "", "marker-links");
    if (archive) {
      const original = item.image ? archive + item.image : archive + item.pdf + "#page=" + item.page;
      const figure = node("figure", "", "marker-official");
      const open = link("", original);
      const img = new Image();
      img.src = archive + (item.image || "previews/" + item.id + ".png");
      img.alt = item.id + (item.image ? " 厂家条带原图" : " 厂家说明书第 " + item.page + " 页的条带图区");
      open.append(img);
      figure.append(open, node("figcaption", item.image ? "厂家原图 · 点击放大" : "厂家说明书第 " + item.page + " 页 · 点击打开完整原件"));
      detail.append(figure);
      links.append(link("打开本地原件", original));
      if (item.pdf && item.image) links.append(link("本地说明书", archive + item.pdf + "#page=" + item.page));
    }
    links.append(link(remoteImage ? "打开官网条带原图" : "打开官方条带图 · PDF 第 " + item.page + " 页", remoteFigure));
    if (remoteImage && remotePdf) links.append(link("官方说明书 · 第 " + item.page + " 页", remotePdf));
    links.append(link("产品页", manufacturer + "/productDetail?productInfo.code=" + item.id));
    if (registered) {
      const save = link("保存标注示意图 SVG", "../assets/marker-library/sangon-b500352.svg");
      save.download = "Sangon-B500352.svg";
      links.append(save);
    }
    info.append(links);
    detail.append(info);
  }

  function normalize(value) {
    return value.toLowerCase().replace(/[‐‑–—~～]/g, "-").replace(/[，,]/g, "");
  }

  function filterCards() {
    const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const matches = (words, type) => (!kind.value || kind.value === type) && terms.every((term) => normalize(words).includes(term));
    const filtered = catalog.filter((item) => matches([item.id, item.name, item.brand, ...item.packages, "生工 Sangon", item.kind === "protein" ? "蛋白 protein WB kDa" : "DNA 核酸 bp", item.id === "B500352" ? "MAT-033 实验室 登记" : ""].join(" "), item.kind));
    const current = filtered.find((item) => item.id === selectedCode) || filtered[0];
    model.replaceChildren(...filtered.map((item) => new Option(item.id + "  ·  " + item.name, item.id)));
    element("marker-picker").hidden = !catalog.length;
    model.disabled = !current;
    element("sangon-b500352").hidden = catalog.length > 0 && !current;
    if (current) {
      model.value = current.id;
      renderModel(current);
    }
    let other = 0;
    for (const card of list.children) {
      card.hidden = !matches(card.dataset.search, card.dataset.kind);
      if (!card.hidden) other++;
    }
    list.hidden = !other;
    const history = element("pageruler-26616");
    if (!history.hidden && terms.length) history.open = true;
    element("marker-results").textContent = filtered.length || other ?
      ["生工目录 " + filtered.length + " 个型号", other ? "其他品牌或本机图卡 " + other + " 张" : ""].filter(Boolean).join(" · ") :
      kind.value === "rna" ? "尚未核实生工自有 RNA Marker 型号，本机可添加 RNA 实拍图卡。" : "未找到匹配型号。可尝试基础货号或选择全部类型。";
  }

  model.addEventListener("change", () => {
    selectedCode = model.value;
    const item = catalog.find((row) => row.id === selectedCode);
    if (item) renderModel(item);
  });
  function openAnchor() {
    const hash = location.hash;
    if (hash !== "#pageruler-26616" && hash !== "#sangon-b500352") return;
    if (hash === "#sangon-b500352") selectedCode = "B500352";
    kind.value = "";
    search.value = "";
    filterCards();
    if (hash === "#pageruler-26616") element("pageruler-26616").open = true;
  }
  window.addEventListener("hashchange", openAnchor);

  function openLibrary() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("ExperiTomeMarkerLibrary", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("cards", { keyPath: "id", autoIncrement: true });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function transact(db, mode, operation) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("cards", mode);
      const request = operation(tx.objectStore("cards"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || request.error);
    });
  }

  function displayPhoto(db, record) {
    const card = document.createElement("article");
    card.className = "marker-card";
    card.dataset.kind = record.kind;
    const type = { protein: "蛋白", dna: "DNA", rna: "RNA" }[record.kind] || record.kind;
    card.dataset.search = [record.name, type, record.note, record.file.name, "本机"].join(" ");
    const photo = new Image();
    const url = URL.createObjectURL(record.file);
    photo.src = url;
    photo.className = "marker-photo";
    photo.alt = record.name;
    const open = document.createElement("a");
    open.href = url;
    open.target = "_blank";
    open.rel = "noopener";
    open.setAttribute("aria-label", "打开原图 " + record.name);
    open.append(photo);
    card.append(node("p", "本机图片 · " + type, "marker-brand"), node("h2", record.name), open);
    if (record.note) card.append(node("p", record.note));

    const links = document.createElement("div");
    links.className = "marker-links";
    const save = node("a", "下载原图");
    save.href = url;
    save.download = record.file.name || "marker";
    const remove = node("button", "移除本机图卡", "marker-remove");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (!window.confirm(`从本机图卡库移除「${record.name}」？`)) return;
      remove.disabled = true;
      try {
        await transact(db, "readwrite", (store) => store.delete(record.id));
        card.remove();
        URL.revokeObjectURL(url);
        filterCards();
        message.textContent = "已移除本机图卡。";
      } catch {
        remove.disabled = false;
        message.textContent = "移除失败，请重试。";
      }
    });
    links.append(save, remove);
    card.append(links);
    list.append(card);
  }

  async function isPhoto(file) {
    const data = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const ascii = (a, b) => String.fromCharCode(...data.slice(a, b));
    const validSignature = (file.type === "image/png" && data[0] === 137 && ascii(1, 4) === "PNG") ||
      (file.type === "image/jpeg" && data[0] === 255 && data[1] === 216 && data[2] === 255) ||
      (file.type === "image/webp" && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP");
    if (!validSignature) return false;
    const test = new Image();
    test.src = URL.createObjectURL(file);
    try {
      await test.decode();
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(test.src);
    }
  }

  async function enableSavedCards() {
    let db;
    try {
      db = await openLibrary();
      const records = await transact(db, "readonly", (store) => store.getAll());
      for (const record of records) displayPhoto(db, record);
      filterCards();
    } catch {
      message.textContent = "此浏览器无法打开本机图库。内置图卡仍可查看和下载。";
      return;
    }
    addPanel.hidden = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const name = data.get("name").trim();
      const file = data.get("photo");
      const button = form.querySelector("button");
      if (!name) {
        message.textContent = "请填写名称或货号。";
        form.elements.name.focus();
        return;
      }
      if (button.disabled) return;
      button.disabled = true;
      try {
        if (!file.size || !(await isPhoto(file))) {
          message.textContent = "请选择可打开的 PNG、JPEG 或 WebP 图片。";
          return;
        }
        const record = { name, file, kind: data.get("kind"), note: data.get("note").trim() };
        record.id = await transact(db, "readwrite", (store) => store.add(record));
        displayPhoto(db, record);
        search.value = "";
        kind.value = "";
        filterCards();
        form.reset();
        message.textContent = `「${name}」已保存到本机图库。`;
      } catch {
        message.textContent = "图片未保存，请检查浏览器存储空间与站点权限后重试。";
      } finally {
        button.disabled = false;
      }
    });
  }

  element("marker-filter").hidden = false;
  search.addEventListener("input", filterCards);
  kind.addEventListener("change", filterCards);
  filterCards();
  openAnchor();
  enableSavedCards();
})();
