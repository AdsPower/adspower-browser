# adspower-browser

AdsPower browser automation CLI for AI agents.

## Install CLI (npm)

```bash
npm install -g adspower-browser
```

After installation, you can use any of these equivalent commands:

```bash
adspower-browser
adspower
ads
```

`adspower-browser` is the original command name. `adspower` and `ads` are aliases that point to the same CLI entry.

## Install as Cursor / Agent Skill

Skills live at the repo root. Install with:

```bash
npx skills add AdsPower/adspower-browser
```

- Project scope (default): skill goes to `.cursor/skills/adspower-browser/` (or your agent’s skills dir).
- Global: add `-g` (e.g. `~/.cursor/skills/` for Cursor).

## Usage with AI Agents

Use the CLI in terminal or let the agent run it; the installed skill gives the agent context on when and how to call `adspower-browser` (profiles, groups, proxies, etc.).

## How to Run

The examples below use `ads` for brevity, but `adspower-browser` and `adspower` work the same way.

```bash
ads start -k <KEY>
```

The CLI stores the running session's API key in macOS Keychain, Windows Credential Manager or Linux Secret Service. Start and run commands under the same OS user. Linux requires an unlocked Secret Service collection on a session bus. Startup fails if secure storage is unavailable, including on headless systems without a credential service.

The PID file in `~/.adspowerCli` contains a credential reference. On upgrade, run `ads start` with a fresh key. The CLI strips the old plaintext field on the next PID file read and does not import it. Rotate any previously exposed key. Stopping the runtime removes the stored credential.

If the `ADS_API_KEY` environment variable is set, you can start the CLI directly with the following command.

```bash
ads start
```

**Two forms for `<arg>`:**

1. **Single value (shorthand)** — for profile-related commands, pass one profile ID or number:
   - `ads open-browser <profile_id>`
   - `ads close-browser <profile_id>`
   - `ads get-profile-cookies <profile_id>`
   - `ads get-browser-active <profile_id>`
   - `ads get-profile-ua <profile_id>` (single ID; a numeric token is treated as `profile_no`)
   - `ads new-fingerprint <profile_id>` (single ID; a numeric token is treated as `profile_no`)

2. **JSON string** — full parameters for any command (see Command Reference below):
   - `ads open-browser '{"profile_id":"abc123","launch_args":"..."}'`
   - Commands with no params: omit `<arg>` or use `'{}'`.

## Shell Tab Completion

The CLI supports prefix tab completion for subcommands and common flags (`-k`, `-p`, etc.) via [`@bomb.sh/tab`](https://bomb.sh/docs/tab/). Enable it once in your shell:

**macOS — zsh**

```bash
ads complete zsh > ~/.ads-completion.zsh
echo 'source ~/.ads-completion.zsh' >> ~/.zshrc
source ~/.ads-completion.zsh
```

**Linux — bash**

```bash
ads complete bash > ~/.ads-completion.bash
echo 'source ~/.ads-completion.bash' >> ~/.bashrc
source ~/.ads-completion.bash
```

On Linux login shells, ensure `~/.bashrc` is sourced (e.g. from `~/.bash_profile`).

**Linux — zsh**

```bash
ads complete zsh > ~/.ads-completion.zsh
echo 'source ~/.ads-completion.zsh' >> ~/.zshrc
source ~/.ads-completion.zsh
```

**Windows — PowerShell**

```powershell
ads complete powershell > $HOME\.ads-completion.ps1
if (-not (Test-Path $PROFILE)) { New-Item -Path $PROFILE -ItemType File -Force }
Add-Content $PROFILE '. $HOME\.ads-completion.ps1'
. $HOME\.ads-completion.ps1
```

**Windows — Git Bash**

```bash
ads complete bash > ~/.ads-completion.bash
echo 'source ~/.ads-completion.bash' >> ~/.bashrc
source ~/.ads-completion.bash
```

After setup on zsh/bash, `ads`, `adspower`, and `adspower-browser` share the same completions. On PowerShell and Git Bash, use `ads` for tab completion:

```bash
ads <Tab><Tab>      # list subcommands
ads open-<Tab>      # complete to open-browser
ads sta<Tab>        # complete to start / status
```

## Essential Commands With CLI

You can use `ads -h` or `ads <command> -h` to view the specific parameters.

### Start and stop CLI

```bash
ads start -k <KEY>                    # Start the adspower runtime
ads stop                              # Stop the adspower runtime
ads restart                           # Restart the adspower runtime
ads status                            # Get the status of the adspower runtime
```

### Browser profile – open/close

```bash
ads open-browser <profile_id>                    # Or JSON: profile_id, profile_no?, ip_tab?, launch_args?, headless?, last_opened_tabs?, proxy_detection?, password_filling?, password_saving?, cdp_mask?, delete_cache?, device_scale?
ads close-browser <profile_id>                   # Or JSON: profile_id? | profile_no? (one required)
```

### Browser profile – create/update/delete/list

```bash
ads create-browser '{"group_id":"0","user_proxy_config":{"proxy_soft":"no_proxy"},...}'  # group_id + account field required; proxy optional (defaults to no_proxy; proxyid takes priority over user_proxy_config when both given)
ads update-browser '{"profile_id":"...",...}'    # profile_id required
ads delete-browser '{"profile_id":["..."]}'     # profile_id required
ads get-recycle-bin-list '{}'                   # page?, limit? (1-100). Omit either to use the Local API backend default. Last 30 days only
ads restore-recycle-bin '{"profile_id":["id1","id2"],"group_id":"123"}'  # profile_id[] or profile_no[], group_id required
ads get-browser-list '{}'                       # CLI defaults to page=1,limit=200. Or group_id?, limit?, page?, profile_id[]?, profile_no[]?, sort_type?, sort_order?, tag_ids?, tags_filter?, name?, name_filter?
ads get-opened-browser                          # No params
```

### Browser profile – move/cookies/UA/fingerprint/cache/share/active

```bash
ads move-browser '{"group_id":"1","user_ids":["..."]}'   # group_id + user_ids required
ads get-profile-cookies <profile_id>             # Or JSON: profile_id? | profile_no?
ads get-profile-ua <profile_id>                  # Or JSON: profile_id[]? | profile_no[]? (up to 10); numeric shorthand maps to profile_no[]
ads close-all-profiles                          # No params
ads new-fingerprint <profile_id>                 # Or JSON: profile_id[]? | profile_no[]? (up to 10); numeric shorthand maps to profile_no[]
ads delete-cache-v2 '{"profile_id":["..."],"type":["cookie","history"]}'  # type: local_storage|indexeddb|extension_cache|cookie|history|image_file
ads share-profile '{"profile_id":["..."],"receiver":"email@example.com"}' # receiver required; share_type?, content?
ads get-browser-active <profile_id>              # Or JSON: profile_id? | profile_no?
ads get-cloud-active '{"user_ids":"id1,id2"}'    # user_ids comma-separated, max 100
```

### Group

```bash
ads create-group '{"group_name":"My Group","remark":"..."}'   # group_name required
ads update-group '{"group_id":"1","group_name":"New Name"}'    # group_id + group_name required; remark? (null to clear)
ads get-group-list '{}'                         # group_name?, page_size?, page?
```

### Member

```bash
ads create-member '{"user_group_id":"...","email":"alice@example.com","password":"password1","identity":4}'  # identity: 2 admin, 3 manager, 4 staff; manager optional; member only for identity 3
ads update-member '{"user_id":"...","name":"Alice"}'   # omit to keep; empty name/manager/remark/member/authorized_group can clear; do not empty email or identity
ads reset-member-password '{"user_id":"..."}'          # unbind_phone?: 0|1; new_password is in the response
ads delete-member '{"user_id":"..."}'                  # permanent, not recoverable
ads get-member-list '{}'                               # user_group_id?, user_id[]?, email[]?, page?, limit? (default 50, max 200)
ads get-member-group-list '{}'                         # page?, limit? (default 50, max 200)
```

### Application (categories)

```bash
ads check-status                                # No params – API availability
ads get-application-list '{"category_id":"123","page":1,"limit":20}'
```

### Proxy

```bash
ads create-proxy '[{"type":"http","host":"127.0.0.1","port":"8080"}]'  # top-level array; type, host, port required per item
ads update-proxy '{"proxy_id":"proxy-1","proxy_url":"https://refresh.example.com"}'
ads get-proxy-list '{}'                         # limit?, page?, proxy_id[]?
ads delete-proxy '{"proxy_id":["..."]}'        # proxy_id required, max 100
```

### Tag

```bash
ads get-tag-list '{}'  # limit?, page?, ids?
ads create-tag '{"tags":[{"name":"test","color":"darkBlue"}]}'   # name required, color?: darkBlue|blue|purple|red|yellow|orange|green|lightGreen
ads update-tag '{"tags":[{"id":"...","name":"test2","color":"yellow"}]}'                         # id required,name?, color?: darkBlue|blue|purple|red|yellow|orange|green|lightGreen
ads delete-tag '{"ids":["..."]}'        # ids required, max 100
```

### Kernel

```bash
ads get-kernel-list '{"kernel_type":"Chrome"}'  # kernel_type?:Chrome|Firefox
ads download-kernel '{"kernel_type":"Chrome","kernel_version":"..."}'   # kernel_type:Chrome|Firefox required,kernel_version required
```

### Update Patch

```bash
ads update-patch '{"version_type":"stable"}'  # version_type?:stable|beta
```

## Use CLI in Docker

copy the [`docker-compose.yml`](./docker-compose.yml)

```bash
docker-compose -f ./docker-compose.yml up -d

docker-compose exec adspower-cli /bin/bash
```


## WorkBuddy client authorization

Set `IS_WORKBUDDY=1` for every CLI invocation in this mode (the Connector injects it):

```bash
export IS_WORKBUDDY=1
ads login
ads logstatus
ads get-browser-list '{"page":1,"limit":10}'
ads logout
```

With the variable present, login/logout/logstatus replace start/stop/restart/status.
Unset it for normal runtime commands. Presence is the switch, including an empty value or `0`.
`login --loginhost https://app-wx.loginkits.com` selects an alternate authorization site;
the default is https://app.adspower.com. Login no longer accepts --base-url or starts a runtime.
The CLI prints a one-time /login URL. Open it in a browser. If the OS reports an AdsPower protocol handler, the page attempts adsPowerGlobal://auth once.
When no handler is detected, Web login asks for consent and sends the key with the one-time challenge. The CLI defaults to ports 50325 and 20409.
Desktop consent includes both actual service ports. The CLI uses a local connection identifier instead of requesting a user ID.
The callback worker survives foreground process termination,
waits five minutes, uses a random callback port and serializes login workers on port 59753.

API Keys are stored in macOS login Keychain, Windows Credential Manager, or Linux Secret Service, scoped to the
current OS user under `com.adspower.cli.client.v1`. The metadata field `userId` holds a local identifier derived from the OS home directory.
New logins replace pending requests. A desktop login can notify the Web page over a
state-checked loopback request. Closing the desktop authorization dialog or the Web-only
consent dialog cancels the request. Closing the Web launch guide leaves desktop login available.

`~/.adspowerCli/client-user.json` holds version-3 connection metadata only. A replacement key
is verified in an inactive system credential slot before an atomic file rename switches
the active slot and ports together. Version-2 secure connections remain readable and migrate
on successful reauthorization. No API key is stored in the metadata.

The native helper uses Koffi prebuilt binaries (macOS arm64/x64; Windows arm64/x64/ia32).
No compiler, PowerShell, shell command or key in process arguments is required. Keep the
`koffi` and `dbus-next` runtime dependencies and `cli/credentialWorker.js` when packaging. The workspace
explicitly disables its install script because supported targets already ship prebuilds.
Native-library load failure is an error, not an invitation to use plaintext storage.

All credential operations are noninteractive and limited to five seconds per helper call.
macOS explicitly disables Keychain UI and restores the previous policy after each operation.
Windows uses generic CredReadW/CredWriteW/CredDeleteW credentials, without CredUI calls.
Linux talks directly to an already-running `org.freedesktop.secrets` provider (for example,
GNOME Keyring) on the user's D-Bus session bus. It never calls Unlock, Prompt or CreateCollection,
and never auto-starts the provider. A returned prompt is dismissed and reported as an error.
Secrets use the protocol's encrypted DH/HKDF/AES session; unsupported encryption fails without
retrying a plain session. No API Key is placed in process arguments or plaintext files.
Run WorkBuddy and the CLI under the same OS account, with access to that account's credential
store. A locked Keychain, changed host trust, missing credential or unavailable store produces
an explicit error. This cannot guarantee successful access under every OS security policy;
it guarantees no interactive fallback. Windows generic credentials are limited to 2560 bytes.

### Linux prerequisites

- Start the CLI and WorkBuddy as the same logged-in OS user, with that user's existing
  `DBUS_SESSION_BUS_ADDRESS` (typically `unix:path=/run/user/<uid>/bus`). This implementation
  supports filesystem Unix sockets only; abstract sockets and remote/TCP buses are rejected.
- A Secret Service provider must already be running with an unlocked, persistent default
  collection. Create/unlock that collection through the desktop's credential manager before
  running noninteractive CLI commands. Do not use an unencrypted or temporary session keyring.
- The Node D-Bus transport requires no `secret-tool`, Python, or native compiler. Its optional
  `usocket` build is disabled in this workspace; filesystem sockets use Node's built-in transport.
- SSH, services and containers do not automatically inherit a desktop credential store.
  Without an explicitly configured user bus and unlocked provider, login/status/API commands
  fail. Do not run the CLI under `sudo` or substitute a different user's bus.

Linux errors include `LINUX_SESSION_BUS_UNAVAILABLE` (missing/unsupported bus),
`LINUX_SECRET_SERVICE_UNAVAILABLE` (service/transport/encrypted session failure), `LINUX_LOCKED`,
`LINUX_PERSISTENT_COLLECTION_REQUIRED`, `LINUX_NOT_FOUND`, `LINUX_AMBIGUOUS_CREDENTIAL`, and
`LINUX_INTERACTION_REQUIRED`. Timeout uses `HELPER_FAILED_OR_TIMED_OUT`. None falls back to
plaintext storage. Resolve the OS credential-store condition and retry; a missing saved key
requires `ads login` again. System-user credential storage does not isolate a key from every
malicious process already running under that user.

`logstatus` reads the system credential and metadata, exits nonzero with an error if credential
access fails, and does not probe client liveness or validate the key remotely. Business commands
also fail before calling APIs if the credential cannot be read. `logout` first deletes the current
user's system credential, then the metadata/index. Failed deletion retains metadata for retry;
it does not stop the desktop client or revoke the server API Key.

Legacy files containing apiKey are rejected, not used as fallback or silently migrated. Run
`ads login` again to replace that user's legacy file only after a successful vault write/read-back,
or `ads logout` to remove it. Files of other previously authorized users are not automatically
removed; reauthorize or remove those accounts individually. Ordinary start/stop runtime mode
is outside this client-session storage change.

Verification: `node tests/login-process-smoke.cjs` (from this package after build) uses a unique
fake account and cleans up its OS credential. Run it under the same Node executable/account
used by WorkBuddy on each supported OS. Tests cannot override OS policies or unlock a store.

Native API references: [Apple Keychain UI control](https://developer.apple.com/documentation/security/seckeychainsetuserinteractionallowed(_:)),
[Windows CredReadW](https://learn.microsoft.com/en-us/windows/win32/api/wincred/nf-wincred-credreadw),
[Linux Secret Service](https://specifications.freedesktop.org/secret-service/latest/).

Deploy the matching frontend to both the authorization site and the desktop renderer site.
The native client must forward the complete protocol URL through renderer-scheme.
The connector's unAuth maps to ads logout. Build/package locally before testing; local changes do not update npm.
