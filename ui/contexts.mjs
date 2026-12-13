import { combine, hitOffset, redact, search, sources, visibleTranscript } from "./context-data.mjs";

const { doc, byId, node, button, icon, state, agents, kinds, isSample, notify, showDetails } = globalThis.workspace;
const browser = globalThis;
const panel = byId("explorer");
const reader = byId("contextReader");
const query = byId("contextQuery");
const source = byId("contextSource");
const add = byId("historyInput");
const fmt = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const pageSize = 40;
let privateFiles = [];
let records = [];
let activeAgent = "";
let selected = "";
let batch = [];
let reading = false;
let timer;
let database;
let more = pageSize;
let appError = "";
let localError = "";

function openDB() {
  if (!database) database = new Promise((resolve, reject) => {
    const req = browser.indexedDB.open("knowledge-share-private", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "id" });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  return database;
}

async function files(action, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", action === "getAll" ? "readonly" : "readwrite");
    const store = tx.objectStore("files");
    const request = action === "getAll" ? store.getAll() : store[action](value);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

function showErrors() {
  byId("contextError").textContent = [appError, localError].filter(Boolean).join(" ");
}

async function refresh() {
  const sync = byId("syncContexts");
  sync.disabled = true;
  try {
    await browser.sharing.refresh();
    appError = "";
  } catch {
    appError = "共享库刷新失败，当前显示本机记录与上次加载的结果。";
  }
  try {
    privateFiles = await files("getAll");
    localError = "";
  } catch {
    localError = "浏览器存储不可用，未加载本地会话。";
  }
  sync.disabled = false;
  showErrors();
  rebuild();
}

function rebuild() {
  if (panel.hidden) return;
  const { pending, sessions, project } = browser.sharing.snapshot();
  records = combine({ items: state.items, pending, sessions, project, local: privateFiles,
    agents, kinds, isSample });
  byId("coverage").textContent = "本浏览器 " +
    records.filter(r => r.origin === "browser" || r.origin === "private").length +
    " 条  ·  " + (project || "当前项目") + " 共享 " + sessionsCount("shared") +
    " 条  ·  待审 " + pending.length + " 条";
  draw();
}

function sessionsCount(origin) {
  return records.filter(r => r.origin === origin).length;
}

function highlighted(el, text, terms) {
  if (!terms.length) { el.append(text); return; }
  const lower = text.toLowerCase();
  let cursor = 0;
  for (let n = 0; n < 120; n++) {
    const pos = hitOffset(lower, terms, cursor);
    if (pos < 0 || pos >= text.length) break;
    const term = terms.find(t => lower.startsWith(t, pos));
    el.append(text.slice(cursor, pos), node("mark", "", text.slice(pos, pos + term.length)));
    cursor = pos + term.length;
  }
  el.append(text.slice(cursor));
}

function openRecord(row, terms) {
  const meta = node("div", "ctx-meta", icon(row.agent), agents[row.agent],
    node("span", "ctx-tag " + row.origin, sources[row.origin]));
  const mobileBack = button("返回结果", () => {
    byId("contextPanels").classList.remove("reading");
    byId("contextResults").querySelector('[aria-pressed="true"]')?.focus();
  }, "← 返回结果");
  mobileBack.className = "ctx-return";
  const title = node("h2", "");
  highlighted(title, row.title, terms);
  const dl = node("dl", "");
  for (const [label, value] of [
    [row.origin === "private" ? "文件时间" : "记录时间", fmt.format(row.updated)],
    ["会话", row.sessionName], ["适用范围", row.appliesTo], ["证据来源", row.source],
    ["记录标识", row.origin === "private" ? "" : row.id], ["作者", row.author]
  ]) {
    if (!value) continue;
    const dd = node("dd", "");
    highlighted(dd, value, terms);
    dl.append(node("dt", "", label), dd);
  }
  const content = node("div", "ctx-body");
  const controls = node("div", "line ctx-pages");
  let pos = Math.max(0, hitOffset(row.body, terms) - 240);
  const length = 2400;
  function view() {
    const end = Math.min(pos + length, row.claim.length);
    content.replaceChildren();
    highlighted(content, row.claim.slice(pos, end), terms);
    controls.replaceChildren();
    if (terms.length && hitOffset(row.body, terms) === -1) controls.append("命中标题或元数据");
    if (pos > 0 || end < row.claim.length) {
      const prev = button("上一段", () => { pos = Math.max(0, pos - length); view(); }, "上一段");
      const next = button("下一段", () => { pos = end; view(); }, "下一段");
      prev.disabled = pos === 0;
      next.disabled = end === row.claim.length;
      controls.append(prev, (pos + 1) + "–" + end + " / " + row.claim.length, next);
    }
    const after = hitOffset(row.body, terms, end);
    if (after >= 0) controls.append(button("下一处匹配", () => {
      pos = Math.max(0, after - 240);
      view();
    }, "下一处匹配"));
    content.scrollTop = 0;
  }
  view();
  const actions = node("div", "ctx-actions");
  const copy = button("复制当前段落", async () => {
    try {
      await browser.navigator.clipboard.writeText(content.textContent);
      notify("已复制当前段落");
    } catch { notify("请选中文本后手动复制"); }
  }, "复制当前段落");
  copy.className = "outline";
  actions.append(copy);
  if (row.origin === "private") {
    const remove = button("移除本地索引", async () => {
      if (!browser.confirm("仅移除此浏览器中的会话索引，保留原始文件？")) return;
      try {
        await files("delete", row.id);
        privateFiles = privateFiles.filter(file => file.id !== row.id);
        byId("contextPanels").classList.remove("reading");
        rebuild();
        notify("已移除本地索引");
      } catch { notify("移除失败，请重试"); }
    }, "移除本地索引");
    actions.append(remove);
  } else if (row.origin === "pending") {
    actions.append(button("前往待审投稿", () => byId("openInbox").click(), "前往待审投稿"));
  } else {
    actions.append(button("查看知识条目", () => showDetails(row), "查看知识条目"));
  }
  reader.replaceChildren(mobileBack, meta, title, dl, controls, content, actions);
  reader.scrollTop = 0;
}

function draw() {
  if (panel.hidden) return;
  const { rows, counts, terms } = search(records, { query: query.value, source: source.value,
    days: Number(byId("contextAge").value), order: byId("contextOrder").value, agent: activeAgent });
  for (const el of byId("contextAgents").children) {
    el.querySelector("small").textContent = counts[el.dataset.agent || "all"];
    el.setAttribute("aria-pressed", String(activeAgent === el.dataset.agent));
  }
  byId("contextCount").textContent = "找到 " + rows.length + " 条记录";
  const list = byId("contextResults");
  const empty = byId("noContexts");
  const panels = byId("contextPanels");
  list.replaceChildren();
  reader.replaceChildren();
  empty.hidden = Boolean(rows.length);
  panels.hidden = !rows.length;
  if (!rows.length) {
    const exists = source.value === "sample" || records.some(r => r.origin !== "sample");
    const tryDemo = button("浏览合成示例", () => reset("sample"), "浏览合成示例");
    tryDemo.className = "outline";
    const action = button("选择会话文件", () => byId("addHistory").click(), "选择会话文件");
    action.className = "primary";
    empty.replaceChildren(icon("search"), node("h2", "", exists ? "没有匹配的上下文" : "把三个 Agent 的会话放在一起查"),
      node("p", "hint", exists ? "试试其他关键词或移除筛选条件。" : "从文件或目录建立本地索引，无需先发布到共享知识库。"),
      node("div", "ctx-actions", ...(exists ? [button("重置筛选", () => reset(), "重置筛选")] : [tryDemo]), action));
    return;
  }
  const visible = rows.slice(0, more);
  const current = visible.find(row => row.id === selected) || visible[0];
  selected = current.id;
  for (const row of visible) {
    const meta = node("span", "ctx-meta", icon(row.agent), agents[row.agent],
      node("span", "ctx-tag " + row.origin, sources[row.origin]), node("time", "", fmt.format(row.updated)));
    const title = node("strong", "");
    highlighted(title, row.title, terms);
    const excerpt = node("span", "excerpt");
    const start = Math.max(0, hitOffset(row.body, terms) - 30);
    highlighted(excerpt, (start ? "…" : "") + row.claim.slice(start, start + 125), terms);
    const item = button(row.title, () => {
      selected = row.id;
      for (const el of list.querySelectorAll(".ctx-result")) el.setAttribute("aria-pressed", String(el === item));
      openRecord(row, terms);
      if (browser.matchMedia("(max-width: 740px)").matches) {
        panels.classList.add("reading");
        reader.focus();
        reader.scrollIntoView({ block: "start" });
      }
    }, meta, title, excerpt);
    item.className = "ctx-result";
    item.setAttribute("aria-pressed", String(current.id === row.id));
    list.append(item);
  }
  if (visible.length < rows.length) {
    const next = button("加载更多", () => { more += pageSize; draw(); }, "加载更多");
    next.className = "ctx-more";
    list.append(next);
  }
  openRecord(current, terms);
}

function filter() {
  more = pageSize;
  selected = "";
  byId("contextPanels").classList.remove("reading");
  byId("contextResults").scrollTop = 0;
  draw();
}

function reset(type = "") {
  query.value = "";
  source.value = type;
  byId("contextAge").value = "0";
  byId("contextOrder").value = "recent";
  activeAgent = "";
  filter();
}

for (const [key, label] of Object.entries({ "": "全部", ...agents })) {
  const option = button(label, () => { activeAgent = key; filter(); },
    ...(key ? [icon(key)] : []), label, node("small", "", "0"));
  option.dataset.agent = key;
  byId("contextAgents").append(option);
}

function route() {
  const active = browser.location.hash === "#contexts";
  panel.hidden = !active;
  byId("libraryView").hidden = active;
  byId("contexts").setAttribute("aria-pressed", String(active));
  doc.title = (active ? "我的上下文" : "知识库") + " · Knowledge Share";
  if (active) {
    byId("saved").setAttribute("aria-pressed", "false");
    byId("all").setAttribute("aria-pressed", "false");
    rebuild();
    refresh();
  } else globalThis.workspace.render();
}
byId("contexts").onclick = () => {
  if (panel.hidden) browser.location.hash = "contexts";
  else query.focus();
};
for (const tab of ["all", "saved"]) byId(tab).addEventListener("click", () => {
  if (!panel.hidden) browser.location.hash = "";
});
browser.addEventListener("hashchange", route);
doc.addEventListener("knowledgechange", rebuild);
byId("contextAge").onchange = byId("contextOrder").onchange = source.onchange = filter;
byId("clearContext").onclick = () => reset();
byId("syncContexts").onclick = refresh;
query.oninput = () => {
  browser.clearTimeout(timer);
  timer = browser.setTimeout(filter, 100);
};
doc.addEventListener("keydown", e => {
  if (!panel.hidden && e.key === "/" && !e.metaKey && !e.ctrlKey && !doc.querySelector("dialog[open]")
      && doc.activeElement !== query) {
    e.preventDefault();
    query.focus();
  }
});

const tips = { codex: "/export session.md", claude: "/export session.txt",
  muse: "/export transcript 或 /export trajectory --redacted" };
const sourceAgent = byId("historyAgent");
sourceAgent.onchange = () => { byId("exportTip").textContent = tips[sourceAgent.value]; };
byId("addHistory").onclick = () => {
  sourceAgent.value = activeAgent || "codex";
  sourceAgent.onchange();
  add.showModal();
};
const directory = byId("localDirectory");
directory.setAttribute("webkitdirectory", "");
function summarize() {
  const selected = batch.filter(row => row.checked);
  const size = selected.reduce((sum, row) => sum + row.file.size, 0);
  byId("chosenInfo").textContent = "已选 " + selected.length + " / " + batch.length +
    " 个文件 · " + (size / 1000000).toFixed(2) + " MB";
  byId("switchFiles").hidden = !batch.length;
  byId("switchFiles").textContent = selected.length === batch.length ? "取消全选" : "全选";
  byId("indexHistory").disabled = !selected.length || size > 64000000;
  byId("localReport").textContent = size > 64000000 ? "当前选择超过 64 MB，请分批添加。" : "";
}

function choose(list) {
  batch = Array.from(list).filter(f => /\.(md|markdown|txt|jsonl?|ndjson)$/i.test(f.name))
    .map(file => ({ file, checked: true }));
  byId("fileQueue").replaceChildren(...batch.map(row => {
    const check = node("input", "");
    check.type = "checkbox";
    check.checked = true;
    check.onchange = () => { row.checked = check.checked; summarize(); };
    return node("label", "inline", check, row.file.webkitRelativePath || row.file.name);
  }));
  summarize();
  if (!batch.length) byId("localReport").textContent = "未找到支持的会话文件。";
}

byId("switchFiles").onclick = () => {
  const value = batch.some(row => !row.checked);
  const checks = byId("fileQueue").querySelectorAll("input");
  batch.forEach((row, i) => { row.checked = checks[i].checked = value; });
  summarize();
};
byId("localFiles").onchange = directory.onchange = event => {
  choose(event.target.files);
  event.target.value = "";
};
add.oncancel = e => { if (reading) e.preventDefault(); };
add.onclose = () => {
  batch = [];
  byId("fileQueue").replaceChildren();
  summarize();
};
byId("indexHistory").onclick = async () => {
  const agent = sourceAgent.value;
  const chosen = batch.filter(row => row.checked);
  const report = byId("localReport");
  reading = true;
  const controls = add.querySelectorAll("input,button,select");
  for (const control of controls) control.disabled = true;
  let added = 0;
  const errors = [];
  try {
    for (const { file } of chosen) {
      report.textContent = "正在处理 " + file.name;
      try {
        if (file.size > 16000000) throw new Error("文件超过 16 MB");
        const bytes = await file.arrayBuffer();
        const text = new browser.TextDecoder("utf-8", { fatal: true }).decode(bytes);
        const claim = visibleTranscript(text, file.name);
        const hash = await browser.crypto.subtle.digest("SHA-256", bytes);
        const id = agent + ":" + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
        const title = redact(file.name);
        await files("put", { id, agent, title, claim, source: redact(file.webkitRelativePath || file.name),
          updated: file.lastModified || Date.now() });
        added++;
      } catch (cause) { errors.push(file.name + " · " + cause.message); }
    }
    privateFiles = await files("getAll");
    localError = "";
    rebuild();
    reset("private");
    if (errors.length) report.textContent = "成功处理 " + added + " 个文件。未加入 " + errors.length + " 个。\n" + errors.join("\n");
    else {
      add.close();
      notify("已处理 " + added + " 个文件，同一 Agent 的相同文件已去重");
    }
  } catch { report.textContent = "无法访问浏览器索引，请检查本地存储权限。"; }
  finally {
    reading = false;
    for (const control of controls) control.disabled = false;
  }
};
route();
