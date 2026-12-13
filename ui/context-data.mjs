// Deliberately conservative. The owner must still review every candidate.
export function redact(text) {
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gi, "[已遮盖]")
    .replace(/\bBearer\s+[\w./+=~-]+/gi, "[已遮盖]")
    .replace(/(?:sk-[\w-]{12,}|gh[pousr]_[\w-]{12,}|github_pat_\w{10,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{10,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)/g, "[已遮盖]")
    .replace(/(?:\b[\w.-]{0,64}(?:api[_-]?key|token|password|passwd|secret|authorization|cookie)|密码|密钥|令牌)["']?\s*[:=：]\s*(?:"[^"\n]*"|'[^'\n]*'|[^\s,;]+)/gi, "[已遮盖]")
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1[已遮盖]@")
    .replace(/[\w.+-]{1,128}@[\w.-]+\.[a-z]{2,}/gi, "[已遮盖]");
}

// Only visible message fields are eligible. Do not recursively dump arbitrary event metadata.
export function messages(value, depth = 0) {
  if (depth > 16 || value == null) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(item => messages(item, depth + 1));
  if (typeof value !== "object") return [];
  const role = value.role || value.author?.role;
  if (role && !/^(assistant|user|human|model|agent)$/i.test(role)) return [];
  if (/reasoning|thinking|analysis|tool|function|system|developer|metadata|session_meta|turn_context/i
    .test(value.type || value.kind || "") || value.channel === "analysis") return [];
  const fields = ["messages", "events", "entries", "trajectory", "turns", "history", "records",
    "conversation", "transcript", "steps", "items", "session", "payload", "message", "content",
    "parts", "text", "output_text", "input_text", "data", "response", "output"];
  for (const field of fields) {
    if (value[field] == null) continue;
    const lines = messages(value[field], depth + 1);
    if (lines.length) return lines;
  }
  return [];
}

export const sources = { private: "本地会话", browser: "本机条目", pending: "待审投稿",
  shared: "项目共享", sample: "示例" };

export function visibleTranscript(text, filename) {
  if (text.includes("\u0000")) throw new Error("不支持二进制文件");
  let content = text;
  if (/\.(json|jsonl|ndjson)$/i.test(filename)) {
    let data;
    try {
      data = /\.json$/i.test(filename) ? JSON.parse(text)
        : text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
    } catch {
      throw new Error("JSON 格式不完整");
    }
    const lines = Array.isArray(data?.items) && data.items.some(item => typeof item?.claim === "string")
      ? data.items.flatMap(item => [item?.title, item?.claim, item?.source, item?.appliesTo]
        .filter(field => typeof field === "string"))
      : messages(data);
    content = lines.join("\n\n");
  }
  const result = redact(content.trim());
  if (!result) throw new Error("没有可识别的会话文本");
  return result;
}

export function combine({ items, pending, sessions, project, local, isSample, agents, kinds }) {
  const names = new Map(sessions.map(row => [row.id, row.name]));
  function prepare(item, source) {
    const session = names.get(item.session) || "";
    const scope = source === "shared" || source === "pending" ? project : "";
    const meta = [item.title, agents[item.agent], item.agent === "muse" ? "Meta Muse Code" : "",
      sources[source], item.appliesTo, item.source, session, item.author, item.id,
      kinds[item.type], scope].filter(Boolean).join(" ");
    return { ...item, origin: source, sessionName: session, meta: meta.toLowerCase(),
      body: item.claim.toLowerCase() };
  }
  return [
    ...local.map(item => prepare(item, "private")),
    ...items.map(item => prepare(item, item.session ? "shared" : isSample(item) ? "sample" : "browser")),
    ...pending.map(item => prepare(item, "pending"))
  ];
}

export function search(records, { query, source, days, order, agent, now = Date.now() }) {
  const terms = [...new Set(query.toLowerCase().trim().split(/\s+/).filter(Boolean))];
  const counts = { all: 0, codex: 0, claude: 0, muse: 0 };
  const results = [];
  for (const row of records) {
    if (source ? row.origin !== source : row.origin === "sample") continue;
    if (days > 0 && row.updated < now - days * 86400000) continue;
    if (!terms.every(term => row.meta.includes(term) || row.body.includes(term))) continue;
    counts.all++;
    counts[row.agent]++;
    if (agent && agent !== row.agent) continue;
    const title = row.title.toLowerCase();
    const score = order === "match" ? terms.reduce((n, term) =>
      n + (title.includes(term) ? 4 : row.body.includes(term) ? 2 : 1), 0) : 0;
    results.push({ row, score });
  }
  results.sort((a, b) => b.score - a.score || (order === "oldest" ? -1 : 1)
    * (b.row.updated - a.row.updated));
  return { rows: results.map(entry => entry.row), counts, terms };
}

export function hitOffset(text, terms, from = 0) {
  let first = -1;
  for (const term of terms) {
    const i = text.indexOf(term, from);
    if (i >= 0 && (first < 0 || i < first)) first = i;
  }
  return first;
}
