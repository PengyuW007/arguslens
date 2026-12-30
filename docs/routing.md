<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# OpenCode routing

[ArgusLens](../README.md) · [Enable routing](#optional-opencode-routing) · [Routing records](#read-routing-records) · [Restore configuration](#restore-the-previous-configuration) · [Decision rules](../DESIGN.md#routing-decisions)

ArgusLens starts in **Monitor only** mode. [Checking quotas](providers.md) and [viewing tasks](desktop.md#inspect-a-task) work without this plugin.

## Tool integrations

Select **Settings** in the upper right to open **Tool integrations**. Local session history and client readings identify tools such as Codex, Claude Code and Cursor. Choose **Manage** next to a detected client to review its monitor. Use **AI provider connections** for third-party services, **Alert settings** for reminders and **About ArgusLens** for the version, source and licenses. The back button names the page you came from. Changing language, appearance or time zone keeps the current settings section and return destination.

**Manage accounts** in **Subscription & quota** shows a routing shortcut when ArgusLens finds OpenCode and a matching subscription model. If only a free model is available, use **Settings** and select **Check compatibility** beside OpenCode to review it. After installation, **Manage OpenCode routing** stays available even if detection fails. A standalone client or a saved plugin snapshot alone cannot activate the shortcut.

## Optional OpenCode routing

Routing changes the global OpenCode configuration for your user. It requires a V2 build with `session.hook` support. Manual agents and project settings can bypass the router, so charges are still possible.

1. Check that the accounts shown in ArgusLens match the ones used by OpenCode. Turn off **Use balance** in Go and automatic top-ups in Codex. Remove any older copy of the routing plugin.
2. Close OpenCode. In **Settings** open **Tool integrations** and select the action beside **OpenCode**. Review the highlighted model IDs and their sources. Decide whether to allow Big Pickle as a free fallback. Its provider may use submitted data for training. This option is off by default.
3. If no model matches, check the listed provider and model IDs in OpenCode. Select a supported model in the global configuration or use it in OpenCode, close OpenCode and choose **Rescan**. Setup requires a local match. Big Pickle only counts with explicit consent.
4. Select **Back up and enable** and confirm. ArgusLens backs up and edits `~/.config/opencode/opencode.jsonc` or `$XDG_CONFIG_HOME/opencode/opencode.jsonc`. If only `opencode.json` exists, setup stops.
5. Restart OpenCode and select `go-auto`. Look for **Plugin loaded** in **Routing records**. After a task, compare the routing events with its actual assistant messages.

The check uses the global OpenCode configuration, OpenCode call history and the last plugin snapshot. A match can be stale. It does not verify live model availability, reasoning tiers, pricing, sign-in or quota. Monitoring an account or using the standalone Codex app does not establish OpenCode compatibility.

The router classifies work into four difficulty levels. It tries Go first, then a verified Codex subscription, then the free model if allowed. When no eligible model is available, it stops the managed request. A DeepSeek model served through Go uses the Go account.

OpenCode 2.4.4 reports an empty price list for models covered by ChatGPT. ArgusLens recognizes this format only for supported Codex models on the official subscription endpoint. Existing users should restore the configuration with OpenCode closed, install the updated ArgusLens build and enable routing again to replace the plugin.

### Read routing records

Open **Settings**, select **OpenCode** under **Tool integrations**, then choose **Routing records**. The view is available even with routing off. It shows up to 200 recent log entries, newest first. Search by model or session ID suffix, or select a session suffix to fill the search box. The count shows matches against the current log sample. Clear the search to see all entries again. The column headings stay visible as you scroll.

- **Trigger** identifies a new task, subtask, delegation, continuation, retry, request check or system event. **Agent** shows the agent recorded by OpenCode.
- **Decision** shows the subscription, quota conservation, free fallback or stop. **Fallback reason** explains why the router skipped Go or Codex. For example, Go can have remaining quota but hit a rate limit. Compare the reason with **Quota snapshot** for the readings at that time. Older entries may lack a recorded reason.
- **Models** shows the provider and model. **Tier** shows the selected reasoning variant when available. Hover over the bars to compare it with the requested difficulty if they differ. Without a recorded variant the bars show the requested difficulty. Check **Task scheduling** for the actual call.

### Restore the previous configuration

Closing ArgusLens leaves the plugin installed. It can start a background quota refresh. **Before moving or uninstalling ArgusLens**, close OpenCode, open **Manage accounts** in **Subscription & quota**, select **Manage OpenCode routing** and select **Restore configuration**, and restart OpenCode. Restore first if you want to change the free fallback setting.

ArgusLens refuses to overwrite a configuration that changed after setup. If this happens, preserve your edits and compare the current file with `installed.txt` and `original.json` before reconciling changes manually. Keep the Electron user data directory private. It contains account data, configuration copies, quota snapshots, and routing logs.
