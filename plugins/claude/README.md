# AdsPower Browser for Claude Code

Use Claude Code to list browser profiles, inspect groups and check automation workflows through the AdsPower Local API. Keep AdsPower running on the same machine as Claude Code. Install Node.js 18 or later with npm and npx. The plugin starts the latest published local-api-mcp-typescript package using npx, so first launch requires registry access.

## Install

From the repository root, test the local marketplace before release.

```sh
claude plugin marketplace add ./
claude plugin install adspower-browser@adspower
```

Once the marketplace is on the default GitHub branch, use
`claude plugin marketplace add AdsPower/adspower-browser` instead of the first command.
If you already configured this MCP server manually, enable only one integration.

## Configure and verify

Open the plugin in Claude Code using `/plugin configure adspower-browser@adspower`. Enter the values for this device when prompted.

| Setting | Required | Where to find it |
| --- | --- | --- |
| API_KEY | Yes | AdsPower Local API settings. Use the sensitive input and keep the key out of chat and Git. |
| PORT | Yes | Local API port, default 50325 |
| RPA_PORT | No | RPA service port, default 20409 |

Restart Claude Code and check the connection with `/mcp`. Try “List my first ten AdsPower browser profiles. Show names only and leave all browsers closed.” Review permissions before allowing changes to profiles or running workflows.

If the server fails to start, check that `npx --version` works in the same environment. For connection errors, check the client and port. For authorization errors, verify the API key against the active account.

## Update or uninstall

```sh
claude plugin marketplace update adspower
claude plugin update adspower-browser@adspower
```

To remove the plugin, run `claude plugin uninstall adspower-browser@adspower`.
