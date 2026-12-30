<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Mobile monitoring

[ArgusLens](../README.md) · [Sign in](#mobile-sign-in) · [Providers](#connect-providers-on-mobile) · [Link a computer](#connect-a-computer-from-mobile-profile) · [Usage](#usage-filters) · [News](#mobile-intelligence)

Open [ArgusLens Mobile](https://arguslens-mobile.pages.dev/) and sign in with Google, GitHub or email. Use the same ArgusLens account across devices to see shared desktop snapshots. **Account & devices** shows the providers connected in this tab and each desktop’s last delivery separately. Reloading can restore ArgusLens sign-in in the same tab. Each provider requires separate authorization.

## Mobile sign-in

Tap **ArgusLens** on the sign-in or monitoring screen to choose English or Simplified Chinese. Before signing in, choose **Sign in to ArgusLens** to focus the email field. Tap outside the menu, go back or press Escape to dismiss it. Changing the language keeps your entries and the current sign-in or registration step. Use the eye button to check or hide your password.

Choose **Create account** and use at least eight password characters. Follow the email link and sign in separately. To request a replacement link, enter the email on **Sign in** and choose **Resend verification email**. Complete provider sign-in in the original tab. After signing in, choose **ArgusLens → Account & devices** to open **Profile** and see your email or account ID and desktop sync status. Tap **X** to return to the monitoring page. Select **Sign out** and confirm to switch accounts. Other sessions stay signed in. Sessions require tab storage. Reloading contacts Auth to restore the session.

On desktop and mobile, open the ArgusLens menu to check which account you are using. **Account & devices** shows a masked email address and an initial from your name or email. Open it to see the full address. A sync warning can appear below the address. Device counts in the details refer to computers with shared snapshots, including older readings. They do not indicate active sessions. On desktop, **Sign out** asks for confirmation. **×** closes the dialog and keeps you signed in.

## First mobile visit

**Quotas** opens as soon as you sign in, even while desktop data is loading. A direct page link takes precedence. If no desktop has synced, **Link a desktop** opens optional setup in **Profile**. You can also [check supported providers](#connect-providers-on-mobile) without linking a computer. The first upload removes the prompt without changing pages.

Tap the refresh icon on any page below to fetch desktop snapshots. The app checks again when your phone reconnects. If a computer has synced without quota readings, check its monitored accounts.

- **Quotas** shows the most recent desktop reading per known account, shared windows, original currencies and reset times in the selected zone. A passed reset needs a fresh reading. Unknown identities remain separate.
- **Usage** opens on the current day in your selected time zone across all devices. Shared calls count once, even when only part of a history was copied. The overview and breakdown include subsessions. The model breakdown shows localized reasoning levels in Chinese. Tap **Calls** or **Total tokens** to sort, then tap again to reverse the order.
- **Intelligence** opens on news about model launches, feature updates, plans and pricing. Open **Quota and policy** for matched early reset forecasts. Times use the selected zone. An estimate never confirms recovery.

## Connect providers on mobile

Open **ArgusLens → Account & devices → Manage AI accounts** to check a provider without a desktop. Only this screen checks which providers the site offers. It repeats the check when you reopen it or reconnect to the internet. Expand **Which quotas can I check on my phone?** to see the available providers and what each measures. The guide appears only when at least one provider is available. Only the provider buttons start authorization.

An empty list or a site with mobile checks disabled requires no action from you. Desktop snapshots sync separately. Use the header refresh after the operator enables a provider. If the list fails to load, use **Check again**. Incomplete proxy setup requires the site operator. If prompted to sign in again, renew your ArgusLens session. You can refresh authorized providers even when desktop sync or provider discovery fails.

Tap an available AI account to review access and authorize it. To add another provider, choose **Connect AI account**. Each provider accepts one connection in the current tab. OpenCode Go shows remaining quota windows. xAI shows a team’s prepaid USD balance. GitHub Copilot shows personal AI credits used this UTC month. It cannot infer remaining allowance. These cards stay in **AI accounts**. They may refer to different accounts from those on **Quotas**. Use the back arrow to return to **Account & devices**. Closing it takes you back to your previous tab and keeps active connections.

All three checks use the ArgusLens proxy on Supabase. No browser-to-provider route is enabled. Use a dedicated Go or xAI key with exactly the displayed read permission. The proxy receives the key when you connect. For Copilot, approve the separate GitHub App on GitHub. The proxy exchanges the code and handles the provider token. Never paste a desktop credential, a general-purpose key or a model key.

On **AI accounts**, use **Refresh reading** for one provider or the header refresh for all connections. Offline, refresh is disabled. Returning to this screen or reconnecting while it is open refreshes interrupted readings, readings at least a minute old and Go readings past a reset. Retry failed checks manually. Each card shows when it was checked and when access ends. A temporary failure, network interruption or minute without a new observation marks the reading historical. A denied request or expired connection clears the reading. Check the required permissions and choose **Reconnect**. If the service withdraws a provider, choose **Check again** to see when you can reconnect.

Access lasts up to one hour in this tab. Refreshing a reading keeps the original deadline. Reloading the page, signing out or disconnecting clears local access. Revoke credentials separately in provider settings. There is no unattended cloud monitoring. Checks require valid Supabase sign-in and a reachable, enabled proxy. See the [configuration and verification guide](../supabase/provider-read.md) before rollout.

**Codex** appears on mobile only through desktop snapshots. Each percentage shows the quota left in that window at the last successful desktop check. Check the reading time, especially on a historical snapshot. Refreshing the phone can fetch a newer upload. Only the desktop can query Codex and share a new reading. **Gemini API** usage is counted by project and cannot establish remaining Google AI Pro or Ultra personal quota. ArgusLens cannot read those personal limits.

Claude Code, Cursor, Kimi Code and DeepSeek Harness use local sessions. DeepSeek API, OpenRouter, Kimi API, Vercel AI Gateway, Zhipu AI, Z.AI and MiniMax plans also lack a verified mobile read-only connection. Check the provider’s dashboard or use an optional desktop snapshot for those readings. Each new mobile integration needs a separately verified least-privilege grant. Connection checks such as OpenAI API model access cannot establish a balance.

## Connect a computer from mobile Profile

Open **ArgusLens → Account & devices** on your phone. Expand **Desktop devices** for optional setup. If you already have a linked device, choose **Add another computer**. Select **Mac** or **Windows**. Choose **Copy** next to the address and send the link to your computer. Tap the address to select the full URL for manual copying. Expand **Installation and sync help** for numbered steps to install the app, sign in with the same account, sync and check the new computer on your phone.

**View builds on GitHub** opens the platform’s build page. Follow the [installer instructions](../README.md#installer-builds) on your computer. Check [desktop sync](desktop.md#desktop-account-and-sync) before sharing any data.

If Help shows **Check sync options**, support for the selected build has not been confirmed. Check the account menu on the computer. Downloading the app alone does not link a device.

If automatic setup is available, the second step in Help shows **Sign in and sync this computer**. Review sharing on the computer and choose that sign-in option with the same account. **Use locally only** keeps usage on that computer.

Leave the app open. Profile shows each device and the time its data arrived. Open the help section for download or sync issues. The desktop section on the phone can only show data the computer has already uploaded.

## Quotas and desktop updates

The app opens **Quotas**. Use the sort menu beside the page title to order windows by reset time or remaining percentage. The sort menu and bulk action stay together as you scroll. Each account has its own row. Wide screens align accounts, readings and reset information in columns. Narrow screens stack them in the same card. Tap the summary to show or hide additional windows and account details. Numbers with chevrons and forecast links work independently. Balances show the reading time in place of a reset time. If any cards are closed, **Expand all** opens them. Once all cards are open, the same button offers **Collapse all**. When there are three or fewer accounts, all open by default. A collapsed card shows the first window in sort order and flags low, outdated or unconfirmed readings in other windows. When all readings are outdated, one notice shows the observation time or range. Last sync refers to desktop delivery. Values marked **last seen** are historical. Reset times use the selected zone. Missing resets, outdated readings and windows awaiting confirmation remain distinct. Open **ArgusLens → Account & devices** for device status, last sync and sign-out.

On **Quotas**, tap the sort button to see both orders below it. If space runs out, the menu opens above when there is more room there. Use the arrow keys and Enter to choose an order or Escape to cancel. A **last seen** label marks a historical balance or percentage. Tap a reading with a chevron to show its value and **Copy** action below the row. Tap the reading again or press Escape to close it.

Mobile counts use the same K, M, B and T suffixes as desktop in both languages. For example, 128000 calls display as 128K and 26970827 tokens as 26.97M.

On **Task usage**, expand **desktop notices** to inspect older deliveries or missing task history. Tap the desktop time for the latest receipt. On **Quotas**, historical readings keep their original desktop observation times. Expand a desktop notice to see a failed desktop check. A receipt tells you when an upload arrived. It cannot establish whether a computer is running or whether a mobile provider check succeeded. For newer task history and local sessions such as Codex, let the source desktop share a new snapshot. Both Mac and Windows still check their own monitored accounts when sharing is off.

After an upgrade expands sharing, **Review sharing** opens the account dialog. Read the per-call scope and choose **Enable sync** only if you agree. The toolbar refresh button checks local quotas. It cannot grant upload permission.

Automatic desktop uploads wait up to 25 seconds for the current round of quota checks. If a provider stalls, sync continues with available readings and their original timestamps. A local Cursor cache warning only affects account detection. It does not require signing in again.

Older desktops can report a Cursor failure from a local account hint alone. Update the desktop and let it sync again. If you use Cursor quota monitoring, refresh Cursor on that desktop and sign in again if prompted. A retained quota shows the time of its last successful reading. Other accounts continue syncing independently.

The app checks for desktop uploads when it returns to the foreground and every 30 seconds. A desktop snapshot older than three minutes is stale. Private readings stay in memory while the session is valid. An offline reload opens only the static shell. Open **ArgusLens → About ArgusLens** to see the running app version and short Git commit. Local previews use a random `local.` identifier. **New version available** shows the offered build separately. Choose **Later** to keep working in this tab or **Update now** to reload it. After dismissal you can still update from **Account & devices**. Other tabs keep their current screen. If installation fails, reconnect and try again. On the first upgrade from an older shell without these controls, close all tabs and installed app windows after an online visit, then reopen.

## Language and date ranges

Use **Simplified Chinese** or **English** in the **ArgusLens** menu at the top left to switch languages without losing the current page, filters, sort order or expanded history. The sliding highlight marks the current language. On Usage and Intelligence, **Time range** follows the menu language. Presets take effect immediately. Custom dates cover the last 30 calendar days on Usage and can extend through the snapshot date on Intelligence. For custom dates, tap **Apply** to save or use the upper-right ×, Back or Esc to discard edits and keep your current filters. The native date picker may follow your browser or system locale. The first visit uses Simplified Chinese for Chinese browser locales and English otherwise. Your choice stays in this browser and works offline after the preview is cached. If browser storage is blocked, the choice lasts until reload. Account names, model IDs and source material stay in their original language.

See [appearance](desktop.md#appearance-on-desktop-and-mobile), [time zones](desktop.md#time-zones-on-desktop-and-mobile) and [usage values](desktop.md#usage-values) for settings and number formats on both platforms.

## Usage filters

The overview pairs each label with its value. **Model calls**, **Total tokens** and **Cache hit rate** share one row on wide screens. On narrower screens each pair has its own row with the value on the right. A dash means the selected calls have no input tokens, cache reads or cache writes to measure.

Tap the calendar button beside **Task usage**. It shows the current range and defaults to **Today**. Select **Today**, **Yesterday**, **3 days**, **7 days**, **14 days**, **30 days** or **All time** to update the totals immediately. Select **Custom** to set both dates within the latest 30 dates in your selected zone according to the server clock, then tap **Apply**. Both endpoints are included. Older activity contributes only to **All time**.

After upgrading, review the sharing details and choose **Enable sync** on each desktop. Uploads include account-specific call fingerprints, per-call token counts and 15-minute time slots for recent calls. Allow one successful sync to refresh the history on your phone. Original session and response IDs, prompts and paths stay local. No history import is needed.

**All devices** combines the latest snapshots automatically. Tap it to inspect one installation. If older software, missing history or a size limit prevents reconciliation, a notice identifies incomplete coverage. Upgrade and refresh the affected desktop. Single-device totals include older aggregates when the entire bucket falls within the range. When a UTC bucket crosses a selected boundary and timing is unavailable, Usage excludes the ambiguous calls and shows the affected intervals in your selected zone. Choose **UTC** for whole UTC days or **All time** to remove the date filter.

Tap **Calls** or **Total tokens** to sort all model groups. Tap again to reverse the order. Use **Previous** and **Next** above or below the table to browse ten groups at a time. The overview and total always cover the full filtered result.

## Browse public models on mobile

After signing in, open **ArgusLens → Model catalog** even if no desktop has synced. Type a model name, a provider name or both in one search, such as `Kimi K3 Wafer`. IDs work too. To see one provider, start typing its name and tap its suggestion. Remove the provider to compare the same search across providers. Searches stay in the browser. More models load as you scroll. Close the panel or use Back to return to the same page.

Each model previews two providers. Tap the pin beside a provider to prioritize it across the catalog. The most recent pins with both input and output prices come first. Zero counts as a price. Remaining slots favor complete quotes from the recognized publisher and OpenRouter, then a regional publisher or another selected channel such as Vercel AI Gateway or OpenCode. Tap a pin again to remove it or open **Pinned** to manage the list. Manual price sorting temporarily overrides this order.

Pins sync through your ArgusLens account. Sign in on another phone or browser and open the catalog to see them. An open catalog checks again when it returns to the foreground. If a change cannot be confirmed, tap **Retry**. Simultaneous edits on different devices can overwrite each other. Only the ordered provider IDs are saved as a preference. The catalog does not track provider usage.

To import pins from an earlier browser version, tap the time next to **Models.dev**, check the listed providers and choose **Add to my account**. Other people may have used this browser. The old list stays on this device and is never imported automatically.

Tap the provider count to see all offers or **Show fewer** to return to the preview. A single matching model opens with all its providers visible. On phones, the full provider name sits above six aligned values under fixed headings. Compare input and output prices, context and maximum output in tokens, and cache read and write prices without scrolling sideways. **Show IDs** adds the original provider and model IDs to every row. Tap **Input** or **Output** to sort prices within each model from low to high, again to reverse and once more to restore the original order. When every model has a single listing, these controls sort the models.

Prices are base USD rates per million tokens. A dash means missing data. Zero is a reported rate and may require a subscription. Similar names can refer to different versions or plans. Check identifiers and limits before comparing. Tap the time beside [Models.dev](https://models.dev/) for the full collection date, time zone and pricing notes. A listing cannot establish access or actual charges. If loading fails, choose **Retry**.

## Mobile intelligence

**All** opens first. Read model launches, product updates and changes to plans, pricing or limits in publication order, newest first. **Models**, **Products** and **Quota and policy** narrow the feed. Changing categories clears provider and status selections and keeps the time range. Tap **Expand all** on a long excerpt to read the rest of the synced text. **Open original** opens a supported publisher or social post in your browser. This contacts the publisher.

Active alerts and forecasts appear in cards. When a forecast precedes the official reset, the card shows how early it is in hours and minutes. A lead under one minute appears as “Less than 1 min early”. Announcements and past events appear in a list. Synced announcements show the supplied post as a single paragraph. Tap the source row to expand the announcement history. When a separate headline and summary are available, they appear on separate lines.

Tap the calendar beside **Filters** to open the same time picker used in **Task usage**. **Today**, **Last 7 days**, **Last 30 days** and **All time** take effect immediately. Choose **Custom**, enter both dates and tap **Apply** to include both calendar dates in the selected zone. Dates apply to the latest revision of each thread. **Today** refers to the snapshot date in the selected zone.

Open **Filters** to combine providers with news types or event statuses. Tap **Expand all** to search a long provider list. Leave a group empty to include every value. Check the result count and tap **Show results** to apply. Closing the panel discards edits. **Reset filters** inside the panel keeps the selected time range. Remove individual chips or tap **Clear all** to restore the full tab.

On quota cards and past events, expand **Source & history** for revisions in reverse chronological order and past reset times. Compare estimated and official times in your selected time zone. An elapsed estimate does not confirm recovery. This preview is separate from the desktop app.

## Public news without a desktop

After sign-in, open **Intelligence** to read model launches, product changes and plan or pricing announcements from OpenAI News, Cursor Changelog and the Google Gemini blog. The optional service checks these public feeds and Tibo’s unofficial Codex reset mirrors every 30 minutes even when all desktops are offline. It works before your first device sync. Open the original article to check the publisher's terms and availability.

The service also checks @OpenAIDevs, @sama and @thsottiaux, including a separate reply feed for @thsottiaux. It uses the same fixed RSS backups as the desktop apps and keeps the Bluesky backup for Tibo. A phone needs network access to the service. Neither desktop needs to be linked or running. A desktop pause only affects that computer. The phone labels unofficial mirrors and links to the original post or pinned Bluesky copy. Posts keep their original language.

Each author can supply up to 20 matching posts alongside the separate reset history. Feeds can miss posts or change later. A successful backup RSS check can be reused for 40 minutes, so the 30-minute collector may skip a round. The visible mobile app checks the shared feed every 30 minutes. A stale label shows when an author's last successful check is at least an hour old or the latest check failed.

**Quotas** shows how many providers have pending reset forecasts. Tap the count to compare reset times in your selected time zone, earliest first. **Est.** marks an expected time and **By** marks a deadline. Each row shows **Today**, **Tomorrow** or a later calendar date on the same line as the time. English uses a 12-hour clock with AM or PM. Chinese uses a 24-hour clock. Multiple accounts and windows from the same provider count once. Tap anywhere on a provider row with a chevron to open its card and scroll to it. The list collapses automatically. Tap the count to reopen it. If several accounts match, the earliest pending reset wins, even when sorting by remaining percentage. Other cards keep their current state. Use **Intelligence** in the bottom navigation to read public posts and their history. A matching early reset appears on the account card even when collapsed. **Soonest reset** uses that time for both the window and the account. **Lowest % left** still uses the provider reading. Expand the card to compare the source and countdown with the regular reset in your selected time zone.

A **Reset deadline** means the source expects a reset by that time. An **Announced reset** or **Estimated reset** gives a specific time. For example, a weekly reset expected by December 26 at 7 PM can appear ahead of the regular January 1 reset. If unconfirmed, it leaves the card at midnight in your selected time zone. A December 27 reset announced on December 26 stays visible. The remaining percentage stays as reported. Only an account reading can confirm recovery. A forecast that quota will run out early does not change the reset time.

Public Codex posts appear first in **Intelligence**. The mirror may be late or incomplete. A current public countdown remains available without a desktop, with a minute-old reading or with a snapshot over three minutes old. Older readings keep their original timestamps. Conflicting, withdrawn or outdated announcements leave the regular time in place.

To hide the current group of reminders, expand the count on **Quotas** and tap **Dismiss** below the provider list. Card details stay visible. On **Intelligence**, **Dismiss** clears just the selected public reminder. Both pages share public dismissals in this browser. New forecasts, revisions and the final 30 minutes can trigger another reminder. The app sends no system push notifications. Cached sources show their last check and do not trigger reminders.

The app combines official articles with synced news, keeps one copy of matching stories and marks older readings. If the service is unavailable, existing desktop news remains readable. Use **Retry** to check again after a connection failure. Personal reset forecasts still require fresh desktop readings. Operators can follow the [deployment and read contract](../supabase/cloud-intelligence.md) to enable this service and review Free plan usage.

## Chinese news translations

In the Chinese mobile interface, automatic translation starts on. Use the switch above the news list to show originals across the feed. This browser remembers the setting when storage is available. Use the language button beside a headline to compare that story with its original. Expand a long summary below the text. Tap the time for publication history or the publisher name with an arrow to open the source. English always uses the publisher's wording. Recognized model names, product names and technical terms keep their original spelling. Missing translations and desktop-only posts retain their original text. Check the source link for exact pricing and policy terms. Operators can enable [free translation](../supabase/cloud-intelligence.md#optional-chinese-translations).
