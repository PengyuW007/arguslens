# ArgusLens

ArgusLens is a desktop monitor for OpenCode V2, Codex, Qwen Code, MiniMax Code and DeepSeek Harness. It shows which models handled a task, how many tokens they used, and how much subscription quota remains. Version 0.1.0 is a preview. New installations start in **Monitor only** mode.

See [Project_SSOT.md](Project_SSOT.md) for the date and details of each project change.

## Desktop account and sync

The Mac and Windows installers include the public ArgusLens connection settings. Launch the app normally, even if you previously used a launcher script.

Choose **English** or **中文** under **ArgusLens → Language**. Sign-in, registration, device settings, usage details and sync messages follow that choice. The return page after browser sign-in also uses your selection. External sign-in sites control their own language. Provider IDs, device and session identifiers, and email addresses keep their original spelling.

Open **ArgusLens** at the top left on each computer. On a supported desktop, review the sharing details and choose **Sign in and sync this computer**. Use the same account on Mac and Windows. The first transfer starts after device verification. The desktop shows **Pending** until it receives its own new snapshot. Choose **Use locally only** to skip sign-in or **Sign in to view only** to read without sharing.

The [enrollment service](supabase/desktop-enrollment.md) and a supporting desktop build must be available first. Each computer creates and keeps its own signing key. No administrator approval or manual key setup is required. Existing Mac registrations and historical Windows readings remain available. After upgrading Windows, sign out of the old session and choose **Sign in and sync this computer**. The new installation gets a separate device ID.

Use **Continue with GitHub** or **Continue with Google** in your system browser, or choose **Continue with email** and enter your email and password. For a new email account, choose **Create account** and then **Continue with email**, set a password of at least eight characters, follow the confirmation link once and return to sign in. If you chose view-only access, open **Manage account** and choose **View synced data**. To publish from this computer later, sign out and choose **Sign in and sync this computer**. Keep the source app open for new readings. A new login can reuse a valid device key for the same account. Stopping sync or signing out requires an explicit choice to share again.

The account dialog opens with a combined summary. The panel below your email shows the data source and this computer’s sync status. With multiple devices, open **All devices** to limit provider readings and today’s usage to one device. Choose **All devices** again to restore the summary. Press Esc while the device list is open to close it without changing the selection or closing the account dialog. The filter does not affect sync or device verification. Expand a provider for reset and identity details. The bottom bar keeps **Sign out** on the left and sync controls on the right. **Refresh** exchanges the latest local readings immediately. Provider checks run separately. The app retries every minute while sync is enabled. The last successful exchange time is local to this run. Readings older than three minutes show **Stale**. **Today’s usage** includes calls, tokens and estimated USD from midnight in your selected time zone through the latest synced activity. Switching zones recalculates the summary for the selected source or all devices. Identical hourly call and token totals for a provider count once after date filtering. See [design limitations](DESIGN.md#desktop-sync) for overlapping histories.

**Stop sync** stops transfers on this computer and clears the view. **Sign out** also removes its saved session. Both leave the last uploaded snapshot available to other devices. Reconnect and sign in with the same account to replace it. An administrator can delete rows by owner and device after stopping sync. Offline sign-out cannot guarantee server revocation.

### Use a different Supabase project (optional)

1. Use a dedicated Supabase project. Apply [the desktop migration](supabase/migrations/20261225020000_desktop.sql), [the reader migration](supabase/migrations/20261225031244_mobile_reader.sql) [the Mac migration](supabase/migrations/20261225035216_mac_device_keys.sql) and [the usage details migration](supabase/migrations/20261225051000_task_calls.sql) in that order, skipping migrations already applied. Review the [enrollment migration and verifier rollout](supabase/desktop-enrollment.md) before upgrading either platform. The enrollment migration disables the previous Windows upload path. Enable the Data API for the public schema. Verify row security and the authenticated grants before distributing configuration.
2. Enable email and password registration with email confirmation. Use the Confirm signup template with a link to `{{ .ConfirmationURL }}` and a trusted HTTPS Site URL. Allow simultaneous sessions. Enable GitHub and Google in Supabase Auth. Register the project's Auth callback (`https://PROJECT-REF.supabase.co/auth/v1/callback`) with each provider and keep provider secrets in Supabase. Add exactly `http://127.0.0.1:48929/auth/callback` to the Supabase redirect allowlist. Leave that port free on the desktop. No paid service is required by the client. Check sender restrictions and quota limits before inviting users.
3. Set both process environment variables from [the configuration template](supabase/desktop.env.example) on each desktop before launch. Use the project's HTTPS URL without a trailing slash and its publishable key. Never distribute service-role keys or secret keys. The app does not load dotenv files. Fully restart the app after changing the environment. Setting either variable overrides both bundled values. An incomplete pair disables sign-in. Unset both to restore the built-in service.
4. Verify with two test users. Sign in on two installations with one email and confirm both devices appear. Switch one to the second email and confirm the first user's devices disappear and its key cannot publish for the second account.

Run `bash scripts/test-desktop-local.sh` from the repository root with Docker Desktop, Node 24 and OpenSSL for an isolated service test. It uses ports 48925–48927 and 48929, disposable Postgres, GoTrue, Mailpit and PostgREST, synthetic accounts and a local substitute for the Supabase gateway and external identity provider. Run `npm run compile` and `node_modules/.bin/electron tests/desktop-ui.mjs` for the mock dialog checks.

The script pulls public images from Docker Hub without requiring an AWS account. Mailpit, GoTrue and PostgREST use pinned versions and manifest digests. Postgres follows the latest 17.x patches. A transient pull failure gets at most two retries after 5 and 10 seconds. On failure, check the image name and error category in the log. Resolve access, quota or digest issues before trying again. `npm test` exercises the pull and cleanup paths offline using Bash (Git Bash on Windows).

See the [mobile read contract](supabase/mobile-read.md) for rollout, enrollment, verification and limitations. The [platform diagnostics](supabase/mobile-read.md#diagnostics) check local prerequisites only.

## Usage values

Desktop and mobile follow the same rules in English and Chinese. **Compact** values fit in charts and tables. **Details** use comma grouping without abbreviations. The table below also applies to hover and focus hints, accessible labels and copy confirmations. **Copy** writes the original number without grouping, currency or a percent sign.

| Value | Compact | Detail |
| --- | --- | --- |
| Counts, tokens and limits | Use K, M, B and T from 1,000. Keep at most two decimal places, drop trailing zeros and promote rounded values to the next unit. | Show every integer digit. For example, 26.97M can expand to 26,970,827 and 1M to 999,995. |
| Fractional credits | Follow the count rules. Show a positive value below 0.01 as `<0.01`. | Keep up to eight decimals. |
| USD and CNY totals, estimates, balances and budgets | Use two decimals below 1,000 and the same abbreviations as counts for larger amounts. | Keep two decimals. For example, 117.7122044 displays as 117.71 everywhere. Copy and exports preserve all seven decimal places. |
| Nonzero USD and CNY amounts below one cent in magnitude | Show `<0.01` or `−(<0.01)` for debt. | Keep the same signed indicator. |
| Model prices per million tokens | Keep up to six decimals below 1,000 and abbreviate larger prices. | Keep up to eight decimals. A quoted zero stays 0. |
| Quota percentages, shares and hit rates | Keep up to two decimals, with two for cache hit rates. Use `<0.01%` and `>99.99%` near the endpoints. | Keep up to four decimals. Use `>99.9999%` just below 100%. |
| Cost change | Use up to two decimals and show the direction of a nonzero change, even below 0.01% in magnitude. | Keep up to four decimals. Changes can exceed 100%. |
| Average response time | Show seconds with up to two decimals and the same abbreviations as counts. | Show seconds with up to two decimals. Both views show `<0.01` for positive times below 0.01 seconds. |

For USD and CNY totals and balances, a priced zero appears as 0.00. A dash means a missing value or no known price. Tiny model prices, fractional credit details and percentage details use scientific notation with up to three significant digits below the last decimal place. Page ranges and time windows keep their full integer digits with comma grouping. Clocks and countdowns keep their time units. Other currencies, provider text and editable thresholds keep their supplied values and units.

On mobile, tap a balance or quota with a chevron to expand its details in place. For dotted values, hover, focus or tap to open a popover. Choose **Copy** in either view for the original number. Expand an account to inspect individual readings. On desktop, hover over a trend bar or focus it to see the estimate, calls, tokens and pricing sources. Select the bar to inspect the period. Task and trend number buttons show details on hover or focus. Click or press Enter on a number button to copy its original value. The task table pins the time and session while you scroll horizontally.

## Start on Windows or macOS

Download the artifact for your platform from a successful **Package ArgusLens** run in GitHub Actions and extract the ZIP.

- On Windows x64, run the included NSIS installer and open ArgusLens.
- On an Apple Silicon Mac, open the DMG and drag ArgusLens into Applications.

The Windows preview installer is unsigned. The macOS preview uses an ad hoc signature and has no Apple notarization.

To run from a checkout, use Node.js 24 and npm in the repository root. Mac builds also use Swift and CryptoKit from the Xcode command line tools.

```sh
npm install
npm start
```

The app reads local sessions without API keys. You can use each client independently. ArgusLens can read existing history even when the client is closed.

| Client | Local history |
| --- | --- |
| OpenCode V2 | `~/.local/share/opencode/opencode.db` under the configured XDG data directory |
| Codex desktop and CLI | `~/.codex/sessions`, `~/.codex/archived_sessions` and titles from `session_index.jsonl`. Set `CODEX_HOME` for a different root. |
| MiniMax Code | Local usage table in `~/.minimax/v2/sqlite/runtime-state.sqlite`. Set `MINIMAX_DATA_DIR` or `MAVIS_DATA_DIR` to override the root. |
| Qwen Code | Monthly usage files under `~/.qwen/usage/token-usage-YYYY-MM.jsonl`. Set `QWEN_RUNTIME_DIR` or `QWEN_HOME` to override the root. |
| DeepSeek Harness | Session logs under `~/.dsh/sessions`, including compressed v4 logs. Set `DSH_HOME` for a different root. |

Search for `Codex` or `DeepSeek Harness` in **Task scheduling** to find those sessions. The app reads session titles, directories, activity and reported usage locally. Local client monitors can use existing sign-ins. API monitors use provider keys. Activity from other devices or clients needs a local record in one of these sources.

Local history remains visible even when an account check fails. In **Subscription & quota**, open **Manage accounts** and select **AI provider connections**. Choose **Codex**. Use **Check signed-in client** first. ArgusLens looks for a standalone CLI, including NVM installations on macOS and Linux. If none is found, it checks the registered Windows Store app or the Codex executable bundled with ChatGPT.app or Codex.app in /Applications or ~/Applications on macOS. It supports the legacy flat executable and current bundled CLI layouts.

Two installers can show the same version. Open **Settings → About ArgusLens → Source code** and compare the commit at the end of the address with the build you received. For support, share the short commit, operating system, provider and status line. Keep account details and credentials private.

**No readings available** means the monitor has no data yet. For Codex, use the account detail to narrow down the cause.

- **Pending** with **Codex CLI not found** means ArgusLens could not find an executable to check. On Mac, put the updated ChatGPT app with Codex in Applications. ChatGPT Classic alone is insufficient. Alternatively, use **Codex CLI ↗** to open the [official installation guide](https://developers.openai.com/codex/cli). Sign in to Codex with the intended ChatGPT account and select **Check signed-in client** again. On Windows a manual check retries Store discovery immediately.
- A **Get-AppxPackage** or **launch** failure means Windows package discovery or process startup failed. **initialize**, **account/read** and **account/rateLimits/read** identify the last step attempted. Retry a failed check before changing accounts.
- **Codex CLI signed out** refers to the selected client. Choose **Sign in with Codex** only if you want to sign in there. An API key or Amazon Bedrock account cannot provide the ChatGPT subscription windows. Use the intended ChatGPT account and check again.

ArgusLens reads subscription windows through the compatible local Codex app-server in the signed-in desktop app or standalone CLI. The regular ChatGPT desktop chat view and ChatGPT web page do not expose this local account-reading interface. The check does not copy authentication credentials or send prompts.

ArgusLens checks the local Codex CLI and configured usage monitors at startup and once a minute. Connection-only monitors run at startup and on demand. These checks never run inference or send prompts or project files.

Use the center navigation to switch between **Task scheduling**, **Subscription & quota**, **Usage & costs** and **Intelligence**. An underline marks the current page. The header and content edges stay aligned across all four pages, even when the account list needs a scrollbar.

On the right, the circular arrows beside the routing mode run **Sync now**. Hover over the arrows or use Tab to focus them and check refresh intervals. Press Enter or Space to sync. The confirmation clears after five seconds. Press Escape to dismiss the hint or confirmation sooner. Database errors remain visible until the database is readable again.

## Interface language

Open **ArgusLens** at the top left and select **English** or **中文** under **Language**. The menu groups your ArgusLens account and device sync with language, appearance and time zone. ArgusLens starts in Chinese and remembers your choice. Switching keeps the current page, filters and unsaved form values. Session content and model identifiers remain unchanged.

## Appearance on desktop and mobile

Open **ArgusLens → Appearance** at the top left, just below **Language**. Choose **Light** or **Dark** before or after signing in. **System** is the default. Select it again to follow changes to the device appearance.

The change takes effect immediately and keeps the current page, filters and form entries. Each desktop app or browser remembers its own choice. If local storage is unavailable, the choice lasts until reload.

## Time zones on desktop and mobile

ArgusLens follows the device’s time zone by default without requesting location access. To view another zone, open **ArgusLens → Time zone** at the top left. Choose **UTC** or search by city, time zone name or IANA identifier, such as `Shanghai`, `Eastern Time` or `America/New_York`. Select **Follow system** to resume automatic updates. The app checks on return to the foreground and every 30 seconds while visible.

The desktop status bar shows the selected zone name. Hover over it for the current offset, such as **UTC+8**. The task timeline shows only the time through seconds for today. Other days include the date, with the year for earlier years. Hover over a timestamp for the full date, zone and offset in effect at that instant. Hover over a grouped call count for its time range. In Intelligence, the publication time sits beside the source. Hover over the source type for the last check. Hover over a publication, reset or account sync time for its full date, zone and offset at that instant. In **Account & devices**, expand the date beside **Today’s usage** to see the exact interval. Gaps remain visible even when the date is collapsed.

On mobile **Task usage**, tap the desktop time next to **Refresh** for the exact delivery time, date and zone. On **Task usage** and **Intelligence**, the calendar button shows the selected range. Custom dates in the current year use month/day. Dates in earlier years include the year. A range that crosses New Year shows both full dates on separate lines inside the button. Other ranges use one line when they fit. On small screens, the adjacent device or filter button may show just its icon. Tap the calendar button to check full dates and the zone or change the range. Each app or browser saves its own choice locally. If storage is blocked, the choice lasts until reload. Changing the language only changes the formatting. Reset times, news, task history, routing records and sync times use the offset in effect at each event. Quoted source text keeps its original wording.

The desktop account summary, spending trends and mobile task usage follow the selected calendar. **Yesterday** covers the previous calendar day, even when it lasts 23 or 25 hours. A multi-day preset includes today. Changing zones recalculates usage from the same synced data. The trend chart keeps the selected calendar period when it remains in view. If a custom range on mobile ends after the new local date, edit the range or switch back to see matching results.

OpenRouter supplies daily, weekly and monthly key spend and a daily free request balance as provider totals. These values follow the provider’s billing windows. For estimates by local calendar period, use **Cost trends**.

After upgrading, review the new sharing scope and enable sync on each publishing desktop. For the account summary, desktops share up to 26 hours of provider costs, calls and tokens in 15-minute intervals. If an older snapshot or a size limit leaves part of today unavailable, the dialog displays the missing local interval and labels any remaining sum **Subtotal**. Refresh the source desktop to update stale data.

## Mobile monitoring

On **Quotas**, tap the sort button to see both orders below it. If space runs out, the menu opens above when there is more room there. Use the arrow keys and Enter to choose an order or Escape to cancel. A **last seen** label marks a historical balance or percentage. Tap a reading with a chevron to show its value and **Copy** action below the row. Tap the reading again or press Escape to close it.

Mobile counts use the same K, M, B and T suffixes as desktop in both languages. For example, 128000 calls display as 128K and 26970827 tokens as 26.97M.

Run `npm run mobile:preview` and open [ArgusLens Mobile](http://127.0.0.1:4173/). Set `PORT` to change the port. The build uses the desktop project and publishable key, including paired environment overrides. Run `npm run mobile:build` to generate the static site in `out/mobile/`. Deploy only after completing the [reader migration and desktop upgrade](supabase/mobile-read.md).

On desktop and mobile, open the ArgusLens menu to check which account you are using. **Account & devices** shows a masked email address and an initial from your name or email. Open it to see the full address. A sync warning can appear below the address. Device counts in the details refer to computers with shared snapshots, including older readings. They do not indicate active sessions. On desktop, **Sign out** asks for confirmation. **×** closes the dialog and keeps you signed in.

Open [ArgusLens Mobile](https://arguslens-mobile.pages.dev/) and sign in with Google, GitHub or email. Use the same ArgusLens account across devices to see shared desktop snapshots. **Account & devices** shows the providers connected in this tab and each desktop’s last delivery separately. Reloading can restore ArgusLens sign-in in the same tab. Each provider requires separate authorization.

The refresh icon on **Quotas**, **Task usage** and **Intelligence** fetches desktop snapshots. On **Quotas**, choose **Link a desktop** if no computer has synced. If a computer has synced without any quota readings, check its monitored accounts. For optional mobile checks, open **ArgusLens → Account & devices → Manage AI accounts**.

- **Quotas** shows the most recent desktop reading per known account, shared windows, original currencies and reset times in the selected zone. A passed reset needs a fresh reading. Unknown identities remain separate.
- **Usage** opens on the current day in your selected time zone across all devices. Shared calls count once, even when only part of a history was copied. The overview and breakdown include subsessions. The model breakdown shows localized reasoning levels in Chinese. Tap **Calls** or **Total tokens** to sort, then tap again to reverse the order.
- **Intelligence** opens on news about model launches, feature updates, plans and pricing. Open **Quota and policy** for matched early reset forecasts. Times use the selected zone. An estimate never confirms recovery.

On **Task usage**, expand **desktop notices** to inspect older deliveries or missing task history. Tap the desktop time for the latest receipt. On **Quotas**, historical readings keep their original desktop observation times. Expand a desktop notice to see a failed desktop check. A receipt tells you when an upload arrived. It cannot establish whether a computer is running or whether a mobile provider check succeeded. For newer task history and local sessions such as Codex, let the source desktop share a new snapshot. Both Mac and Windows still check their own monitored accounts when sharing is off.

After an upgrade expands sharing, **Review sharing** opens the account dialog. Read the per-call scope and choose **Enable sync** only if you agree. The toolbar refresh button checks local quotas. It cannot grant upload permission.

Automatic desktop uploads wait up to 25 seconds for the current round of quota checks. If a provider stalls, sync continues with available readings and their original timestamps. A local Cursor cache warning only affects account detection. It does not require signing in again.

Older desktops can report a Cursor failure from a local account hint alone. Update the desktop and let it sync again. If you use Cursor quota monitoring, refresh Cursor on that desktop and sign in again if prompted. A retained quota shows the time of its last successful reading. Other accounts continue syncing independently.

The app checks for desktop uploads when it returns to the foreground and every 30 seconds. A desktop snapshot older than three minutes is stale. Private readings stay in memory while the session is valid. An offline reload opens only the static shell. Open **ArgusLens → About ArgusLens** to see the running app version and short Git commit. Local previews use a random `local.` identifier. **New version available** shows the offered build separately. Choose **Later** to keep working in this tab or **Update now** to reload it. After dismissal you can still update from **Account & devices**. Other tabs keep their current screen. If installation fails, reconnect and try again. On the first upgrade from an older shell without these controls, close all tabs and installed app windows after an online visit, then reopen.

### Connect providers on mobile

For isolated checks with approved test accounts, see the [Copilot test](supabase/provider-read.md#local-copilot-authorization) and [OpenCode Go test](supabase/provider-read.md#local-opencode-go-check). GitHub may return no personal usage data even after successful authorization. Only a measured zero appears as zero.

Open **ArgusLens → Account & devices → Manage AI accounts** to check a provider without a desktop. Only this screen checks which providers the site offers. It repeats the check when you reopen it or reconnect to the internet. Expand **Which quotas can I check on my phone?** to see the available providers and what each measures. The guide appears only when at least one provider is available. Only the provider buttons start authorization.

An empty list or a site with mobile checks disabled requires no action from you. Desktop snapshots sync separately. Use the header refresh after the operator enables a provider. If the list fails to load, use **Check again**. Incomplete proxy setup requires the site operator. If prompted to sign in again, renew your ArgusLens session. You can refresh authorized providers even when desktop sync or provider discovery fails.

Tap an available AI account to review access and authorize it. To add another provider, choose **Connect AI account**. Each provider accepts one connection in the current tab. OpenCode Go shows remaining quota windows. xAI shows a team’s prepaid USD balance. GitHub Copilot shows personal AI credits used this UTC month. It cannot infer remaining allowance. These cards stay in **AI accounts**. They may refer to different accounts from those on **Quotas**. Use the back arrow to return to **Account & devices**. Closing it takes you back to your previous tab and keeps active connections.

All three checks use the ArgusLens proxy on Supabase. No browser-to-provider route is enabled. Use a dedicated Go or xAI key with exactly the displayed read permission. The proxy receives the key when you connect. For Copilot, approve the separate GitHub App on GitHub. The proxy exchanges the code and handles the provider token. Never paste a desktop credential, a general-purpose key or a model key.

On **AI accounts**, use **Refresh reading** for one provider or the header refresh for all connections. Offline, refresh is disabled. Returning to this screen or reconnecting while it is open refreshes interrupted readings, readings at least a minute old and Go readings past a reset. Retry failed checks manually. Each card shows when it was checked and when access ends. A temporary failure, network interruption or minute without a new observation marks the reading historical. A denied request or expired connection clears the reading. Check the required permissions and choose **Reconnect**. If the service withdraws a provider, choose **Check again** to see when you can reconnect.

Access lasts up to one hour in this tab. Refreshing a reading keeps the original deadline. Reloading the page, signing out or disconnecting clears local access. Revoke credentials separately in provider settings. There is no unattended cloud monitoring. Checks require valid Supabase sign-in and a reachable, enabled proxy. See the [configuration and verification guide](supabase/provider-read.md) before rollout.

**Codex** appears on mobile only through desktop snapshots. Each percentage shows the quota left in that window at the last successful desktop check. Check the reading time, especially on a historical snapshot. Refreshing the phone can fetch a newer upload. Only the desktop can query Codex and share a new reading. **Gemini API** usage is counted by project and cannot establish remaining Google AI Pro or Ultra personal quota. ArgusLens cannot read those personal limits.

Claude Code, Cursor, Kimi Code and DeepSeek Harness use local sessions. DeepSeek API, OpenRouter, Kimi API, Vercel AI Gateway, Zhipu AI, Z.AI and MiniMax plans also lack a verified mobile read-only connection. Check the provider’s dashboard or use an optional desktop snapshot for those readings. Each new mobile integration needs a separately verified least-privilege grant. Connection checks such as OpenAI API model access cannot establish a balance.

### Browse public models on mobile

After signing in, open **ArgusLens → Model catalog** even if no desktop has synced. Type a model name, a provider name or both in one search, such as `Kimi K3 Wafer`. IDs work too. To see one provider, start typing its name and tap its suggestion. Remove the provider to compare the same search across providers. Searches stay in the browser. More models load as you scroll. Close the panel or use Back to return to the same page.

Each model previews two providers. Tap the pin beside a provider to prioritize it across the catalog. The most recent pins with both input and output prices come first. Zero counts as a price. Remaining slots favor complete quotes from the recognized publisher and OpenRouter, then a regional publisher or another selected channel such as Vercel AI Gateway or OpenCode. Tap a pin again to remove it or open **Pinned** to manage the list. Manual price sorting temporarily overrides this order.

Pins sync through your ArgusLens account. Sign in on another phone or browser and open the catalog to see them. An open catalog checks again when it returns to the foreground. If a change cannot be confirmed, tap **Retry**. Simultaneous edits on different devices can overwrite each other. Only the ordered provider IDs are saved as a preference. The catalog does not track provider usage.

To import pins from an earlier browser version, tap the time next to **Models.dev**, check the listed providers and choose **Add to my account**. Other people may have used this browser. The old list stays on this device and is never imported automatically.

Tap the provider count to see all offers or **Show fewer** to return to the preview. A single matching model opens with all its providers visible. On phones, the full provider name sits above six aligned values under fixed headings. Compare input and output prices, context and maximum output in tokens, and cache read and write prices without scrolling sideways. **Show IDs** adds the original provider and model IDs to every row. Tap **Input** or **Output** to sort prices within each model from low to high, again to reverse and once more to restore the original order. When every model has a single listing, these controls sort the models.

Prices are base USD rates per million tokens. A dash means missing data. Zero is a reported rate and may require a subscription. Similar names can refer to different versions or plans. Check identifiers and limits before comparing. Tap the time beside [Models.dev](https://models.dev/) for the full collection date, time zone and pricing notes. A listing cannot establish access or actual charges. If loading fails, choose **Retry**.

Before publishing this feature, deploy the standalone `model-catalog` Edge Function to the configured Supabase project with JWT verification disabled **only for this public function**. Verify the anonymous GET and renew the mobile backend approval. No database or desktop update is needed.

### Local provider connection prototype

Run `node scripts/preview-account-prototype.mjs --preview` and open [the local simulation](http://127.0.0.1:4174/). Each provider has one card with a [local icon](src/mobile/account-prototype/ASSETS.md). Select a card to choose a product, region, plan or connection method. A single choice opens the permission review directly. Search by provider, product, plan or ID to move matching options to the top of the list. Nothing is selected at startup. Tap **View only** or swipe to see providers without supported connections.

Simulate success or failure after reviewing permissions. Retry returns to the review. Reopen a connected option to disconnect its sample. OpenRouter shares one sample between its two methods. Disconnect it before switching methods. Switch between English and Chinese at any step. Reload to start over. No credentials, real approvals or provider requests are involved.

Omit `--preview` to build only `out/mobile-account-prototype/`. This experiment is separate from the mobile site. See the [read-only access assessment](src/mobile/account-prototype/RESEARCH.md) for the provider limitations. Run `node --test tests/mobile-account-prototype.test.mjs` for the flow and isolation checks. With Chrome installed, set `MOBILE_BROWSER` to the absolute path of Playwright Core’s `index.mjs` and run `node tests/mobile-account-prototype-ui.mjs`. Set `SHOTS` to save screenshots.

### First mobile visit

**Quotas** opens as soon as you sign in, even while desktop data is loading. A direct page link takes precedence. Quotas opens the AI account list without asking you to link a computer. If no desktop has synced, **Link a desktop** on Intelligence or Task usage opens optional setup in **Profile**. The first upload removes the prompt without changing pages.

If a desktop read fails, tap the refresh icon to retry. The app checks again when your phone reconnects. If the desktop section has no readings, check account monitoring on that computer. Mobile provider checks remain available independently.

### Connect a computer from mobile Profile

Open **ArgusLens → Account & devices** on your phone. Expand **Desktop devices** for optional setup. If you already have a linked device, choose **Add another computer**. Select **Mac** or **Windows**. Choose **Copy** next to the address and send the link to your computer. Tap the address to select the full URL for manual copying. Expand **Installation and sync help** for numbered steps to install the app, sign in with the same account, sync and check the new computer on your phone.

Once both public installer links are verified and enabled, the link downloads the latest stable installer without a GitHub account. The button below the link, **Download for Mac · DMG** or **Download for Windows · EXE**, downloads the file on the current device.

Until then, the address and **View builds on GitHub** button point to the selected platform’s build page. Open it on your computer and sign in to GitHub with repository read access. In the latest successful build on `main`, download and extract the ZIP under **Artifacts**. These downloads expire after seven days.

- [Mac builds](https://github.com/PengyuW007/arguslens/actions/workflows/package-macos.yml) provide `ArgusLens-macos-arm64` for Apple silicon. If the run failed or was cancelled, check [Mac recovery builds](https://github.com/PengyuW007/arguslens/actions/workflows/macos-fallback.yml).
- [Windows builds](https://github.com/PengyuW007/arguslens/actions/workflows/package-windows.yml) provide `ArgusLens-windows` for x64.

If Help shows **Check sync options**, support for the selected build has not been confirmed. Check the account menu on the computer. Downloading the app alone does not link a device.

When automatic setup becomes available for your platform, the second step in Help will show **Sign in and sync this computer**. Review sharing on the computer and choose that sign-in option with the same account. **Use locally only** keeps usage on that computer.

Leave the app open. Profile shows each device and the time its data arrived. Open the help section for download or sync issues. The desktop section on the phone can only show data the computer has already uploaded.

### Mobile Pages releases

[Mobile Pages](.github/workflows/mobile-pages.yml) tests and builds relevant pull requests to `main` without production secrets. Mobile source, shared modules, imported desktop helpers, package and build configuration and the workflow itself trigger publication on pushes to `main`. Documentation and desktop-only UI changes do not. The workflow publishes only `out/mobile` to the existing [production site](https://arguslens-mobile.pages.dev/).

Changes limited to the desktop integration script and its tests run Mobile Pages checks on pull requests only. The run summary reports one of three tiers. Every tier runs tests, two synthetic Chrome releases, provider UI checks and a mobile build.

- **Presentation** covers styles, PNGs, translations and display formatting. A matching security revision permits automatic publication.
- **Verified** covers other changes with matching approval, including polling, read-only snapshot interpretation and provider reading display in `src/mobile/ProviderReading.tsx`. These runs also test signed uploads and reader isolation in disposable Docker services.
- **Manual** applies whenever the full security revision differs or approval is absent. PR checks still run. Production blocks before upload until an operator approves the reviewed revision. This includes the initial migration to the new policy. CI never writes its own approval.

Keep authentication, authorization, exported fields, consent and network access in protected modules. Review new sensitive code paths and extend the protected list before merging. A file classifier cannot prove arbitrary code safe.

1. Confirm the existing Cloudflare Pages project `arguslens-mobile` uses production branch `main` and has no competing publisher. Set repository Actions secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Use a dedicated API token with Cloudflare Pages Edit limited to the target account. Never copy an interactive Wrangler login, OAuth credentials or database secrets.
2. Follow the [backend rollout checks](supabase/mobile-read.md#rollout-and-access). Verify grants, reader denials, project settings, authentication redirects and compatible desktop uploads. From the reviewed clean main checkout run `node scripts/mobile-backend.mjs` and set repository Actions variable `MOBILE_BACKEND_REVISION` to its output only after verification. Recheck whenever that value changes. Remove the variable to suspend releases if permissions drift. CI cannot inspect live grants or apply migrations.
3. Retry the latest Mobile Pages run after correcting configuration. Production runs serialize and rebuild current main. A failed post-upload comparison does not undo publication. Inspect the deployment and restore a known compatible version in Pages if necessary.

For a local two-build test with Chrome installed, set `MOBILE_BROWSER` to the absolute path of Playwright Core’s `index.mjs` and run `node tests/mobile-release.mjs`. Set `SHOTS` to a screenshot directory if desired. The test replaces `out/mobile` with mock builds. Run `npm run mobile:build` before using the output again.

Use **中文** or **English** in the **ArgusLens** menu at the top left to switch languages without losing the current page, filters, sort order or expanded history. The sliding highlight marks the current language. On Usage and Intelligence, **Time range** follows the menu language. Presets take effect immediately. Custom dates cover the last 30 calendar days on Usage and can extend through the snapshot date on Intelligence. For custom dates, tap **Apply** to save or use the upper-right ×, Back or Esc to discard edits and keep your current filters. The native date picker may follow your browser or system locale. The first visit uses Simplified Chinese for Chinese browser locales and English otherwise. Your choice stays in this browser and works offline after the preview is cached. If browser storage is blocked, the choice lasts until reload. Account names, model IDs and source material stay in their original language.

The app opens **Quotas**. Use the sort menu beside the page title to order windows by reset time or remaining percentage. The sort menu and bulk action stay together as you scroll. Each account has its own row. Wide screens align accounts, readings and reset information in columns. Narrow screens stack them in the same card. Tap the summary to show or hide additional windows and account details. Numbers with chevrons and forecast links work independently. Balances show the reading time in place of a reset time. If any cards are closed, **Expand all** opens them. Once all cards are open, the same button offers **Collapse all**. When there are three or fewer accounts, all open by default. A collapsed card shows the first window in sort order and flags low, outdated or unconfirmed readings in other windows. When all readings are outdated, one notice shows the observation time or range. Last sync refers to desktop delivery. Values marked **last seen** are historical. Reset times use the selected zone. Missing resets, outdated readings and windows awaiting confirmation remain distinct. Open **ArgusLens → Account & devices** for device status, last sync and sign-out.

### Mobile sign-in

Allow the exact mobile home URL and the same URL ending in `?confirm=1` for verification. Enable confirmation using the standard confirmation template. For an isolated test project, set `MOBILE_AUTH_ENABLED=1`, `MOBILE_AUTH_URL`, `MOBILE_AUTH_KEY` and optionally `MOBILE_AUTH_PROVIDERS=google,github`. Both the login and the reader use the selected project. Use only publishable keys.

Tap **ArgusLens** on the sign-in or monitoring screen to choose English or Simplified Chinese. Before signing in, choose **Sign in to ArgusLens** to focus the email field. Tap outside the menu, go back or press Escape to dismiss it. Changing the language keeps your entries and the current sign-in or registration step. Use the eye button to check or hide your password.

Choose **Create account** and use at least eight password characters. Follow the email link and sign in separately. To request a replacement link, enter the email on **Sign in** and choose **Resend verification email**. Complete provider sign-in in the original tab. After signing in, choose **ArgusLens → Account & devices** to open **Profile** and see your email or account ID and desktop sync status. Tap **X** to return to the monitoring page. Select **Sign out** and confirm to switch accounts. Other sessions stay signed in. Sessions require tab storage. Reloading contacts Auth to restore the session.

### Usage filters

The overview pairs each label with its value. **Model calls**, **Total tokens** and **Cache hit rate** share one row on wide screens. On narrower screens each pair has its own row with the value on the right. A dash means the selected calls have no input tokens, cache reads or cache writes to measure.

Tap the calendar button beside **Task usage**. It shows the current range and defaults to **Today**. Select **Today**, **Yesterday**, **3 days**, **7 days**, **14 days**, **30 days** or **All time** to update the totals immediately. Select **Custom** to set both dates within the latest 30 dates in your selected zone according to the server clock, then tap **Apply**. Both endpoints are included. Older activity contributes only to **All time**.

After upgrading, review the sharing details and choose **Enable sync** on each desktop. Uploads include account-specific call fingerprints, per-call token counts and 15-minute time slots for recent calls. Allow one successful sync to refresh the history on your phone. Original session and response IDs, prompts and paths stay local. No history import is needed.

**All devices** combines the latest snapshots automatically. Tap it to inspect one installation. If older software, missing history or a size limit prevents reconciliation, a notice identifies incomplete coverage. Upgrade and refresh the affected desktop. Single-device totals include older aggregates when the entire bucket falls within the range. When a UTC bucket crosses a selected boundary and timing is unavailable, Usage excludes the ambiguous calls and shows the affected intervals in your selected zone. Choose **UTC** for whole UTC days or **All time** to remove the date filter.

Tap **Calls** or **Total tokens** to sort all model groups. Tap again to reverse the order. Use **Previous** and **Next** above or below the table to browse ten groups at a time. The overview and total always cover the full filtered result.

## Inspect a task

OpenCode is optional. Task scheduling and Usage & costs read local history from OpenCode V2, Codex, Qwen Code, MiniMax Code and DeepSeek Harness independently. A missing or empty database needs no setup. Connecting a provider checks the account and cannot import past tasks from another client.

If a history view reports **Partial coverage**, totals reflect only readable records and Usage & costs export is disabled. Check the indicated source. For OpenCode, verify the data directory, read permissions and V2 schema. Retry after any database lock clears. Keep the original database intact. Account checks work independently.

1. Open **Task scheduling**. The date and provider filters apply to both this page and **Usage & costs**. Start with today, select yesterday or the last 7, 30 or 90 days, or apply a custom range of up to 366 days. Both endpoints use the selected time zone. For a range spanning two years, the date control shows both full dates on one line. The daily chart also includes the year. Choose **All sessions** to clear the search and session selection while keeping these filters.
2. Search by title, directory or session ID. Select a session and choose a turn or **All turns**. The metrics, model breakdown, token breakdown and timeline follow the selection. Each child has its own totals. Parent and delegation links are available when their targets are in the results.
3. Check **Model calls** for OpenCode assistant messages, usage records from Codex, Qwen Code and MiniMax Code and DeepSeek Harness responses or attempts with positive usage. Interrupted Harness attempts without usage appear only in session details. The breakdown groups those calls by provider, model and reasoning tier, with the most frequent combinations first. Hover over a model row to see its provider, tier and total tokens. Hover over a count or focus it to see all digits with thousands separators. Click to copy the digits without separators. A dash means a field was missing. **Planned** timeline entries match routing decisions by session ID suffix and time, so the association is approximate. Select **Log** on a planned entry to review matching records. Only **Actual** calls contribute to the totals.

In **All sessions**, consecutive calls in the same session share a row until the provider, model or reasoning tier changes. Switching back starts a new row. Time gaps and activity in other sessions leave the group intact. Within a session, each new turn and each intervening event also starts a new group so you can follow the sequence of work.

Hover over the time to see the full range. Select the call count below it to show or hide the individual calls. A group shows the latest call's time and status, with separate indicators for earlier failures, interruptions or cancellations. Token columns add up the calls in the group. **USD** uses recorded amounts, including zero, then estimates missing amounts from matching model rates in the saved catalog. Amounts follow the [usage display rules](#usage-values). Hover over **USD ⓘ** for pricing rules. Hover over an amount or focus it to see the amount without abbreviations and its price source. Clicking copies the unrounded number. Shared OpenAI history may show an API estimate even when the account type is unknown. Dedicated subscription providers show **Plan**. Groups show a total only when every call has a price. Expand a group to check individual prices. When another call joins an open group, its details appear automatically. The summary cards and model breakdown always count each call once.

Both views show three metrics above the model and token breakdowns. The second card totals all five token categories. Cache hit rate divides cache reads by the sum of uncached input, cache reads and cache writes. A dash means there is no input to measure. Hover over a card for its description in narrow windows. In **All sessions**, each model shows its provider and reasoning tier below its name. Common statuses show both an icon and a label beside the USD column. Open a session to see the tier in a separate column. **Total** sums the five token counts.

The session tree, model breakdown and timeline scroll independently. Hover over a shortened title, model or tier to read it in full. In smaller windows, scroll the timeline horizontally to see the remaining columns. **All sessions** keeps the time and session visible. A single session keeps the time and status visible. Choose **Show more** for another 200 complete groups. **Maximize** gives the table the full workspace. Select **Restore** or press Escape to return.

On the right of **Call details**, choose **Export calls** beside **Maximize** or **Restore** to save a CSV or JSON file with one row per matching call. The export includes calls inside collapsed groups and beyond the current page. It respects the current date, provider, chart selection, session and turn. Check the session titles and IDs before sharing the file. Timestamps use UTC. Prompt text, routing notes and project paths are excluded. Both exports require complete history. On-screen counts use K, M, B and T. Hover for exact values or export the raw counts.

Use the arrow beside a parent session to hide or show its children. **Collapse all** and **Expand all** beside **Tasks and subsessions** apply to every level. Collapsing a branch keeps the current details and turn open. Branches start expanded. ArgusLens remembers collapsed branches on this device when you reopen the app.

Search includes hidden sessions. While searching, the arrows and bulk button affect only the current results. Clearing the search restores the full list. Selecting a result or following a link opens the path to that session in the full list and saves the change.

Hover over the small marker beside a session ID for its meaning. A green dot in the list and a green check in the details indicate a successful run. A red cross means the run failed and an amber pause symbol means it was interrupted. A blue pulse means a run has started with no recorded end. A gray dash means idle with no recorded outcome. A purple question mark shows an unfamiliar outcome on hover. A successful run does not guarantee that the work is correct.

In the model breakdown and timeline, one to four lit bars indicate the **Tier** from low through medium, high and extra high. Hover over a symbol to read its meaning. Other tier names appear as text.

The detail header shows the current session status even when you select an earlier turn. Each **Idle** event shows the outcome at that point. **Assistant** rows show how individual model requests ended. A wrench means **Tool calls**. A square inside a circle means **Stop** and says nothing about the outcome of the whole task. Hover over an icon or shortened status to see its full label.

Input tokens measure prompts and context. Output tokens cover replies and tool calls. Reasoning tokens track internal reasoning. Cache reads measure context reused from the cache, and cache writes measure context saved for later use. The timeline shows a dash if any cache write count is missing and zero for an explicit zero. Totals count only reported tokens. Recorded costs are estimates from session data and may differ from your bill.

Codex input excludes tokens shown under cache reads, and output excludes tokens shown under reasoning. This keeps the total consistent with the client. DeepSeek Harness reports cache usage separately. While Harness is writing a compressed record, ArgusLens shows completed records and retries the unfinished one on the next scan. A missing usage record cannot establish how much a provider billed.

If the database cannot be read, check that OpenCode uses the V2 schema and that both apps share the same home directory and `XDG_DATA_HOME`. The default database is `~/.local/share/opencode/opencode.db`.

For **MiniMax Code**, search for MiniMax Code in Task scheduling or filter Usage & costs by `minimax-code`. ArgusLens reads the [local usage table](https://github.com/MiniMax-AI/minimax-code/blob/83d6ef829e74471eef2ab0adfac9fad361c71967/packages/local-runtime-v2/src/infra/db/schema/usage.ts) without an API key. For a named profile, set `MINIMAX_DATA_DIR` to its full directory path before starting ArgusLens. Only recorded responses count. No chat text, task titles or project paths are imported. For MiniMax models used through OpenCode or Qwen Code, filter by the recorded model in Usage & costs. Connecting MiniMax API or M Plan alone cannot supply task history.

For **Qwen Code**, use a client that writes [monthly usage records](https://github.com/QwenLM/qwen-code/blob/782c9762e8c615fbb71f183879a372ef5520927c/packages/core/src/services/tokenUsageService.ts). Search for Qwen Code in Task scheduling or select `qwen-code` in Usage & costs. Each session groups measured calls by model. These files do not establish a billing provider, task title, project path or prompt boundaries. ArgusLens skips chat transcripts and credentials. Older clients without usage records have no importable history.

## Analyze local usage

Open **Usage & costs**. **Usage overview** shows model calls, tokens, cache hit rate and average daily tokens. **Cost trends** shows estimated spend, daily average, peak daily cost and change from the preceding period of equal length. Today is incomplete. Choose **Bar**, **Line** or **Both** next to **Export** at the top right of the chart. The app remembers your selection across both views. A single day uses actual recorded calls by hour in the selected time zone. Empty hours have no recorded calls, future hours are marked separately, and a priced zero remains zero. Unpriced hours are marked with a question mark. Repeated clock hours are combined; skipped hours have no recorded calls. Select a recorded hour to inspect its calls. The export remains a daily summary. The chart indicates how many calls have prices. A dash means no measurement. Only OpenCode calls with valid creation and completion timestamps contribute to response time.

The model and provider rankings scroll independently. Hover over a daily bar to see tokens and estimated cost. Select a populated cell, bar or ranking to inspect matching calls in **Task scheduling**. Use the link beside the task title to restore the original chart and filters.

Choose **Call heatmap** to see calls in the selected time zone. Multi-day ranges open in **Date** view. Each cell represents one calendar date. Up to seven dates appear in a row. Longer ranges show one week per column, starting on Monday. The color scale runs from zero to the busiest day for the current range and provider. Stripes mark dates outside the selection.

Hover over a cell or use Tab and the arrow keys to see its full date, weekday and exact call count. Select a populated date to inspect that day's calls. For longer ranges, use the month labels above the grid to locate a week. In the weekly layout, Left and Right move by week and Up and Down move by day.

Switch to **Hours** beside **Export** to compare activity by weekday and hour. A single day opens directly in this view. For up to seven days, each selected weekday shows the month and day, even across New Year. Hover over the date or focus an hour to see the year. The toolbar shows the full range. For longer periods, each row shows how many dates it covers. For example, **Mon ×5** means each cell adds up that hour across five Mondays.

The hour columns stay aligned when you change the date range. While a new range loads, the previous heatmap keeps its own dates and totals. You can choose another range during the wait. Task inspection and export resume when the new data arrives.

For up to seven days, hover over an hour or focus it to see the full date, time slot and call count on one line. From eight days onward, bars compare each date with the busiest date for that weekday and hour. Through 90 days, the panel lists all matching dates, including those with zero calls. For longer ranges, it shows the total, how many dates had calls, the peak count on a single date and up to five dates with the most calls. Ties favor newer dates. Hold Shift to see all matching dates in chronological order. Release Shift to return to the summary. Select a populated hour to inspect calls from all matching dates, including those outside the top five. Escape closes the details in either view.

Open **By project** to compare directories by usage, cost, calls and response time. Expand a project to see its full local directory, cache hit rate and provider/model breakdown. **View all** includes directories outside the top five. Use **Export** at the right end of the chart toolbar to choose **Export CSV** or **Export JSON**. Both formats contain the same daily totals for the selected provider filter and calendar without directory names. CSV headings follow the interface language. JSON uses stable English field names and represents missing estimates and response times as `null`. Switching between Chinese and English keeps the selected view, provider, date range and expanded projects.

## Check account usage

In **Subscription & quota**, open **Manage accounts** and select **AI provider connections**. Search for providers and models by name or ID. Select **Add connection** to see available monitors. Open an account to see its sign-in options. Check the message beside the action buttons for the result. For a manual connection, enter its key and select **Save and sync**. All models under that account share one key. Codex uses the CLI sign-in. ArgusLens encrypts keys with Electron `safeStorage` in its local user data directory. **Saved locally** means a key file exists. **Connected** means the latest monitor query succeeded. Check **Needs attention** for pending or failed checks.

Open a saved account and select the eye icon to show its full API key. Select it again to hide the key. The key also hides after 30 seconds, when the window loses focus or when you leave the account. **Copy** works while the key is hidden. The confirmation appears beside the saved key label in the selected language. It always copies the saved key, even if you have typed a replacement under **Edit API key**. Select **Save and sync** to apply the replacement.

ArgusLens tries to clear the copied key after 30 seconds or on normal exit, whichever comes first. It leaves changed clipboard contents alone. Clipboard history and other apps may retain copies. Keys saved by earlier versions work without migration on the same device and user account, provided the system can still decrypt them. ArgusLens cannot retrieve keys you never saved here.

Opening the dialog or choosing **Rescan** combines global OpenCode provider declarations, recorded calls and the latest model list saved by the optional routing plugin. **Local** shows every provider found on this device. **Detected only** narrows that list to providers without an account monitor. Look under **Needs attention** for supported local clients waiting for readings. If all monitors are hidden, use **Ignored / paused** to restore the ones you want. **All** includes supported monitors and built-in directory suggestions. Only supported API monitors accept keys. Discovery works without routing and never changes OpenCode settings.

You can also open **Settings → AI provider connections**. On desktop, change the interface language only under **ArgusLens → Language** at the top left. Choose your language before opening a dialog. In Settings, you can switch languages without losing your search, filter, open provider or unsaved input.

### Browse the model catalog

In **AI provider connections**, choose **Online catalog** to browse the [Models.dev public catalog](https://github.com/anomalyco/models.dev). Select a provider to see its models. Search within the list or use **Show more models**. Local sources and Models.dev can both appear on the same model. A listing does not confirm access, a connection or quota support.

Context and maximum output are token counts. Input and output prices are base estimates in US dollars per million tokens. Discounts, caching and longer contexts may change the actual price. The list also shows reasoning, tool calling and multimodal support. A dash indicates missing information. Zero is a reported price.

ArgusLens downloads the public catalog at first launch and refreshes it daily while open. The request sends no account, project or search data. **Update catalog** checks immediately. If an update fails, the dialog keeps the last successful snapshot and shows its timestamp. Without a snapshot, local discovery and built-in entries still work.

In **Subscription & quota**, check remaining quota and reset times in the list or cards. The pace estimate uses a recent reading from the most constrained subscription window. For hourly or weekly windows with a known reset, **At this pace** extrapolates consumption since the assumed window start once at least 10% of the window has elapsed. It assumes a constant rate and no replenishment before reset. Rolling limits and bursts can invalidate this estimate. A matching reset forecast takes precedence. Neither estimate controls routing.

Choose **Cost trends** above either view to open Usage & costs. Choose the trend icon beside a subscription name to filter by provider, even when the row or card is collapsed. Hover over the icon or focus it to check the account name. Select **Back** to return to the same account search and scroll position.

### Review spending trends

Open **Usage & costs** and select **Cost trends**, then **Compare periods**. Choose **Daily**, **Weekly** or **Monthly** to compare the current period with the previous seven. Periods use calendar boundaries in the selected zone and weeks start on Monday. Each bar pair shows the local USD estimate and the call count on separate scales. The chart refreshes once a minute while open.

The eight columns stay aligned when you switch intervals. Monthly labels use `YYYY-MM` to keep the year visible across December and January. Hover over a column or use a screen reader to read the full date or month in your selected language.

Choose a supported provider or a provider ID found in local Codex or DeepSeek Harness usage. For example, `deepseek-account` and `deepseek` have separate totals. Select a period and expand a provider for model totals and the latest 20 calls. Counts include older sessions outside the task preview. Each call belongs to its recorded provider, even when the provider serves another company's model. A provider ID cannot verify a particular key. The shared `openai` group includes possible Codex and OpenAI API activity without assigning it to either account.

With the provider list open, use the arrow keys to browse or Home and End to jump to either end. Enter applies the filter. Escape cancels the choice and keeps the current filter.

The USD total includes only priced calls. The breakdown counts calls from each source.

- **OpenCode estimate** uses the locally recorded cost. It can differ from the bill.
- **API catalog estimate** shows what the usage would cost at API rates, even for shared `openai` history from Codex. It does not indicate a subscription charge. It uses the latest saved Models.dev prices when a cost is missing and the provider, model and required token rates match. Historical estimates can change after a catalog update.
- **Subscription** counts calls to dedicated plan providers without assigning a per-call price.
- **Unpriced** includes missing models, incomplete pricing and invalid cost records. A dash means no priced calls. A reported zero appears as `0.00`.

Provider-reported spend, balances and limits stay in the account cards and list. They can cover other clients or billing periods. ArgusLens keeps currencies separate and never adds those figures to local estimates.

### Follow public updates

Open **Intelligence** to search posts and replies, filter by connected account or topic, and compare the source time with your latest quota check. A saved key selects the corresponding feeds even if the latest check failed. Codex uses a successful CLI reading. Catalog entries and historical usage alone never subscribe you. Related accounts indicate potential relevance. A shared company feed may cover other products, plans or regions.

Both filter menus open below their controls. Topic counts reflect your account, search and unread filters. The unread count applies to the selected topic. Select a post to see when its source was checked and how much quota remains in each subscription window. The detail pane also links to up to three other recent posts that share an account and match your filters.

While the desktop app is running, it automatically checks public sources about every five minutes. No extra API key or X login is needed. Requests expose your network address and the selected public feed to its host. ArgusLens sends no account keys, quota values or prompts. **Sources** shows the last successful check and lets you pause individual feeds or all feeds on this device. Requests already in progress may finish. Opening a post launches the default browser.

Windows and macOS check public feeds independently. If only some checks fail, the Intelligence heading shows how many succeeded and how many failed. Each enabled feed counts separately, including a backup mirror when used. Open **Sources** to identify the failed feeds. If every check fails, **Update failed** indicates whether you can still read cached announcements from this session. These checks are separate from app upgrades, quota readings and device sync.

**Quota and plans** covers resets, changes to usage limits and subscription pricing. **Model releases** covers launches and access changes. **Major features** covers selected capabilities such as larger context windows and reasoning modes. The bell includes the first two topics by default. Select **Follow source** on a feature to include features from that source for 24 hours after publication. Existing follows still apply.

Unread posts have a dot in the desktop bell. Selecting a post in the bell or in Intelligence marks it read. While it still qualifies for the bell, the post stays in place with gray text and a **Read** label. Select it again to reopen its details. **Mark all read** applies to the current Intelligence list. The app remembers read status on this device when the same posts return after a restart.

Connected OpenAI or Codex, Cursor and Gemini monitors also check the corresponding OpenAI News, Cursor Changelog and Google Gemini RSS feeds. Each appears under **Sources** with its own pause control. Social posts come from unofficial X mirrors. Mirrors may miss replies, edits or image-only announcements. Topic matching can miss or misclassify announcements. Check the original before relying on an update.

If **teapawt.net** fails for @OpenAIDevs, @sama or @thsottiaux, the desktop checks the corresponding **ruf.st** RSS feed. This includes a separate feed with replies for @thsottiaux, who also has a Bluesky backup. Each mirror can see your network address and the requested public feed. **Sources** shows each mirror separately. Pausing a primary feed also stops its fallback requests. You can pause an individual backup while it is listed. The desktop stops using a backup when its primary recovers.

After an HTTP 429 response, the desktop waits at least 15 minutes before contacting that RSS host again. A longer server retry period takes precedence. A successful ruf.st check is cached for 40 minutes, so posts may arrive later than the usual five-minute check. No extra login or API key is required. The [mobile news service](#public-news-without-a-desktop) checks these feeds independently.

**Quota** shows dated official incident reports next to affected accounts in both views. Two distinct failed readings trigger a check where a status source is available. A report may concern a different product. Open it for details. A successful reading stops checks. A matching resolution stops checks and remains visible for up to five minutes while the account still fails. Pausing all sources also pauses status requests.

For a reset with a recognizable time, Intelligence shows the time in your selected zone and a live countdown. For example, "tomorrow by 4pm PST" uses the calendar day of the post in PST and indicates a deadline. A second reset keeps its own deadline even when it quotes the first. Corrections, cancellations and reported completions update only their matched history. Ambiguous times have no countdown. The bell shows announcements for 24 hours after publication and during the 24 hours before a scheduled reset. In the final 30 minutes the same row gets a new unread dot, even if you already read the announcement. Opening it marks this reminder read. The row leaves the bell at the reset time or earlier if the reset is cancelled or confirmed complete.

Linked corrections replace the countdown and keep earlier posts under **Announcement history**. A postponement without a new time suspends the countdown. A withdrawal or reported completion stops the announcement reminder. Missing posts alone do not imply cancellation. Check the original and your account reading before relying on an update. Announcements never change quota or routing.

On **Subscription & quota**, open **Reset forecasts** to compare upcoming resets in your selected time zone. The strip counts each provider once and shows the earliest matching reset. Switch between **By time** and **By provider**. Expand a provider's additional resets to compare rounds. Select a row to focus the matching subscription window, even when an account search hides it. Dismissing the current reminders keeps the inline details. A revision, another round or the last 30 minutes can bring back a reminder.

In both layouts, **Est.** marks an expected time and **By** marks a deadline, including announcements from Tibo. **Scheduled** preserves the provider's original time. Open the source in a card or expanded row to inspect the post in Intelligence. Unscoped announcements apply only to the next scheduled window. Corrections update the forecast. Withdrawals, ambiguous changes, conflicting times and unavailable or stale sources leave the provider schedule in place.

A **By** time is the latest announced time. A fresh reading can show that a fixed quota window already restarted after the post on the deadline day, even if some of the new quota has been used. Both quota views then show **Recovery confirmed** and the next provider reset. Once all matching windows show recovery, Intelligence keeps the announcement time, stops counting down and drops the bell reminder. A high percentage alone cannot establish early recovery.

When a live countdown ends on this page, the app requests a new reading for that provider. **Sync now** lets you check again until the end of the reset day in your selected time zone. At midnight, the previous day's unconfirmed reset leaves the account summary and details. Later rounds keep their countdowns even if they were announced on an earlier day. You can still read the posts in Intelligence. Only provider readings determine recovery, remaining quota, quota alerts and routing.

Run `npm install` and recompile when updating a checkout. To exercise the page offline after compilation, run `npx --no-install electron tests/intelligence-ui.mjs`.

### Manage alerts

Open the bell in the header on any page. The compact list scrolls when needed. Its badge counts unread Intelligence reminders and active account alerts. At zero the badge disappears and you can still reopen read posts. **Dismiss** hides an account alert. Select **Alert settings** to switch each type on or off, change thresholds or restore dismissed alerts. All three types start enabled for new installations. Existing preferences and dismissals stay on this device. Alerts do not send desktop notifications, play sounds or change routing.

- **Low balance** checks available DeepSeek and Kimi balances, Vercel team credits and permitted OpenRouter account credits at or below USD 5 or CNY 30 by default. Enter a nonnegative amount and press Enter or leave the field to save. Key limits do not establish the account balance.
- **Low subscription quota** checks each limited window separately. The suggested threshold is 10% remaining. Choose a whole percentage from 0 through 99. Dismissals last until recovery or the next known reset.
- **Upcoming reset** shows a countdown and the reset time in your selected zone for used, limited windows. Choose **Minutes** or **Hours** and enter a positive whole number in **Lead time**. For a half-hour reminder, select **Minutes** and enter **30**. Press Enter or leave the field to save the number on this device. Switching units keeps the number you entered. Choose **Use suggested value** to return to 24 hours. A low window can also have a separate reset alert. Dismiss a reset to hide it for that window. A dismissed balance stays hidden until a fresh reading exceeds the threshold or you restore dismissed alerts.

Only successful readings less than a minute old qualify. Use **Sync now** to refresh them. A missing alert does not confirm available funds or quota.

### Manage monitors

Connection badges show the state of each source. In model details, **Visible to this key** means the provider listed the model for that key. **Unverified** leaves access open. A question mark indicates missing capability information and a cross indicates an explicitly unsupported feature.

Open account connection settings and select a source. **Detected only** and **Can connect** do not grant access. ArgusLens can already check supported clients with existing sessions. Choose **Ignore source** to hide an unwanted detection or **Pause monitoring** to stop checking a connected source. Find either under **Ignored / paused**. Restore a source to allow normal checks again. Use refresh for an immediate check. Restoring never signs in or grants permission.

The choice survives rescans and restarts on this device. It covers the source even when you switch accounts in a client. Codex and OpenAI API have separate controls. Pausing stops quota checks, related alerts and publication of that reading. Other devices keep their own readings. Previously uploaded data can remain visible until this device successfully syncs again. Usage history and any enabled history sharing continue.

Pausing keeps keys and sign-ins. Resume first to remove a saved key or disconnect the Cursor dashboard session. Neither monitoring control signs you out of a third-party client or edits OpenCode settings. Paused Go or Codex quota cannot verify a routing choice. Routing can stop if no eligible alternative remains.

Choose **Cards** to compare accounts side by side. The grid fits as many columns as the window allows and keeps cards compact even when a search returns only one or two accounts. Cards in each row share a height and show up to three details. Select **View all** to see all available details for that account. Close the dialog with Escape or the close button. Choose **List** to expand individual accounts and inspect reset times or balances by currency. The list is the default. Up to three accounts expand by default. Larger lists start collapsed. ArgusLens remembers your view and expanded rows separately on this device.

Press `/` to focus the **Account** field below any reset forecasts. Search by account name or monitor ID. Switching between cards and list keeps your search. Bulk actions apply only to matching accounts with details. Clear the field to see all accounts again.

**Resets** shows when the subscription window with the lowest remaining percentage resets. Expand the row or use cards to see each window. Hover over a future reset time for the countdown. **Last checked** shows the latest account check, including failed attempts.

Click anywhere on a row with a chevron or focus it and press Enter or Space. The chevron points right when collapsed and down when expanded. A dot marks an account with no details. Click a card title with a chevron to toggle its details. Cards start expanded and keep their state until you leave the page. **Expand all** changes to **Collapse all** when every matching account with details is open. The action disappears when none have details.

Leave the field blank to check an existing key. Choose **Remove** and confirm to clear that local key and its reading. The dashboard's **Sync now** refreshes the CLI and all configured monitors. The dashboard shows saved API monitors, authorized Cursor accounts and local clients with readings. Configured monitors stay visible when a check fails temporarily. Use **AI provider connections** for initial setup, signed-out clients and detected accounts such as a cached Cursor identity. Use **Ignored / paused** to restore excluded monitors.

Sign in to DeepSeek Harness Desktop and select **Sync now** in ArgusLens. Expand **DeepSeek Harness** to see a masked phone number or email when available and the combined recharge and bonus balance for each currency. The account reports wallet amounts without a subscription percentage or reset time. The separate DeepSeek API monitor may show the same funds if you use the same account. Neither balance enables routing.

ArgusLens checks the local sign-in at startup and every minute. It uses the default Platform grant from `~/.dsh/.credentials.yaml` or the absolute `DSH_HOME` directory to request your profile and balances from `platform.deepseek.com`. Signing out in Desktop clears the reading on the next sync.

If the profile request returns a [CloudFront block or verification challenge](https://github.com/deepseek-ai/deepseek-harness/discussions/11601), ArgusLens keeps checking the wallet every minute and retries the profile after 15 minutes. Choose **Check signed-in client** to retry immediately. A confirmed wallet balance of zero remains visible. **Last known contact** shows the time and masked contact from a successful ArgusLens check within the past hour for the same sign-in. This history stays in memory and clears when you pause monitoring or close ArgusLens.

### Connect without copying a key

In **AI provider connections**, select an account. A successful check only confirms what that monitor can read. It does not authorize inference, transfer subscription credits to an API account or enable routing.

- **OpenRouter** offers [browser authorization](https://openrouter.ai/docs/guides/overview/auth/oauth) when no key is saved. Choose **Sign in with OpenRouter** and review the workspace, spending limit and expiry. The browser shows a localhost callback with a temporary port. Approval creates a spending-capable key. ArgusLens encrypts it locally and checks the key budget and available credits. Remove a saved key before connecting another account. Removing it locally does not revoke it. Manage or revoke keys at [OpenRouter](https://openrouter.ai/keys), including after an interrupted exchange.
- **Codex** and **Claude Code** offer sign-in through the installed CLI when a reading is missing or failed. Finish in the system browser within three minutes. This can change the account used by other CLI sessions. If the CLI needs terminal interaction, run [codex login](https://developers.openai.com/codex/auth) or [claude auth login](https://code.claude.com/docs/en/cli-reference) yourself. Check the account status after the automatic refresh.
- For an existing local login, choose **Check signed-in client**. Follow the client instructions below or sign in to DeepSeek Harness Desktop. GitHub Copilot uses [copilot login](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) in a terminal. In [Kimi Code](https://github.com/MoonshotAI/kimi-code), run `/login` and choose Kimi Code OAuth.
- [Google OAuth](https://ai.google.dev/gemini-api/docs/oauth) requires a registered application and consent configuration. This build uses a Gemini API key. [Vercel OIDC](https://vercel.com/ai-gateway) authenticates project workloads. [OpenCode Go](https://opencode.ai/docs/go/) supports sign-in within OpenCode. These flows do not supply credentials to the corresponding ArgusLens monitors.

### Local client accounts

Open **Subscription & quota** and select **Sync now** after signing in. Local clients are checked at startup and once a minute. Find the setup notes for each client under **AI provider connections**. These checks do not change routing or send prompts.

- **GitHub Copilot** requires a compatible standalone `copilot` CLI on PATH or in a common install location. Sign in through the CLI. The [account quota interface](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/usage-and-billing) reports the remaining percentages and reset dates it has for premium requests, chat and completions. Unlimited categories are excluded from the minimum.
- **Kimi Code** uses a current Kimi Code login in `~/.kimi-code` or `KIMI_CODE_HOME`. For a global account, launch both clients with `KIMI_CODE_BASE_URL=https://api.kimi.ai/coding/v1`. The default is `https://api.kimi.com/coding/v1`. Reopen Kimi Code to renew an expired login. Kimi API cash balances remain separate.
- **Claude Code** uses `claude auth status`. To display recent limits, open **Claude Code** in account settings and select the text under **statusLine · settings.json**. Merge its `statusLine` property into your Claude Code user settings and restart Claude Code. The command requires Node.js. To apply the updated percentage formatting to a previously installed status line, update the command in your settings. If you already use a [custom status line](https://code.claude.com/docs/en/statusline), preserve it and integrate the numeric fields into your existing script instead of replacing it. Quota appears only when Claude Code supplies rate limits. After a minute without a fresh observation the app waits for the next one. Remove the added property to stop sharing limits.
- **Cursor** shows a masked local account hint until you choose **Sign in to Cursor** in the card or account settings. Sign in on the official site in the separate window. Once the dashboard confirms your account, the window closes and ArgusLens checks the signed-in account immediately, on startup and every minute. The account may differ from the editor cache. The card shows the reported remaining percentage, plan, included spending, limit, extra spending and reset date when available. A missing quota stays unavailable. The dashboard interface is unofficial and can change. Use **Disconnect** in account settings to stop checks and clear the local web session.

### Optional desktop quotas

Open **Subscription & quota → Manage accounts → AI provider connections**. Search by account or by the connection method shown under its name.

- **Local sign-in** reuses a signed-in client after you choose **Connect and sync**. The client may supply quota without an email or account name.
- **CLI profile** needs a named local Tencent Cloud profile. Configure it in the CLI first.
- **Web sign-in** opens the provider site in an isolated window. A local Cursor email is only a hint.
- **API key**, **Billing token** and **Team key** identify the credentials you enter in the [provider key settings](#provider-keys-and-readings). The new key connections require a valid reading before ArgusLens saves a replacement.

ArgusLens checks these connections once a minute. Choose **Disconnect** to stop a client check or **Pause monitoring** to suspend it. A failed check, a passed reset or a reading at least one minute old removes the new quota from the main page. Check account settings for errors and use **Sync now** to retry. A zero balance remains visible. A connected account can provide just one metric, such as points, with no cash balance or reset date.

| Account | Setup and scope |
| --- | --- |
| Grok Build (shared) | Use a signed-in Grok Build CLI. Version 2 reports its weekly or monthly pool. Version 1 uses an unambiguous first-party login in `~/.grok/auth.json` to query SuperGrok billing. An explicit extra balance appears separately. Chat, Bot and Build shares are never added together. |
| Meta Muse Code | Run `muse login` in Muse Code 1.4.20 or later. ArgusLens reads the session and weekly allowances that `muse usage --json` supplies. The chat app and API spend are outside this check. |
| Cursor | Choose **Sign in to Cursor** to authorize a persistent dashboard session. A confirmed unified X subscription shows one shared weekly pool in place of legacy monthly figures. When both clients supply weekly readings, Grok Build takes priority even if the logins differ. Pause Grok Build to see the Cursor login's pool. |
| Google Antigravity | Install Antigravity CLI 1.5.22 or later and sign in with Google. The app shows the percentage remaining per model group and period. Gemini Apps and AI credit balances are separate. |
| Bailian Coding Plan (CN) | Sign in to the China console in the temporary window. Use an account allowed to view the plan. The console session can carry wider permissions. ArgusLens only requests user information and the latest plan. Pausing, disconnecting or quitting ends the session. Sign in again to resume. |
| Volcengine Ark Coding Plan | Use `arkcli auth login volc-sso` with read access to your personal plan. Session, weekly and monthly windows exclude team seats and Agent Plan. |
| Kiro | Sign in to Kiro CLI. Allow the local SQLite login to query AWS for monthly base credits. Trial, bonus, pooled and overage credits are outside this reading. |
| Windsurf | Sign in to the editor. ArgusLens prefers a signed-in Devin Desktop client and otherwise checks Windsurf. It uses the local editor login to check visible daily and weekly limits and any reported extra USD balance. Hidden daily fields cannot establish weekly quota. |
| Antigravity Model Credits | Connect separately with an eligible personal Google AI Pro or Ultra login. The CLI runs `/credits` in print mode and may start configured MCP servers. The balance is an integer, including zero. When credits are disabled the CLI may omit the balance. ArgusLens never turns on overages. |
| Tencent TokenHub Personal and Hunyuan | Install a current Tencent Cloud CLI with TokenHub support. Configure a local `arguslens` profile restricted to `tokenhub:DescribeTokenPlanPersonalPackage`. Connect each product separately. The row shows package-wide credits and expiry. Do not use it as a current-cycle allowance. |
| AIHubMix | Sign in with the official CLI. Its session has management rights. ArgusLens runs `aihubmix me --json` against the official host to read the raw quota and preserve balances below one cent. |
| Qoder Global and China | Sign in to the matching site. View the base credit pool and any reported reset. Shared organizational credits are excluded. |
| StepFun Step Plan (CN) | Sign in on the mainland platform. View the five-hour and weekly allowances or the base subscription credit percentage. |
| WorkBuddy / CodeBuddy | Use the WorkBuddy China sign-in for the shared credit packages. The total covers packages in the dashboard summary. Individual rewards and reset dates can differ. |
| Doubao Membership | Sign in to Doubao China to check personal quota windows. This excludes enterprise seats, campaign gifts and Volcengine Ark. |
| TRAE China | Sign in on the China website to check remaining credits, total capacity and any overage. The summary does not establish individual package reset times or international plan usage. |

Bailian, Qoder, StepFun, WorkBuddy, Doubao and TRAE China use separate temporary sign-in windows. Choose **Connect and sync** and complete sign-in there. These sessions can carry broader access. The app checks for a reading every five seconds during sign-in for up to five minutes. Close the window to cancel. Pausing, disconnecting or quitting clears the session. If login expires, disconnect and reconnect. Some external login flows may be unavailable in the private window.

For these clients, install a native executable on PATH where applicable. Renew expired logins in the original client. Some versions and managed accounts do not expose a compatible reading. Masked identities appear when supplied. ArgusLens keeps these new readings on the desktop and never uses them for routing. See the [provider review](DESIGN.md#desktop-provider-review) for interfaces, evidence and limitations.

### Provider keys and readings

Choose the region and plan that issued your key. Use an ordinary API key or the indicated subscription key. Only **xAI API prepaid** accepts a dedicated, restricted team management key. Never enter an administrator or full-access key. Each entry has its own credentials. New monitors have no effect on routing.

| Account | Setup | What the row shows |
| --- | --- | --- |
| OpenCode Go | Enter a Go API key. | The lowest remaining percentage across the five-hour, weekly, and monthly windows. |
| Codex | Sign in with your ChatGPT account using a standalone CLI or a compatible desktop bundle. | Quota windows plus the masked account, plan identifier and finite Codex credit balance when available. Expand the desktop entry for details. Credits have no effect on the quota percentage or routing. |
| DeepSeek Harness | Sign in to Desktop. | Masked contact and remaining wallet balances by currency. |
| DeepSeek API | Enter a direct DeepSeek API key. | Paid and granted balances by currency. The router never uses this account. |
| Vercel AI Gateway | Enter an AI Gateway API key. | [Team credit balance and lifetime spend](https://vercel.com/docs/ai-gateway/sdks-and-apis/rest-api) in USD. The balance excludes Token Pass credits. |
| Xiaomi MiMo Token Plan | Enter a mainland personal `tp-` key. | Remaining credits and percentage for the reported period, plus its UTC end shown in your selected time zone. |
| Xiaomi MiMo API | Enter an ordinary `sk-` key. | Spendable funds after removing frozen amounts. Cash, grants and available credit appear separately. |
| Poe | Enter a Poe API key. | Available points across the plan and add-ons. No cash value or reset is assumed. |
| Hugging Face and Hugging Face Organization | Use a fine-grained token with only billing read access for one user or organization. For an organization, enter its slug with its token. Replace broader tokens if a permission check fails. | Shared Hub product credit in USD by account, including the reported billing mode, available breakdown and next credit expiry when supplied. |
| Synthetic | Enter a Synthetic API key. | Weekly remaining percentage and next replenishment when available, otherwise the reported subscription request counter and renewal. |
| Novita AI | Enter a Novita key. | Available USD credit, cash, credit limit and outstanding invoices. |
| fal.ai | Restrict the key to `billing:usage:read`. | USD balance for the calling account. |
| Venice AI | Use a spending-restricted `VENICE_INFERENCE_KEY_` key. | Account USD, DIEM and bundled credits remain separate. Inference access can be blocked independently. |
| Ollama Cloud | Enter an Ollama cloud key. | Included credit or session and weekly windows. Purchased USD credit appears separately. |
| xAI API prepaid | Create a [team management key](https://docs.grok.com/developers/management-api-guide) with only `team-token:endpoint:ListPrepaidBalanceChanges`. Choose **Save and sync**. The app validates the grant and balance before saving the key locally. | Masked team ID and prepaid API balance in USD, including zero. This excludes personal subscriptions, postpaid limits and spending. No reset is assumed. |
| [OpenRouter](https://openrouter.ai/docs/api_reference/limits) | Authorize in the browser or enter a regular key. | Remaining key budget, cap, reset period and spend. Details include the effective budget, daily free requests and account credits when available. |
| [OpenCode Zen](https://opencode.ai/docs/console/api/models) | Use a Console key with model read access. | Connection and visible OpenCode models. Go has its own monitor. |
| [OpenAI API](https://developers.openai.com/api/reference/resources/models/methods/list), [Anthropic](https://platform.claude.com/docs/en/api/models/list), [Google Gemini](https://aistudio.google.com/api-reference/models/list-models) | Use the provider's API key. The OpenAI API entry is independent of Codex. | Connection and visible models only. |
| Moonshot AI / Kimi | Use a [CN](https://platform.kimi.com/docs/api/balance) or [Global](https://platform.kimi.ai/docs/api/balance) platform key. | Available balance, cash and vouchers in CNY or USD respectively. Kimi membership is separate. |
| [Zhipu AI or Z.AI Coding Plan](https://github.com/zai-org/zcode/blob/main/docs/coding-plan-quota-remaining-api.md) | Use the corresponding Coding Plan key. | Remaining five-hour, weekly and MCP allowances when reported. Standard GLM accounts have no monitor here. |
| [Qwen DashScope](https://help.aliyun.com/zh/model-studio/list-quotas) | Select Beijing or Singapore. Enter the workspace ID and a standard Model Studio API key for that workspace. | Per-model request and token rate limits at account and workspace level. |
| MiniMax M Plan | Use a [CN](https://platform.minimax.cn/docs/m-plan/usage-rules.md) or [Global](https://platform.minimax.io/docs/m-plan/usage-rules.md) subscription key. | Five-hour and weekly windows, including exhausted and unlimited states. |
| MiniMax API | Use a [CN](https://platform.minimax.cn/docs/api-reference/models/openai/list-models.md) or [Global](https://platform.minimax.io/docs/api-reference/models/openai/list-models.md) API key. | Connection and visible models only. |

For OpenRouter, **No key limit** says nothing about available credit. The provider reports all-time key spend separately from the remaining amount for the current budget period. If the [account balance request](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits) returns **Insufficient access**, the key's own readings remain available.

For **Connection only**, the number is a model count. A plus sign marks a partial list. Open the account and select **Models visible to this key** to search the IDs returned by the provider. A successful list request can return zero models. It does not verify inference access, spending limits or credit. Check the provider console for billing. An unsupported directory entry cannot accept a key.

For MiniMax, select **MiniMax M Plan** with the matching region and subscription key to check the windows your plan reports. **MiniMax API** shows visible models. Check the regional console for prepaid credit.

### Check Qwen limits and local usage

In **Subscription & quota → Manage accounts → AI provider connections**, search for **Qwen**, **DashScope** or **Bailian**. Select the region where you created the key. Copy the workspace ID (starting with `llm-`) and its standard API key from Model Studio, then choose **Save and sync**. Leave both fields blank for a later check or replace them together. Checks run at startup and on manual refresh. They never send a prompt.

Choose **View model limits** and search by model. The count covers models with returned limit entries. A plus sign indicates partial results. Read **Account** and **Workspace** separately. For example, 300 requests / 60 s is a ceiling over 60 seconds. A dash means no supported ceiling was returned. The service does not report how much of that limit is left.

[Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/) can use different accounts. Its [local history](#inspect-a-task) works without a saved key. Do not enter OAuth credentials, administrative access keys or dedicated [Coding Plan](https://help.aliyun.com/zh/model-studio/coding-plan-faq) or [Token Plan](https://help.aliyun.com/zh/model-studio/token-plan-usage-quota) keys. Check the matching provider console for prepaid credit and remaining plan allowances. Connecting a workspace does not download its task history.

### Check OpenAI API credits

In account settings, select **OpenAI API** and choose **Sign in to preview grants**. You can also start from the quota card or expanded row. The preview works without an API key. A saved key still checks model visibility on startup and **Sync now**.

1. Sign in to OpenAI Platform in the private window. Select the API organization that received the funds. It may differ from the organization behind your API key. Ask its owner for help if billing is unavailable.
2. On **Credit grants**, check the organization before choosing **Preview grants**. Choose **Keep browsing** to switch organizations. If a redirect is blocked after login, choose **Open Credit grants** to continue in the same session. Right-click a blank part of the page to reopen Credit grants or retry the preview.
3. Review the subtotal for the displayed rows and expand **Grant details** to compare each remaining amount with the original grant. The preview compares the earliest expiry with today in your selected zone and highlights dates within seven calendar days. Received and Expires keep the dates shown by OpenAI. Missing categories show a dash. Without an explicit type, the grant stays **Unclassified**.
4. Choose **Clear** to dismiss the preview. The private session ends when its window closes or after ten minutes. The local preview clears within five minutes or when you leave the view. Sign in again for an updated reading.

This experimental reader supports an English USD table with Received, State, Balance and Expires columns. It cannot establish a whole-wallet balance, read other pages, or tell purchased and promotional funds apart from dates or amounts. It does not run background checks or send alerts. Some sign-in providers may block embedded windows. If sign-in or recognition fails, check [Billing overview](https://platform.openai.com/settings/organization/billing/overview) and [Credit grants](https://platform.openai.com/settings/organization/billing/credit-grants) directly. Mobile shows these links without receiving the preview.

For [subscription credits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions), the first grant may be prorated. A renewal estimate cannot confirm a new grant or establish when existing credits expire. Signed-in Codex limits are separate.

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

### Mobile intelligence

**All** opens first. Read model launches, product updates and changes to plans, pricing or limits in publication order, newest first. **Models**, **Products** and **Quota and policy** narrow the feed. Changing categories clears provider and status selections and keeps the time range. Tap **Expand all** on a long excerpt to read the rest of the synced text. **Open original** opens a supported publisher or social post in your browser. This contacts the publisher.

      <p>
Active alerts and forecasts appear in cards. When a forecast precedes the official reset, the card shows how early it is in hours and minutes. A lead under one minute appears as “Less than 1 min early”. Announcements and past events appear in a list. Synced announcements show the supplied post as a single paragraph. Tap the source row to expand the announcement history. When a separate headline and summary are available, they appear on separate lines.

Tap the calendar beside **Filters** to open the same time picker used in **Task usage**. **Today**, **Last 7 days**, **Last 30 days** and **All time** take effect immediately. Choose **Custom**, enter both dates and tap **Apply** to include both calendar dates in the selected zone. Dates apply to the latest revision of each thread. **Today** refers to the snapshot date in the selected zone.

Open **Filters** to combine providers with news types or event statuses. Tap **Expand all** to search a long provider list. Leave a group empty to include every value. Check the result count and tap **Show results** to apply. Closing the panel discards edits. **Reset filters** inside the panel keeps the selected time range. Remove individual chips or tap **Clear all** to restore the full tab.

On quota cards and past events, expand **Source & history** for revisions in reverse chronological order and past reset times. Compare estimated and official times in your selected time zone. An elapsed estimate does not confirm recovery. This preview is separate from the desktop app.

### Public news without a desktop

After sign-in, open **Intelligence** to read model launches, product changes and plan or pricing announcements from OpenAI News, Cursor Changelog and the Google Gemini blog. The optional service checks these public feeds and Tibo’s unofficial Codex reset mirrors every 30 minutes even when all desktops are offline. It works before your first device sync. Open the original article to check the publisher's terms and availability.

The service also checks @OpenAIDevs, @sama and @thsottiaux, including a separate reply feed for @thsottiaux. It uses the same fixed RSS backups as the desktop apps and keeps the Bluesky backup for Tibo. A phone needs network access to the service. Neither desktop needs to be linked or running. A desktop pause only affects that computer. The phone labels unofficial mirrors and links to the original post or pinned Bluesky copy. Posts keep their original language.

Each author can supply up to 20 matching posts alongside the separate reset history. Feeds can miss posts or change later. A successful backup RSS check can be reused for 40 minutes, so the 30-minute collector may skip a round. The visible mobile app checks the shared feed every 30 minutes. A stale label shows when an author's last successful check is at least an hour old or the latest check failed.

**Quotas** shows how many providers have pending reset forecasts. Tap the count to compare reset times in your selected time zone, earliest first. **Est.** marks an expected time and **By** marks a deadline. Each row shows **Today**, **Tomorrow** or a later calendar date on the same line as the time. English uses a 12-hour clock with AM or PM. Chinese uses a 24-hour clock. Multiple accounts and windows from the same provider count once. Tap anywhere on a provider row with a chevron to open its card and scroll to it. The list collapses automatically. Tap the count to reopen it. If several accounts match, the earliest pending reset wins, even when sorting by remaining percentage. Other cards keep their current state. Use **Intelligence** in the bottom navigation to read public posts and their history. A matching early reset appears on the account card even when collapsed. **Soonest reset** uses that time for both the window and the account. **Lowest % left** still uses the provider reading. Expand the card to compare the source and countdown with the regular reset in your selected time zone.

A **Reset deadline** means the source expects a reset by that time. An **Announced reset** or **Estimated reset** gives a specific time. For example, a weekly reset expected by December 26 at 7 PM can appear ahead of the regular January 1 reset. If unconfirmed, it leaves the card at midnight in your selected time zone. A December 27 reset announced on December 26 stays visible. The remaining percentage stays as reported. Only an account reading can confirm recovery. A forecast that quota will run out early does not change the reset time.

Public Codex posts appear first in **Intelligence**. The mirror may be late or incomplete. A current public countdown remains available without a desktop, with a minute-old reading or with a snapshot over three minutes old. Older readings keep their original timestamps. Conflicting, withdrawn or outdated announcements leave the regular time in place.

To hide the current group of reminders, expand the count on **Quotas** and tap **Dismiss** below the provider list. Card details stay visible. On **Intelligence**, **Dismiss** clears just the selected public reminder. Both pages share public dismissals in this browser. New forecasts, revisions and the final 30 minutes can trigger another reminder. The app sends no system push notifications. Cached sources show their last check and do not trigger reminders.

The app combines official articles with synced news, keeps one copy of matching stories and marks older readings. If the service is unavailable, existing desktop news remains readable. Use **Retry** to check again after a connection failure. Personal reset forecasts still require fresh desktop readings. Operators can follow the [deployment and read contract](supabase/cloud-intelligence.md) to enable this service and review Free plan usage.

### Chinese news translations

In the Chinese mobile interface, automatic translation starts on. Use the switch above the news list to show originals across the feed. This browser remembers the setting when storage is available. Use the language button beside a headline to compare that story with its original. Expand a long summary below the text. Tap the time for publication history or the publisher name with an arrow to open the source. English always uses the publisher's wording. Recognized model names, product names and technical terms keep their original spelling. Missing translations and desktop-only posts retain their original text. Check the source link for exact pricing and policy terms. Operators can enable [free translation](supabase/cloud-intelligence.md#optional-chinese-translations).

## Development

Run all npm commands from the repository root. The desktop app and the optional OpenCode plugin run in separate processes. See [Process boundaries](DESIGN.md#process-boundaries) for their interfaces and storage rules.

| Directory | Contents |
| --- | --- |
| `src/main/` | Electron startup, IPC handlers, local storage, database reads, quota refresh and routing setup. |
| `src/preload/` | The sandboxed bridge to the desktop app. |
| `src/renderer/` | React entry point, page components, preference hooks, styles and image assets. |
| `src/shared/` | IPC channel names, translations and task calculations shared by the desktop processes. |
| `src/opencode/` | OpenCode hooks, routing policy and the agent template. |
| `tests/` | Offline tests and temporary fixtures. |
| `scripts/` | Build and commit checks used locally and in CI. |
| `.githooks/` | Git entry points for commit and merge checks. |

### Commands

| Command | Result |
| --- | --- |
| `npm test` | Runs offline policy, mock CLI and hook, SQLite, quota, release and commit checks. Installer ZIP tests use Python 3.8 or later. On Windows they look for `py -3`, `python` or `python3` and report a skip if none is available. |
| `npx --no-install electron tests/analytics-ui.mjs` | Checks Usage & costs after compilation with synthetic usage and subscription readings. |
| `npm run test:records-ui` | Compiles the app and checks routing badges, filters and table layout in both languages using synthetic logs in an offscreen Electron window. |
| `npm run test:task-ui` | Compiles the app and checks task tables, scrolling and alignment across all four pages in both languages with mock data in an offscreen Electron window. |
| `npm run test:mobile-auth-ui` | Checks sign-in, error, registration, profile and sign-out layouts, focus and input retention when switching languages at four sizes in a hidden Electron window. Uses a temporary build and simulated Auth responses. |
| `npx --no-install electron tests/openai-window-ui.mjs` | Tests private window isolation and grant previews using simulated HTTPS pages. |
| `npm run test:quota-ui` | Compiles the app and tests quota row interactions and card layout in a hidden Electron window with mock accounts. |
| `npm run check:types` | Checks TypeScript for the Electron main process, preload and renderer entry points without emitting files. |
| `npm run compile` | Builds the Electron bundles and copies renderer and plugin resources into `out/`. |
| `npm start` | Compiles and launches Electron with the current user's data. |
| `npm run packapp` | Tests, compiles, and packages the current platform into `dist/` without publishing. Windows uses NSIS and macOS uses DMG. |

After moving from the previous layout, run `npm run compile` before launching Electron directly. The build no longer reads bundles from the repository root. Installed plugins, language preferences, quota views and account files need no migration.

### Installer builds

Every push to `main`, including a merged pull request, automatically starts both installer workflows. To rebuild one or both platforms, choose **Run workflow** on `main` in GitHub Actions or ask a repository-connected agent.

- [Package ArgusLens for macOS](.github/workflows/package-macos.yml) builds an Apple Silicon DMG on the dedicated `arguslens-mac` runner. Only PengyuW007 can start a manual build. Keep the Mac signed in, awake and online. The local `package-arguslens` command checks the requested revision, builds in a temporary sandbox and verifies the app signature and disk image.
- [Package ArgusLens for Windows](.github/workflows/package-windows.yml) builds a Windows x64 installer on a GitHub-hosted runner.

[Schedule macOS recovery](.github/workflows/macos-schedule.yml) gives the dedicated Mac 90 seconds from the original request. If it is still waiting, [Recover macOS installer](.github/workflows/macos-fallback.yml) joins the GitHub-hosted Apple Silicon queue. The original Mac can still pick up the job during any hosted wait. A running local build keeps its normal build timeout. Local failure or a stalled worker also qualifies for recovery.

If GitHub fails a hosted queue before assigning a runner, the scheduler can try twice more. A cancelled workflow or a failed hosted build ends recovery. A newer main tip or owner request supersedes older queues. Windows runs independently.

Look for `ArgusLens-macos-arm64` on the successful original or recovery run. The scheduler has no installer. The losing queue may show a cancellation. To stop a pending request, cancel the original Mac run while it is active or the active recovery run after handoff. For a separately authorized rebuild, start a fresh **Package ArgusLens for macOS** request on `main`. The scheduler accepts only first attempts and only the scheduler can authorize the recovery workflow.

Each workflow uses the version in `package.json` and retains its installer artifact for seven days.

### Stable desktop releases

Every push to `main`, including documentation changes, keeps both daily builds running. Pushes, merges and packaging never publish a GitHub Release. Follow the [stable release checklist](RELEASE.md) to promote a reviewed pair from one main commit with a separate owner dispatch. The [release workflow](.github/workflows/stable-release.yml) defaults to anonymous verification. It does not rebuild installers or enable mobile links.

Published releases use `ArgusLens-macos-arm64.dmg` for Apple Silicon and `ArgusLens-windows-x64.exe` for Windows x64. Compare downloads with the release's `SHA256SUMS` and confirm the corresponding source revision in About. See [recovery and verification](RELEASE.md#recovery) if a check fails.

### Commit checks

Run `npm run hooks:install` once in a new checkout to point Git at `.githooks`. If you already use custom hooks, integrate the tracked hooks into your existing setup instead. Git does not enable repository hooks when cloning.

For every commit, add a dated heading and a specific bullet at the top of the [change history](Project_SSOT.md#change-history). Stage the file with your other changes. The pre-commit hook runs automatically. Use `npm run check:ssot` to check the staged version manually. The date must match the committer's local calendar date.

For a merge commit, use `git merge --no-commit`, retain both histories, add an entry for the merge, stage the result, and run `git commit`. The merge hook pauses automatic merge commits for this step. Fast-forward updates create no new commit.

For GitHub pull requests, prepare one logical change and one new entry relative to the target branch. The `ssot` job checks individual commits, the merged tree and the predicted squash subject when a PR opens, changes title, reopens or receives new commits. Wait for the latest run after an edit even if the commit ID stays the same.

Use the commit subject format for PR titles. Aim for **60 characters or fewer** to leave room for GitHub's suffix. The hard limit is **72 Unicode code points** including the type prefix and ` (#NUMBER)`. For example, ` (#71)` leaves 66 for the title and ` (#100)` leaves 65. To preview a committed branch updated with the latest base, substitute the actual PR number and title in this shell command.

```sh
PR_NUMBER=71 PR_TITLE='feat: filter mobile Intelligence by date' \
  node scripts/check-ssot.mjs --squash "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
```

Split unrelated changes into separate PRs. Use **Squash and merge** after the checks pass and confirm the entry date still matches the merge date. A regular GitHub merge creates an extra commit without its own entry.

PR #12 combined three entries in `07b2111`. The range checker validates those three entries in sequence only for that exact commit. Later commits still require one new entry each.

The `commit-msg` hook checks the first line of your message. The [commit checks workflow](.github/workflows/check-ssot.yml) verifies both the message and the change record for each new commit in branch pushes and pull requests, including commits made without hooks. For new topic branches and unavailable previous tips, it checks only commits outside `origin/main`. It excludes `cb32933` and its ancestors so that a new branch can include history from before these rules.

#### Repository settings for squash merges

Once the updated workflow is on `main`, keep the existing strict GitHub Actions check `ssot` required. Verify a title-only edit triggers it. Set the default squash title to the PR title for both single- and multi-commit PRs. An administrator can run the following from this checkout, preserving the current message body setting and branch protection.

```sh
gh api --method PATCH 'repos/{owner}/{repo}' -f squash_merge_commit_title=PR_TITLE
gh api 'repos/{owner}/{repo}' --jq .squash_merge_commit_title
```

Until the setting changes, GitHub can use a lone commit's subject. Always compare the final first line with the checked PR title plus suffix. CI cannot see manual edits in the merge dialog. The push check reports violations after the merge.

For server-side enforcement, first test a branch ruleset on a temporary branch. Reject commit messages matching `^[^\r\n]{73}` to limit only the first line. Test multiline bodies, manual overrides and branch updates before targeting `main`. GitHub [metadata restrictions](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) can also reject intermediate commits, including merge subjects that CI exempts.

### Commit messages

Follow the [Areone Commit Message Guide](https://github.com/AreoneDev/Areone-Development-Handbook/blob/main/Guidance/Commit_Message_Guide.md). Write an English subject in the form `<type>: <short summary>`. Start the summary with a command such as `add`, `fix` or `remove`. State what changed and why. Keep each commit focused on one logical change.

| Type | Use for |
| --- | --- |
| `feat` | A new capability |
| `fix` | A correction to existing behavior |
| `refactor` | Code restructuring that preserves behavior |
| `perf` | Faster execution or lower resource use |
| `docs` | Guides, comments or diagrams |
| `style` | Formatting changes that preserve behavior |
| `test` | New or revised tests |
| `chore` | Other project maintenance |
| `build` | Dependencies, versions, build tools or configuration |
| `ci` | Automation for integration or delivery |
| `ops` | Deployment, monitoring or infrastructure |
| `revert` | Undoing a previous change |

Aim for 50–72 characters on the first line. The guide includes shorter examples, so the checks accept shorter subjects. They require a listed lowercase type, a colon, one space and a nonempty summary. The 72-character limit includes the prefix. For larger changes, an optional list of bullets can explain the reasons and effects.

```text
fix: include older sessions in the task overview totals

- Count calls beyond the recent list so totals cover the full history.
- Keep the timeline limited to recent calls for quick navigation.
```

Before committing, run `npm test` and `npm run compile`. Check the staged changes for debug code, passwords and other secrets. Authors and reviewers should compare the message and change record with the diff to verify the type, imperative English wording, purpose and scope.

Edit local merge and revert subjects to follow the same format. Check the final squash subject on GitHub, including any PR number. CI allows GitHub's default pull request and branch update titles only for two-parent merges attributed to GitHub. These merges still need their own dated change record.

Use English for all future project contributions. See [AGENTS.md](AGENTS.md) for contributor instructions and [DESIGN.md](DESIGN.md) for architecture, routing behavior, and storage details.

## Application icons

The desktop app, installers and mobile home screen use the mint A with a lens. Existing home screen shortcuts may keep the previous icon until the OS refreshes it. If necessary, remove the shortcut and add it again.

Edit [the vector master](src/renderer/assets/logo.svg) and run `npm run icons` to refresh the mobile PNGs. Keep these files together. Desktop compilation generates the Windows ICO and macOS icon source under `out/icons`. See [brand guidance](TRADEMARK.md).

## License and source

Copyright 2026 PengyuW007. [ArgusLens](https://github.com/PengyuW007/arguslens) uses the [Mozilla Public License 2.0](LICENSE) (MPL-2.0). Commercial use and sale are allowed. When distributing covered source, keep it under the MPL and preserve applicable notices. When distributing executables, tell recipients how to obtain the corresponding covered source, including your modifications, under the MPL by reasonable means in a timely manner for no more than the cost of distribution. Independent new files containing no covered code may use other licenses. See the [Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/).

Choose **Settings → About ArgusLens** on desktop or **ArgusLens → About ArgusLens** on mobile for copyright, offline license text, third-party notices and **Source code**. Copy the desktop address into a browser or follow the mobile link. Local builds with uncommitted code or unknown revisions identify themselves as local. Do not distribute these builds without providing matching source.

Before release, verify the full commit URL works for recipients and retain access to that revision. Forks should update the distribution URL in [scripts/legal.mjs](scripts/legal.mjs) while preserving original attribution. Review [NOTICE](NOTICE), [brand guidance](TRADEMARK.md) and [third-party notices and open provenance questions](THIRD_PARTY_NOTICES.md).
