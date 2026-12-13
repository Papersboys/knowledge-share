import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Buffer } from "node:buffer";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { extract } from "../server/extract.mjs";
import { Store } from "../server/store.mjs";
import { api } from "../server/http.mjs";

const fixture = JSON.parse(readFileSync("docs/handoff.json", "utf8"));
const submit = fixture.publish.arguments;

function dbFor(t) {
  const home = mkdtempSync(join(tmpdir(), "knowledge-share-"));
  const db = new Store(home);
  t.after(() => {
    db.db.close();
    rmSync(home, { force: true, recursive: true });
  });
  return db;
}

async function serve(t, db) {
  const server = api(db);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const host = "http://127.0.0.1:" + server.address().port;
  return async (action, body = {}, headers = {}) => {
    const response = await globalThis.fetch(host + "/api/" + action, {
      method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Knowledge-Share": "local", ...headers }
    });
    return { status: response.status, ...await response.json() };
  };
}

test("extract visible messages, redact before preview and exclude internal events", () => {
  const texts = [
    ["codex", "jsonl", [
      { type: "response_item", payload: { type: "message", role: "assistant",
        content: [{ type: "output_text", text: "下一步：运行测试" }] } },
      { type: "response_item", payload: { type: "reasoning", text: "hidden" } }
    ].map(x => JSON.stringify(x)).join("\n")],
    ["claude", "jsonl", JSON.stringify({ type: "assistant", message: { role: "assistant",
      content: [{ type: "text", text: "下一步：运行测试" }, { type: "thinking", text: "hidden" }] } })],
    ["muse", "json", JSON.stringify({ trajectory: { events: [
      { message: { role: "assistant", content: "下一步：运行测试" } },
      { role: "tool", text: "hidden" }] } })]
  ];
  for (const [client, format, text] of texts) {
    const preview = extract({ name: "session", agent: client, text, format });
    assert.deepEqual(preview.candidates.map(c => [c.type, c.claim]), [["next", "下一步：运行测试"]]);
  }
  const input = { name: "demo", format: "auto", agent: "codex",
    text: "Goal: ship\nDecision: SQL\n失败：timeout\n解决：cache\n当前进度：一半\n下一步：QA\n证据：ticket" };
  const result = extract(input);
  assert.deepEqual(result.candidates.map(r => r.type),
    ["background", "decision", "lesson", "find", "progress", "next", "evidence"]);
  const masked = extract({ ...input, text: "password=whatever\nhello@example.org" });
  assert.ok(masked.redacted);
  assert.doesNotMatch(JSON.stringify(masked), /whatever|hello@/);
  assert.throws(() => extract({ ...input, text: "{bad" }), /解析失败/);
  assert.throws(() => extract({ ...input, text: '{"role":"system","text":"hidden"}' }), /未识别/);
});

test("loopback API rejects cross-origin posts, previews without persistence and imports atomically", async t => {
  const db = dbFor(t);
  const api = await serve(t, db);
  assert.equal((await api("library", {}, { Origin: "https://untrusted.invalid" })).status, 403);
  assert.equal((await api("library", {}, { "X-Knowledge-Share": "" })).status, 403);
  const preview = await api("preview", { name: "sample.md", agent: "codex", format: "text",
    text: "# Decision\nUse locks.\n\nNext step: never saved" });
  assert.equal(preview.candidates.length, 2);
  const [item] = preview.candidates;
  assert.equal((await api("approve", { name: "session", items: [item, {}] })).status, 400);
  assert.equal((await api("library")).items.length, 0);
  const result = await api("approve", { name: "session", items: [item] });
  const other = new Store(db.home);
  assert.equal(other.library().items[0].id, result.ids[0]);
  assert.doesNotMatch(JSON.stringify(other.library()), /never saved/);
  other.db.close();
});

async function launch(config, name) {
  const definition = name === "codex"
    ? { command: JSON.parse(config.split("\n")[1].slice(10)), args: JSON.parse(config.split("\n")[2].slice(7)) }
    : (JSON.parse(config)[name === "claude" ? "mcpServers" : "mcp_servers"]).knowledge_share;
  const client = new Client({ name: "offline-test-" + name, version: "1" });
  await client.connect(new StdioClientTransport({ command: definition.command, args: definition.args }));
  const tools = (await client.listTools()).tools;
  assert.deepEqual(tools.map(t => t.name).sort(), ["context_build", "knowledge_get", "knowledge_publish"]);
  return client;
}

async function call(client, name, args, expectedError) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content[0].text;
  if (expectedError) {
    assert.equal(result.isError, true);
    assert.match(text, expectedError);
    return;
  }
  assert.ok(!result.isError, text);
  return JSON.parse(text);
}

for (const [from, to] of fixture.directions) {
  test(`MCP stdio profiles ${from} to ${to}: approval, isolation, byte bounds and revocation`, async t => {
    const db = dbFor(t);
    const api = await serve(t, db);
    for (const client of [from, to]) await api("access", { client, enable: true });
    const profiles = (await api("library")).connections;
    const config = name => profiles.find(c => c.client === name).config;
    const writer = await launch(config(from), from);
    const reader = await launch(config(to), to);
    t.after(async () => { await writer.close(); await reader.close(); });
    const pending = await call(writer, "knowledge_publish", submit);
    assert.equal(pending.status, "pending");
    assert.deepEqual(await call(writer, "knowledge_publish", submit), pending);
    await call(writer, "knowledge_publish", { ...submit, claim: "changed" }, /REQUEST_CONFLICT/);
    await call(writer, "knowledge_publish", { ...submit, project: "other" }, /ACCESS_DENIED/);
    await call(writer, "knowledge_publish", { ...submit, author: "admin" }, /argument|input|key/i);
    const next = await call(writer, "knowledge_publish", { ...submit, requestId: "two" });
    await api("reject", { id: next.id });
    await writer.close();
    const ref = { project: "demo", id: pending.id, revision: 1 };
    const query = fixture.build.arguments;
    await call(reader, "knowledge_get", ref, /NOT_FOUND/);
    assert.deepEqual(await call(reader, "context_build", query), { items: [] });
    const { pending: posts } = await api("library");
    assert.equal(posts.length, 1);
    const { title, type, agent, claim, source, appliesTo } = posts[0];
    const approval = { name: "MCP", pendingId: ref.id, items: [{ title, type, agent, claim, source, appliesTo }] };
    assert.equal((await api("approve", approval)).status, 200);
    assert.equal((await api("approve", approval)).status, 400);
    const saved = await call(reader, "knowledge_get", ref);
    assert.equal(saved.source, submit.source);
    assert.equal(saved.agent, from);
    assert.equal(saved.claim, submit.claim);
    await call(reader, "knowledge_get", { ...ref, revision: 2 }, /NOT_FOUND/);
    await call(reader, "knowledge_get", { ...ref, project: "other" }, /NOT_FOUND/);
    await call(reader, "knowledge_get", { ...ref, id: next.id }, /NOT_FOUND/);
    const expected = { items: [saved] };
    const budget = Buffer.byteLength(JSON.stringify(expected));
    assert.deepEqual(await call(reader, "context_build", { ...query, budget }), expected);
    assert.deepEqual(await call(reader, "context_build", { ...query, budget: budget - 1 }), { items: [] });
    assert.deepEqual(await call(reader, "context_build", { ...query, project: "other" }), { items: [] });
    await call(reader, "context_build", { ...query, budget: 1 }, /BUDGET_TOO_SMALL/);
    await api("access", { client: to, enable: false });
    await call(reader, "knowledge_get", ref, /ACCESS_REVOKED/);
  });
}
