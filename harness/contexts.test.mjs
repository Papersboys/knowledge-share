import assert from "node:assert/strict";
import test from "node:test";
import { combine, hitOffset, search, visibleTranscript } from "../ui/context-data.mjs";

const day = 86400000;
const agents = { codex: "Codex", claude: "Claude Code", muse: "Muse Code" };
const item = { claim: "修复 连接超时", title: "网络", agent: "codex", id: "a", updated: 5 * day };
const records = combine({
  items: [item, { ...item, id: "b", agent: "claude", updated: 3 * day, session: "s1" },
    { ...item, id: "fixture", author: "demo" }],
  local: [{ ...item, id: "c", agent: "muse", title: "超时.md", updated: 2 * day }],
  pending: [{ ...item, id: "d", agent: "muse", updated: 4 * day }],
  sessions: [{ id: "s1", name: "API Handoff" }], project: "alpha",
  agents, kinds: {}, isSample: row => row.author === "demo"
});
function ids(options) {
  return search(records, { query: "", now: 5 * day, ...options }).rows.map(r => r.id);
}

test("personal timeline sorts newest first and excludes fixtures unless explicitly requested", () => {
  assert.deepEqual(ids({ order: "recent" }), ["a", "d", "b", "c"]);
  assert.deepEqual(ids({ order: "oldest" }), ["c", "b", "d", "a"]);
  assert.deepEqual(ids({ order: "match", query: "超时" }), ["c", "a", "d", "b"]);
  assert.deepEqual(ids({ source: "sample" }), ["fixture"]);
  assert.deepEqual(ids({ days: 1 }), ["a", "d"]);
});

test("search matches all tokens across visible metadata and body with scoped counts", () => {
  assert.deepEqual(ids({ query: "alpha api 连接" }), ["b"]);
  assert.deepEqual(ids({ query: "muse 超时", source: "private" }), ["c"]);
  assert.deepEqual(ids({ source: "pending" }), ["d"]);
  assert.deepEqual(ids({ query: "alpha", source: "browser" }), []);
  const found = search(records, { query: "超时", agent: "codex" });
  assert.deepEqual(found.counts, { all: 4, codex: 1, claude: 1, muse: 2 });
  assert.equal(found.rows.length, 1);
  assert.equal(hitOffset("a".repeat(9000) + "你好", ["你好"]), 9000);
});

test("local transcript parsing keeps visible text and masks common secrets", () => {
  const messages = [{ role: "user", content: "test" }, { role: "system", content: "hidden" },
    { role: "assistant", content: [{ type: "text", text: "answer" }] }];
  assert.equal(visibleTranscript(JSON.stringify({ messages }), "muse.json"), "test\n\nanswer");
  assert.equal(visibleTranscript(messages.map(m => JSON.stringify(m)).join("\n"), "chat.jsonl"),
    "test\n\nanswer");
  assert.equal(visibleTranscript("password=example", "log.md"), "[已遮盖]");
  assert.throws(() => visibleTranscript("{error", "log.json"), /JSON/);
  assert.throws(() => visibleTranscript("{}", "log.json"), /没有可识别/);
});
