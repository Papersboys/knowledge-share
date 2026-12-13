---
name: verify-changes
description: Validate a local change before handoff and identify gaps between the diff and the checks that ran.
---

Compare the request and [project acceptance criteria](../../../PROJECT.md)
with `git status --short`, `git diff` and `git diff --cached` from the Git
root. Inspect relevant untracked files and distinguish unrelated edits.

- For local coverage, trace [the runner](../../../harness/check) into
  [the actual checks](../../../harness/checks/). Compare changed behavior
  with assertions and inputs in the relevant tests.
- For Git failures, compare [pre-commit](../../../.githooks/pre-commit) and
  [pre-push](../../../.githooks/pre-push). Check which version of the files
  each script reads. See [troubleshooting](../../../docs/troubleshooting.md).
- For credential, symlink and registration changes, inspect the
  [boundary check](../../../harness/checks/00-boundaries) and run
  `python3 harness/test_guardrails.py` in a trusted checkout.
- For runner changes, exercise a failing check in a disposable copy and
  confirm the failure reaches the caller.

Run `./harness/check` when permitted. Map each changed behavior to a test
or manual observation. Follow [the reporting rules](../../../AGENTS.md)
and identify any coverage gaps.
