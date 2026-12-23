# AdsPower Browser for Codex

This MCP-only plugin uses Node.js 18+, npx and the latest published local-api-mcp-typescript package. Keep AdsPower running on the same machine. Disable any duplicate manual registration of adspower-local-api before testing.

## Configure this device

Create ~/.adspower/codex-mcp.json in your home directory, outside the repository. Restrict access to your account (chmod 600 on macOS/Linux). Replace the empty key with your AdsPower Local API key and confirm your local port.

```json
{
  "API_KEY": "",
  "PORT": 50325,
  "RPA_PORT": 20409
}
```

API_KEY and PORT are required. Omit RPA_PORT to use 20409. File values take priority over environment variables available to the MCP process. Never commit this file or share the key in chat.

## Install

From a local checkout run `codex plugin marketplace add "$PWD"` at the repository root. After publication on GitHub use the first command below instead. Run the remaining commands in either case.

```sh
codex plugin marketplace add AdsPower/adspower-browser
codex plugin add adspower-browser@adspower
codex plugin list
codex mcp list
```

Restart Codex and ask it to list up to ten AdsPower profile names without opening any browser. A listed server confirms registration only. Check the key and port if requests fail.

Remove the plugin with `codex plugin remove adspower-browser@adspower`. Delete the local settings file separately if no longer needed.
