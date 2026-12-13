---
layout: default
title: Agent access
order: 3
---
# Choose an agent session

Codex and Claude Code are optional coding assistants. You can run the harness
without either. Start in the repository root and choose the least access
needed for the task.

## Review code

```sh
./harness/agent claude
```

The launcher selects the Read, Glob and Grep built-ins to read files, find
paths and search text. It disables MCP tools. MCP stands for Model Context
Protocol, a way for an assistant to call external services. These tool choices
do not limit file reads to the examples directory.

## Edit the example

```sh
./harness/agent verify
./harness/agent codex
```

The first command tests a Codex sandbox using disposable files. It checks
that an example write succeeds, protected writes fail and dummy secrets
cannot be read. The second repeats the probe before opening the session.

The profile requests write access under `examples/word-count/` and
disables sandbox networking and approval escalation. The probe samples
filesystem rules. It cannot verify every plugin, MCP connection or hook.
Check the active permissions and use an isolated environment for untrusted work.

## Give the agent a task

Try this prompt in a scoped editing session.

> List your design before editing. Change the word counters to accept an
> optional file path. Keep standard input working. Limit edits to the two
> programs and describe the tests needed outside this session.

Read the diff before running the changed code. In a trusted checkout add
tests for missing files and empty files, then run `./harness/check`.

## Apply language conventions

For Python 3.11 and Ruff, use `$python-conventions` in Codex or
`/python-conventions` in Claude Code. For Java 17 and Checkstyle, use
`$java-conventions` or `/java-conventions`. Use both when comparing the two
programs. A review can ask for findings without changing source files.

For the browser version, ask `$javascript-conventions` to trace how form
values reach the page and `$html-conventions` to check labels, error focus
and the content security policy. Claude Code uses `/javascript-conventions`
and `/html-conventions`. The word-count launcher keeps the web demo read-only.

## Where to change the rules

- `AGENTS.md` contains shared working instructions. Claude imports them
  through `CLAUDE.md`. Each change begins with a design and verification plan.
- `.agents/skills/` contains the language skills and the three project
  workflows. Claude uses the same directory through a symbolic link.
- `.codex/config.toml` and `.claude/settings.json` contain tool-specific
  defaults. The optional launcher supplies additional session flags.

See the [README access examples](https://github.com/Papersboys/harness-starter#limit-what-agents-can-read-change-and-run)
for file restrictions and permission checks.
