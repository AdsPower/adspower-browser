# AdsPower Browser for Cursor

## 连接设置 · Connection setup

在 Cursor 的插件管理页找到 AdsPower Browser，选择 Configure，在配置页填写密钥和端口。保存后重新加载插件，检查 MCP 状态。如果团队市场没有配置入口，请联系团队管理员检查插件的可用范围。

默认端口为 Local API 50325、RPA Plus 20409。请勿在聊天中发送密钥。可输入「测试 AdsPower 连接，只读检查 1 个环境，不开窗」。

Open Plugins → AdsPower Browser → Configure in the dashboard. Save your variables and reload the plugin. If your team controls plugin settings, contact its administrator.

Connect Cursor to your running AdsPower client through the local MCP server. This plugin provides MCP tools for browser profiles, groups, proxies and RPA workflows. It needs Node.js 18 or later and npx on the machine running the client. The first launch downloads local-api-mcp-typescript from npm using the latest tag.

## Configure the plugin

When the plugin is available in your team's marketplace, open Plugins → Configure and enter the settings from your AdsPower client. Avoid enabling a duplicate manual MCP entry.

| Variable | Required | Value |
| --- | --- | --- |
| API_KEY | Yes | Your AdsPower Local API key. Keep it out of chat and repository files. |
| PORT | Yes | Local API port on this device, default 50325 |
| RPA_PORT | No | RPA service port, default 20409 |

Check the MCP connection in Cursor settings. Ask Cursor to list the first ten browser profiles by name without opening any browsers. If the connection fails, verify the configured ports and confirm that npx is available. Review permissions before running automation or changing profile data.

## Repository layout

The repository's .cursor-plugin/marketplace.json lists this directory as a plugin source. This directory contains the plugin manifest, mcp.json, icon and license. No separate CLI or Skill installation is required.
