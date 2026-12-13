---
name: java-conventions
description: Locate and apply the project's Java conventions for source and tests. Use for Java changes, reviews, Checkstyle diagnostics and compiler target questions.
---

Follow [the design workflow](../../../AGENTS.md). Resolve commands from the Git root.
Use the relevant sources below and name the file or rule behind each decision.

| Question | Where to look |
| --- | --- |
| Which Java release applies? | Inspect the owning build or test command. For the example, find `javac --release` in [30-examples](../../../harness/checks/30-examples). The installed JDK can be newer. |
| Which style rules apply? | Match the diagnostic's bracketed name to a module in [checkstyle.xml](../../../checkstyle.xml). Read its properties and compare [.editorconfig](../../../.editorconfig) for editor defaults. |
| Which tool and files are used? | Trace the JAR version in [install-style](../../../harness/install-style) and the actual Java invocation in [20-style](../../../harness/checks/20-style). |
| Where is an implementation example? | Inspect the nearest class and tests. For CLI work, compare the input boundary and counting method in [WordCount.java](../../../examples/word-count/WordCount.java) with the shared test cases. |

For example, trace an `AvoidStarImport` finding to its configured module.
Use the [Checkstyle checks index](https://checkstyle.org/checks.html) for the
module's semantics and confirm version compatibility with the pinned JAR.

When permitted, run `./harness/checks/20-style` to reproduce the finding.
Check what the test runner actually compiles before claiming coverage.
For code outside the example, locate and run the owning build and tests.
