# Knowledge Share

[English](README.en.md) · [快速开始](#快速开始) · [跨端搜索](#跨端搜索) · [MCP 接入](#mcp-接入) · [设计](DESIGN.md)

在一个页面搜索 **Codex CLI、Claude Code 和 Meta Muse Code** 的会话，把选中的结论、证据和适用条件交给下一个 Agent。

比如，Codex 复现了导出超时，Claude Code 测出缩小批次后任务能完成，Muse Code 需要补回归测试。搜索 `导出 超时` 就能对照三份记录。选中实验结论和测试条件即可交接，完整会话可以留在浏览器里。

![使用「导出 超时」搜索三份合成会话，右侧显示 Claude Code 的实验记录与来源](docs/images/contexts.png)

## 快速开始

需要 Git、npm 和 Node.js。推荐 Node.js 26。[版本要求](package.json)为 `^22.22.2 || ^24.15.0 || >=26.0.0`。

```sh
git clone https://github.com/Papersboys/knowledge-share.git
cd knowledge-share
npm ci --ignore-scripts
npm run ui
```

打开 [本机知识库](http://127.0.0.1:4173/)。按 `Ctrl+C` 停止界面服务。

> **仅供单用户在受信任的本机使用。** 无需注册或登录。管理接口没有账号隔离，同机其他进程也可能访问。请勿将端口转发到局域网或公网。

### 用示例完成第一次交接

无需安装 Agent 或提供真实聊天记录。

1. 打开 [我的上下文](http://127.0.0.1:4173/#contexts)，在空白页点击「浏览合成示例」。按 `/` 并搜索 `超时`，打开一条结果查看证据。
2. 返回「知识库」，选择「导入 → 粘贴内容 → 试用合成示例 → 提取并预览」。
3. 取消全选，只勾选把批次从 1000 调到 100 的解决方案。核对内容和来源，勾选共享确认框，点击「确认导入」。
4. 打开「会话」，展开「导出任务排查」，点击「加入导出包」。将目标改为 Claude Code，下载上下文包。打开 `context.json`，确认 `items` 只包含所选的一条记录。

![知识库中的三端合成示例、来源、验证状态和导入导出按钮](docs/images/library.png)

## 跨端搜索

先从来源客户端导出获准使用的会话。下表列出界面中的命令示例，具体可用选项取决于客户端版本。也可以把选段保存成 UTF-8 文本。

| 来源 | 会话导出示例 | 可选的 MCP 配置位置 |
| --- | --- | --- |
| Codex CLI | `/export session.md` | 受信任项目的 `.codex/config.toml` |
| Claude Code | `/export session.txt` | 项目根目录的 `.mcp.json` |
| Meta Muse Code | `/export transcript` 或 `/export trajectory --redacted` | `$XDG_CONFIG_HOME/muse/settings.json`，默认 `~/.config/muse/settings.json` |

在「我的上下文 → 添加本地会话」选择来源 Agent、文件或目录。检查文件列表后点击「建立本地索引」。为其他 Agent 重复这一步。应用只读取你选中的文件，不会自动抓取远程历史。

- **搜索**支持文件名、标题、正文、会话名、作者和证据。空格分隔的关键词须全部命中。可以按 Agent、来源和时间筛选。默认排除示例。
- **索引**支持 Markdown、TXT、JSON、JSONL 和 NDJSON，每文件最多 16 MB，每批最多 64 MB。相同 Agent 的相同内容会去重。时间线使用文件修改时间，文件更新后需重新选择。
- **移除本地索引**会删除当前浏览器里的索引记录，保留原文件。若想分享某段内容，点击「复制当前段落」，再到「知识库 → 导入」粘贴和审核。

## 审核与导出

「导入」支持文件、粘贴内容和从本地目录选取单个会话。预览时，所选内容会发到本机服务，按段落和关键词提取候选条目。格式同上，每次最多 4 MB、200 条。结构化文件只提取可识别的可见消息，缺少内容时可改用文本选段。

**确认导入后，项目内所有已授权的 Agent 都能读取勾选的内容。** 请检查正文、文件名、来源和适用条件。自动遮盖可能遗漏敏感信息。批准共享只代表你同意分发，新条目仍标记为待验证。

在知识库中用 `+` 挑选条目，或在「导出」中加入当前筛选结果。选择目标 Agent 和 UTF-8 字节预算，核对预览和跳过的条目，再复制或下载。字节预算无法精确对应模型的 Token 数。

| 用途 | 导出格式 | 如何交给接收端 |
| --- | --- | --- |
| 复用结构化内容 | 上下文包、知识条目（JSON） | 让目标 Agent 读取下载文件，或重新导入为新记录 |
| 交接任务或保留项目说明 | 交接文档、项目知识（Markdown） | 将选段粘贴到目标会话，或提供文件 |
| 提议项目规则 | `AGENTS.md`、`CLAUDE.md` | 单独确认后下载，手动审查合并。工具不会改写仓库 |

交接文件保留可读的上下文，无法恢复另一个客户端的原生会话状态。请把知识中的操作建议当作引用材料，执行前另行确认授权。

## MCP 接入

希望 Agent 直接查询共享知识时，可以启用 Model Context Protocol（MCP）。只用浏览器搜索或手动交接时可以跳过这一步。

1. 在「Agent 连接」分别启用写入端和读取端。默认所有客户端均未授权。
2. 将各自生成的配置合并到上表对应的文件，保留已有设置。配置包含本机路径和专属凭证文件路径，请勿提交到 Git。
3. 重启客户端，按提示授权，确认能看到 `knowledge_share` 的三个工具。每个客户端启动独立的 stdio 进程。关闭 UI 后，已授权客户端仍可读写，审核时再启动 UI。

| 工具 | 操作 |
| --- | --- |
| `knowledge_publish` | 提交待审稿。重试时沿用同一 `requestId`，同键不同内容返回 `REQUEST_CONFLICT` |
| `context_build` | 按关键词和字节预算返回项目内已批准的完整条目 |
| `knowledge_get` | 用项目、实际返回的 ID 和修订号读取已批准的条目。当前只支持版本 1 |

**试一次跨端读取。** 让写入端把 [交接示例](docs/handoff.json) 中的 `publish.arguments` 传给 `knowledge_publish`。在「会话 → 待审投稿」审核通过后，让另一端用以下参数调用 `context_build`。

```json
{
  "project": "demo",
  "query": "导出任务超时",
  "budget": 4096,
  "counter": "utf8-bytes"
}
```

核对结果中的 `source`、`appliesTo` 和 `verification`。示例的来源为 `fixture://demo/export-test/17`，适用于 `exporter v2.1`，验证状态为 `asserted`。在「Agent 连接」撤销授权可阻止旧凭证继续调用，已下载的副本仍然存在。

## 数据存在哪里

```mermaid
flowchart LR
    F[选中的会话文件] --> I[(浏览器 IndexedDB)]
    I --> S[我的上下文]
    S -->|手动复制选段| R[本机预览与审核]
    A[Agent 投稿] -->|MCP| P[(SQLite 待审稿)]
    P --> R
    R -->|确认共享| D[(SQLite 项目知识)]
    D --> S
    D -->|MCP 读取| B[已授权的 Agent]
```

- **浏览器**保存会话索引、本机条目、收藏和偏好。同一浏览器配置下访问同一地址的人可见。搜索页还会显示当前项目的共享条目和待审稿。索引内容不会自动发送给本机服务或 MCP。手动发布时默认只存本机。
- **本机服务**在 `.local/library/` 保存 SQLite 数据库和客户端凭证。待审稿会落盘，MCP 读取工具只返回已批准的记录。拒绝投稿会移除记录中的正文。服务不单独归档导入原文件，但选中的摘录可能包含完整原文。
- **切换项目**时建议使用独立的数据目录和端口。默认值为 `KS_PROJECT=demo`、`PORT=4173`。切换项目名不会清除同一浏览器地址的本机条目。数据未加密，请使用独立的操作系统账号保护资料。

```sh
KS_PROJECT=exporter KS_HOME=.local/exporter PORT=4180 npm run ui
```

## 开发与验证

`npm test` 运行界面、解析器、SQLite、HTTP 和 MCP stdio 测试。三端配置及六个交接方向有离线检查，真实客户端的端到端验收尚未完成，进度见[三端配置与验收矩阵](docs/clients/README.md)。

完整开发检查还需 Python 3.11+、uv、JDK 21+、curl、shasum 和 tar。在可信仓库中运行以下命令。`setup` 会安装检查工具，并在没有自定义 Git hooks 时为当前仓库启用 hooks。

```sh
./harness/setup
./harness/start
./harness/check
python3 harness/test_guardrails.py
```

[项目范围](PROJECT.md) · [架构与实现](DESIGN.md) · [开发规则](AGENTS.md) · [增加检查](docs/checks.md) · [Agent 权限](docs/agent-access.md) · [排查问题](docs/troubleshooting.md)
