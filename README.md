# ArgusLens

ArgusLens is a desktop monitor for OpenCode V2. It shows which models handled a task, how many tokens they used, and how much subscription quota remains. Version 0.1.0 is a preview. New installations start in **Monitor only** mode.

See [Project_SSOT.md](Project_SSOT.md) for the date and details of each project change.

## Start on Windows

Run OpenCode V2 at least once to create its local database. If you have a Windows preview installer, run it and open ArgusLens. Preview builds may be unsigned.

To run from a checkout, use Node.js 24 and npm in the repository root.

```sh
npm install
npm start
```

The app reads local sessions without API keys. While open, it also checks quotas at startup and once a minute. It tries the local Codex CLI and queries Go and DeepSeek if their keys are available. These checks do not send prompts or project files.

## Interface language

Select **English** or **中文** in the upper-right corner. ArgusLens starts in Chinese and remembers your choice. Switching keeps the current page, filters and unsaved form values. Session content and model identifiers remain unchanged.

## Inspect a task

1. Open **Task scheduling**. The default **All sessions** view totals calls and tokens across the entire local database, including child sessions. The model breakdown covers the same history. The timeline previews up to 200 calls from the 200 most recently updated sessions. Select a title to open the session, or search the recent list by title or directory. Select **All sessions** to clear the filters and return to the totals.
2. Select a session and choose a turn or **All turns**. The six cards, **Model call breakdown** and timeline follow that selection. Each child has its own totals. Follow a delegation to inspect the child or return to its parent. Links outside the latest 200 sessions are unavailable.
3. Check **Model calls** for the number of assistant messages recorded by OpenCode. The breakdown groups those calls by provider, model and reasoning tier, with the most frequent combinations first. A dash means a field was missing. **Planned** timeline entries match routing decisions by session ID suffix and time, so the association is approximate. Only **Actual** calls contribute to the totals.

Input tokens measure prompts and context. Output tokens cover replies and tool calls. Reasoning tokens track internal reasoning. Cache reads measure context reused from the cache, and cache writes measure context saved for later use. Missing counts appear as zero. Recorded costs are estimates from session data and may differ from your bill.

If the database cannot be read, check that OpenCode uses the V2 schema and that both apps share the same home directory and `XDG_DATA_HOME`. The default database is `~/.local/share/opencode/opencode.db`.

## Check account usage

In **Subscription & quota**, open **Account connection settings**, enter a Go or DeepSeek API key and select **Save and sync**. ArgusLens encrypts each key with Electron `safeStorage` and stores it in the app's local user data directory. The field clears after saving. **Saved locally** means the key file exists on this device. Check the account row to see whether the query succeeded.

Select an account row to see reset times or balances by currency. Up to three accounts expand by default. Larger lists start collapsed. ArgusLens remembers your choices on this device.

Leave a field blank to keep its existing key. To delete a key, leave its field blank, select its removal checkbox, and save. Use **Sync now** to refresh all three accounts.

| Account | Setup | What the row shows |
| --- | --- | --- |
| OpenCode Go | Enter a Go API key. | The lowest remaining percentage across the five-hour, weekly, and monthly windows. |
| Codex | Install the Codex CLI and sign in with your subscription. | Remaining Codex quota reported by the CLI. ChatGPT web limits are separate. |
| DeepSeek API | Enter a direct DeepSeek API key. | Paid and granted balances by currency. The router never uses this account. |

## Optional global routing

Routing changes the global OpenCode configuration for your user. It requires a V2 build with `session.hook` support. Manual agents and project settings can bypass the router, so charges are still possible.

1. Check that the accounts shown in ArgusLens match the ones used by OpenCode. Turn off **Use balance** in Go and automatic top-ups in Codex. Remove any older copy of the routing plugin.
2. Close OpenCode. In **Subscription & quota**, open **Routing settings** and decide whether to allow Big Pickle as a free fallback. Its provider may use submitted data for training. This option is off by default.
3. Select **Back up and enable** and confirm. ArgusLens backs up and edits `~/.config/opencode/opencode.jsonc` or `$XDG_CONFIG_HOME/opencode/opencode.jsonc`. If only `opencode.json` exists, setup stops.
4. Restart OpenCode and select `go-auto`. Look for **Plugin loaded** in **Routing records**. After a task, compare the routing events with its actual assistant messages.

The router classifies work into four difficulty levels. It tries Go first, then a verified Codex subscription, then the free model if allowed. When no eligible model is available, it stops the managed request. A DeepSeek model served through Go uses the Go account.

### Restore the previous configuration

Closing ArgusLens leaves the plugin installed. It can start a background quota refresh. **Before moving or uninstalling ArgusLens**, close OpenCode, open **Routing settings** and select **Restore configuration**, and restart OpenCode. Restore first if you want to change the free fallback setting.

ArgusLens refuses to overwrite a configuration that changed after setup. If this happens, preserve your edits and compare the current file with `installed.txt` and `original.json` before reconciling changes manually. Keep the Electron user data directory private. It contains account data, configuration copies, quota snapshots, and routing logs.

## Development

| Command | Result |
| --- | --- |
| `npm test` | Runs offline policy, mock hook, SQLite, quota, and change record tests. |
| `npm run compile` | Bundles the main process, preload bridge, and React UI with esbuild. |
| `npm start` | Compiles and launches Electron with the current user's data. |
| `npm run packapp` | Tests, compiles, and packages the current platform into `dist/` without publishing. Windows uses NSIS and macOS uses DMG. |

The [packaging workflow](.github/workflows/package.yml) runs manually or on pushes that change the workflow file. It uploads the Windows installer as `ArgusLens-windows` for seven days.

### Commit checks

Run `npm run hooks:install` once in a new checkout to point Git at `.githooks`. If you already use custom hooks, integrate the tracked hooks into your existing setup instead. Git does not enable repository hooks when cloning.

For every commit, add a dated heading and a specific bullet at the top of the [change history](Project_SSOT.md#change-history). Stage the file with your other changes. The pre-commit hook runs automatically. Use `npm run check:ssot` to check the staged version manually. The date must match the committer's local calendar date.

For a merge commit, use `git merge --no-commit`, retain both histories, add an entry for the merge, stage the result, and run `git commit`. The merge hook pauses automatic merge commits for this step. Fast-forward updates create no new commit.

The [change record workflow](.github/workflows/check-ssot.yml) checks each commit on branch pushes and pull requests, including commits made without hooks. Reviewers should compare the description with the diff to verify its accuracy.

Use English for all future project contributions. See [AGENTS.md](AGENTS.md) for contributor instructions and [DESIGN.md](DESIGN.md) for architecture, routing behavior, and storage details.
