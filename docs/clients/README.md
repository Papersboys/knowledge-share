# 三端兼容与验收

Codex CLI、Claude Code、Meta Muse Code 都是首版必测客户端。每端既能发布，也能读取。首版用本地 MCP stdio，服务名统一为 `knowledge_share`。每个客户端启动独立的适配器进程，连接同一后端。任何一端退出都不能清空共享记录。

## 客户端配置

优先复制本地 UI「Agent 连接」中生成的配置，其中包含绝对路径和客户端专属凭证文件路径。下表模板仅展示格式，如单独使用需在 PATH 中安装本仓库的 knowledge-share-mcp 命令并设置 KS_CREDENTIAL 指向对应凭证文件。不要将这些文件直接覆盖到现有配置。Muse 模板的 required 模式会在服务不可用时阻止启动，界面生成的配置使用 optional。

| 客户端 | 最小示例 | 联调时的配置位置 | 官方说明 |
|---|---|---|---|
| Codex CLI | [codex.toml](codex.toml) | 受信任项目的 `.codex/config.toml` | [Codex MCP](https://developers.openai.com/codex/mcp/) |
| Claude Code | [claude.json](claude.json) | 项目根目录的 `.mcp.json`，按客户端提示授权 | [Claude Code MCP](https://code.claude.com/docs/en/mcp) |
| Meta Muse Code | [muse.json](muse.json) | 用户的 `$XDG_CONFIG_HOME/muse/settings.json`，默认 `~/.config/muse/settings.json` | [Muse 设置](https://dev.meta.ai/docs/muse-code/configuration) · [Muse MCP](https://dev.meta.ai/docs/muse-code/extending) |

凭证由各自的受信任启动环境提供。测试用独立凭证，禁止使用客户端名、进程参数中的身份声明或模型传入的角色授权。适配器只向 stdout 写 MCP 消息。诊断写 stderr，省略令牌与知识正文。

## 通用工具协议

- 服务端 tools/list 必须公布 `knowledge_publish`、`knowledge_get` 和 `context_build`。客户端本地工具前缀不进入服务端名称。发布为写操作，其余两项为只读。
- 仅依赖工具调用。把紧凑 UTF-8 JSON 放入 MCP 文本内容，客户端可另取等价的 structuredContent。两种表示不能有语义差异。预算只计算一份业务 JSON。
- [交接示例](../handoff.json) 的 directions 每项依次为写入端和读取端。每轮用全新的测试项目或隔离数据库，分别给两端分配 agent-a 和 agent-b 身份。agent-c 是额外的跨项目身份，与 Muse 无关。只把 arguments 交给工具。

## 首版发布条件

| 写入端 ↓ / 读取端 → | Codex CLI | Claude Code | Meta Muse Code |
|---|---|---|---|
| Codex CLI | — | 待实测 | 待实测 |
| Claude Code | 待实测 | — | 待实测 |
| Meta Muse Code | 待实测 | 待实测 | — |

每个方向独立执行，记录服务提交号、客户端版本、方向、日期和脱敏断言结果。客户端或协议升级后重跑相关方向。任何一个方向缺失、跳过或失败时，都不能宣布三端兼容。

1. 在两个真实客户端检查工具发现。写入端发布示例，重复同请求，确认只有一个版本。记录真实 id 和 revision，替换示例中的占位值。
2. 确认读取端不可见待审稿，在「会话 → 待审投稿」审核通过。关闭写入端，重启服务。在没有原始聊天的读取端调用 knowledge_get，按版本核对 expected.items[0]，作者替换为实际凭证绑定的身份。用 context_build 查询并核对示例核心字段（实现额外返回标题、类型及来源 Agent），包含原作者、中文结论、来源、适用范围及验证状态。
3. 在同一读取端分别测试 16 字节和 1 字节预算。换用跨项目身份并测试撤权，确认搜索为空、按 ID 读取与不存在不可区分。
4. 比对服务端实际返回的 JSON，不能只看模型自然语言回复。保留脱敏结果，禁止保留原始聊天和凭证。

`./harness/checks/40-client-contract` 仅验证配置样例、六个方向和示例数据的一致性。真实联调必须另行进行。
