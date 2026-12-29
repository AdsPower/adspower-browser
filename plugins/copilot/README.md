# AdsPower Browser for GitHub Copilot CLI

Audit profile snapshots and triage RPA outcome CSVs locally. The two Python tools run without a network connection, AdsPower account, API key, or RPA subscription. They print JSON summaries to stdout and never modify the source files. Copilot itself and optional MCP startup can still use the network.

## Try the offline tools

Use Python 3.9+ with the standard library. From the plugin directory, run the bundled synthetic examples.

```sh
python3 skills/adspower-profile-audit/scripts/audit.py skills/adspower-profile-audit/examples/after.csv --baseline skills/adspower-profile-audit/examples/before.csv
python3 skills/adspower-rpa-triage/scripts/triage.py skills/adspower-rpa-triage/examples/outcomes.csv
```

| Skill | Example request | Expected sample results |
|---|---|---|
| [Profile audit](skills/adspower-profile-audit/SKILL.md) | Compare yesterday’s inventory with today’s and flag reassigned proxies. | Record 1 changed group and proxy. Records 1 and 2 share a proxy reference. Record 3 has no group. |
| [RPA triage](skills/adspower-rpa-triage/SKILL.md) | Group failures by first failed step, exclude duplicate reports and show pending outcomes. | Five distinct run/profile pairs, two failures at one step and one pending outcome. |
| [Connection setup](skills/adspower-setup/SKILL.md) | Check why the Local API works but RPA Plus is unavailable. | Reports each service separately without starting jobs. |

Use the original CSV locally to look up record numbers. Reports exclude profile names, identifiers, proxy values, step names and raw logs. Use a sanitized export with only the relevant fields. For data that must stay local, run the scripts directly and share only the summary.

## Install in Copilot CLI

From the repository root, install the local plugin with `copilot plugin install ./plugins/copilot`. Review the MCP package in [mcp.json](mcp.json). Remove duplicate manual AdsPower registrations before enabling the plugin.

## Optional live integration

The plugin registers `local-api-mcp-typescript@2.1.6` via npx. The host may fetch this exact npm version when it starts the server. Review package changes before updating the pin. Live calls require Node.js 18+, npx and the AdsPower desktop client with Local API enabled. Live RPA actions also need RPA Plus and appropriate permissions.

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
