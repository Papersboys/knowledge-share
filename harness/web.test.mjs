import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Script } from "node:vm";
import { JSDOM } from "jsdom";

const root = "examples/number-summary";
const cases = JSON.parse(readFileSync(`${root}/cases.json`, "utf8"));
const page = readFileSync(`${root}/web/index.html`, "utf8");
const script = new Script(readFileSync(`${root}/web/summary.js`, "utf8"));

function openPage(t) {
  const dom = new JSDOM(page, { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { document, Event } = dom.window;
  assert.equal(document.querySelector("script[defer]").getAttribute("src"), "summary.js");
  script.runInContext(dom.getInternalVMContext());
  const input = document.querySelector("#numbers");
  const values = () => [...document.querySelectorAll("dd")].map(node => node.textContent);
  function enter(text) {
    input.value = text;
    input.dispatchEvent(new Event("input"));
    document.querySelector('button[type="submit"]').click();
  }
  return { document, input, enter, values };
}

for (const [index, fixture] of cases.entries()) {
  test(`shared number summary case ${index + 1}`, t => {
    const { document, input, enter, values } = openPage(t);
    enter(fixture.text);
    const message = document.querySelector("#error").textContent;
    assert.equal(message, fixture.stderr?.trimEnd() ?? "");
    assert.equal(input.getAttribute("aria-invalid"), String(Boolean(fixture.status)));
    if (fixture.status) {
      assert.deepEqual(values(), ["—", "—", "—", "—"]);
      assert.equal(document.activeElement, input);
    } else {
      const summary = [...document.querySelectorAll("dd")]
        .map(node => `${node.id}=${node.textContent}`).join(" ");
      assert.equal(summary + "\n", fixture.stdout);
    }
  });
}

test("invalid markup stays inert, long inputs fail and reset restores the example", t => {
  const { document, enter, values } = openPage(t);
  enter("1,<b>7</b>");
  assert.equal(document.querySelector("b"), null);
  assert.equal(document.querySelector("#error").textContent, "invalid integer at field 2");
  enter("1".repeat(4097));
  assert.match(document.querySelector("#error").textContent, /4,096/);
  document.querySelector('button[type="reset"]').click();
  assert.deepEqual(values(), ["4", "13", "-2", "7"]);
  assert.equal(document.querySelector("#error").textContent, "");
});
