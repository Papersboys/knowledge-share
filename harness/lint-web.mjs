import console from "node:console";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { ESLint } from "eslint";
import { HtmlValidate } from "html-validate";
import { JSDOM } from "jsdom";

const eslint = new ESLint();
const validator = new HtmlValidate(JSON.parse(await readFile(".htmlvalidate.json", "utf8")));

function checkMarkup(source, path) {
  const { window } = new JSDOM(source);
  const { document } = window;
  const problems = [];
  for (const element of document.querySelectorAll("*")) {
    if (element.localName === "script" && !element.getAttribute("src")) {
      problems.push("Use an external script.");
    }
    for (const attr of element.getAttributeNames()) {
      if (/^on/i.test(attr)) problems.push(`Remove inline handler ${attr}.`);
    }
  }
  if (path === "examples/number-summary/web/index.html") {
    const policy = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const directives = policy?.content.split(";").map(part => part.trim()) ?? [];
    for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'",
      "base-uri 'none'", "form-action 'none'"]) {
      if (!directives.includes(rule)) problems.push(`Missing CSP directive: ${rule}`);
    }
  }
  window.close();
  return problems;
}

// Lint staged bytes using their original repo paths for configuration matching.
const [root, ...paths] = process.argv.slice(2);
for (const path of paths) {
  const source = await readFile(`${root}/${path}`, "utf8");
  const html = path.endsWith(".html");
  const results = html
    ? (await validator.validateString(source, path)).results
    : await eslint.lintText(source, { filePath: path });
  const issues = results.flatMap(result => result.messages.map(
    item => `${item.line}:${item.column} ${item.ruleId ?? "parse"} ${item.message}`
  ));
  if (html) issues.push(...checkMarkup(source, path));
  for (const issue of issues) {
    console.error(`${path}:${issue}`);
    process.exitCode = 1;
  }
}
