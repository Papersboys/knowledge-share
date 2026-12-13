---
name: repo-start
description: Inspect a new checkout or diagnose startup failures before beginning work in this repository.
---

Read [the session rules](../../../AGENTS.md) for scope limits. From the Git
root, inspect `git status --short --branch` and, when permitted, run
`./harness/start`. Keep inspection read-only with respect to project files.

- Missing command? Compare local versions with [first-run prerequisites](../../../docs/index.md).
- Missing tools or hooks? Read [setup](../../../harness/setup) and
  [install-style](../../../harness/install-style) before proposing changes.
- Failed check? Match the last Running line to its [check script](../../../harness/checks/).
  Reproduce just that check when permitted. See [troubleshooting](../../../docs/troubleshooting.md)
  for checksum, staging and access problems.

Report the branch, existing edits and baseline result. Identify the failing
command or the check you could not run.
