---
name: javascript-conventions
description: Locate JavaScript rules, browser behavior and test coverage when writing or reviewing JavaScript, Node tooling or DOM updates in this repository.
---

Follow [the design workflow](../../../AGENTS.md) and run commands from the Git root.

| Question | Where to look |
| --- | --- |
| Which runtime and dependencies apply? | Inspect [package.json](../../../package.json) and [the lockfile](../../../package-lock.json). Distinguish browser code from Node scripts. |
| Which rules apply to this file? | Read [eslint.config.mjs](../../../eslint.config.mjs) and [the lint runner](../../../harness/lint-web.mjs). Run `node_modules/.bin/eslint --print-config examples/number-summary/web/summary.js` with the target path substituted. |
| How do inputs reach the page? | Trace the parser, event listeners and text updates in [summary.js](../../../examples/number-summary/web/summary.js) against the [shared cases](../../../examples/number-summary/cases.json) and [DOM tests](../../../harness/web.test.mjs). |

For a diagnostic, locate the rule in the active config and consult the
[ESLint rules reference](https://eslint.org/docs/latest/rules/) if needed.
Preserve safe text rendering for untrusted data. For a behavior change,
add a regression case where the behavior belongs. Use shared cases for
cross-language expectations and DOM tests for browser interaction.

When permitted, run `./harness/checks/20-style` and `npm test`. Verify real
browser loading separately when changing scripts or page policy. Report
any skipped checks and name the sources behind the design.
