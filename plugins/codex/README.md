# AdsPower Browser for Codex

本插件使用 Codex 兼容清单和 `.mcp.json` 的 `env_vars`，直接通过 npx 启动 AdsPower MCP。安装前准备 Node.js 18+、npx 和同机运行的 AdsPower 客户端，开启 Local API。首次启动需要访问 npm。

## 安装 · Install

```sh
codex plugin marketplace add AdsPower/adspower-browser
codex plugin add adspower-browser@adspower
codex plugin list
```

## 环境变量 · Environment

| 变量 | 来源 | 默认值 |
| --- | --- | --- |
| API_KEY | 本机 AdsPower Local API 设置中的密钥 | 无 |
| PORT | Local API 端口 | 50325 |
| RPA_PORT | RPA Plus 端口 | 20409 |

Codex forwards these variables to the MCP process. The server supplies missing port defaults. The plugin has no automatic key form. Keep the key out of chat, source control and command history. Use a dedicated launch session because other tools may also use these generic variable names.

在 macOS 的 zsh 中按以下方式启动 Codex CLI。密钥在终端本地输入，不回显。自定义端口时修改示例中的两个数字。

```zsh
(
  read -rs 'API_KEY?AdsPower Local API Key: ' || exit 1
  echo
  [[ -n "$API_KEY" ]] || exit 1
  export API_KEY
  PORT=50325 RPA_PORT=20409 codex
)
```

## 桌面端备选配置 · Desktop fallback

从桌面图标启动的 Codex 可能无法继承终端变量。此时可在本机用户配置 `~/.codex/config.toml` 中添加下列完整同名条目，已存在时直接修改。密钥以明文保存在该文件中，请限制文件访问权限。此方式优先于插件，卸载插件后仍生效，停用时需单独移除该条目。

If the desktop app cannot inherit your shell environment, this optional user-level server overrides the plugin. Replace the example key locally and restrict file access.

```toml
[mcp_servers.adspower-local-api]
command = "npx"
args = ["-y", "local-api-mcp-typescript@latest"]

[mcp_servers.adspower-local-api.env]
API_KEY = "YOUR_LOCAL_API_KEY"
PORT = "50325"
RPA_PORT = "20409"
```

## 验证 · Verify

升级后旧版 `~/.adspower/codex-mcp.json` 不再读取。按上述一种方式迁移配置后完全退出并重新启动 Codex。输入「配置 AdsPower」获取引导，或「只读查询 1 个 AdsPower 环境，不开窗」验证实际访问。

Restart Codex and ask it to check one profile without opening a browser window. A listed MCP server alone does not establish that authentication succeeded.
