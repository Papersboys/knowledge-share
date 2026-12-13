"use strict";

{
  const { doc, byId, node, button, icon, state, agents, kinds, notify, save, render,
    showLibrary, showDetails, isSample } = globalThis.workspace;
  const help = {
    codex: "Codex CLI · /export session.md",
    claude: "Claude Code · /export session.txt",
    muse: "Meta Muse Code · /export trajectory --redacted 或 /export transcript"
  };
  const paths = { codex: ".codex/config.toml", claude: ".mcp.json", muse: "~/.config/muse/settings.json" };
  let library = { items: [], pending: [], sessions: [], connections: [] };
  let mode = "file";
  let sourceFile;
  let folderFiles = [];
  let draft;
  let sequence = 0;

  async function api(action, input = {}) {
    let response;
    try {
      response = await globalThis.fetch("/api/" + action, { method: "POST",
        headers: { "Content-Type": "application/json", "X-Knowledge-Share": "local" },
        body: JSON.stringify(input) });
    } catch {
      throw new Error("本地服务不可用，请检查 npm run ui");
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "请求失败");
    return result;
  }

  async function refresh() {
    const current = ++sequence;
    const result = await api("library");
    if (current !== sequence) return;
    library = result;
    state.items = [...library.items, ...state.items.filter(item => !item.session)];
    byId("mode").textContent = "本机 · " + library.project;
    byId("pendingCount").textContent = library.pending.length;
    byId("pendingCount").hidden = !library.pending.length;
    byId("openInbox").textContent = "待审投稿（" + library.pending.length + "）";
    render();
  }

  async function commit(data) {
    const result = await api("approve", data);
    try {
      await refresh();
      showLibrary();
    } catch {
      byId("mode").textContent = "请刷新";
    }
    return result;
  }
  globalThis.sharing = { refresh, snapshot: () => library, publish: data => commit({ name: "手动发布 · " + data.title, items: [data] }) };

  function fillOptions(el, options, value) {
    el.replaceChildren();
    for (const [key, text] of Object.entries(options)) {
      const option = node("option", "", text);
      option.value = key;
      el.append(option);
    }
    if (value) el.value = value;
  }

  for (const id of ["from", "preferred"]) fillOptions(byId(id), agents);
  byId("from").onchange = () => { byId("command").textContent = help[byId("from").value]; };
  byId("from").onchange();

  function error(text = "") {
    byId("importError").textContent = text;
    if (text) byId("importError").scrollIntoView?.({ block: "nearest" });
  }

  async function inbox() {
    const panel = byId("inbox");
    panel.replaceChildren("正在获取待审投稿…");
    try {
      await refresh();
      panel.replaceChildren();
      if (!library.pending.length) panel.append(node("p", "hint", "目前没有待审投稿。"));
      for (const item of library.pending) {
        const review = button("审核 " + item.title, () => {
          const { id, title, agent, claim, type, source, appliesTo } = item;
          showDraft({ name: "MCP · " + title, pendingId: id,
            candidates: [{ title, agent, claim, type, source, appliesTo }] });
        }, "审核");
        const reject = button("拒绝 " + item.title, async () => {
          if (!globalThis.confirm("拒绝这条投稿并移除其内容？")) return;
          try {
            await api("reject", { id: item.id });
            await inbox();
          } catch (cause) { error(cause.message); }
        }, "拒绝");
        panel.append(node("div", "chosen", icon(item.agent),
          node("span", "", agents[item.agent] + " · " + item.title), review, reject));
      }
    } catch (cause) {
      panel.replaceChildren();
      error(cause.message);
    }
  }

  function selectMode(value) {
    mode = value;
    error();
    for (const el of doc.querySelectorAll("[data-mode]")) {
      const name = el.dataset.mode;
      el.setAttribute("aria-pressed", String(name === mode));
      byId(name + "Mode").hidden = name !== mode;
    }
    byId("sourceFields").hidden = byId("extractArea").hidden = mode === "mcp";
    byId("reviewStage").hidden = true;
    byId("inputStage").hidden = false;
    if (mode === "mcp") inbox();
    if (mode !== "mcp") {
      const file = mode === "file" ? sourceFile : selectedSession();
      byId("sessionName").value = mode === "paste" ? "粘贴记录" : file?.name || "";
    }
  }
  function openImport(value) {
    selectMode(value);
    byId("importer").showModal();
  }
  byId("import").onclick = () => openImport("file");
  for (const el of doc.querySelectorAll("[data-mode]")) el.onclick = () => selectMode(el.dataset.mode);
  byId("openInbox").onclick = () => {
    byId("history").close();
    openImport("mcp");
  };
  byId("demoPaste").onclick = () => {
    byId("sessionName").value = "导出任务排查";
    byId("paste").value = [
      "项目背景：exporter v2.1 需要批量导出记录。",
      "失败尝试：只增加重试次数，仍会超时。",
      "解决方案：把批次从 1000 改成 100 后，测试在 30 秒内完成。",
      "架构决策：采用可配置的批次大小，便于回滚。",
      "当前进度：本地测试已完成。",
      "下一步：在沙箱复测大文件导出。",
      "证据：fixture://demo/export-test/17"
    ].join("\n");
  };

  const supported = file => file && /\.(md|markdown|txt|json|jsonl|ndjson)$/i.test(file.name);
  function choose(file) {
    sourceFile = supported(file) ? file : null;
    byId("fileLabel").textContent = sourceFile?.name || "点击选择或拖入导出文件";
    byId("sessionName").value = sourceFile?.name || "";
    error(file && !sourceFile ? "请选择支持的文件格式。" : "");
  }
  byId("upload").onchange = event => choose(event.target.files[0]);
  byId("drop").ondragover = event => event.preventDefault();
  byId("drop").ondrop = event => {
    event.preventDefault();
    choose(event.dataTransfer.files[0]);
  };
  function selectedSession() {
    return folderFiles.find((_, index) => String(index) === byId("sessionFile").value);
  }
  byId("folder").setAttribute("webkitdirectory", "");
  byId("folder").onchange = event => {
    folderFiles = Array.from(event.target.files).filter(supported).sort((a, b) => b.lastModified - a.lastModified);
    const select = byId("sessionFile");
    select.replaceChildren();
    const placeholder = node("option", "", "选择会话文件（" + folderFiles.length + "）");
    placeholder.value = "";
    select.append(placeholder);
    folderFiles.forEach((file, index) => {
      const option = node("option", "", file.webkitRelativePath || file.name);
      option.value = String(index);
      select.append(option);
    });
    byId("sessionName").value = "";
    error(folderFiles.length ? "" : "目录中没有支持的文件。");
  };
  byId("sessionFile").onchange = () => { byId("sessionName").value = selectedSession()?.name || ""; };

  function clearSource() {
    choose(null);
    for (const id of ["paste", "folder", "upload", "sessionName"]) byId(id).value = "";
    folderFiles = [];
    byId("sessionFile").replaceChildren(node("option", "", "请先选择目录"));
    byId("candidates").replaceChildren();
    draft = null;
  }
  byId("importer").onclose = clearSource;

  function updateConsent() {
    const n = draft.candidates.filter(row => row.selected).length;
    byId("quantity").textContent = "已选 " + n + " / " + draft.candidates.length;
    byId("toggleCheck").textContent = n === draft.candidates.length ? "取消全选" : "全选";
    byId("approve").disabled = !n || !byId("consent").checked;
  }

  function invalidate() {
    byId("consent").checked = false;
    updateConsent();
  }

  function candidateCard(row, index) {
    const data = row.data;
    const checked = node("input", "");
    checked.type = "checkbox";
    checked.checked = row.selected;
    checked.onchange = () => { row.selected = checked.checked; invalidate(); };
    const card = node("div", "candidate");
    const label = node("label", "inline", checked, agents[data.agent] + " · 摘录 " + (index + 1));
    const type = node("select", "");
    type.setAttribute("aria-label", "知识类型 " + (index + 1));
    fillOptions(type, kinds, data.type);
    type.onchange = () => { data.type = type.value; invalidate(); };
    card.append(node("div", "line", label, type));
    const fields = [["title", "标题", 120], ["claim", "内容", 8000],
      ["appliesTo", "适用范围", 140], ["source", "证据来源", 400]];
    const bottom = node("div", "split");
    for (const [key, title, limit] of fields) {
      const el = node(key === "claim" ? "textarea" : "input", "");
      if (key === "claim") el.rows = 3;
      else el.type = "text";
      el.value = data[key];
      el.maxLength = limit;
      el.oninput = () => { data[key] = el.value; invalidate(); };
      const target = key === "source" || key === "appliesTo" ? bottom : card;
      target.append(node("label", "", title, el));
    }
    card.append(bottom);
    return card;
  }

  function showDraft(result) {
    error();
    draft = { name: result.name, pendingId: result.pendingId,
      candidates: result.candidates.map(data => ({ data, selected: true })) };
    byId("inputStage").hidden = true;
    byId("reviewStage").hidden = false;
    byId("reviewHint").textContent = result.name + (result.redacted ? " · 已遮盖疑似敏感信息。" : " · ")
      + "请核对原文摘录与来源，取消勾选不需要的内容。审核通过不代表事实已验证。";
    byId("candidates").replaceChildren(...draft.candidates.map(candidateCard));
    byId("importer").scrollTop = 0;
    invalidate();
  }
  byId("toggleCheck").onclick = () => {
    const select = !draft.candidates.every(row => row.selected);
    for (const row of draft.candidates) row.selected = select;
    byId("candidates").replaceChildren(...draft.candidates.map(candidateCard));
    invalidate();
  };
  byId("consent").onchange = updateConsent;
  byId("back").onclick = () => {
    draft = null;
    selectMode(mode);
    byId("importer").scrollTop = 0;
  };

  byId("parse").onclick = async () => {
    const file = mode === "folder" ? selectedSession() : sourceFile;
    const pasted = mode === "paste";
    if (!pasted && !file) return error("请先选择一个文件。");
    if (!pasted && file.size > 4000000) return error("文件超过 4 MB，请分段导入。");
    const name = byId("sessionName").value.trim();
    if (!name) return error("请填写会话名称。");
    const agent = byId("from").value;
    const format = pasted ? "auto" : /\.(jsonl|ndjson)$/i.test(file.name) ? "jsonl"
      : /\.json$/i.test(file.name) ? "json" : "text";
    const originalMode = mode;
    byId("parse").disabled = true;
    try {
      const text = pasted ? byId("paste").value : await file.text();
      if (!text.trim() || text.includes("\u0000")) return error("请输入非空的 UTF-8 文本。");
      if (new globalThis.Blob([text]).size > 4000000) return error("输入超过 4 MB，请分段导入。");
      const result = await api("preview", { agent, format, name, text });
      if (byId("importer").open && originalMode === mode) showDraft(result);
    } catch (cause) { error(cause.message); }
    finally { byId("parse").disabled = false; }
  };

  byId("approve").onclick = async () => {
    const items = draft.candidates.filter(row => row.selected).map(row => row.data);
    if (items.some(item => Object.values(item).some(value => !value.trim()))) {
      return error("所选条目的标题、正文、适用范围和证据不能为空。");
    }
    byId("approve").disabled = true;
    try {
      await commit({ name: draft.name, pendingId: draft.pendingId, items });
      byId("importer").close();
      notify("已共享 " + items.length + " 条知识，可在会话中查看");
    } catch (cause) {
      error(cause.message);
      if (draft) updateConsent();
    }
  };

  function historyList() {
    const query = byId("sessionSearch").value.toLowerCase().trim();
    const list = byId("historyList");
    list.replaceChildren();
    for (const session of library.sessions) {
      const items = library.items.filter(item => item.session === session.id);
      const text = [session.name, ...items.flatMap(i => [agents[i.agent], i.title, i.claim, i.source])];
      if (!text.join(" ").toLowerCase().includes(query)) continue;
      const card = node("details", "session");
      const meta = items.length + " 条 · " + new Date(session.updated).toLocaleString("zh-CN");
      card.append(node("summary", "", session.name, node("small", "", meta)));
      for (const item of items) {
        const open = button(item.title, () => showDetails(item), icon(item.agent), item.title);
        card.append(open);
      }
      const add = button("导出会话 · " + session.name, () => {
        state.selected = [...new Set([...state.selected, ...items.map(item => item.id)])];
        save();
        render();
        byId("history").close();
        byId("pack").click();
      }, "加入导出包");
      add.className = "textButton";
      card.append(add);
      list.append(card);
    }
    if (!list.childElementCount) list.append(node("p", "empty", query ? "未找到会话" : "尚无记录。请先在导入中心审核一条知识。"));
  }
  byId("sessionSearch").oninput = historyList;
  byId("sessions").onclick = async () => {
    byId("sessionsError").textContent = "";
    byId("sessionSearch").value = "";
    byId("history").showModal();
    try { await refresh(); historyList(); }
    catch (cause) { byId("sessionsError").textContent = cause.message; }
  };

  async function showConnections() {
    byId("linksError").textContent = "";
    const list = byId("clientList");
    list.replaceChildren();
    try {
      await refresh();
      for (const link of library.connections) {
        const { client, enabled, seen } = link;
        const label = node("strong", "source", icon(client), agents[client]);
        const action = button((enabled ? "撤销 " : "启用 ") + agents[client], async () => {
          const text = enabled ? "撤销后，原配置将失效。" : "这将允许读取当前项目的共享知识并提交待审内容。";
          if (!globalThis.confirm(agents[client] + " · " + library.project + " · " + text)) return;
          action.disabled = true;
          try {
            await api("access", { client, enable: !enabled });
            await showConnections();
          } catch (cause) {
            byId("linksError").textContent = cause.message;
            action.disabled = false;
          }
        }, enabled ? "撤销授权" : "启用");
        action.className = "outline";
        const status = !enabled ? "未授权" : seen
          ? "上次调用 " + new Date(seen).toLocaleString("zh-CN") : "已授权 · 尚无调用";
        const card = node("div", "candidate", node("div", "line", label, action),
          node("p", "hint", status + " · " + paths[client]));
        if (enabled) {
          const config = node("textarea", "config");
          config.readOnly = true;
          config.rows = 5;
          config.value = link.config;
          config.setAttribute("aria-label", agents[client] + " 的 MCP 配置");
          const copy = button("复制配置", async () => {
            try { await globalThis.navigator.clipboard.writeText(config.value); copy.textContent = "已复制"; }
            catch { config.select(); copy.textContent = "已选中，请手动复制"; }
          }, "复制配置");
          copy.className = "textButton";
          card.append(config, copy);
        }
        list.append(card);
      }
    } catch (cause) { byId("linksError").textContent = cause.message; }
  }
  byId("connections").onclick = () => {
    byId("links").showModal();
    showConnections();
  };
  byId("configure").onclick = () => { byId("importer").close(); byId("connections").click(); };
  byId("settings").onclick = () => {
    byId("preferred").value = state.target;
    byId("limit").value = state.budget || 4096;
    byId("samples").checked = !state.hideSamples;
    byId("location").textContent = "当前项目 · " + (library.project || "离线") +
      "。共享条目保存在本机 SQLite，收藏和偏好保存在浏览器。";
    byId("preferences").showModal();
  };
  byId("applyPrefs").onclick = () => {
    if (!byId("limit").reportValidity()) return;
    state.target = byId("preferred").value;
    state.budget = byId("limit").valueAsNumber;
    state.hideSamples = !byId("samples").checked;
    if (state.hideSamples) {
      const ids = new Set(state.items.filter(isSample).map(item => item.id));
      state.selected = state.selected.filter(id => !ids.has(id));
    }
    const stored = save();
    byId("preferences").close();
    render();
    notify(stored ? "设置已保存" : "设置仅本次会话有效");
  };

  refresh().catch(() => { byId("mode").textContent = "浏览器离线"; });
}
