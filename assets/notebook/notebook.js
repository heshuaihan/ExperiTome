(() => {
  "use strict";

  const el = (id) => document.getElementById(id);
  const form = el("note-form");
  const content = el("private-content");
  const session = el("session");
  const filter = el("filter");
  const materialKind = "试剂、仪器与瓶签";
  const maxSize = 12 * 1024 * 1024;
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.has("context")) history.replaceState(null,"",location.pathname);
  const context = (params.get("context") || "").slice(0, 2400);
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const voiceHelp = canRecord ? "" : "可点「选录音」保存已有语音。";
  const previewUrls = { photo: null, voice: null };

  let draftId = crypto.randomUUID();
  let photo = null;
  let voice = null;
  let preparing = false;
  let saving = false;
  let waitingForMic = false;
  let activeRecording = null;
  let microphoneAttempt = 0;
  let refreshing = 0;
  let unlocked = false;
  let leaving = false;

  function output(id, message, isError = false) {
    el(id).textContent = message;
    el(id).classList.toggle("error", isError);
  }

  function selectKind(value) {
    form.elements.kind.value = [materialKind, "试剂"].includes(value) ? materialKind : "随手记";
    el("reagent").hidden = form.elements.kind.value !== materialKind;
  }

  function changeDraft() {
    draftId = crypto.randomUUID();
  }

  function updateControls() {
    const recording = !!activeRecording;
    const busy = saving || preparing;
    el("record").textContent = recording || voice ? "保存语音" : waitingForMic ? "正在打开麦克风…" : "录一条语音";
    el("record").disabled = busy || waitingForMic || (!canRecord && !voice);
    el("record").classList.toggle("recording", recording);
    el("cancel").hidden = !recording && !waitingForMic;
    el("save").disabled = busy || recording || waitingForMic;
    el("save").textContent = saving ? "正在保存…" : "保存记录";
    el("logout").disabled = saving;
    for (const id of ["camera", "photo"]) el(id).disabled = busy;
    el("audio-file").disabled = busy || recording || waitingForMic;
    el("clear-voice").disabled = recording || waitingForMic;
  }

  function updateAttachment(type, file) {
    const image = type === "photo";
    const preview = el(`${type}-preview`);
    if (previewUrls[type]) URL.revokeObjectURL(previewUrls[type]);
    previewUrls[type] = null;
    preview.removeAttribute("src");
    preview.hidden = true;
    if (file) {
      previewUrls[type] = URL.createObjectURL(file);
      if (!image) preview.hidden = false;
      preview.src = previewUrls[type];
    }
    el(`${type}-row`).hidden = !file;
    el(`${type}-name`).textContent = file?.name || "";
    if (image) photo = file;
    else voice = file;
    changeDraft();
    updateControls();
  }

  function resetDraft(nextKind) {
    updateAttachment("photo", null);
    updateAttachment("voice", null);
    form.reset();
    selectKind(nextKind);
    el("reagent").open = false;
    output("voice-status", voiceHelp);
  }

  function stopRecording(action) {
    if (!activeRecording) return;
    activeRecording.action = action;
    if (activeRecording.recorder.state !== "inactive") activeRecording.recorder.stop();
  }

  function hidePrivateContent() {
    content.hidden = true;
    el("logout").hidden = true;
    document.querySelectorAll("audio").forEach((player) => player.pause());
    stopRecording("cancel");
    microphoneAttempt++;
    waitingForMic = false;
    updateControls();
  }

  const mediaURLs = new Set();
  function releaseMedia() {
    for (const url of mediaURLs) URL.revokeObjectURL(url);
    mediaURLs.clear();
  }

  function node(tag, text) {
    const result = document.createElement(tag);
    result.textContent = text;
    return result;
  }

  function showAttachment(card, row, kind) {
    const image = kind === "photo";
    const action = node("button",image ? "查看照片" : "回听语音");
    action.type = "button";
    action.onclick = async () => {
      action.disabled = true;
      try {
        const blob = await Notebook.media(row,kind);
        if (leaving || !card.isConnected) return;
        const url = URL.createObjectURL(blob);
        mediaURLs.add(url);
        const view = document.createElement(image ? "img" : "audio");
        if (image) view.alt = "已保存的照片";
        else { view.controls = true; view.setAttribute("aria-label","语音回放"); }
        view.src = url;
        const download = node("a",image ? "保存照片" : "保存录音");
        download.href = url;
        download.download = row[kind+"_name"];
        const wrap = node("div","");
        wrap.append(view,download);
        action.replaceWith(wrap);
      } catch { action.disabled=false; output("history-status","无法打开附件，请检查本机数据。",true); }
    };
    card.append(action);
  }

  function historyCard(row) {
    const card = node("article", "");
    card.className = "card";
    const header = node("header", "");
    const time = new Date(row.created);
    header.append(node("strong", row.kind));
    if (!Number.isNaN(time.valueOf())) header.append(node("small", time.toLocaleString("zh-CN")));
    card.append(header);
    const product = [row.product, row.catalog && `货号 ${row.catalog}`, row.lot && `批号 ${row.lot}`].filter(Boolean).join(" · ");
    for (const detail of [row.context, row.note, product]) {
      if (detail) card.append(node("p", detail));
    }
    if (row.photo_name) showAttachment(card,row,"photo");
    if (row.voice_name) showAttachment(card,row,"voice");
    const toggle = node("button", row.done ? "移回待整理" : "归档");
    toggle.type = "button";
    toggle.addEventListener("click", async () => {
      toggle.disabled = true;
      try {
        await Notebook.archive(row,!row.done);
        await refreshHistory();
        if (!el("history-status").textContent) output("history-status", row.done ? "已移回待整理。" : "已归档。");
      } catch (error) {
        if (!leaving) output("history-status", error.message, true);
        toggle.disabled = false;
      }
    });
    card.append(toggle);
    Inbox.decorate(card,row).catch(()=>{});
    return card;
  }

  async function refreshHistory({ clear = false } = {}) {
    const seq = ++refreshing;
    const state = filter.value;
    const list = el("list");
    if (clear) list.replaceChildren();
    output("history-status", "正在读取记录…");
    el("refresh").disabled = true;
    try {
      const rows = await Notebook.list(state);
      if (seq !== refreshing || leaving) return;
      releaseMedia();
      if (rows.length) list.replaceChildren(...rows.map(historyCard));
      else {
        const empty = node("p", { open: "没有待整理的记录。", voice: "还没有语音记录。", done: "还没有已归档的记录。" }[state]);
        empty.className = "empty";
        list.replaceChildren(empty);
      }
      output("history-status", "");
    } catch (error) {
      if (seq === refreshing && !leaving) output("history-status", error.message, true);
    } finally {
      if (seq === refreshing) el("refresh").disabled = false;
    }
  }

  async function reducePhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      const graphics = canvas.getContext("2d", { alpha: false });
      const base = file.name.replace(/\.[^.]+$/, "");
      for (const length of [4096, 3072, 2048]) {
        const scale = Math.min(1, length / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        graphics.fillStyle = "white";
        graphics.fillRect(0, 0, canvas.width, canvas.height);
        graphics.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", .9));
        if (blob?.size && blob.size <= maxSize) return new File([blob], `${base.slice(0, 240)}-缩小.jpg`, { type: "image/jpeg" });
      }
      throw new Error();
    } catch {
      throw new Error("无法缩小这张超过 12 MiB 的照片，请选择较小的文件。");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function pickAttachment(input, type) {
    let file = input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size === 0 || (type === "voice" && file.size > maxSize)) {
      output("status", "请选择非空附件，每个附件最多 12 MiB。", true);
      return;
    }
    output("status", "");
    if (type === "photo" && file.size > maxSize) {
      preparing = true;
      updateControls();
      output("status", "原照片超过 12 MiB，正在缩小…");
      try {
        file = await reducePhoto(file);
        output("status", "将保存缩小后的照片。");
      } catch (error) {
        output("status", error.message, true);
        return;
      } finally {
        preparing = false;
        updateControls();
      }
    }
    if (!leaving) updateAttachment(type, file);
  }

  async function save() {
    if (saving || waitingForMic || activeRecording || preparing || leaving) return;
    const kind = form.elements.kind.value;
    const row = { id: draftId, kind, context, note: el("note").value.trim() };
    for (const field of ["product", "catalog", "lot"]) {
      row[field] = kind === materialKind ? el(field).value.trim() : "";
    }
    if (!(row.note || row.product || row.catalog || row.lot || photo || voice)) {
      output("status", "请写一句话、填写产品信息，或添加附件。", true);
      return;
    }
    saving = true;
    form.inert = true;
    updateControls();
    output("status", "正在保存记录…");
    const hasVoice = !!voice;
    try {
      await Notebook.save(row,photo,voice,Inbox.connected());
      resetDraft(kind);
      output("status", hasVoice ? "已加密保存语音。" : "已加密保存到此浏览器。");
      filter.value = "open";
      refreshHistory({ clear: true });
      void Inbox.flush();
    } catch (error) {
      if (!leaving) output("status", error.message, true);
    } finally {
      saving = false;
      form.inert = false;
      updateControls();
    }
  }

  async function startRecording() {
    const attempt = ++microphoneAttempt;
    waitingForMic = true;
    updateControls();
    output("status", "");
    output("voice-status", "请允许浏览器使用麦克风。");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (microphoneAttempt !== attempt || leaving) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
        .find((type) => MediaRecorder.isTypeSupported?.(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const recording = { recorder, action: "keep" };
      const started = new Date();
      const chunks = [];
      let bytes = 0;
      let failed = false;
      activeRecording = recording;
      recorder.ondataavailable = ({ data }) => {
        if (data.size) {
          chunks.push(data);
          bytes += data.size;
        }
        if (bytes >= maxSize - 256 * 1024 && recorder.state !== "inactive") stopRecording("keep");
      };
      recorder.onerror = () => {
        failed = true;
        stopRecording("keep");
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        activeRecording = null;
        output("voice-status", voiceHelp);
        if (recording.action !== "cancel" && !leaving) {
          if (failed || !bytes || bytes > maxSize) {
            output("voice-status", "录音未成功或超过 12 MiB，请重新录制。", true);
          } else {
            const type = recorder.mimeType || chunks[0].type;
            const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
            const name = `语音-${started.toISOString().replace(/[:.]/g, "-")}.${extension}`;
            updateAttachment("voice", new File(chunks, name, { type }));
            if (recording.action === "send") save();
            else output("voice-status", "录音已停止，可点「保存语音」。");
          }
        }
        updateControls();
      };
      recorder.start(500);
      output("voice-status", "正在录音，完成后点「保存语音」。");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (microphoneAttempt !== attempt) return;
      activeRecording = null;
      const message = error.name === "NotAllowedError"
        ? "请在浏览器中允许使用麦克风，或点「选录音」。"
        : "麦克风暂时不可用，可点「选录音」。";
      output("voice-status", message, true);
    } finally {
      if (microphoneAttempt === attempt) {
        waitingForMic = false;
        updateControls();
      }
    }
  }

  selectKind(params.get("kind"));
  el("context").textContent = context;
  el("source").hidden = !context;
  el("photo-preview").addEventListener("load", () => { el("photo-preview").hidden = !photo; });
  el("photo-preview").addEventListener("error", () => { el("photo-preview").hidden = true; });
  el("voice-preview").addEventListener("error", () => { el("voice-preview").hidden = true; });
  form.addEventListener("input", (event) => {
    if (event.target.type !== "file") changeDraft();
    el("reagent").hidden = form.elements.kind.value !== materialKind;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    save();
  });
  for (const id of ["camera", "photo", "audio-file"]) {
    const input = el(id);
    input.addEventListener("change", () => pickAttachment(input, id === "audio-file" ? "voice" : "photo"));
  }
  el("clear-photo").addEventListener("click", () => { updateAttachment("photo", null); output("status", ""); });
  el("clear-voice").addEventListener("click", () => { updateAttachment("voice", null); output("voice-status", voiceHelp); });
  el("record").addEventListener("click", () => {
    if (activeRecording) stopRecording("send");
    else if (voice) save();
    else startRecording();
  });
  el("cancel").addEventListener("click", () => {
    if (activeRecording) stopRecording("cancel");
    else {
      microphoneAttempt++;
      waitingForMic = false;
      output("voice-status", voiceHelp);
      updateControls();
    }
  });
  filter.addEventListener("change", () => refreshHistory({ clear: true }));
  el("refresh").addEventListener("click", () => refreshHistory());
  document.querySelector('a[href="#history"]').addEventListener("click", (event) => {
    event.preventDefault();
    el("history").scrollIntoView();
    filter.focus({ preventScroll: true });
  });

  let initialized = false;
  let exporting = false;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("et-notebook-lock-v1") : null;
  const errorText = e => e.name === "QuotaExceededError"
    ? "浏览器存储空间不足。请先备份，释放空间后再试。"
    : e.name === "OperationError" ? "无法验证加密记录，未更改原数据。" : e.message;
  function enter() {
    if (leaving) return;
    initialized = unlocked = true;
    el("access").reset();
    session.hidden = true;
    content.hidden = el("logout").hidden = el("export").hidden = false;
    el("backups").hidden = false;
    updateControls();
    void Inbox.start(()=>refreshHistory({clear:true}));
    if (navigator.storage?.persist) navigator.storage.persist().catch(()=>{});
  }
  function clearPrivate() {
    leaving = true;
    Inbox.stop();
    Notebook.lock();
    hidePrivateContent();
    releaseMedia();
    resetDraft("随手记");
    el("list").replaceChildren();
    el("backups").hidden = true;
    el("restore-form").reset();
    el("access").reset();
    el("backup-file").value = "";
  }
  function lock(broadcast) {
    if (leaving) return;
    if (broadcast) channel?.postMessage("lock");
    clearPrivate();
    location.reload();
  }
  if (channel) channel.onmessage = event => {
    if (event.data === "lock" && unlocked) lock(false);
  };
  el("logout").onclick = () => {
    if ((photo || voice || activeRecording || ["note","product","catalog","lot"].some(k=>el(k).value))
      && !confirm("有尚未保存的内容。放弃草稿并锁定吗？")) return;
    lock(true);
  };
  el("access").onsubmit = async event => {
    event.preventDefault();
    const pw = el("password").value;
    if (!initialized && pw !== el("confirm-password").value) {
      output("unlock-status","两次输入的密码不一致。",true);return;
    }
    el("unlock").disabled = true;
    output("unlock-status","正在打开…");
    try { await Notebook.unlock(pw); enter(); }
    catch(e) { output("unlock-status",errorText(e),true); el("password").select(); }
    finally { el("unlock").disabled = false; }
  };
  el("export").onclick = async () => {
    if (exporting || saving) return;
    exporting = true;
    el("export").disabled = true;
    output("backup-status","正在整理加密备份…");
    try {
      const file = await Notebook.backup();
      if (leaving) return;
      const link = document.createElement("a");
      link.download = "ExperiTome-notes-" + new Date().toISOString().slice(0,10) + ".json";
      link.href = URL.createObjectURL(file);
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      output("backup-status","备份已生成。请在下载或「文件」中确认保存成功。");
    } catch(e) {output("backup-status",errorText(e),true);}
    finally {exporting = false;el("export").disabled = false;}
  };
  el("backup-file").onchange = () => {
    el("restore-form").hidden = !el("backup-file").files.length;
    output("backup-status",el("backup-file").files[0]?.name || "");
    el("backup-password").focus();
  };
  el("restore-form").onsubmit = async event => {
    event.preventDefault();
    const file = el("backup-file").files[0];
    if (!file || exporting || saving) return;
    el("restore").disabled = el("unlock").disabled = true;
    output("backup-status","正在核对备份…");
    try {
      const result=await Notebook.restore(file,el("backup-password").value);
      el("backup-file").value = "";
      el("restore-form").hidden = true;
      enter();
      output("backup-status","已恢复 " + result.added + " 条，跳过重复记录 " + result.skipped + " 条。");
    } catch(e) {output("backup-status",errorText(e),true);}
    finally {
      el("backup-password").value = "";
      el("restore").disabled = el("unlock").disabled = false;
    }
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stopRecording("keep");});
  window.addEventListener("pagehide",clearPrivate);
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
  output("voice-status",voiceHelp);
  Notebook.init().then(exists=>{
    initialized = exists;
    el("intro").textContent = exists ? "解锁此浏览器中的文字、照片和录音。" :
      "拍瓶签、记货号，或录一段语音。第一次使用，先为这个浏览器设置密码。";
    el("password-label").textContent = exists ? "随手记密码" : "设置密码（至少 12 个字符）";
    el("password").autocomplete = exists ? "current-password" : "new-password";
    el("confirm-password").required = !exists;
    el("confirmation").hidden = exists;
    el("unlock").textContent = exists ? "解锁随手记" : "创建随手记";
    el("backups").hidden = exists;
    el("access").hidden = false;
  }).catch(()=>{ el("intro").textContent = "无法打开本机存储。请在 Safari 或 Chrome 普通窗口打开此页，并允许网站存储数据。"; });
})();
