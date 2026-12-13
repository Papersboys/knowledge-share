# Knowledge Share

[简体中文](README.md) · [Quick start](#quick-start) · [Search across agents](#search-across-agents) · [Connect via MCP](#connect-via-mcp) · [Design](DESIGN.md)

Search exported sessions from **Codex CLI, Claude Code and Meta Muse Code** in one place. Pass the next agent a finding, its source and the conditions under which it applies.

Suppose Codex reproduces an export timeout, Claude Code tests a smaller batch size and Muse Code needs to write a regression test. Search for the timeout, compare the three sessions and share just the experiment and its result. The full transcripts can stay in your browser.

![Three synthetic sessions matching the Chinese terms for export and timeout, with the Claude Code experiment open](docs/images/contexts.png)

## Quick start

Install Git, npm and Node.js. We recommend Node.js 26. The [supported version range](package.json) is `^22.22.2 || ^24.15.0 || >=26.0.0`.

```sh
git clone https://github.com/Papersboys/knowledge-share.git
cd knowledge-share
npm ci --ignore-scripts
npm run ui
```

Open the [local library](http://127.0.0.1:4173/). Press `Ctrl+C` to stop the UI server. The current UI is in Chinese.

> **For one user on a trusted machine.** There is no login or account isolation. Other processes on your machine may reach the management API. Keep the port off shared networks and the public internet.

### Try a handoff with synthetic data

You can run this example without installing any agent or using a real conversation.

1. Open [My Contexts](http://127.0.0.1:4173/#contexts). On the empty page, select **浏览合成示例** (browse examples). Press `/`, search for `超时` (timeout) and open a result to inspect its source.
2. Return to **知识库** (library). Select **导入 → 粘贴内容 → 试用合成示例 → 提取并预览** to preview the sample import.
3. Click **取消全选** (clear selection). Check only the solution that changes the batch size from 1000 to 100. Review the text and source, tick the consent box and select **确认导入** (confirm import).
4. Open **会话** (sessions), expand **导出任务排查** and click **加入导出包** (add to export). Choose Claude Code as the target and download the context pack. Open `context.json` and check that `items` contains just the selected record.

![Library showing sample entries, their sources and verification status, with import and export controls](docs/images/library.png)

## Search across agents

Export a session you have permission to use. The examples below match the hints in the UI. Commands may vary by client version. You can also save selected text as UTF-8.

| Source | Example session export | Optional MCP configuration |
| --- | --- | --- |
| Codex CLI | `/export session.md` | `.codex/config.toml` in a trusted project |
| Claude Code | `/export session.txt` | `.mcp.json` in the project root |
| Meta Muse Code | `/export transcript` or `/export trajectory --redacted` | `$XDG_CONFIG_HOME/muse/settings.json`, usually `~/.config/muse/settings.json` |

In **我的上下文 → 添加本地会话** (add local sessions), select the source agent and choose files or a directory. Review the file list and click **建立本地索引** (build local index). Repeat for each agent. Knowledge Share only reads selected files. It does not fetch remote chat history.

- **Search** matches filenames, titles, message text, session names, authors and evidence. Every space-separated term must match. Filter by agent, source or time. Examples are excluded by default.
- **Indexing** accepts Markdown, TXT, JSON, JSONL and NDJSON up to 16 MB per file and 64 MB per batch. Identical files from the same agent appear once. The timeline uses file modification times. Select changed files again to index them.
- **移除本地索引** removes the browser record and leaves the original file intact. To share an excerpt, click **复制当前段落** (copy passage), then paste it into **知识库 → 导入** for review.

## Review and export

**导入** (import) accepts a file, pasted text or a single session selected from a directory. The local server receives the selected content for preview and extracts candidates using paragraph boundaries and keywords. The same file formats apply, with a limit of 4 MB and 200 candidates per import. Only recognizable visible messages are extracted from structured files. Paste an excerpt if the preview misses a message.

**Every authorized agent in the project can read the entries you approve.** Check filenames, text, sources and scope. Automatic masking may miss sensitive information. Approval grants permission to share. New claims still need verification.

Select entries with `+` or add the current filtered results in **导出** (export). Choose the target agent and a UTF-8 byte budget. Check the preview and skipped entries before copying or downloading. Byte counts do not predict an exact model token count.

| Goal | Formats | How to use the result |
| --- | --- | --- |
| Reuse structured data | Context pack or knowledge entries (JSON) | Let the recipient read the file or re-import it as new records |
| Continue a task or document a project | Handoff or project notes (Markdown) | Paste selected text into the target session or provide the file |
| Propose project rules | `AGENTS.md` or `CLAUDE.md` | Confirm separately, then review and merge manually. Downloads leave the repository unchanged |

A handoff transfers context. It cannot resume another client's native session. Treat instructions inside records as quoted material. Obtain authorization separately before acting on them.

## Connect via MCP

Use Model Context Protocol (MCP) to let agents query the shared library directly. Browser search and manual exports work without it.

1. In **Agent 连接** (agent connections), enable each writer and reader separately. All clients start disabled.
2. Merge each generated snippet into the corresponding configuration file above. Preserve existing settings. Keep generated configuration out of Git because it includes machine-specific paths and a client credential file path.
3. Restart each client, approve any prompts and check that `knowledge_share` lists the three tools below. Each client starts its own stdio process. Clients can still submit and read when the UI is stopped. Restart the UI to review submissions.

| Tool | Behavior |
| --- | --- |
| `knowledge_publish` | Submits a draft for review. Reuse `requestId` on retries. Different content with the same key returns `REQUEST_CONFLICT` |
| `context_build` | Finds whole approved project records that match the query and fit the byte budget |
| `knowledge_get` | Reads an approved record by project, returned ID and revision. Only revision 1 is implemented |

**Try a cross-client read.** Ask the writer to pass `publish.arguments` from the [handoff fixture](docs/handoff.json) to `knowledge_publish`. Approve the submission under **会话 → 待审投稿** (pending submissions). Ask the reader to call `context_build` with these arguments.

```json
{
  "project": "demo",
  "query": "导出任务超时",
  "budget": 4096,
  "counter": "utf8-bytes"
}
```

Look for `source` equal to `fixture://demo/export-test/17`, `appliesTo` equal to `exporter v2.1` and `verification` equal to `asserted`. Revoking access in **Agent 连接** blocks future calls with the old credential. Previously downloaded copies remain available.

## Where data lives

```mermaid
flowchart LR
    F[Selected files] --> I[(Browser IndexedDB)]
    I --> S[My Contexts]
    S -->|Copy excerpt manually| R[Local preview and review]
    A[Agent submission] -->|MCP| P[(SQLite pending drafts)]
    P --> R
    R -->|Approve| D[(SQLite project library)]
    D --> S
    D -->|MCP read| B[Authorized agents]
```

- **Browser** storage holds the session index, local entries, favorites and preferences. Anyone using the same browser profile and origin can see them. The search page also displays shared entries and pending submissions for the current project. The index stays out of the local server and MCP. Manual entries default to browser storage.
- **Local server** storage in `.local/library/` includes the SQLite database and client credentials. Pending drafts persist on disk. Only approved records appear in MCP reads. Rejection clears the draft body. The server keeps no separate archive of imported files, though a selected excerpt can contain the full original text.
- **Separate projects** with different data directories and ports. Defaults are `KS_PROJECT=demo` and `PORT=4173`. Changing the project name alone leaves browser records at the same origin visible. Storage is unencrypted. Use a separate OS account to protect local data.

```sh
KS_PROJECT=exporter KS_HOME=.local/exporter PORT=4180 npm run ui
```

## Development and verification

`npm test` covers the UI, parser, SQLite, HTTP and MCP stdio. Offline checks cover three configurations and six handoff directions. End-to-end verification with the real clients remains incomplete. See the [client setup and test matrix](docs/clients/README.md).

The development checks also require Python 3.11+, uv, JDK 21+, curl, shasum and tar. Run the following in a trusted checkout. Setup installs the check tools and enables repository-local Git hooks when no custom hooks are present.

```sh
./harness/setup
./harness/start
./harness/check
python3 harness/test_guardrails.py
```

[Scope](PROJECT.md) · [Architecture](DESIGN.md) · [Project rules](AGENTS.md) · [Adding checks](docs/checks.md) · [Agent access](docs/agent-access.md) · [Troubleshooting](docs/troubleshooting.md)
