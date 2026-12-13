import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Script } from "node:vm";
import { JSDOM } from "jsdom";

const html = readFileSync("ui/index.html", "utf8");
const app = new Script(readFileSync("ui/app.js", "utf8"));
const contract = JSON.parse(readFileSync("docs/handoff.json", "utf8"));

function open(t, storage) {
  const dom = new JSDOM(html, { url: "http://127.0.0.1:4173/", runScripts: "outside-only" });
  const { window } = dom;
  const { document, localStorage } = window;
  // jsdom lacks native modal methods. Exercise focus and Escape in a browser.
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.showModal ??= () => { dialog.open = true; };
    dialog.close ??= () => { dialog.open = false; };
  }
  const errors = [];
  window.addEventListener("error", event => errors.push(event.message));
  t.after(() => assert.deepEqual(errors, []));
  t.after(() => window.close());
  if (storage) {
    for (const key of Object.keys(storage)) localStorage.setItem(key, storage.getItem(key));
  }
  assert.equal(document.querySelector("script[defer]").getAttribute("src"), "app.js");
  const one = selector => document.querySelector(selector);
  const click = selector => one(selector).click();
  function edit(selector, value) {
    const field = one(selector);
    field.value = value;
    field.dispatchEvent(new window.Event(field.tagName === "SELECT" ? "change" : "input"));
  }
  app.runInContext(dom.getInternalVMContext());
  return { one, click, edit, window, rows: () => document.querySelectorAll("#rows .row") };
}

test("filters combine with search, sorting, reset and saved items", t => {
  const { click, edit, rows, one, window } = open(t);
  assert.equal(rows().length, 12);
  click('[data-value="codex"]');
  assert.equal(rows().length, 4);
  click('[data-value="find"]');
  edit("#search", contract.build.arguments.query);
  assert.equal(rows().length, 1);
  click("#k17stars");
  click("#saved");
  assert.equal(rows().length, 3);
  edit("#search", "no such result");
  assert.equal(rows().length, 0);
  click(".empty button");
  edit("#order", "old");
  assert.match(one(".summary").textContent, /缓存处理/);
  assert.equal(open(t, window.localStorage).one("#k17stars").getAttribute("aria-pressed"), "true");
});

test("publish literal text with evidence, inspect details and reload", t => {
  const { click, edit, one, window } = open(t);
  click("#create");
  const title = "<img src=x onerror=alert(1)>";
  edit('[name="title"]', title);
  edit("#origin", "muse");
  edit('[name="claim"]', "<b>test</b>");
  edit('[name="source"]', "fixture://synthetic/a");
  edit('[name="appliesTo"]', "demo");
  click("#publish button[type=submit]");
  assert.equal(one(".summary strong").textContent, title);
  assert.equal(one("#rows img"), null);
  const next = open(t, window.localStorage);
  next.click(".summary");
  assert.match(next.one("#info").textContent, /待验证.*Muse Code.*local-user.*synthetic/);
  assert.equal(next.one("#info b"), null);
  assert.equal(next.one("#info p").textContent, "<b>test</b>");
});

test("the manual export keeps whole evidence, counts UTF-8 and skips oversized items", t => {
  const { click, edit, one } = open(t);
  click("#k17selected");
  click("#pack");
  const result = JSON.parse(one("#preview").value);
  assert.equal(result.mode, "local-demo");
  for (const field of ["id", "revision", "claim", "source", "verification", "appliesTo"]) {
    assert.equal(result.items[0][field], contract.expected.items[0][field]);
  }
  const bytes = Buffer.byteLength(one("#preview").value);
  edit("#budget", bytes - 1);
  assert.equal(one("#copy").disabled, true);
  assert.deepEqual(JSON.parse(one("#preview").value).items, []);
  edit("#budget", bytes);
  assert.equal(one("#copy").disabled, false);
  edit("#budget", 1);
  assert.equal(one("#preview").value, "");
  click(".chosen button");
  assert.equal(one("#count").textContent, "0");
});

for (const [from, to] of contract.directions) {
  test(`manual preview from ${from} to ${to} without sending`, t => {
    const { click, edit, one } = open(t);
    click(`[data-value="${from}"]`);
    const origin = one(".source").textContent;
    click(".summary");
    click("#include");
    click("#pack");
    edit("#target", to);
    const pack = JSON.parse(one("#preview").value);
    assert.equal(pack.target, one("#target").selectedOptions[0].textContent);
    assert.equal(pack.items[0].origin, origin);
    assert.notEqual(pack.target, origin);
  });
}

test("changing rule export invalidates consent, ordinary exports need no extra consent", t => {
  const { click, edit, one } = open(t);
  click("#k17selected");
  click("#pack");
  for (const format of ["AGENTS.md", "CLAUDE.md"]) {
    edit("#format", format);
    assert.ok(one("#download").disabled && one("#copy").disabled);
    click("#ruleReview");
    assert.equal(one("#download").disabled, false);
    edit("#budget", 5000);
    assert.equal(one("#copy").disabled, true);
  }
  for (const format of ["json", "project", "markdown", "context"]) {
    edit("#format", format);
    assert.equal(one("#download").disabled, false);
    assert.match(one("#preview").value, /export-test/);
    const bytes = Buffer.byteLength(one("#preview").value);
    edit("#budget", bytes - 1);
    assert.equal(one("#download").disabled, true);
    edit("#budget", 5000);
  }
});
