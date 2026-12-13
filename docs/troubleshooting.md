---
layout: default
title: Troubleshooting
order: 4
---
# Fix a failed run

## Setup cannot find a command

Run `command -v python3 java javac uv curl shasum`. Check the versions
against [First run](../README.md). A working `java` command alone does not
guarantee you installed the compiler. Install a JDK if `javac` is missing.

## The Checkstyle checksum fails

The installer compares the downloaded JAR, a Java archive, with a pinned
SHA-256 digest. Stop if they differ. Check the download source and version.
Move a suspect local JAR out of `.local/` before retrying
`./harness/install-style`. Keep the expected digest intact.

## Checks pass but a commit fails

Compare `git diff` with `git diff --cached`. The hook sees the staged version,
which can predate your fix. Run `./harness/checks/20-style --staged`.
If a filename is blocked, inspect `git ls-files` for private files.
Gitleaks checks contents separately. A finding names the index or working
tree, file, line and rule. Remove the sensitive value from the affected
version, stage the corrected file if needed, then rerun
`./harness/checks/00-boundaries`. Avoid pasting the value into logs.
If an actual credential was exposed, revoke or rotate it.

## A check is missing or unregistered

Compare the files in `harness/checks/` with `CHECKS` in `harness/check`.
Inspect `git ls-files --stage harness/checks` for the indexed executable
mode (100755). Review unknown files before registering them. Move helper
scripts outside the checks directory.

## A link fails validation

Inspect the target with `readlink`. Use a relative path to an existing
file inside the checkout. Stage the target along with the link. The index
snapshot cannot see a target that exists only in the working tree.

## No hooks run

Run `git config --show-origin --get core.hooksPath`. The starter normally
uses `.githooks`. Setup preserves an existing custom hook directory. In that
case, run `./harness/check` manually or integrate it into your own hooks.

## The agent cannot run the harness

A scoped session can lack access to Git metadata, style tools or the shell.
Keep the restrictions in place. Inspect changes outside the session and
run the checks from a trusted checkout. For a failed sandbox probe, inspect
the reported operation and the local Codex CLI version before retrying.
