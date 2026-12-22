# AdsPower Browser for Cursor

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
