<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Desktop guide

[ArgusLens](../README.md) · [Local history](#local-history) · [Tasks](#inspect-a-task) · [Costs](#review-spending-trends) · [Sync](#desktop-account-and-sync) · [Display settings](#interface-language) · [Usage values](#usage-values)

## Local history

The app reads local sessions without API keys. You can use each client independently. ArgusLens can read existing history even when the client is closed.

| Client | Local history |
| --- | --- |
| OpenCode V2 | `~/.local/share/opencode/opencode.db` under the configured XDG data directory |
| Codex desktop and CLI | `~/.codex/sessions`, `~/.codex/archived_sessions` and titles from `session_index.jsonl`. Set `CODEX_HOME` for a different root. |
| MiniMax Code | Local usage table in `~/.minimax/v2/sqlite/runtime-state.sqlite`. Set `MINIMAX_DATA_DIR` or `MAVIS_DATA_DIR` to override the root. |
| Qwen Code | Monthly usage files under `~/.qwen/usage/token-usage-YYYY-MM.jsonl`. Set `QWEN_RUNTIME_DIR` or `QWEN_HOME` to override the root. |
| DeepSeek Harness | Session logs under `~/.dsh/sessions`, including compressed v4 logs. Set `DSH_HOME` for a different root. |

Search for `Codex` or `DeepSeek Harness` in **Task scheduling** to find those sessions. The app reads session titles, directories, activity and reported usage locally. Local client monitors can use existing sign-ins. API monitors use provider keys. Activity from other devices or clients needs a local record in one of these sources.

Use the center navigation to switch between **Task scheduling**, **Subscription & quota**, **Usage & costs** and **Intelligence**. An underline marks the current page. The header and content edges stay aligned across all four pages, even when the account list needs a scrollbar.

On the right, the circular arrows beside the routing mode run **Sync now**. Hover over the arrows or use Tab to focus them and check refresh intervals. Press Enter or Space to sync. The confirmation clears after five seconds. Press Escape to dismiss the hint or confirmation sooner. Database errors remain visible until the database is readable again.

See [provider connections](providers.md) to check quotas or troubleshoot a missing reading. For setup help, see [installer builds](../README.md#installer-builds) or [run from source](../CONTRIBUTING.md#run-from-source).

Two installers can show the same version. Open **Settings → About ArgusLens → Source code** and compare the commit at the end of the address with the build you received. For support, share the short commit, operating system, provider and status line. Keep account details and credentials private.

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

Open **Usage & costs**. **Usage overview** shows model calls, tokens, cache hit rate and average daily tokens. **Cost trends** shows estimated spend, daily average, peak daily cost and change from the preceding period of equal length. Today is incomplete. Choose **Bar**, **Line** or **Both** next to **Export** at the top right of the chart. The app remembers your selection across both views. A single day uses actual recorded calls by hour in the selected time zone. Empty hours have no recorded calls, future hours are marked separately, and a priced zero remains zero. Unpriced hours are marked with a question mark. Repeated clock hours are combined. Skipped hours have no recorded calls. Select a recorded hour to inspect its calls. The export remains a daily summary. The chart indicates how many calls have prices. A dash means no measurement. Only OpenCode calls with valid creation and completion timestamps contribute to response time.

The model and provider rankings scroll independently. Hover over a daily bar to see tokens and estimated cost. Select a populated cell, bar or ranking to inspect matching calls in **Task scheduling**. Use the link beside the task title to restore the original chart and filters.

Choose **Call heatmap** to see calls in the selected time zone. Multi-day ranges open in **Date** view. Each cell represents one calendar date. Up to seven dates appear in a row. Longer ranges show one week per column, starting on Monday. The color scale runs from zero to the busiest day for the current range and provider. Stripes mark dates outside the selection.

Hover over a cell or use Tab and the arrow keys to see its full date, weekday and exact call count. Select a populated date to inspect that day's calls. For longer ranges, use the month labels above the grid to locate a week. In the weekly layout, Left and Right move by week and Up and Down move by day.

Switch to **Hours** beside **Export** to compare activity by weekday and hour. A single day opens directly in this view. For up to seven days, each selected weekday shows the month and day, even across New Year. Hover over the date or focus an hour to see the year. The toolbar shows the full range. For longer periods, each row shows how many dates it covers. For example, **Mon ×5** means each cell adds up that hour across five Mondays.

The hour columns stay aligned when you change the date range. While a new range loads, the previous heatmap keeps its own dates and totals. You can choose another range during the wait. Task inspection and export resume when the new data arrives.

For up to seven days, hover over an hour or focus it to see the full date, time slot and call count on one line. From eight days onward, bars compare each date with the busiest date for that weekday and hour. Through 90 days, the panel lists all matching dates, including those with zero calls. For longer ranges, it shows the total, how many dates had calls, the peak count on a single date and up to five dates with the most calls. Ties favor newer dates. Hold Shift to see all matching dates in chronological order. Release Shift to return to the summary. Select a populated hour to inspect calls from all matching dates, including those outside the top five. Escape closes the details in either view.

Open **By project** to compare directories by usage, cost, calls and response time. Expand a project to see its full local directory, cache hit rate and provider/model breakdown. **View all** includes directories outside the top five. Use **Export** at the right end of the chart toolbar to choose **Export CSV** or **Export JSON**. Both formats contain the same daily totals for the selected provider filter and calendar without directory names. CSV headings follow the interface language. JSON uses stable English field names and represents missing estimates and response times as `null`. Switching between Chinese and English keeps the selected view, provider, date range and expanded projects.

## Review spending trends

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

## Follow public updates

Open **Intelligence** to search posts and replies, filter by connected account or topic, and compare the source time with your latest quota check. A saved key selects the corresponding feeds even if the latest check failed. Codex uses a successful CLI reading. Catalog entries and historical usage alone never subscribe you. Related accounts indicate potential relevance. A shared company feed may cover other products, plans or regions.

Both filter menus open below their controls. Topic counts reflect your account, search and unread filters. The unread count applies to the selected topic. Select a post to see when its source was checked and how much quota remains in each subscription window. The detail pane also links to up to three other recent posts that share an account and match your filters.

While the desktop app is running, it automatically checks public sources about every five minutes. No extra API key or X login is needed. Requests expose your network address and the selected public feed to its host. ArgusLens sends no account keys, quota values or prompts. **Sources** shows the last successful check and lets you pause individual feeds or all feeds on this device. Requests already in progress may finish. Opening a post launches the default browser.

Windows and macOS check public feeds independently. If only some checks fail, the Intelligence heading shows how many succeeded and how many failed. Each enabled feed counts separately, including a backup mirror when used. Open **Sources** to identify the failed feeds. If every check fails, **Update failed** indicates whether you can still read cached announcements from this session. These checks are separate from app upgrades, quota readings and device sync.

**Quota and plans** covers resets, changes to usage limits and subscription pricing. **Model releases** covers launches and access changes. **Major features** covers selected capabilities such as larger context windows and reasoning modes. The bell includes the first two topics by default. Select **Follow source** on a feature to include features from that source for 24 hours after publication. Existing follows still apply.

Unread posts have a dot in the desktop bell. Selecting a post in the bell or in Intelligence marks it read. While it still qualifies for the bell, the post stays in place with gray text and a **Read** label. Select it again to reopen its details. **Mark all read** applies to the current Intelligence list. The app remembers read status on this device when the same posts return after a restart.

Connected OpenAI or Codex, Cursor and Gemini monitors also check the corresponding OpenAI News, Cursor Changelog and Google Gemini RSS feeds. Each appears under **Sources** with its own pause control. Social posts come from unofficial X mirrors. Mirrors may miss replies, edits or image-only announcements. Topic matching can miss or misclassify announcements. Check the original before relying on an update.

If **teapawt.net** fails for @OpenAIDevs, @sama or @thsottiaux, the desktop checks the corresponding **ruf.st** RSS feed. This includes a separate feed with replies for @thsottiaux, who also has a Bluesky backup. Each mirror can see your network address and the requested public feed. **Sources** shows each mirror separately. Pausing a primary feed also stops its fallback requests. You can pause an individual backup while it is listed. The desktop stops using a backup when its primary recovers.

After an HTTP 429 response, the desktop waits at least 15 minutes before contacting that RSS host again. A longer server retry period takes precedence. A successful ruf.st check is cached for 40 minutes, so posts may arrive later than the usual five-minute check. No extra login or API key is required. The [mobile news service](mobile.md#public-news-without-a-desktop) checks these feeds independently.

**Quota** shows dated official incident reports next to affected accounts in both views. Two distinct failed readings trigger a check where a status source is available. A report may concern a different product. Open it for details. A successful reading stops checks. A matching resolution stops checks and remains visible for up to five minutes while the account still fails. Pausing all sources also pauses status requests.

For a reset with a recognizable time, Intelligence shows the time in your selected zone and a live countdown. For example, "tomorrow by 4pm PST" uses the calendar day of the post in PST and indicates a deadline. A second reset keeps its own deadline even when it quotes the first. Corrections, cancellations and reported completions update only their matched history. Ambiguous times have no countdown. The bell shows announcements for 24 hours after publication and during the 24 hours before a scheduled reset. In the final 30 minutes the same row gets a new unread dot, even if you already read the announcement. Opening it marks this reminder read. The row leaves the bell at the reset time or earlier if the reset is cancelled or confirmed complete.

Linked corrections replace the countdown and keep earlier posts under **Announcement history**. A postponement without a new time suspends the countdown. A withdrawal or reported completion stops the announcement reminder. Missing posts alone do not imply cancellation. Check the original and your account reading before relying on an update. Announcements never change quota or routing.

On **Subscription & quota**, open **Reset forecasts** to compare upcoming resets in your selected time zone. The strip counts each provider once and shows the earliest matching reset. Switch between **By time** and **By provider**. Expand a provider's additional resets to compare rounds. Select a row to focus the matching subscription window, even when an account search hides it. Dismissing the current reminders keeps the inline details. A revision, another round or the last 30 minutes can bring back a reminder.

In both layouts, **Est.** marks an expected time and **By** marks a deadline, including announcements from Tibo. **Scheduled** preserves the provider's original time. Open the source in a card or expanded row to inspect the post in Intelligence. Unscoped announcements apply only to the next scheduled window. Corrections update the forecast. Withdrawals, ambiguous changes, conflicting times and unavailable or stale sources leave the provider schedule in place.

A **By** time is the latest announced time. A fresh reading can show that a fixed quota window already restarted after the post on the deadline day, even if some of the new quota has been used. Both quota views then show **Recovery confirmed** and the next provider reset. Once all matching windows show recovery, Intelligence keeps the announcement time, stops counting down and drops the bell reminder. A high percentage alone cannot establish early recovery.

When a live countdown ends on this page, the app requests a new reading for that provider. **Sync now** lets you check again until the end of the reset day in your selected time zone. At midnight, the previous day's unconfirmed reset leaves the account summary and details. Later rounds keep their countdowns even if they were announced on an earlier day. You can still read the posts in Intelligence. Only provider readings determine recovery, remaining quota, quota alerts and routing.

## Manage alerts

Open the bell in the header on any page. The compact list scrolls when needed. Its badge counts unread Intelligence reminders and active account alerts. At zero the badge disappears and you can still reopen read posts. **Dismiss** hides an account alert. Select **Alert settings** to switch each type on or off, change thresholds or restore dismissed alerts. All three types start enabled for new installations. Existing preferences and dismissals stay on this device. Alerts do not send desktop notifications, play sounds or change routing.

- **Low balance** checks available DeepSeek and Kimi balances, Vercel team credits and permitted OpenRouter account credits at or below USD 5 or CNY 30 by default. Enter a nonnegative amount and press Enter or leave the field to save. Key limits do not establish the account balance.
- **Low subscription quota** checks each limited window separately. The suggested threshold is 10% remaining. Choose a whole percentage from 0 through 99. Dismissals last until recovery or the next known reset.
- **Upcoming reset** shows a countdown and the reset time in your selected zone for used, limited windows. Choose **Minutes** or **Hours** and enter a positive whole number in **Lead time**. For a half-hour reminder, select **Minutes** and enter **30**. Press Enter or leave the field to save the number on this device. Switching units keeps the number you entered. Choose **Use suggested value** to return to 24 hours. A low window can also have a separate reset alert. Dismiss a reset to hide it for that window. A dismissed balance stays hidden until a fresh reading exceeds the threshold or you restore dismissed alerts.

Only successful readings less than a minute old qualify. Use **Sync now** to refresh them. A missing alert does not confirm available funds or quota.

## Desktop account and sync

The Mac and Windows installers include the public ArgusLens connection settings. Launch the app normally, even if you previously used a launcher script.

Open **ArgusLens** at the top left on each computer. On a supported desktop, review the sharing details and choose **Sign in and sync this computer**. Use the same account on Mac and Windows. The first transfer starts after device verification. The desktop shows **Pending** until it receives its own new snapshot. Choose **Use locally only** to skip sign-in or **Sign in to view only** to read without sharing.

The [enrollment service](../supabase/desktop-enrollment.md) and a supporting desktop build must be available first. Each computer creates and keeps its own signing key. No administrator approval or manual key setup is required. Existing Mac registrations and historical Windows readings remain available. After upgrading Windows, sign out of the old session and choose **Sign in and sync this computer**. The new installation gets a separate device ID.

Use **Continue with GitHub** or **Continue with Google** in your system browser, or choose **Continue with email** and enter your email and password. For a new email account, choose **Create account** and then **Continue with email**, set a password of at least eight characters, follow the confirmation link once and return to sign in. If you chose view-only access, open **Manage account** and choose **View synced data**. To publish from this computer later, sign out and choose **Sign in and sync this computer**. Keep the source app open for new readings. A new login can reuse a valid device key for the same account. Stopping sync or signing out requires an explicit choice to share again.

The account dialog opens with a combined summary. The panel below your email shows the data source and this computer’s sync status. With multiple devices, open **All devices** to limit provider readings and today’s usage to one device. Choose **All devices** again to restore the summary. Press Esc while the device list is open to close it without changing the selection or closing the account dialog. The filter does not affect sync or device verification. Expand a provider for reset and identity details. The bottom bar keeps **Sign out** on the left and sync controls on the right. **Refresh** exchanges the latest local readings immediately. Provider checks run separately. The app retries every minute while sync is enabled. The last successful exchange time is local to this run. Readings older than three minutes show **Stale**. **Today’s usage** includes calls, tokens and estimated USD from midnight in your selected time zone through the latest synced activity. Switching zones recalculates the summary for the selected source or all devices. Identical hourly call and token totals for a provider count once after date filtering. See [design limitations](../DESIGN.md#desktop-sync) for overlapping histories.

**Stop sync** stops transfers on this computer and clears the view. **Sign out** also removes its saved session. Both leave the last uploaded snapshot available to other devices. Reconnect and sign in with the same account to replace it. An administrator can delete rows by owner and device after stopping sync. Offline sign-out cannot guarantee server revocation.

Desktop sync shares masked account details, balances, quotas, resets, news and estimated costs. Usage history includes models, providers, reasoning levels, token counts, account-specific call fingerprints and 15-minute time slots for recent calls. Prompts, original session IDs, paths and provider keys stay on the computer. See [mobile monitoring](mobile.md) to read shared data and [service setup](deployment.md) to use a different backend.

## Interface language

Open **ArgusLens** at the top left and select **English** or **Simplified Chinese** under **Language**. The menu groups your ArgusLens account and device sync with language, appearance and time zone. ArgusLens starts in Chinese and remembers your choice. Switching keeps the current page, filters and unsaved form values. The browser return page follows your preference. External sign-in sites control their own language. Session content and model identifiers remain unchanged.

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
