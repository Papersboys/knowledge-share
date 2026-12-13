---
name: start-project
description: Turn a concrete project idea into the first working feature in this blank starter, or draft its brief when only planning is requested.
---

Read [the project brief](../../../PROJECT.md) for prior decisions and
[AGENTS.md](../../../AGENTS.md) for the design workflow. Compare the current
request with the brief. If the product goal is missing, ask before choosing
a stack. For planning only, record the user, outcome, constraints and open
assumptions in the brief and stop there.

For implementation, inspect [the current setup](../../../README.md) and run
`./harness/start` when permitted. Identify existing dependencies and tests
before selecting a stack. The [examples](../../../examples/) illustrate the
workflow without prescribing the product architecture.

Trace how [the runner](../../../harness/check) registers and validates checks. Use
[the example tests](../../../harness/checks/30-examples) and
[the guide to adding checks](../../../docs/checks.md) to integrate the first
user journey and a failure case. Update setup and usage in README.md.
Exercise the documented path and run `./harness/check` when permitted.
