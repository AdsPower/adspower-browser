# AdsPower Browser for GitHub Copilot CLI

Manage local browser profiles, proxy assignments and RPA workflows. Requires a Copilot CLI version supporting Agent Plugins 1.0, Node.js 18+ with npx, and an AdsPower desktop client with Local API enabled. Start RPA Plus for RPA operations.

From the repository root, install the local plugin with `copilot plugin install ./plugins/copilot`. Review the MCP package in [mcp.json](mcp.json). Remove duplicate manual AdsPower registrations before enabling the plugin.

Launch Copilot from a dedicated shell with API_KEY available to the MCP subprocess. In Bash or Zsh, use a subshell so the key is discarded on exit.

```sh
(
  printf 'AdsPower Local API key: '
  read -rs API_KEY || exit 1
  printf '\n'
  [ -n "$API_KEY" ] || exit 1
  export API_KEY PORT=50325 RPA_PORT=20409
  copilot
)
```

Adjust the ports for your device. Only run trusted plugins in this session because child processes may inherit the variables. Never send the key to chat. Check `/mcp` and request a read-only connection check. If the client filters inherited variables, configure the server in the client's local MCP settings with private credentials and disable the duplicate registration.
