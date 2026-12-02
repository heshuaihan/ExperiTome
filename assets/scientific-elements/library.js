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
    return item.originalName + " — " + item.author + " (" + item.authorUrl + "), via Bioicons. "
      + item.url + " · " + item.license + " (" + item.licenseUrl + ").";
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
    byId("el-source").href = item.url;
    byId("el-usage").textContent = item.license.startsWith("CC0")
      ? "原作者以 CC0 公开。可复制下方署名，在图注中记录来源。"
      : "本库提供原始 SVG。发表时请标注作者、来源和许可，并说明你对素材作过的修改。";
    const download = byId("el-download");
    download.href = preview.src;
    download.download = item.id + ".svg";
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
    byId("el-reset").hidden = !words.length && !category.value && !license.value;
  }
  function resetPage() { page = 0; render(); }
  query.addEventListener("input", resetPage);
  category.addEventListener("change", resetPage);
  license.addEventListener("change", resetPage);
  byId("el-reset").addEventListener("click", () => {
    query.value = category.value = license.value = "";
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
