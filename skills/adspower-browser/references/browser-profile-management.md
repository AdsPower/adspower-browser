# Browser Profile Management

`open-browser`, `get-browser-active`, and `close-browser` default to `open_mode: "local"`. Set `open_mode` to `cloud` on each cloud call for the same profile.

- Replace `abc123` and `def456` with profile IDs from the user or `get-browser-list`. Pass the same JSON objects to MCP. The client resolves `profile_no` internally. Use strings to preserve leading zeros and JSON for numeric profile IDs.
- Before cloud operations or combined lists, verify that both the client and your CLI or MCP server support them. Older clients may ignore the mode and act locally. `check-status` only confirms connectivity.
- After an open or close timeout, check the profile in the same mode. Avoid automatic retries or switching to local.

**open-browser** — Open the browser (environment/profile).

- **profile_id** (optional): Unique profile ID, generated after creating profile.
- **profile_no** (optional): Profile number.
- One of **profile_id** or **profile_no** is required. If both are provided, **profile_id** takes priority.
- **ip_tab** (optional): `'0'` | `'1'`, default 0. Whether to open the IP detection page.
- **launch_args** (optional): Chrome launch args or startup URL.
- **headless** (optional): `'0'` | `'1'`. Launch the browser in headless mode when supported.
- **last_opened_tabs** (optional): `'0'` | `'1'`. Restore the last opened tabs when reopening the profile.
- **proxy_detection** (optional): `'0'` | `'1'`. Open the proxy detection page after launch.
- **password_filling** (optional): `'0'` | `'1'`. Enable filling saved passwords in the launched browser.
- **password_saving** (optional): `'0'` | `'1'`. Enable saving passwords in the launched browser.
- **delete_cache** (optional): `'0'` | `'1'`, default 0.
- **cdp_mask** (optional): `'0'` | `'1'`, default 0. Whether to mask CDP detection.
- **device_scale** (optional): Device scale factor for the launched browser window.

For cloud launches, the profile identifier and `open_mode` are sufficient. Only local launches infer `headless` from the host. Up to 10 cloud sessions can run concurrently.

```bash
ads open-browser '{"profile_id":"abc123","open_mode":"cloud"}'
```

- The backend checks for conflicts between local and cloud launches. If the backend rejects a launch, report the error without retrying or falling back to local mode.
- The client checks the cloud session before starting the profile. It reuses a `running` session and returns an error for `opening` or `closing`. It starts a new session only when none matches.
- A successful cloud open returns `profile_id` and `status: "running"`. Use `runtime_id` to identify the session and `started_at` for its start time. A reused session may also include `duration_seconds`. No additional status check is needed to confirm startup.
- Use `connect_url` for the viewer and `ws.puppeteer` for automation. Keep both URLs intact and omit them from logs and summaries. Closing the viewer leaves the session running.

**close-browser** — Close the browser.

- **profile_id** (optional) or **profile_no** (optional): One required. The profile to stop.
- For cloud profiles, call `close-browser` directly with `open_mode: "cloud"` and a profile identifier. The client finds the current session. Omit `runtime_id` and `session_id`.
- For `running` or `opening`, the client uses the session's `runtime_id` to request closure. The backend decides whether to accept a stop during startup.
- For `closing`, the client returns `profile_id`, `runtime_id`, and `status` without sending another stop request. If no session matches, report the client's error.
- The tool returns the client's `data` unchanged on success. An empty object `{}` does not confirm that closure, data sync, or billing has finished.

```bash
ads close-browser '{"profile_id":"abc123","open_mode":"cloud"}'
```

**create-browser** — Create a browser.

- **group_id** (required): Numeric string; use `"0"` for Ungrouped. Get list via get-group-list.
- **user_proxy_config** (required when **proxyid** is not provided): Inline proxy config (see [user-proxy-config.md](user-proxy-config.md)). For **create-browser**, if the user does not specify a proxy, set this field to `{"proxy_soft":"no_proxy"}`. When **proxyid** is present, this field is ignored.
- **proxyid** (optional): Saved proxy ID or `"random"`. Takes priority over **user_proxy_config**; when provided, **user_proxy_config** may be omitted.
- **name** (optional, max 100): Account name.
- **platform** (optional): Platform domain, e.g. facebook.com.
- **remark** (optional, max 1500): Remarks.
- **tabs** (optional): URLs to open on startup, e.g. `["https://www.google.com"]`.
- **repeat_config** (optional): String. Deduplication switch. Must be exactly one of `0`, `2`, `3`, or `4`, for example `0`.
- **ignore_cookie_error** (optional): `'0'` | `'1'`. Handle cookie verification failures.
- **ip**, **country**, **region**, **city** (optional). Use a lowercase two-letter country code such as `us`, `gb`, or `jp` for **country**.
- **ipchecker** (optional): `'ip2location'` | `'ipapi'` | `'ipfoxy'`. IP query channel.
- **category_id** (optional): Use get-application-list to get list.
- **profile_tag_ids** (optional): Array of tag IDs, max 30 tags per profile.
- **platform_account** (optional): Structured platform account metadata object:
  - **domain_name** (required): Platform domain name, for example `facebook.com`.
  - **login_user** (required): Platform login user, for example a shop username or login email.
  - **password** (optional): Platform account password.
  - **fakey** (optional): 2FA key for online 2FA code generators.
- **fingerprint_config** (optional): Browser fingerprint config; see [fingerprint-config.md](fingerprint-config.md).

- **random_fingerprint** (optional): String `"0"` (disabled, API default) or `"1"` (enabled). Pass at the top level, alongside **fingerprint_config**; omitted values are not sent.

**update-browser** — Update the browser.

- **profile_id** (required): The profile id of the browser to update.
- **platform**, **tabs**, **cookie**, **username**, **password**, **fakey**, **ignore_cookie_error** (`'0'`|`'1'`), **group_id**, **name** (max 100), **remark** (max 1500), **country** (lowercase two-letter code such as `us`, `gb`, or `jp`), **region**, **city**, **ip**, **ipchecker** (`'ip2location'` | `'ipapi'` | `'ipfoxy'`), **category_id**, **user_proxy_config** (see [user-proxy-config.md](user-proxy-config.md)), **proxyid**, **fingerprint_config** (see [fingerprint-config.md](fingerprint-config.md)), **launch_args**, **profile_tag_ids** (array, max 30), **platform_account** (`domain_name` 和 `login_user` 必填，`password` / `fakey` 可选), **tags_update_type** (`'1'` replace all tags, `'2'` append and truncate to 30) (all optional).

- **random_fingerprint** (optional): String `"0"` (disabled, API default) or `"1"` (enabled). Pass at the top level, alongside **fingerprint_config**; omitted values are not sent.

**delete-browser** — Delete the browser(s).

- **profile_id** (required): Array of profile ids to delete.

**get-recycle-bin-list** — List profiles deleted in the last 30 days that the caller can see.

- **page** (optional): Page number. Omit it to use the Local API backend default.
- **limit** (optional): 1–100. Profiles per page. Omit it to use the Local API backend default.
- Response items include `profile_id`, `profile_no`, `name`, `group_name`, `remark`, and `delete_time` (unix seconds).

**restore-recycle-bin** — Restore one or more deleted profiles into a group.

- **profile_id** (optional): Non-empty array of profile IDs, e.g. `["id1","id2"]`.
- **profile_no** (optional): Non-empty array of numeric strings, e.g. `["338","339"]`.
- Provide at least one of these arrays. If both are provided, **profile_id** takes priority.
- **group_id** (required): Numeric string. Target group after restore. Use get-group-list to choose a group the caller can use. `"0"` is ungrouped.
- Package quota, daily restore limit, and group permission failures are returned by the Local API.

**get-browser-list** — Get the list of browsers.

- **group_id** (optional): Numeric string; query by group ID; empty searches all groups.
- **limit** (optional): 1–200. Profiles per page. The Local API defaults to only **1** when omitted, so the CLI injects `limit=200` for you; pass an explicit value to override.
- **page** (optional): Page number. The CLI injects `page=1` when omitted.
- **profile_id** (optional): Array, e.g. `["h1yynkm","h1yynks"]`.
- **profile_no** (optional): Array, e.g. `["123","124"]`.
- **sort_type** (optional): `'profile_no'` | `'last_open_time'` | `'created_time'`.
- **sort_order** (optional): `'asc'` | `'desc'`.

- **tag_ids** (optional): Tag IDs to filter environments by tags.
- **tags_filter** (optional): `'include'` (default) | `'exclude'` for tag match mode.
- **name** (optional): Environment name keyword.
- **name_filter** (optional): `'include'` (default) | `'exclude'` for name match mode.

Pagination & bulk operations:

- The response includes `page`, `page_size`, `total_count`, and `total_pages`. Use them to tell whether you have the full set.
- The CLI already defaults to `page=1, limit=200`, so a single call returns up to 200 profiles. Do not assume the first profile is the whole result unless the user asked for one.
- If `total_pages > 1` (more than 200 matches), request the next page with the same filters and `page + 1`, repeating until you have collected every page.
- For "operate on all environments in a group / matching a filter" tasks, collect all pages first, then iterate over every returned `profile_id`.

**get-opened-browser** — Get the list of opened browsers.

- **type** (optional) defaults to `local` for this device. Use `cloud` for cloud sessions or `all` for both.
- Match profiles in `list` by `user_id` (the profile ID). Local-only results omit `type`. For `all`, select the intended `type` before matching the profile. If either source fails, the combined query returns an error.
- Cloud entries include only `running` sessions. A missing profile does not confirm closure because `opening` and `closing` sessions are also absent.
- Cloud entries use `user_id` in place of `profile_id` and add `type: "cloud"`. They retain the other fields from a single cloud status query, including `runtime_id`, `status`, `started_at`, and `duration_seconds` when available.
- Use `connect_url` for the viewer and `ws.puppeteer` for CDP when available. Preserve both URLs exactly, including their encoded query parameters. Keep signed URLs out of logs, error messages, and summaries.

```bash
ads get-opened-browser '{"type":"cloud"}'
ads get-opened-browser '{"type":"all"}'
```

**move-browser** — Move browsers to a group.

- **group_id** (required): Numeric string. Target group id; use get-group-list to get list.
- **user_ids** (required): Array of browser profile ids to move.

**get-profile-cookies** — Query cookies of the specified profile. One profile per request.

- **profile_id** (optional) or **profile_no** (optional): One required.

**get-profile-ua** — Query User-Agent of specified profiles. Up to 10 per request.

- **profile_id** (optional): Array. Or **profile_no** (optional): Array. At least one element required.
- CLI shorthand accepts one token: non-numeric input maps to `profile_id: ["..."]`, numeric input maps to `profile_no: ["..."]`.

**close-all-profiles** — Close all opened profiles on the current device.

- No parameters.

**new-fingerprint** — Generate a new fingerprint for specified profiles. Up to 10 per request.

- **profile_id** (optional): Array. Or **profile_no** (optional): Array.
- CLI shorthand accepts one token: non-numeric input maps to `profile_id: ["..."]`, numeric input maps to `profile_no: ["..."]`.

**delete-cache-v2** — Clear local cache of specific profiles. Ensure no open browsers when using.

- **profile_id** (required): Array of profile ids.
- **type** (required): Array of `'local_storage'` | `'indexeddb'` | `'extension_cache'` | `'cookie'` | `'history'` | `'image_file'`.

**share-profile** — Share profiles via account email or phone. Max 200 per request.

- **profile_id** (required): Array.
- **receiver** (required): Account email or phone number, no area code.
- **share_type** (optional): 1 for email (default), 2 for phone number.
- **content** (optional): Array of `'name'` | `'proxy'` | `'remark'` | `'tabs'`. Shared content.

**get-browser-active** — Get active browser profile information.

- **profile_id** (optional) or **profile_no** (optional): One required.
- Local mode checks one profile. Cloud mode also accepts comma-separated IDs or numbers in one field without empty entries.

```bash
ads get-browser-active '{"profile_id":"abc123","open_mode":"cloud"}'
ads get-browser-active '{"profile_id":"abc123,def456","open_mode":"cloud"}'
```

- A single cloud query returns one object. A batch query returns an object with a `list` in request order. Each requested profile has an entry, even when no sessions match.
- If the profile ID is known but no session matches, the entry contains only `profile_id` and `status: null`. An unresolved number in a batch returns `profile_no` with leading zeros preserved and `status: null`. A single unresolved profile number returns an error.
- A null status alone cannot tell you whether the profile exists, you have access, or the session has stopped.
- For a matching session, `profile_id` identifies the profile and `runtime_id` identifies this run. Cloud queries preserve the backend's `status`, such as `opening`, `running`, or `closing`.
- Before reconnecting, call `get-opened-browser` with `type: "cloud"` or query the cloud profile individually. Verify that `status` is `running`, `runtime_id` matches the original session, and `ws.puppeteer` is available.
- `started_at` gives the session start time. `duration_seconds` gives the elapsed time in seconds.
- In both single and batch results, use `connect_url` for the viewer and `ws.puppeteer` for CDP automation when available. Pass each URL unchanged, including all query parameters. Keep signed URLs out of logs and summaries.

**get-cloud-active** — Check cross-device profile usage by user_ids. Up to 100 per request.

- **user_ids** (required): Comma-separated profile IDs string, max 100. Unique profile ID generated after creating profile.
- Multi-device mode can hide usage. For cloud browser sessions, use `get-browser-active` with `open_mode: "cloud"`.
