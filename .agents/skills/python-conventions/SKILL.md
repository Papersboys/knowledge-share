---
name: python-conventions
description: Locate and apply the project's Python conventions for source, tests and executable scripts. Use for Python changes, reviews and Ruff diagnostics.
---

Follow [the design workflow](../../../AGENTS.md). Run commands from the Git root.
Use the relevant sources below and name the file or rule behind each decision.

| Question | Where to look |
| --- | --- |
| Which Python features and lint rules are targeted? | Read `target-version`, `line-length` and `lint.select` in [ruff.toml](../../../ruff.toml). Check the runtime guard in [harness/check](../../../harness/check) separately. |
| What does the runner actually check? | Inspect file selection and Ruff arguments in [20-style](../../../harness/checks/20-style), especially for extensionless scripts. Read [.editorconfig](../../../.editorconfig) for editor defaults. |
| Where is the pinned tool installed? | Inspect [install-style](../../../harness/install-style). Use the checkout's Ruff when available. |
| How should the code be structured? | Inspect nearby modules first. For a CLI, compare the typed function and entry point in [word_count.py](../../../examples/word-count/word_count.py) with the inputs and expected outputs in [30-examples](../../../harness/checks/30-examples). |

To investigate a finding, substitute the affected path and reported rule code:

```sh
.local/ruff/bin/ruff check --config ruff.toml --show-settings examples/word-count/word_count.py
.local/ruff/bin/ruff rule F401
```

If the local tool is unavailable, consult the [Ruff rule index](https://docs.astral.sh/ruff/rules/)
or [configuration reference](https://docs.astral.sh/ruff/configuration/).
Confirm the rule is enabled locally before treating it as a requirement.
Run `./harness/checks/20-style` and the relevant behavior tests when permitted.
