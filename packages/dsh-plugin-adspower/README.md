# AdsPower for DeepSeek Harness

[简体中文](README.zh-CN.md)

Manage AdsPower browser profiles, inspect proxy assignments and run RPA Plus workflows from DeepSeek Harness (DSH). This bundle starts `local-api-mcp-typescript@latest` via npx over stdio. It exposes tools that can change browser data and run tasks. Enable it only in trusted profiles.

## Install

Use Node.js 20+, npx and the DSH CLI on the same computer as AdsPower. Sign in to AdsPower and enable Local API (default port 50325). Local RPA execution needs RPA Plus (default port 20409). The first launch needs network access to fetch the MCP server.

## Desktop and Web setup

Open Plugins → Installed → dsh-plugin-adspower. Paste the Local API key from AdsPower into the password field and save. DSH waits for credentials before starting MCP. The DSH credential service stores the key on the host and does not display it again. Use only a trusted host.

Leave ports blank to keep the current settings or supply both to override them. Saved values take precedence over environment variables. The MCP test checks tool discovery. Verify authentication separately with a read-only profile query. Replace the key and save again if authentication fails.

## Optional CLI configuration

From the folder containing the archive, run the following command.

```sh
dsh plugin --profile web add ./dsh-plugin-adspower-0.1.1.tgz
```

After npm publication, you can instead run `dsh plugin --profile web add dsh-plugin-adspower@0.1.1`.

## Start and verify

Supply the AdsPower Local API key through the environment of the process launching DSH. Do not paste it in chat or commit it. On macOS with zsh, run this in Terminal.

For custom ports, set either variable in the launch terminal before starting DSH. Replace the example values with your actual ports. Unset or empty variables use their respective defaults. Restart DSH after changes.

```sh
export ADSPOWER_PORT=50326
export ADSPOWER_RPA_PORT=20410
```

Start DSH with the following command.

```zsh
(
  read -rs 'ADSPOWER_API_KEY?AdsPower Local API Key: ' || exit 1
  echo
  [[ -n "$ADSPOWER_API_KEY" ]] || exit 1
  export ADSPOWER_API_KEY
  dsh web
)
```

A separately launched desktop app will not inherit this terminal variable. Once tools appear, ask DSH to list three profile names without opening any browsers, then list ten RPA processes without executing them.

## Remove

```sh
dsh plugin --profile web remove dsh-plugin-adspower
```
