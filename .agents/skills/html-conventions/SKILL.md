---
name: html-conventions
description: Find this repository's HTML validation, accessibility and browser policy checks when editing or reviewing a standalone page or diagnosing a markup failure.
---

Follow [the design workflow](../../../AGENTS.md). From the Git root, trace the
page through these sources before changing it.

- Check [20-style](../../../harness/checks/20-style) for file selection.
  [Jekyll layouts](../../../docs/_layouts/) need a rendered-page check.
- Match the diagnostic to [.htmlvalidate.json](../../../.htmlvalidate.json)
  and the [HTML-Validate rules](https://html-validate.org/rules/). Inspect
  [lint-web.mjs](../../../harness/lint-web.mjs) for project-specific checks.
- Compare [the sample form](../../../examples/number-summary/web/index.html)
  with [its event handlers](../../../examples/number-summary/web/summary.js)
  and [DOM tests](../../../harness/web.test.mjs). Trace label and hint IDs,
  error focus, live results, reset behavior and external asset paths.
- For changes to resource loading, compare the page policy with the
  [CSP reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy)
  and inspect browser errors before suggesting a policy change.

Run `./harness/checks/20-style` and `npm test` when permitted. Check keyboard
navigation and narrow-screen layout in a browser. Distinguish automated
markup results from browser and assistive technology testing.
