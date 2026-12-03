(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const catalog = window.ExperiElementCatalog;
  const count = byId("el-count");
  if (!catalog?.items?.length) {
    count.textContent = "无法读取素材目录，请重新打开本页。";
    return;
  }
  const root = new URL("./", document.currentScript.src);
  const query = byId("el-query");
  const category = byId("el-category");
  const license = byId("el-license");
  const source = byId("el-source-filter");
  const grid = byId("el-grid");
  const dialog = byId("el-dialog");
  const pageSize = 24;
  const normalized = value => value.toLowerCase().normalize("NFKC").replace(/[_‐–—-]+/gu, " ");
  const readable = item => item.originalName.replace(/[_-]+/g, " ");
  const searchText = new Map(catalog.items.map(item => [item.id, normalized([
    item.name, item.originalName, item.category, item.upstreamCategory, item.author, ...item.tags
  ].join(" "))]));
  let page = 0;
  let selected;
  const fillOptions = (control, values) => {
    for (const value of values) control.add(new Option(value, value));
  };
  fillOptions(category, new Set(catalog.items.map(item => item.category)));
  fillOptions(license, [...new Set(catalog.items.map(item => item.license))].sort());
  function newText(tag, text, className = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function credit(item) {
    return item.originalName + " — " + item.author + " (" + item.authorUrl + "), via " + (item.collection || "Bioicons") + ". "
      + item.url + " · " + item.license + " (" + item.licenseUrl + ")."
      + (item.modification ? " " + item.modification : "")
      + (item.noticeKey ? "\n" + catalog.licenseTexts[item.noticeKey] : "");
  }
  function showDetails(item) {
    selected = item;
    byId("el-type").textContent = item.category;
    byId("el-title").textContent = item.name;
    byId("el-original").textContent = item.originalName;
    const preview = byId("el-preview");
    preview.src = new URL(item.svg, root).href;
    preview.alt = item.name + "（" + readable(item) + "）";
    const author = byId("el-author");
    author.href = item.authorUrl;
    author.textContent = item.author;
    const terms = byId("el-terms");
    terms.href = item.licenseUrl;
    terms.textContent = item.license;
    const original = item.collection === "ExperiVisualization";
    byId("el-source").href = original ? preview.src : item.url;
    byId("el-source").textContent = (item.collection || "Bioicons") + " 原始 SVG ↗";
    byId("el-usage").textContent = original ? "项目原创分层 SVG，按 MIT 许可使用。再分发时请保留版权与许可声明。"
      : item.license.startsWith("CC0")
      ? "原作者以 CC0 公开。可复制下方署名，在图注中记录来源。"
      : item.noticeKey ? "使用和再分发时，请保留作者、版权声明和对应许可文本。复制署名可取得完整文本。"
      : "请保留作者、来源和许可，并说明你对素材作过的修改。" +
        (item.license.startsWith("CC BY-SA") ? " 分享改编素材时还须遵守相同方式共享要求。" : "");
    if (item.modification) byId("el-usage").textContent += " " + item.modification;
    const download = byId("el-download");
    download.href = preview.src;
    download.download = item.id + ".svg";
    const licenseDownload = byId("el-license-download");
    licenseDownload.hidden = !item.noticeKey;
    if (item.noticeKey) {
      licenseDownload.href = new URL("upstream-licenses/" + item.noticeKey + ".txt", root).href;
      licenseDownload.download = item.author + "-" + item.noticeKey + "-LICENSE.txt";
    }
    byId("el-compose").href = "compose.html?add=" + encodeURIComponent(item.id);
    const text = byId("el-credit");
    text.value = credit(item);
    text.hidden = true;
    byId("el-feedback").textContent = "";
    dialog.showModal();
  }
  function card(item) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "el-card";
    button.setAttribute("aria-label", "查看" + item.name + " · " + readable(item));
    const thumb = newText("span", "", "el-thumb");
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    img.src = new URL(item.svg, root).href;
    thumb.append(img);
    const body = newText("span", "", "el-card-copy");
    body.append(newText("strong", item.name), newText("span", readable(item), "el-en"),
      newText("span", item.license, "el-card-meta"));
    button.append(thumb, body);
    button.addEventListener("click", () => showDetails(item));
    return button;
  }
  function render() {
    const words = normalized(query.value.trim()).split(/\s+/u).filter(Boolean);
    const matches = catalog.items.filter(item =>
      (!category.value || category.value === item.category)
      && (!source.value || source.value === (item.collection || "Bioicons"))
      && (!license.value || license.value === item.license)
      && words.every(word => searchText.get(item.id).includes(word)));
    const pages = Math.ceil(matches.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const first = page * pageSize;
    const visible = matches.slice(first, first + pageSize);
    grid.replaceChildren(...visible.map(card));
    byId("el-empty").hidden = !!matches.length;
    count.textContent = matches.length
      ? "共 " + matches.length + " 个素材，显示第 " + (first + 1) + "–" + (first + visible.length) + " 个"
      : "共 0 个素材";
    byId("el-pages").hidden = pages <= 1;
    byId("el-back").disabled = page === 0;
    byId("el-next").disabled = page + 1 >= pages;
    byId("el-page").textContent = (page + 1) + " / " + pages;
    byId("el-reset").hidden = !words.length && !category.value && !license.value && !source.value;
  }
  function resetPage() { page = 0; render(); }
  query.addEventListener("input", resetPage);
  category.addEventListener("change", resetPage);
  license.addEventListener("change", resetPage);
  source.addEventListener("change", resetPage);
  byId("el-reset").addEventListener("click", () => {
    query.value = category.value = license.value = source.value = "";
    resetPage();
    query.focus();
  });
  for (const [id, change] of [["el-back", -1], ["el-next", 1]]) {
    byId(id).addEventListener("click", () => {
      page += change;
      render();
      grid.querySelector("button")?.focus();
    });
  }
  byId("el-close").addEventListener("click", () => dialog.close());
  byId("el-download").addEventListener("click", async event => {
    const link = event.currentTarget;
    if (new URL(link.href).origin === location.origin) return;
    event.preventDefault();
    const href = link.href, filename = link.download;
    try {
      const response = await fetch(href);
      if (!response.ok) throw Error();
      const objectUrl = URL.createObjectURL(await response.blob());
      const save = document.createElement("a");
      save.href = objectUrl;
      save.download = filename;
      save.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch {
      byId("el-feedback").textContent = "下载失败，请重试或打开原始 SVG。";
    }
  });
  dialog.addEventListener("click", event => { if (event.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dialog.close();
  }});
  byId("el-copy").addEventListener("click", async () => {
    const item = selected;
    try {
      await navigator.clipboard.writeText(credit(item));
      if (selected === item) byId("el-feedback").textContent = "已复制署名，可粘贴到图注。";
    } catch {
      if (selected !== item) return;
      const text = byId("el-credit");
      text.hidden = false;
      text.focus();
      text.select();
      byId("el-feedback").textContent = "请复制已选中的署名文本。";
    }
  });
  const initial = new URLSearchParams(location.search).get("search");
  if (initial) query.value = initial;
  render();
})();
