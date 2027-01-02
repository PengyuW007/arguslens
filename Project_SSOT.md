# ArgusLens project single source of truth

This file is the authoritative record of what changed in ArgusLens and when. See [README.md](README.md) for current usage, [DESIGN.md](DESIGN.md) for implementation details, and [AGENTS.md](AGENTS.md) for contributor instructions.

## How to record a change

- Add one new entry at the top of **Change history** in every commit, including merges. Keep separate entries for changes made on the same day.
- Use the heading `### YYYY-MM-DD - Short description`. Use the local commit date as shown by `git log --format=%cs`. For GitHub-generated commits, CI also accepts the UTC date of the same timestamp.
- Include at least one new `- ` bullet with three or more English words describing the specific change. Explain where it happened, how it affects users or contributors, and any required upgrade steps. Keep earlier entries intact and in order.
- Stage this file with the change and run `npm run check:ssot`. See [README.md](README.md) for local hook setup and merge instructions.
- Use `git log -- Project_SSOT.md` to find the commit for an entry. Entries reconstructed from earlier history include their original commit IDs.

## Change history

### 2027-01-02 - Separate Muse App and Muse Code quota checks

- Detect the Muse desktop app independently of the Code CLI. Choose **Connect and sync** for Meta Muse App and sign in to muse.ai in the isolated window. Show weekly quota and optional plan, reset, token and billing details in the desktop list, cards and account panel. Reuse this web session across restarts until it expires or the user pauses or disconnects. Cover consent, action discovery, response validation and both window sizes with synthetic data.

- Distinguish an empty allowance, API key billing and missing usage data in the desktop quota preview and connection details. Keep the recheck action and link to Meta’s subscription guide. Reject conflicting responses and prevent failed checks from enabling model listings. Cover these cases with synthetic CLI and bilingual window tests. Rebuild and restart ArgusLens to see the new diagnostics.

### 2027-01-02 - Clarify pending local clients on the desktop quota page

- Label desktop app matches and CLI discovery separately from connection status. Count each shared Antigravity or Tencent launcher once in the preview and keep independent actions for its monitors. Preserve search, exclusions, active readings and manual connections. Cover these cases with synthetic detection and bilingual layout tests. Rebuild and restart the desktop app. No account changes are required.

### 2027-01-01 - Verify desktop provider tests across platforms

- Keep macOS temporary path prefixes out of credential assertions and allow only the known Windows system tar executable through the fixture. Run provider setup regressions on both platform builds.

### 2026-12-31 - Diagnose desktop provider setup and refresh failures

- Display subscription windows in connection details for Codex, Copilot, Claude Code and Kimi Code when available. Hide completed sign-in instructions for clients with readings. Show Copilot automatic selection separately from model IDs, preserve unlimited entitlements and use the same Copilot configuration directory for login and quota checks. Test the profile, reset units, automatic selection and usage cards.
- Run the Muse catalog command in an empty temporary directory so the client can list models when the home directory contains the temporary root. Remove the directory after success, failure or cancellation.
- Show a specific recovery step for Muse keychain failures after browser approval. Avoid prompting for authorization again in the subscription guide when the CLI already returned no allowance. Cover both behaviors with synthetic client and bilingual panel tests.
- Allow up to 15 seconds for native version checks on Grok, Muse and Antigravity and the initial sign-in help probe so OS verification can finish on first launch. Keep the command support checks in place.
- Offer user-initiated installation of verified native client releases in a private directory. Reuse existing launchers, support cancellation and keep the system PATH unchanged. Update release pins when providers retire a download.
- Guide browser and device sign-in for compatible clients through the existing focused login action. Check the current account before starting sign-in and refresh the selected meter afterwards. Remember the chosen Kimi region in ArgusLens and keep authorization codes out of the renderer.
- Cover installation integrity, restricted arguments, cancellation, region selection and the install-to-reading flow with synthetic clients and bilingual UI tests. Document setup limits for key-based, organization and status-line integrations.
- Show detected clients with pending setup directly in Subscription & quota. Match desktop names on macOS and Windows, share Codex discovery across the panel, login and quota checks, and recognize native Windows npm packages on x64 and ARM64.
- Refresh pending local clients on window focus, respect existing consent and pause settings, and prefer a new installation scan over an older missing-tool result.
- Show recognized client-listed models for Codex, GitHub Copilot, Grok Build and Muse Code only after a recent compatible response. Normalize Codex reset seconds for the catalog freshness check. Keep catalog results out of authorization, billing, routing and other accounts.
- Separate desktop app hints, executable discovery, account checks and model listings in AI provider connections. Resolve native Windows installers and npm clients, verify Muse usage support and keep missing, expired and malformed readings distinct from zero.
- Recognize Grok Bot as a desktop app hint and select the quota command using the unified Grok CLI version, independent of its public release number. Keep valid limits with a null period without inferring a weekly pool.
- Distinguish a Muse Code response with no subscription allowance from a signed-out client and an exhausted window. Keep setup instructions collapsed for this response.
- Discover Kimi and Kiro tools before login, bind regional Kimi grants to their official endpoints and distinguish missing Tencent profiles and signed-out Antigravity, Ark and AIHubMix tools from service errors.
- Show localized setup guidance and one check result. Preserve the last valid observation time on temporary failures, keep scheduled checks running after targeted requests and discard late results on exit. Preserve the shared Grok and Cursor pool preference.
- Update the provider guides and cover synthetic CLI, service, registry, refresh and bilingual layout cases. Rebuild the desktop app. No credential migration or mobile update is required.

### 2026-12-29 - Shorten the README and add a Simplified Chinese edition

- Keep the record date consistent with the GitHub squash timestamp.

- Keep English as the default and link both README editions from the top of each page. Document the language exception and show the same synthetic usage data in each interface language. Guide readers through preview installation, provider connections, optional phone sync and feedback. Explain installer limits and what sharing sends.
- Move the desktop, mobile, provider, routing and deployment instructions into linked English guides. Collect development and release procedures in CONTRIBUTING.md. Link directly to the new sections from design and release documentation while retaining existing README anchors. No application update or migration is required.

### 2026-12-29 - Show desktop call activity by date and hour

- Open the multi-day call heatmap by date and keep hourly analysis available. Show a single day by hour. Use the selected provider and time zone for daily and hourly counts, distinguish quiet dates from excluded dates and preserve task inspection.
- Show the date, hour and count on one line for up to seven days. Compare dates for longer ranges and summarize the five busiest dates beyond 90 days. Hold Shift to see all dates. Keep the grid aligned and retain the previous reading while a new range loads.
- Update the guides and cover daylight saving time, cross-year ranges, keyboard navigation, delayed responses and both desktop layouts in English and Chinese. Rebuild the desktop app. No data migration is required.

### 2026-12-29 - Separate desktop account preferences from service settings

- Group ArgusLens sign-in, devices, sync status, language, appearance and time zone in the desktop brand menu. Keep the language selector exclusively in that menu. Sign-in, device, provider and routing dialogs use the selected language.
- Distinguish AI provider connections from the ArgusLens account. Keep tool integrations, alerts and About in Settings. Show the package version with the existing source and license information. Preserve the settings section, unsaved input and return destination during preference changes.
- Update the guides and release checklist. Cover keyboard navigation, focus, form state and legal information in mock desktop tests. Rebuild the desktop app. No migration or mobile update is required.

### 2026-12-29 - Add local appearance controls to desktop and mobile

- Add System, Light and Dark to both ArgusLens menus. Follow the device by default, remember manual choices locally and apply them before the first page renders. Keep filters, form entries and account data intact.
- Share colors for dashboards, charts, dialogs and mobile sign-in. Update the mobile browser bar, allow room for cross-year dates in narrow desktop filters and cover switching with synthetic tests. Rebuild both clients. The mobile security review must be renewed before publication. No data migration is required.

### 2026-12-28 - Keep mobile date ranges readable across years

- Keep the 30-day label visible on narrow Intelligence screens. On Task usage and Intelligence, show both full dates on separate lines when a custom range crosses a year boundary. Keep other ranges on one line when they fit and adapt the adjacent controls in English and Chinese.
- Document the layout and test localized labels, accessible dates, touch targets and resizing in both directions. Use an explicit English locale and platform-independent bundle paths for Chrome checks on Windows. Date limits and filtering are unchanged. No upgrade steps are required.

### 2026-12-28 - Stabilize Mobile Pages checks and isolate provider reading display

- Pull public Docker Hub images before starting the isolated desktop test. Pin Mailpit, GoTrue and PostgREST by version and digest, keep Postgres 17 patch updates and retry only transient pull failures with sanitized diagnostics.
- Cover integration script changes on pull requests without publishing test-only changes. Include the protected desktop Intelligence module in both trigger lists. Run provider UI checks in Chrome, wait for each refresh to start and finish before checking results and focus the tab under test during release checks. Exercise retry limits, cleanup, release paths, accessibility and approval boundaries with synthetic tests.
- Render validated provider readings outside the protected connection controls and flag provider ticket access in the security scan. Keep all existing protected paths and require operator review of the new revision and outstanding changes before publication. No database migration is required.

### 2026-12-28 - Expand desktop account connections and quota monitoring

- Add opt-in desktop connections for local clients, private console sessions and scoped keys. Distinguish subscription windows, points, model credits and wallet balances. Validate xAI team and Hugging Face permissions and avoid counting the shared Grok and Cursor pool twice.
- Show Codex account and credit details, isolate Harness profile failures from wallet checks and retain verified zero balances. Keep new readings out of routing and mobile uploads. Document provider limitations and how to connect in account settings.
- Add desktop type checks and synthetic account, privacy, layout and Windows CLI and installer tests. Run `npm install` and rebuild. Replace overly broad Hub tokens and enable desired providers. No data migration is required.

### 2026-12-28 - Align numeric precision across desktop and mobile views

- Limit USD and CNY costs, balances and budgets to two decimal places in charts, summaries, details, alerts and accessible text. Preserve signed sub-cent indicators, unpriced values, model rates and original values for copying and export.
- Use consistent formatting for token shares, rankings, signed changes, time intervals, model limits, counts and mobile pagination. Keep precise quota readings behind accessible meter labels and round the optional Claude Code status line.
- Document the rules and cover rounding boundaries, keyboard and pointer hints, clipboard values and exports with synthetic tests. Rebuild the clients. Users of an existing Claude Code status line can update the command to adopt the new display. No data migration is required.

### 2026-12-28 - Keep read Intelligence posts in the desktop bell

- Keep eligible posts in place with a muted Read label and let users reopen their details. Count unread reminder phases and active account alerts in the badge. Preserve the final 30-minute reminder, expiry rules and account alert dismissals.
- Update both guides and test mixed and fully read lists, navigation, reloads, deadlines and dismissals with synthetic data in both desktop languages and window sizes. Wait for fresh Electron frames when capturing previews. Recompile the desktop app. No data migration is required.

### 2026-12-28 - Reconcile desktop reset deadlines with fresh quota readings

- Use one forecast for desktop quota lists, cards, Intelligence and the bell. Keep the public deadline visible and stop the countdown and reminder when fresh readings confirm recovery across matching windows. Preserve later rounds and the next provider reset.
- Refine the shared reset scope check for incidental uses of "some". Document the behavior and replay the Toronto Codex deadline with synthetic readings, partial recovery and competing announcements. No upgrade steps are required.

### 2026-12-28 - Detect Codex bundled in the ChatGPT Mac app

- Find the Codex app-server executable in current and legacy ChatGPT.app and Codex.app resource layouts on macOS, including nested CLI bundles. Finder-launched ArgusLens can use the desktop app without inheriting a shell PATH.
- Show pending setup when the client is missing, link to the official Codex CLI guide and explain how to sign in and retry. Cover discovery, precedence and account settings with synthetic fixtures. Rebuild the desktop app. Mac hardware validation remains pending. No credential migration is required.

### 2026-12-28 - Align desktop call detail actions

- Grouped export and maximize controls on the right of the desktop call details toolbar and added a subtle divider between them. No upgrade steps are required.

### 2026-12-28 - Balance the desktop usage and cost chart toolbar

- Place the token unit, time zone or priced call count beside the view controls or cost title. Show the selected time zone for hourly usage because the view already names the unit. Keep chart modes and Export together on the right, with Export in the same position on the heatmap.
- Update both guides and check toolbar alignment in Chinese and English at both window sizes. Capture mock previews from fresh Electron paint events on Windows. Rebuild the desktop client. No migration is required.

### 2026-12-28 - Add selectable usage and cost chart modes

- Add bar, line and combined charts for desktop token usage and estimated costs. Remember the selection and group the compact Export button beside chart controls. Preserve its complete tooltip and accessible label.
- Aggregate single-day charts by recorded local call hour, distinguish future, missing, unpriced and measured zero values, and retain task drill-down and daily exports. Update both guides and verify bilingual mock layouts at two window sizes. No migration is required.

### 2026-12-28 - Link desktop task details to usage and cost filters

- Share date and provider filters across Task scheduling and Usage & costs. Open matching task details from daily bars, weekday and hour cells, model rankings and providers. Place Cost trends shortcuts beside subscription names in both list and card views, including collapsed accounts.
- Query local history within validated calendar bounds, including sessions outside the recent list. Keep the tree, model lists and grouped calls independently scrollable and allow users to maximize the timeline.
- Localize the desktop controls in Chinese and English, use compact counts, keep cross-year ranges on one line in the standard 12px interface font and label project totals. Align the provider list beneath its selector in the comparison dialog and track window resizing for filter and export menus. Separate filtered per-call exports from daily summaries.
- Let users choose minutes or hours for upcoming subscription reset alerts in Settings or the bell. Preserve saved hours, the 24-hour default, dismissals and independent low quota alerts.
- Update both guides and cover calendar boundaries, SQLite reads, exports, layout, filters, alert thresholds and return navigation with synthetic data. Rebuild the desktop client. No migration is required.

### 2026-12-28 - Identify the signed-in account and group desktop sync controls

- Show a name or email initial and a masked address in the desktop and mobile brand menus. Keep sync warnings visible and count desktop snapshot sources in account details.
- Group the desktop source picker and local sync result below the account header. Keep sign-out separate from sync controls and restore focus after cancellation. Reduce sign-in spacing on short windows.
- Update the guides and test identity, layout, keyboard navigation and sync recovery with synthetic data. Rebuild both clients and review the mobile security revision before publication. No migration is required.

### 2026-12-28 - Show only enabled mobile providers

- Limit quota help in Manage AI accounts to the providers available for mobile authorization. Hide it when the list is empty or unavailable. Remove the Codex and Gemini notes without changing desktop snapshots.
- Record the approved production trial of OpenCode Go, xAI and GitHub Copilot. Test individual enablement, session isolation, withdrawal and bilingual layouts with synthetic accounts. Publish the mobile client after backend review. No desktop upgrade is required.

### 2026-12-28 - Match the desktop device picker to other filters

- Reuse the desktop dropdown styles in Account & devices. Cover keyboard selection, scrolling, focus and Escape with simulated devices. Rebuild the desktop app. No migration is required.

### 2026-12-28 - Monitor Qwen and MiniMax independently of OpenCode

- Read Qwen Code monthly ledgers and MiniMax Code V2 usage rows for desktop task analysis and trends. Keep response IDs private and distinguish model counts from quota readings.
- Connect Beijing and Singapore DashScope workspaces to check rate limits. Show configured accounts in quota views and keep setup and detection in account management.
- Treat missing and empty OpenCode stores as normal. Report partial history per source, retain healthy activity and account sync, and suppress incomplete exports.
- Update the guides, offline account prototype and mock coverage for provider checks, local history and desktop layouts. Rebuild the app. No migration is required.

### 2026-12-28 - Add tool integrations and check OpenCode routing compatibility

- Rename the desktop task page to Task analysis. Open Tool integrations from Settings and move routing records there. Keep the Manage accounts shortcut for matching OpenCode subscription models and existing installations. Check local model references before setup and require explicit consent for free fallback. Keep records and restore available when detection fails.
- Update the guides and test navigation, compatibility and local client scenarios with synthetic data. Rebuild the desktop app to use the new settings. Existing installations need no migration.

### 2026-12-27 - Separate daily tasks, subscription limits and usage history

- Open Task scheduling on today’s calls, total tokens and cache hit rate in the selected time zone. Keep expandable token details and full session and turn histories with model breakdowns.
- Replace the routing tab with Analytics. Open searchable logs from OpenCode routing settings or a planned task entry. Hide the inactive routing indicator. Routing consent and configuration remain unchanged.
- Show pace estimates beside subscription limits and resets. Open spending trends in Analytics with optional provider filtering and return to the previous account search and scroll position.
- Compare daily costs, tokens, calls and weighted cache hit rates with model and provider shares, aligned project columns, response times and a weekday and hour heatmap. Keep local directories out of sync and CSV and JSON summaries.
- Localize the three desktop views and CSV headings in Chinese and English. Test time boundaries, projections, exports, navigation, language changes and mock desktop layouts. Rebuild the desktop app to use these changes. No migration is required.

### 2026-12-27 - Group desktop quota settings and account controls

- Put connection and routing dialogs under Manage accounts and keep spending trends directly accessible. Place search, counts, a single bulk action and the layout switch together below reset forecasts. Support keyboard search and collapsible cards without changing saved list preferences.
- Update the desktop documentation and bilingual mock UI checks for menu focus, account states and filtered expansion. Rebuild the desktop app to apply the layout. No data migration is required.

### 2026-12-27 - Distinguish Codex launch failures from missing quota readings

- Retry Windows Store discovery on manual checks and use the desktop bundle if the operating system cannot start a standalone Codex client. Keep the selected client after startup and distinguish sign-out, incompatible account types, invalid readings and timeouts.
- Show the failed step in desktop account details and remove the installation prompt for clients without readings. Cover simulated processes, discovery failures and bilingual account views. Update the desktop app and check the signed-in client again. No data migration is required.

### 2026-12-27 - Find bundled Codex clients and clarify quota setup

- Let desktop quota checks and explicit sign-in find the Windows Store or macOS Codex bundle when a standalone CLI is unavailable. Keep account checks separate from session history and hide sign-in when the executable is missing.
- Use desktop filters to route supported local clients awaiting readings to Needs attention and point empty quota views to ignored or paused monitors. Document setup and cover executable lookup, simulated account responses, filters and empty states. Upgrade the desktop app and check the signed-in client. No credential migration is required.

### 2026-12-27 - Compact the mobile task usage overview

- Pair model calls, total tokens and cache hit rate with their labels in one row from 760 CSS pixels wide. Use separate rows with right-aligned values on narrower screens. Remove the cache bar and center the five token categories.
- Test both languages in Chrome with long values, zero, full and unavailable rates, empty results, refresh failures and clipboard writes. Rebuild the mobile site to apply the layout. No desktop update or data migration is required.

### 2026-12-27 - Align mobile quota summaries and expand accounts in place

- Show one mobile quota card per account. Align readings and reset information on wide screens and stack them on phones. Keep additional windows in the same card and show observation times for balances.
- Let the whole summary toggle account details while preserving number disclosures, copy actions and forecast links. Cover column alignment, independent expansion, sorted windows and wallet readings in both languages.
- Rebuild the mobile site to use this layout. No desktop update, configuration change or data migration is required.

### 2026-12-27 - Separate mobile AI checks from synced desktop quotas

- Open Quotas directly on desktop readings. Show desktop setup after a confirmed empty delivery and distinguish missing readings, failed checks, offline status and historical snapshots.
- Move optional provider checks to Manage AI accounts in Account & devices. Limit discovery and provider refreshes to this screen while preserving grants, expiry, reconnection and navigation. Hide the discovery retry for empty or disabled lists.
- Explain which mobile providers are available, when desktop Codex percentages update and how Gemini API usage differs from personal limits. Test both languages, desktop and mobile refresh isolation, recovery and authorization with synthetic data.
- Rebuild mobile and renew mobile backend approval before publication. No desktop update, provider configuration or data migration is required.

### 2026-12-27 - Separate number details from raw clipboard values

- Apply shared precision rules to desktop and mobile labels, hover and focus hints, tap details and copy feedback. Keep localized trend dates and show grouped calls and tokens alongside the bounded estimate. Preserve original numbers for copying, calculations, alerts and storage.
- Expand mobile balances and percentages inside each account card with a separate copy action. Keep the detail clear of the bottom navigation and return focus to the reading on Escape.
- Document the three display modes and test rounding, long integers, small prices, bilingual layouts and clipboard behavior with synthetic data. Rebuild both clients. No data migration is required.

### 2026-12-27 - Match the spending trends provider picker to Intelligence

- Use the same dark menu and option styles in the desktop spending trends drawer. Keep the filters in place as results change, wrap long provider IDs in the list and let Escape cancel a choice without closing the drawer.
- Exercise mouse and keyboard selection, scrolling to the last provider and filter retention in both languages with mock usage. Rebuild and restart the desktop app to see the change. No migration is required.

### 2026-12-27 - Refresh mobile quotas independently of desktop sync

- Open Quotas immediately and let authorized mobile accounts refresh on demand, on return or after network recovery without waiting for a desktop snapshot. Keep grants in the signed-in tab and preserve their original deadlines.
- Separate mobile readings from desktop history, forecasts and task notices. Distinguish failed checks, historical values and expired access in English and Chinese. Keep desktop sync available for all other sources.
- Cover missing, stalled and recovering desktop reads, offline recovery, provider errors and reconnection with synthetic browser tests. The release uses the existing read-only proxy and requires no new provider or database configuration.

### 2026-12-27 - Keep desktop spending trends aligned when switching intervals

- Reserve eight equal columns, label rows and scrollbar space in the quota drawer while daily, weekly and monthly readings load. Show months as `YYYY-MM` with localized dates in tooltips and accessible names. Keep the chart and period total aligned without changing usage calculations. Recompile the desktop app to apply the fix. No data migration is required.
- Check column dimensions, row alignment, overflow and the position of the period total in both languages at three window sizes with simulated Toronto usage, including a year boundary, large numbers and an empty provider filter.

### 2026-12-27 - Expire quota reset reminders at local midnight

- Clear unconfirmed desktop and mobile resets at the end of the reset day in the selected time zone. Drop obsolete sync requests and keep later rounds, original schedules, provider readings and Intelligence history intact. Rebuild both clients. No migration or settings change is required.
- Replay the Toronto morning with two rounds in both languages. Check list, card, drawer and bell behavior, mobile reminders, time zone changes, year boundaries and daylight saving transitions with synthetic data.

### 2026-12-26 - Compare desktop reset forecasts across providers and rounds

- Group pending resets in one desktop quota drawer and focus the matching account window from each forecast. Show the earlier estimate or deadline alongside the provider schedule in lists and cards, with the source in account details. Recheck the affected monitor at a live deadline and wait for a reading before confirming recovery. Keep quota values and routing decisions independent of announcements. No migration is required.
- Test Toronto deadlines, provider and window isolation, independent rounds, corrections, cancellations, stale sources, recovery and bilingual desktop navigation with synthetic data.

### 2026-12-26 - Keep OpenAI news available across desktop and mobile

- Check alternate RSS feeds for thsottiaux, OpenAIDevs and sama after a primary failure. Include Tibo replies and the pinned Bluesky backup. Respect rate limits and pauses, exclude community notes and prefer fresh copies. Show desktop source counts, mirror hosts and cached outages.
- Collect mobile posts without a desktop. Store bounded posts, health and retry times separately from official articles and resets. Validate links and merge desktop duplicates. Test zero devices, failed discovery, rate limits, recovery, cached posts, SQL permissions and both languages across desktop and mobile sizes.
- Rebuild desktop apps. Apply the public social feeds migration after public resets, deploy the cloud-intelligence worker, verify access and renew mobile backend approval before publishing the mobile app. Keep the existing schedule. No new sign-in or enrollment is needed.

### 2026-12-26 - Unify desktop and mobile number displays

- Use shared rules for USD and CNY amounts, model rates, percentages and large counts across spending trends, tasks, accounts, quota cards, alerts and model listings. Keep tiny charges, debt, zero and unpriced calls distinct. Reveal exact values on hover, focus or tap and keep raw copies, aggregation, storage, sync data and alert thresholds unchanged.
- Cover rounding boundaries, both languages, narrow charts, long prices and exact values with mock data. Rebuild the desktop and mobile clients to pick up the changes. The direct provider display is part of the mobile security revision, so renew approval before publishing. No data migration is needed.

### 2026-12-26 - Show earlier reset times on mobile quota cards

- Count providers with pending reset forecasts on Quotas. Tap the count to compare each provider’s earliest matching estimate or deadline in the selected time zone. Show Today, Tomorrow or a later date beside the time on one line in both languages. Place dismissal below the full-width rows. Keep Intelligence in the bottom navigation. Selecting a provider collapses the list and scrolls to its expanded account card. Show the matching forecast, source, countdown and recovery status inside each account card. Order by the earlier time and keep the original cycle visible when expanded. Preserve account readings, dismissal phases and Intelligence history.
- Test provider counts, overnight forecasts, time zone changes, card navigation across sort orders, shared dismissals, account and window isolation, corrections, cancellations, offline readings and elapsed estimates. Replay a Toronto deadline in both languages at four viewport sizes. Refresh the mobile build to use the display. No desktop or backend upgrade is required.

### 2026-12-26 - Keep the local Mac available during bounded hosted recovery

- Give the dedicated Mac 90 seconds of priority and keep its queue open during up to three hosted waits. Check the latest main request before recovery, distinguish unclaimed capacity failures from cancellation or build errors and authorize one hosted checkout after local work stops.
- Verify the winning recovery ID, scheduler, original request and revision before stable publication. Preserve earlier recovery checks and document which run supplies the DMG. Simulate queue failures, returning runners, cancellation races and release evidence offline. No app update, runner change or manual dispatch is required.

### 2026-12-26 - Track independent public Codex resets across desktop and mobile

- Collect Tibo’s timeline and replies with a pinned fallback, bounded public history and separate source health. Validate publisher identities and timestamps. Include collector dependencies in the mobile backend review.
- Separate additional reset rounds from corrections, delays, withdrawals and reports of completion. Show public deadlines alongside regular readings, keep stale account data marked and deduplicate desktop bell and mobile in-app reminders. Stabilize the account dialog during quota refreshes. Routing and account permissions stay unchanged.
- Replay two Toronto deadlines, mirror failures, multiple windows and stale or missing desktops with synthetic data. Cover both languages and check SQL permissions. Apply the public resets migration after translation, redeploy the collector and renew backend approval before mobile publication. Rebuild desktop clients for the updated display.

### 2026-12-26 - Refresh mobile providers independently and explain setup issues

- Distinguish a disabled provider list from incomplete proxy setup after session verification. Reject both before accepting credentials and preserve available providers when Copilot settings are invalid. Keep older server errors generic.
- Test authenticated and anonymous requests, bilingual guidance and retry with synthetic accounts. Deploy the updated provider-read function for detailed diagnostics and renew mobile backend approval before publication. No migration or desktop update is required.

- Run explicit mobile refreshes for connected OpenCode Go, xAI and GitHub Copilot accounts alongside desktop reads. Keep provider checks available without a desktop or after failed discovery. Show the Supabase proxy, individual check times, historical results and reconnection actions separately from uploaded data. Describe device activity by recent delivery.
- Document browser access limits and proxy configuration. Test offline desktops, missing or delayed uploads, partial failures, expiry and bilingual layouts with synthetic accounts. Verify and enable each provider separately before publication.

### 2026-12-26 - Connect read-only providers from mobile Quotas

- Add one-time loopback checks for restricted OpenCode Go keys and GitHub device authorization with optional monthly usage. Distinguish absent reports from zero usage, denied access and upstream errors. Discard tokens and keep measurements out of logs.
- Add a desktop-independent connection flow with explicit refresh and disconnect for OpenCode Go quota windows, xAI team prepaid balance and optional GitHub Copilot personal credit usage. Keep desktop readings separate. Hide mobile connections and retain desktop onboarding when no provider is available.
- Add an authenticated provider-read Edge Function with a default-deny provider allowlist, permission checks, fixed provider endpoints and short-lived session-bound tickets. Protect the mobile connection code in the release digest and test with synthetic accounts. Configure and verify the function and renew backend approval before publishing. No migration or desktop upgrade is required.

### 2026-12-25 - Match mobile setup help to the available desktop build

- Resolve mobile Profile enrollment guidance separately for each platform and download channel. Replace obsolete approval instructions with an account menu check when support is unconfirmed. Test channel changes and mixed platform support. Keep public installer links and enrollment guidance disabled until their respective checks pass. No backend changes are required.

### 2026-12-26 - Preserve names and technical terms in mobile news

- Protect product names, model identifiers and technical phrases before anonymous translation. Restore original spelling after reordering and reject damaged markers without increasing the byte budget. Cover the collector with regression tests and redeploy it with the existing translation option. No mobile or database upgrade is required.

### 2026-12-26 - Browse the public model catalog from the mobile brand menu

- Add a bilingual catalog dialog for signed-in users with or without synced devices. Group Models.dev listings into compact price comparisons, suggest providers while typing and sort by input or output price. Preview two providers per model. Prioritize account pins with complete prices and fill remaining slots from the default provider order. Let users expand or collapse long lists. Fit full provider names and six values under fixed table headings on phones. Offer a table-wide toggle for original IDs. Load more models on scroll and show the collection time in the selected zone.
- Sync ordered provider IDs through the signed-in user's Supabase Auth metadata. Pass the session through the brand menu. Offer manual import from earlier browser storage. Test cross-browser sync, account separation and retry after failed reads or writes.
- Serve public display fields through the isolated read-only `model-catalog` Edge Function. Test request isolation, parsing, filtering, retries, narrow layouts and dismissal. Deploy this public function and renew mobile backend approval before publication. No database migration or desktop update is required.

### 2026-12-26 - Evaluate read-only mobile provider connections

- Document DeepSeek and OpenRouter permissions, spending risks and revocation. Add an isolated bilingual preview of the desktop directory with no default selection, one card per provider, a plan and connection method picker, swipe gestures and search across groups. Separate supported connections from directory-only suggestions. Include local product and provider icons across the simulation and document their sources. Test simulated connections, independent disconnection and build isolation. The production mobile reader is unchanged. No upgrade is required.

### 2026-12-26 - Link Mac and Windows installations during desktop sign-in

- Offer sign-in with sync, view-only access and local use. Bind each consenting computer to a fresh account login, protect the signing key locally and confirm the first matching snapshot. Retain existing Mac pins and historical readings. The protocol proves account access and key possession without hardware attestation.
- Apply the desktop enrollment migration and deploy desktop-login and mac-sync before releasing supporting installers. The migration retires Windows session grants. Advertise each platform only after its installer is available. Test both platforms with synthetic keys, isolated Auth and PostgREST, reader isolation, replay and revocation checks and bilingual desktop dialogs.

### 2026-12-26 - Guide desktop setup in mobile Profile

- Show the bilingual Mac and Windows guide when no devices are visible and let users reopen it to add another computer. Link to official installer workflows, explain Mac key verification and Windows session approval, and distinguish recent deliveries from offline records.
- Keep sign-in instructions, numbered setup steps and troubleshooting inside Help. Use fixed latest-release links for the Mac arm64 DMG and Windows x64 EXE once both anonymous downloads are verified and enabled. Show the selectable public link beside Copy and place the primary download button underneath. Omit the waiting message. Use the GitHub Actions page until launch. Select the full address for manual copying if clipboard access fails. Keep manual instructions until both the service and installer support automatic setup and the shell supplies the capability. Ignore invalid receipts and test partial rollout, troubleshooting, language, receipt times and narrow layouts with synthetic devices. Rebuild the mobile site to expose the guide.

### 2026-12-26 - Offer Chinese translations for mobile news

- Cache optional Chinese headlines and summaries for public articles. Limit anonymous translation requests to 4,500 UTF-8 bytes per rolling day. Keep original text available and invalidate translations after revisions.
- Separate mobile news actions by placing source links on publisher names, history on timestamps and language controls beside headlines. Show an expansion button only for summaries longer than three lines.
- Add a persistent Chinese interface switch and per-story original view. Test language defaults, preference storage, API isolation, budget exhaustion and cache invalidation. Apply the translation migration, enable the collector option and renew mobile backend approval before rollout.

### 2026-12-26 - Promote reviewed desktop installers to stable releases

- Add an owner-only manual workflow to verify existing Apple Silicon and Windows x64 builds for one main commit, check a complete draft and publish fixed download names with SHA-256 checksums. Record the original Mac run and checkout in the hosted recovery job. Require protected main, verify workflow IDs and runner jobs, detect changes to the previous latest release and reconcile lost publication responses without repeating writes. Keep daily packaging and mobile deployment independent.
- Document repository protections, license review, anonymous verification, recovery and the separate first mobile handoff. Test synthetic installers and simulated GitHub responses offline. Configure release protections and complete the distribution review before the first publication. No app upgrade or migration is required.

### 2026-12-26 - Guide mobile users before the first desktop sync

- Open Intelligence after a successful read with no desktops and keep Quotas as the default for returning desktop users. Respect page links and manual navigation. Offer Profile from all three pages until a desktop syncs, distinguish read errors from empty results and preserve focus during updates.
- Add bilingual rendering and browser tests with synthetic snapshots. Check the first desktop prompt before navigating to Quotas in the authentication layout test. No data migration is required. Review the new mobile backend revision before publication because the mobile entry point changed.

### 2026-12-26 - Collect official Intelligence without a desktop

- Add an isolated Supabase news migration, scheduled RSS collector and bounded read RPC for OpenAI, Cursor and Gemini. Merge official articles into mobile Intelligence with desktop fallback, duplicate suppression and source freshness labels. Test the collector, database permissions, zero-device reads and bilingual layouts with synthetic data.
- Apply the news migration, configure the worker and Vault, enable the separate schedule and renew mobile backend approval before publication. No desktop migration or renewed sharing consent is needed.

### 2026-12-25 - Localize desktop account and device dialogs

- Apply the selected interface language to sign-in, registration, browser callback messages, sharing consent, provider readings, usage totals and sync feedback. Preserve identifiers, IPC messages and usage totals in the selected time zone. Add bilingual tests for validation, language changes, device filtering and errors.
- Rebuild and restart the desktop app. No data migration is required. The browser callback change requires a new mobile backend approval before the next mobile publication.

### 2026-12-25 - Choose a time zone on desktop and mobile

- Follow the system zone by default and remember a searchable time zone choice locally on desktop and mobile. Refresh event times, Intelligence filters and spending trends on calendar changes. Recalculate account costs, calls and tokens from midnight in the selected zone, using up to 26 hours of quarter-hour provider totals. Preserve legacy hourly reads and mark gaps as partial coverage.
- Calculate mobile task presets and custom ranges in the selected calendar using optional UTC quarter-hours and 31 retained UTC dates. Verify call details, deduplicate across devices and flag ambiguous legacy intervals. Keep server clocks and expiry rules unchanged.
- Require renewed consent and a fresh sync on each publishing desktop. Document the optional timing stream and size limits. Existing V1 backends need no schema migration.
- Keep trend selections by calendar date, revalidate mobile Intelligence ranges after zone changes, and show legacy coverage gaps in the selected zone. Apply the viewer calendar to grant notices and identify provider-defined OpenRouter totals separately.
- Show the desktop zone name and keep seconds in the task timeline. Omit the date on today’s rows in the selected zone. Show the current offset on hover in the header and each event’s offset on its timestamp. Keep Intelligence and account timestamps compact, show source checks on hover and place today’s interval behind the account date. Distinguish repeated hours by offset in the details.
- Move mobile sync details into a header popover. Keep one range control on Task usage and Intelligence, with full dates and the zone in the calendar. Preserve visible warnings, news times and screen reader updates.
- Test manual selection, persistence, runtime zone changes, midnight, fractional offsets, daylight saving transitions, legacy data and isolated desktop-to-mobile sync.

### 2026-12-25 - Lead mobile Intelligence with public news

- Use one category row and group reset forecasts with policy announcements. Keep personal quota warnings on the existing account cards. Add OpenAI, Cursor and Gemini RSS feeds, plan and pricing updates, validated original links and source status. Keep recently cached news during outages without using it for forecasts. Cover slow and failed feeds, snapshot limits, legacy posts and mobile navigation. Rebuild and restart the desktop and update the mobile site for full support. No database migration is required.

### 2026-12-25 - Control desktop monitoring by connection source

- Pair localized status labels with distinct icons and colors in connection rows and details. Show model visibility and distinguish unknown capabilities from unsupported ones.
- Add reversible ignore and pause controls to both desktop languages. Keep preferences local across rescans and restarts, with independent Codex and OpenAI API controls and no upgrade steps.
- Exclude disabled sources from checks, alerts, routing quota and local reading uploads. Preserve credentials, history, sync consent and other devices' readings. Reject stale results and test restoration, sync races and bilingual layouts with synthetic data.

### 2026-12-25 - Show mobile forecast leads in hours and minutes

- Replace fractional hours on mobile Intelligence cards across providers in English and Chinese. Cover sub-minute leads, hour rollover and nonpositive differences in tests. No data migration is required.

### 2026-12-25 - Use vector sort indicators in mobile usage

- Replace font arrows in both model breakdown headers with fixed-size SVG icons and reserve space for localized labels on narrow screens. Sorting and pagination are unchanged.
- Localize known reasoning tiers in the Chinese mobile breakdown, including xhigh and extra-high. Preserve raw grouping keys and English values.

### 2026-12-25 - Classify mobile releases by security impact

- Separate polling from authenticated reads. Automatically publish approved presentation and verified changes after checks, add disposable desktop integration coverage and require manual approval for security changes. Review and set the new security revision once before the first publication.

### 2026-12-25 - Collect desktop quotas before automatic snapshot uploads

- Show a review prompt when expanded sharing pauses sync and identify failed transfer stages. Replace competing desktop timers with one bounded collection cycle. Report unreadable Cursor caches locally and preserve dashboard failures. Test recovery, stalled providers, shutdown and a missing cache table. Update the desktop app for the new behavior.

### 2026-12-25 - Distinguish Cursor account hints from mobile sync failures

- Update desktop ArgusLens and sync again to clear false Cursor failures from local account hints. Keep real failures and historical readings visible, label stale devices separately in both languages and refresh on foreground resume. Cover mixed devices, recovery and freshness boundaries. Reconfirm the mobile backend revision before publishing.

### 2026-12-25 - Simplify mobile time range dialogs

- Use the global language and a top-right close icon on Usage and Intelligence. Back, Escape and the icon discard draft dates and restore focus. Keep both date borders visible on narrow screens, shorten the Usage hint, preserve date validation, and check both dialogs in English and Chinese. No migration is required.

### 2026-12-25 - Align mobile quota captions and anchor the sort menu

- Give balance captions the same size and weight as percentage captions while preserving currency, precision and stale warnings. Keep mobile sorting options below the button when space permits and support scrolling and keyboard selection. Add bilingual rendering and menu layout checks. No data migration is required.

### 2026-12-25 - Handle Windows line endings in the license test

- Check bundled package notices with either LF or CRLF so a trailing carriage return no longer blocks Windows packaging. Cover the last package in a shared heading and reject incorrect licenses and missing packages. No application update is required.

### 2026-12-25 - License ArgusLens under MPL 2.0

- Add original author and source notices, brand guidance and third-party license texts. List the verified backend and reader files in NOTICE to preserve their approved revision. Document commercial use and the source obligations for distributed covered files.
- Embed notices and revision-specific source access in desktop and mobile About dialogs. Include runtime notices in desktop packages and check bundled dependencies, release revisions and dialog layouts. Rebuild both clients to pick up the changes. No data migration is required.
- Replace the orbit artwork with the approved lens-shaped A across the desktop app, PWA and installer builds. Generate icons from one SVG, verify mobile and Windows sizes and update brand guidance. Existing shortcuts may need to be added again.

### 2026-12-25 - Separate mobile presentation from backend approval

- Move synced post presentation and quota labels out of the checked reader. Test that UI edits preserve approval while authentication, reader and backend edits invalidate it.
- Preview approval on mobile pull requests without changing the production gate. Verify the refactored reader once before its first release and update the repository revision after verification.

### 2026-12-25 - Preview visible OpenAI API grants in a private window

- Add a private desktop sign-in window and a one-time preview of displayed grant balances and expiry dates after organization confirmation. Highlight upcoming expirations and keep unlabeled funds unclassified. Preserve model checks and Codex limits.
- Preserve the private session on blocked redirects, verification pages and unreadable tables so users can retry without signing in again.
- Test private sessions, page restrictions and grant parsing with synthetic data. Keep previews in local memory and provide official billing links on desktop and read-only mobile. No migration is required.
- Exclude connection-only financial rows from snapshot projection and mobile quotas. Test fixed destinations, stale data, duplicate devices and quota layouts.

### 2026-12-25 - Unify mobile monitoring toolbars

- Keep quota sorting and account expansion, usage device and date controls, and intelligence time and filter controls beside their page titles while scrolling.
- Collapse intelligence providers after one rendered row, fade the third row when expanded, offer search with selected providers first, and highlight selected statuses in mint. Arrange English types in two columns and statuses in rows of three and two. Keep the Chinese layout unchanged. Test these layouts with 30 providers.
- Test both quota sort options, partial expansion and keyboard focus when the bulk action changes.
- Move all seven usage presets into the calendar dialog and show date inputs only for Custom. Reuse the dialog for intelligence and keep the selected range when resetting type, provider and status filters. Test alignment, date cancellation and filter resets. No upgrade steps are required.

### 2026-12-25 - Group mobile account and language controls under ArgusLens

- Open the mobile brand menu to sign in or review device availability and access the existing profile. Switch languages or check the running version from the same menu.
- Cover menu placement, navigation, sync errors and profile focus in mobile UI tests. No account migration or desktop update is required.

### 2026-12-25 - Separate mobile intelligence types and post text

- Use an underlined mobile intelligence shortcut for one type and removable chips for combinations. Keep other filters when switching types and test both selection states.
- Keep active quota events in cards and show announcements and history in a list with expandable source rows.
- Display synced posts as regular text with secondary attribution and test that posts without summaries remain published. No upgrade steps are required.

### 2026-12-25 - Group outdated mobile quota readings and fold account cards

- Share desktop expansion defaults on mobile Quotas, keep account choices through sorting and refresh, and retain risk summaries when folded.
- Group historical readings by page, account or window and distinguish observation times from device sync. Cover freshness boundaries and disclosure states with synthetic snapshots. No migration is required.

### 2026-12-25 - Group desktop account and language controls in the ArgusLens menu

- Open the application menu from the brand at the top left. Show sign-in or account access with the current sync status, language controls and About. Keep the notification bell at the right edge. Open the combined account summary by default. Show an optional source filter only for multiple devices and reset it when the selection disappears. Cover toolbar layout and source changes with mock desktop tests. Sync and device approval are unchanged. No upgrade steps are required.

### 2026-12-25 - Reconcile mobile task usage across desktops

- Add owner-scoped call fingerprints and compact token details to desktop snapshots. Apply the task calls migration and update the Mac verifier before upgrading clients. Enable sync again on each desktop to replace aggregate-only snapshots.
- Open mobile Task usage on deduplicated totals across devices. Keep per-device filters, flag incomplete coverage, keep frequent UTC ranges on one row with additional shortcuts inside Custom and paginate the globally sorted model table in groups of ten.
- Include the task producer and codec in the backend revision check and watch the shared codec in Mobile Pages.
- Cover copied and independent calls, date and payload limits, fresh consent and mobile totals with synthetic histories, signed Mac and approved Windows uploads, and browser checks.

### 2026-12-25 - Publish verified mobile builds and offer in-app updates

- Add a main-only Pages publisher for mobile inputs with serialized releases, backend approval and production asset checks. Configure the two Cloudflare Actions secrets and confirm the backend revision after rollout before enabling publication.
- Show the running build in Account and offer bilingual updates without forcing other tabs to reload. Verify static asset integrity and test deferred updates, failed installs, retries and offline navigation with synthetic accounts.

### 2026-12-25 - Simplify mobile account, language and refresh controls

- Show both language choices on a single track with a sliding highlight for the saved selection in the sign-in and monitoring headers. Use labeled person and close icons, restore focus on return and keep sign-out text beside the exit icon. Remove duplicate profile language controls and test both languages across three pages and four viewport sizes. Show a refresh icon during normal monitoring, disable it during reads and offline, and offer a labeled retry after online failures. No migration is required.

### 2026-12-25 - Match mobile counts to desktop formatting

- Share compact notation for usage totals, token categories, model rows, review quotas, sync notices and intelligence counts in both languages. Add rendering and rounding tests. No migration is required.

### 2026-12-24 - Bind Mac uploads to a device key and isolate mobile monitoring

- Read quota, task and intelligence snapshots through an injected account session. Clear private data on account changes, show stale readings and preserve root-cached offline navigation. Integrate the separate mobile account module with the reader previously deployed on Cloudflare Pages. The production OAuth and verification redirects are registered. Cover password sign-in, session restoration, account switching and logout in the isolated browser suite.
- Apply the reader and Mac migrations after the desktop migration, configure the Mac verifier and renew sharing consent. Legacy table access stops at migration. Windows retains its session and installation approval.
- Build a Swift Secure Enclave helper. Run `npm run mac:bind` once on a trusted Mac and register its public key outside the client API. The first signed sync binds the account. Later sessions use the same key without further approval. A Mac without a local key stays read-only.
- Add sanitized desktop aggregates, live-session RPC checks, isolated service and browser coverage, privacy tests and rollout guidance.
- Apply the hosted ArgusLens migrations mobile_reader (20261225040425) and mac_device_keys (20261225040426) after the existing desktop migration (20261225021331). Deploy mac-sync version 1 and register one public Mac key. Verify denials before the first signed account upload. The installed desktop requires an upgrade. Version 4 normalizes incomplete Unicode characters after signature verification. Also normalize truncated desktop headlines before upload.
- Integrate the bilingual account profile with device freshness and sign-out confirmation. Preserve custom UTC date ranges, quota sorting, account grouping and intelligence filters while removing demo data from the live pages.

### 2026-12-24 - Isolate mobile account authentication from demo readings

- Add an opt-in bilingual mobile sign-in and registration view with email confirmation, resend, provider PKCE, tab session rotation and account sign-out. Keep fixtures separate and restrict enabled builds to the configured Auth endpoint. Document isolated test configuration and cover callbacks, expiry and account changes with synthetic tests. No migration is required. Keep production disabled pending server-side read isolation.
- Redesign the mobile account form with responsive orbital artwork, provider buttons, password visibility and fixed language controls. Reserve room for both translations and test layout stability and input retention across language changes in a hidden Electron window.
- Open the mobile profile directly after sign-in with account identity, desktop sync availability and a sign-out confirmation. Extend the language layout checks to long account names and the confirmation dialog.

### 2026-12-24 - Check squash subjects before merging

- The existing ssot job now checks the PR title with its numbered suffix on opens, edits, reopens and updates. It reports how many characters to remove when the subject exceeds 72.
- Added regression tests and documented the 60-character guideline. After rollout, administrators should set the default squash title to PR_TITLE and retain the required ssot check.

### 2026-12-24 - Add local language switching to the mobile preview

- Support English and Simplified Chinese across mobile navigation, quotas, task usage, Intelligence and the account panel. Remember explicit choices locally for offline use. Localize Intelligence filters and the custom UTC date dialog and preserve draft dates, filters and sorting during language changes. Add regression tests and document how future account views can reuse the labels. No migration is required.

### 2026-12-24 - Add combined filters to mobile Intelligence

- Align the toolbar and cards with Usage. Offer four category shortcuts and a filter panel with multiple types, providers and statuses, inclusive UTC dates, result counts and removable selections.
- Include provider names and a wider spread of dates in the demo. Test combinations, date boundaries and deduplication.
- Show past reset times and dated revisions in expandable source details. No migration is required.

### 2026-12-24 - Show quota status on each mobile reading

- Label low, current, outdated and unconfirmed readings on the account cards. Add a native sort control for reset time or remaining percentage and a recovery link for missing sample data. Verify that sorting preserves all valid windows and keeps amount-only balances out of percentage comparisons. No migration is required.

### 2026-12-24 - Group mobile quotas and intelligence by account

- Show the latest valid reading for each identified quota window and collapse duplicate intelligence events. Move device details to a read-only account panel with a sign-out callback for signed-in readers. Cover identity and freshness rules in tests. The demo still uses sample data and requires no migration.

### 2026-12-24 - Select inclusive UTC dates in mobile Task usage

- Place the device picker beside the heading, consolidate the metrics and add a custom range dialog alongside the presets. Deduplicate identified calls across devices and flag incomplete coverage. Validate both dates against the latest 30 daily buckets and apply the same filter to the overview and model rows. Cover leap day, empty ranges and invalid boundaries in tests. No migration is required.

### 2026-12-24 - Preserve offline mobile navigation on Cloudflare Pages

- Cache the mobile preview at the service worker scope root to avoid redirected HTML responses after a rebuild. Cover root and index requests in a regression test. Existing users can close all preview tabs and reopen online after deployment to activate the updated worker.

### 2026-12-24 - Redesign desktop sign-in and registration

- Show browser providers and local access first, reveal email forms on demand and guide users from confirmation to sign-in. Keep sync opt-in after authentication. No configuration changes are required.
- Document the new account flow and test cancellation, password clearing, error recovery and layout at both desktop sizes with synthetic accounts.

### 2026-12-24 - Bundle desktop sign-in settings

- Include the public Supabase URL and publishable key in the desktop main process so Mac and Windows users can launch normally after installation. Sync remains opt-in. Existing users can stop using the launcher script.
- Keep custom project overrides separate from bundled values. Document and test normal startup and incomplete overrides.

### 2026-12-24 - Add opt-in desktop account sync

- Add GitHub and Google browser sign-in, confirmed email and password accounts, encrypted session recovery and read-only device summaries for Mac and Windows. Keep routing and existing provider credentials local.
- Configure Supabase Auth, apply the RLS migration and provide the publishable environment settings to enable sync. Keep sync controls in the dialog footer. Add isolated service, projection and desktop layout tests. Reserve mobile read types and document missing authorization and history support.

### 2026-12-24 - Preview mobile subscriptions and quotas

- Add a standalone mobile shell, static offline cache and local build and preview commands. Show simulated device readings, reset countdowns and separate forecasts on the quota page. Cover sorting and freshness with regression tests. No desktop changes or upgrade steps are required.

### 2026-12-24 - Add a read-only mobile Intelligence preview

- Show sample quota alerts and reset forecasts ahead of model releases and product updates. Include category filters, source details, revision history and tests for cancellation, expiry and confirmed recovery. The standalone page leaves desktop behavior unchanged and requires no migration.

### 2026-12-24 - Add a standalone mobile task usage preview

- Show synthetic usage by device and time range with token totals, cache hit rate and sortable model and reasoning tier groups. Add aggregation tests and document the mobile integration point. Desktop behavior stays unchanged. No upgrade steps are required.

### 2026-12-24 - Refresh the ArgusLens header icon

- Replace the mint eye in the ArgusLens header with the three orbits and solid center of the default Electron desktop icon. Preserve the header spacing and leave the application and installer icons unchanged. No upgrade steps are required.

### 2026-12-25 - Connect accounts through the browser and installed clients

- Support OpenRouter browser authorization with PKCE and launch the Codex and Claude Code sign-in commands from account settings. Refresh the selected monitor after login, explain client and API key requirements, and test callbacks, cancellation and mock account views. Keep feedback beside the account actions so status changes leave the buttons in place. Localize sign-in controls, instructions and status messages in Chinese and English. Existing keys and routing settings need no migration.

### 2026-12-25 - Show API equivalents for shared OpenAI usage in spending trends

- Use saved model rates for shared calls with no recorded cost and respect recorded zero amounts. Label API estimates separately from provider charges, keep dedicated plans and incomplete prices out of totals, and test Codex deduplication and cache pricing. No migration is required.

### 2026-12-24 - Show total tokens in the model call breakdown

- Added a compact, copyable token total beside the call count for each provider, model and reasoning tier across all sessions, individual sessions and turns. The column uses the same five categories as the summary cards. No upgrade steps are required.

### 2026-12-24 - Recover interrupted local Mac builds on GitHub

- Prefer the local Mac and recover unclaimed, failed or stalled jobs on GitHub-hosted Apple Silicon. Verify the signed app and disk image before upload. Document the recovery artifact location and simulate runner outcomes. No application upgrade or personal token is required.

### 2026-12-24 - Limit first branch checks to new commits

- Compare new topic branches and rewritten branches with missing previous tips against origin/main. Keep normal push and pull request validation intact. Add regression tests for inherited and newly introduced violations. No application upgrade is required.

### 2026-12-24 - Attach new pull requests to the current Codex chat

- Update AGENTS.md to require immediate attachment and URL verification for every new pull request, including drafts. Report any attachment failure with the PR link. No application upgrade is required.

### 2026-12-24 - Reveal and copy saved API keys in account settings

- Add a masked row for each saved API key. Show bilingual copy feedback beside the label without moving the form. Reveal the key temporarily or copy it directly from the main process. Clear an unchanged copy after 30 seconds or on normal exit. Cover existing files, replacements, removal, errors and both window sizes with synthetic data. Rebuild and restart ArgusLens. Existing encrypted keys need no migration.

### 2026-12-24 - Monitor local client accounts and sync Cursor plan usage

- Show DeepSeek Harness balances, Kimi Code and Copilot limits, recent Claude Code status line readings and Cursor plan usage in both quota views. Keep client readings out of routing and separate Cursor dashboard authorization from the cached editor email. Cover account changes, expiration and quota layouts with synthetic data. Run `npm install`, rebuild and restart. Sign in to Cursor from the account card or settings and configure the optional Claude Code status line to enable those readings.

### 2026-12-24 - Show earlier announced resets on subscription windows

- Mark earlier reset estimates with a purple dot in quota cards and lists. Keep provider times in tooltips and link to Intelligence. Follow corrections, withdrawals and expiry without changing meter alerts or routing. Update both guides and test matching and bilingual layouts. Rebuild and restart to see the change.

### 2026-12-24 - Cancel superseded macOS builds

- Group eligible Mac builds by ref so a newer request cancels older work without affecting Windows. Document the local runner restart settings to preserve on reinstall. No app upgrade is required.

### 2026-12-24 - Anchor Intelligence filters and show related updates

- Keep both menus below their controls, compact the feed and show topic and unread counts. Add source check times, account snapshots and links to recent posts for the same accounts. Cover picker placement and detail navigation in both languages with mock feeds. Rebuild and restart to see the changes.

### 2026-12-24 - Focus Intelligence on quota, models and major features

- Group reset revisions with quota and plan news, alert on model launches and limit feature alerts to followed sources. Remove software release feeds and check official incidents on the quota page after repeated failed readings. Update both guides and exercise filtering, status recovery and bilingual layouts with synthetic data. Rebuild and restart to apply the changes.

### 2026-12-24 - Keep task overview tables aligned across languages

- Share column widths and reserve space for wrapped headers and summary captions in All sessions. Compare table positions and cell sizes in English and Chinese with the same mock data. No upgrade steps are required.

### 2026-12-24 - Use consistent styling for task summary cards

- Remove the fixed highlight from Total tokens and shorten the Chinese input caption. Let captions wrap naturally and check that the input caption fits on one line at tested desktop widths in both languages. No upgrade steps are required.

### 2026-12-24 - Organize spending trends in a full-height drawer

- Slide the quota drawer in from the right unless reduced motion is requested. Group calls, tokens and cost below the chart and move pricing notes to the bottom. Check drawer height with mock data and errors. No upgrade steps are required.

### 2026-12-24 - Align quota cards and open full account details

- Match card heights within each grid row, preview up to three details and show the full set in a scrollable dialog. Cover the preview limit and dialog in bilingual Electron tests. No upgrade steps are required.

### 2026-12-24 - Keep task costs on one line

- Display USD amounts to two decimal places in both task timelines and distinguish positive amounts below one cent from zero. Keep full precision for hover and copy. Rebuild and restart to apply the change.

### 2026-12-24 - Clarify cache writes and task costs

- Distinguish missing cache writes from zero, label dedicated plans and estimate missing costs from model prices in both task timelines. Show pricing sources on hover and copy numeric amounts. Rebuild and restart to apply the change.

### 2026-12-24 - Keep quota cards compact

- Reserve unused columns in the quota grid and let each card fit its content so short results stay compact. Cover two matching accounts in the Electron layout test. No upgrade steps are required.

### 2026-12-24 - Discover Codex CLI in NVM installations

- Find Codex and its matching Node runtime from desktop launches and distinguish missing CLI, signed-out sessions and failed quota checks. Add mock coverage and update both guides. Rebuild and restart ArgusLens to apply the change.

### 2026-12-24 - Build both installers on every update to main

- Trigger macOS and Windows packaging on pushes to `main`, including merged pull requests. Keep manual rebuilds available and apply the Mac owner check only to manual runs. Update the contributor and build guides. No app upgrade is required.

### 2026-12-24 - Show total tokens and cache hit rate in task summaries

- Keep eight cards in one row for both languages and show descriptions on hover in narrow windows. Cover aggregate counts, empty input and layout in the mock task tests. No upgrade steps are required.

### 2026-12-24 - Group repeated model calls in the task timeline

- Combined consecutive calls in each session until the provider, model or reasoning tier changes. Kept turn and event boundaries in session details. Added expandable call counts, time ranges, earlier issue indicators and grouped token and cost totals. Summary cards and model counts still use individual calls.
- Updated both guides and added regression tests for interleaved sessions, model switches, the overview limit and bilingual expansion controls. Recompile the app to see the change. Existing history needs no migration.

### 2026-12-24 - Align task summaries and give the session timeline more space

- Aligned the first two cards with a sidebar that uses 27% of the content width between its minimum and maximum sizes. Combined model and tier details in All sessions, shortened headers and separated the narrower USD column from visible status labels. Reserved space for large token counts. Preserved single-session details and added bilingual layout checks for alignment, pinned timestamps and large values. Recompile the app to see the layout.

### 2026-12-23 - Shorten usage counts and model limits across the dashboard

- Applied K, M, B and T suffixes to task counts, spending trends, model limits and request counts. Kept monetary values and percentages separate and added exact value hints and copying to numeric buttons in quota dialogs. Updated both guides and bilingual UI tests. Recompile the app to see the change.

### 2026-12-23 - Recognize OpenCode subscription pricing for Codex

- Updated model selection and request checks for the empty price list OpenCode 2.4.4 reports for eligible ChatGPT models. Preserved OAuth, quota and free fallback restrictions. Added policy and hook tests and documented how to reinstall the routing plugin after upgrading.

### 2026-12-23 - Read complete Harness frames before a partial append

- Isolated each complete Zstandard frame before decoding Harness history so a pending write leaves earlier usage visible on Windows. Extended the incremental scan test to cover partial headers and payloads. Rebuild the app to use the updated reader.

### 2026-12-23 - Dispatch Mac and Windows packaging independently

- Replaced label-based packaging after merges with two manual workflows on main. Documented explicit agent requests and the GitHub Actions controls. Mac packaging uses the dedicated runner and Windows packaging uses a GitHub-hosted runner.

### 2026-12-23 - Select installers with pull request labels

- Updated the packaging workflow to build the requested platforms after a merge into main. The package:macos label selects the dedicated Mac and package:windows selects a GitHub-hosted Windows runner. Unlabeled merges skip both builds. Documented the labels and manual platform selection.

### 2026-12-23 - Show native Codex and DeepSeek Harness usage

- Added read-only local history for Codex and DeepSeek Harness alongside OpenCode V2. Task totals, model discovery and spending trends include metered calls even when the OpenCode database is absent. OpenCode routing decisions stay scoped to OpenCode sessions.
- Documented local sources and added regression tests for incremental reads, duplicate records, compressed sessions, interrupted attempts and combined totals. Rebuild or install the updated app to read existing logs. No key or configuration migration is required.

### 2026-12-23 - Run manual Mac packaging on a dedicated runner

- Routed owner-triggered packaging on the main branch to the local Apple Silicon runner and documented its prerequisites. Other Mac runs and all Windows builds continue on GitHub-hosted runners. Both installers remain available from the same workflow.

### 2026-12-23 - Package Windows and macOS previews from one repository

- Updated the packaging workflow in the renamed ArgusLens repository to build Windows x64 and Apple Silicon installers in parallel, verify the macOS app signature and upload a separate artifact for each platform. Updated the installation instructions for both previews.

### 2026-12-23 - Distinguish reported incident stages in Intelligence

- Added bilingual incident labels and muted topic colors to the list, details and bell. Official status fields and report headers can identify a stage. Unclear reports stay neutral. Unread dots and source connection indicators remain independent.
- Updated both guides and added offline parsing and Electron checks. Recompile to use the new labels. No account or settings migration is required.

### 2026-12-23 - Keep the dashboard aligned when switching pages

- Unified the margins, maximum content width and compact header across all four pages. The document scrollbar now fits in the right margin so expanding accounts keeps the navigation, bell and content edges in place. No data migration is needed.
- Updated the guides and added bilingual Electron checks for window bounds, header and content positions, short and long quota views and notification panel alignment.

### 2026-12-23 - Match public intelligence feeds to connected accounts

- Added a bilingual Intelligence page with automatic public updates for all 17 monitor types, including Tibo posts, replies and a fallback mirror. Added source controls, search, read tracking and bell links alongside independent quota readings. No additional credentials or routing changes are required.
- Added local countdowns for announced resets, a final 30-minute bell reminder and linked correction history. Matching updates reschedule or stop the announcement reminder without affecting the account reset time. Added time zone, cancellation and bilingual countdown tests.
- Documented public requests and mirror limitations. Added offline feed and Electron tests and updated navigation checks. Run `npm install` and recompile to include the XML parser.

### 2026-12-23 - Filter quota accounts and show subscription reset times

- Added account search across cards and list rows. Bulk actions affect only matching rows with details. Grouped view controls beside the search and moved sync feedback away from settings.
- Added a reset column alongside the last check and hover countdowns for future resets in both views. Updated the guides and bilingual Electron tests. Recompile the checkout to use the changes. No migration is required.

### 2026-12-23 - Make task activity and usage easier to compare

- Balanced the session tree and model breakdown, aligned task events with token and cost columns, and added status and tier icons. Large values adapt to available space and can be copied at full precision.
- Grouped monitoring and sync controls in the shared header alongside the language switch and alert bell. Added bilingual layout and interaction tests with mock sessions. No upgrade steps are required.

### 2026-12-23 - Explain model selection in routing records

- Added a searchable nine-column table with separate triggers, agents, decisions and fallback reasons. Session suffixes filter the log. Tier bars show the selected variant when available and explain differences from the requested difficulty on hover.
- Updated the guides and added bilingual tests for routing notes, filters, layout and missing data. Recompile the checkout to use the new view. Stored logs and routing policy are unchanged.

### 2026-12-23 - Centralize account alerts in the header bell

- Kept the spending trends drawer and replaced quota page alert controls with a bilingual notification center on every page. The compact alert list scrolls within 60% of the window height and opens wider settings. Added configurable low subscription quota alerts and extended reset reminders from one hour to 24 hours with countdowns and local times.
- Preserved saved balance thresholds and dismissals. Updated the guides and offline alert and Electron tests. Recompile to use the new interface. No account migration or routing changes are required.

### 2026-12-23 - Keep quota accounts in place while reviewing trends and alerts

- Moved spending trends and alerts into a shared right-hand drawer that preserves account position and trend filters. Added separate expand and collapse actions to the account list header.
- Updated both guides and offline Electron coverage for the drawer and account controls. Recompile the checkout to use the layout. No migration is required.

### 2026-12-23 - Track local spending trends and show in-app alerts

- Added daily, weekly and monthly provider totals, model breakdowns and recent calls to both quota views. Kept ambiguous OpenAI history together and separated local USD estimates, subscriptions and unpriced calls from provider readings.
- Added configurable low-balance and upcoming subscription reset alerts with freshness checks and persistent dismissals. Monitoring uses the existing read-only database and meter snapshots without changing routing.
- Updated the guides and added temporary SQLite, alert and bilingual Electron tests. Recompile the checkout to use the new panel. Existing account data needs no migration.

### 2026-12-23 - Monitor provider accounts and list visible models

- Extended OpenRouter with period spending and permitted account credits. Added checks for Zhipu AI, Z.AI and MiniMax subscription windows. Added authenticated model lists for OpenCode Zen, OpenAI API, Anthropic, Gemini and MiniMax API.
- Updated bilingual account settings, cards and expandable rows to distinguish model visibility, balances, key spending, subscription limits and permission errors. Kept Codex separate from OpenAI API and preserved routing isolation.
- Documented key selection and refresh behavior. Added offline request, parser, storage and Electron layout tests. Recompile a checkout to use the new monitors. Existing keys and preferences need no migration.

### 2026-12-23 - Monitor OpenRouter key limits and Kimi and Vercel balances

- Added OpenRouter key limits, separate Kimi account balances for China and global users, and Vercel AI Gateway team credits. Both quota views show monetary readings only for saved keys and distinguish lifetime spend from remaining credit.
- Restricted routing helper refreshes to Go and Codex. Updated the bilingual account settings and guides and tested response validation, credential isolation, routing and both layouts offline. Recompile the checkout to use the new monitors. Existing keys need no migration.

### 2026-12-23 - Browse Models.dev alongside locally detected models

- Added daily and manual catalog updates in the desktop main process. Failed updates retain the last validated snapshot. Local discovery works without a download.
- Added bilingual source filters, model search, limits, prices and capability details to account settings. Paired the three existing monitors with local query adapters and tested catalog isolation, cache recovery and merging. Account setup and routing remain unchanged. Recompile a checkout to use the updated IPC bridge. No data migration is required.

### 2026-12-23 - Navigate collapsible sessions and show execution status

- Added persistent branch controls and a pinned All sessions row below search. Navigation reveals hidden targets and search uses temporary expansion settings.
- Added bilingual status markers beside session IDs and labeled outcomes in the timeline and details. Kept request finish reasons separate. Updated the guides and tested nested sessions, saved preferences and status handling. No migration is required.

### 2026-12-23 - Check the change record before squashing a pull request

- Added a pull request check that compares the merged tree with the target branch and rejects multiple new records before a squash. Documented the merge procedure and tested single and combined entries.
- Revalidated the three entries in the original PR #12 squash in order against its parent without changing published history. All other commits retain the existing range checks.

### 2026-12-23 - Integrate quota controls with account monitoring

- Merged main and moved the collapsible controls and percentage layout into the reorganized renderer. Updated the Electron test to load the compiled quota page from out/renderer.

### 2026-12-23 - Keep quota card percentages on one line

- Reserved space for each percentage in quota card details so long period labels can wrap without splitting the number or percent sign. Added an Electron layout test for one-, two- and three-digit percentages at both supported test sizes. No upgrade steps are required.

### 2026-12-23 - Clarify which quota rows are expanded

- Switched the account list to controlled shadcn/ui Collapsible components with SVG chevrons. Rows without details show a dot. Existing view and expansion preferences carry over.
- Documented the controls and added an offline Electron test for keyboard and pointer activation, language and view changes, reloads, bulk actions and sync errors. Run `npm install` to add the Radix dependency when updating a checkout.

### 2026-12-23 - Integrate account discovery with the reorganized app

- Merged the new project structure into the account branch. Moved discovery and individual monitor updates into the main process modules, shared the IPC contract and integrated the settings panel with both quota views. Recompile to refresh the output directory.

### 2026-12-23 - Discover providers and manage individual account monitors

- Shared the Chinese and English language switch with account settings, localized filters, model sources and confirmation messages, and added translation checks. The detected provider filter explains how to view models.
- Added a searchable, scrollable account directory with individual key updates, removal confirmation and separate connection and quota indicators. Existing Go and DeepSeek keys and the Codex CLI sign-in require no migration.
- Combined global provider declarations, read-only session history and optional model snapshots from new routing plugin installations. Added offline discovery, credential validation and plugin snapshot tests. Additional providers are informational only.

### 2026-12-23 - Organize the desktop app and OpenCode plugin by responsibility

- Separated the Electron processes, React pages and preferences, shared logic and OpenCode resources under `src/`. Development and packaged builds load the same layout from `out/`. Run `npm run compile` to rebuild a checkout. Existing user data and plugin installations need no migration.
- Moved offline tests to `tests/` and build and commit checks to `scripts/`. Updated Git hooks, CI and contributor guides. Added coverage for installing and loading the router from a temporary profile, preserving configuration edits and restoring the original file.

### 2026-12-23 - Switch between quota cards and expandable rows

- Added a view switch to Subscription & quota. The list remains the default and preserves expanded rows when users switch to cards. Both views share the settings dialogs. Updated the guides and tested saved view selection and fallback behavior. No migration is required.

### 2026-12-23 - Check commit messages against the Areone handbook

- Added a commit-msg hook and extended the push and pull request checks to validate each new subject. Contributors who already use the tracked hooks need no setup. In a fresh checkout, run `npm run hooks:install`.
- Documented the allowed types, length guidance and manual review steps. Added tests for message formatting, skipped hooks and GitHub merge titles. CI excludes history through `cb32933` and still checks new merge records.

### 2026-12-23 - Verify the empty all-session overview

- Added a SQLite regression test for a new database with no sessions. The overview returns zero sessions, calls and token usage with an empty model breakdown.

### 2026-12-23 - Test the exact session detail limit

- Checked the all-session call count, token totals and model distribution at exactly 200 sessions before adding the older session in the SQLite fixture. This covers the path that reuses recent records without reading additional history.

### 2026-12-23 - Include all sessions in the task overview

- Made All sessions the default bilingual Task scheduling view. Calls, token totals and the model breakdown include older sessions and subsessions. The timeline links recent calls to individual sessions. Selecting All sessions clears search and turn filters.
- Shared usage aggregation between the renderer and read-only database snapshot. Added a 201-session regression test covering older calls and orphan messages, and documented the recent timeline limit. No migration is required.

### 2026-12-23 - Restore task usage and model call breakdown

- Added six bilingual overview cards with explanations to Task scheduling. The call count, five token totals and breakdown by provider, model and reasoning tier follow the selected session and turn. Only recorded assistant messages count.
- Grouped child sessions under their parents, kept the timeline and session navigation visible, and disabled links outside the latest 200 sessions. Updated the guides and added SQLite regression tests for usage, grouping and session scope. No migration is required.

### 2026-12-23 - Verify the limiting Codex quota window

- Added a regression test for a low weekly balance alongside a healthy five-hour window. The summary should flag the weekly limit. No upgrade steps are required.

### 2026-12-23 - Group quota details and separate settings dialogs

- Replaced account cards with expandable rows that remember local preferences and highlight low quota. Moved key management and routing controls into separate dialogs. Updated the guides and tested expansion defaults and quota thresholds. No account migration is required.

### 2026-12-22 - Cover empty and exhausted quota states

- Added regression tests for empty status strings in both languages and verified that an explicit exhausted state remains visible.

### 2026-12-22 - Fix quota rendering and show locally saved keys

- Fixed a blank Subscription & quota page when Codex returned rows without a state. Added tests for localized quota statuses and literal UI message references.
- Showed whether Go and DeepSeek key files exist without returning secrets to the renderer. Documented local encryption and how to distinguish saved keys from successful account checks. Existing keys need no migration.

### 2026-12-22 - Refine dashboard pages and reconcile bilingual interface

- Reworked **Task scheduling**, **Subscription & quota**, and **Routing records** into compact table and card layouts modeled on the Python monitor, keeping language switching, routing controls, quota refresh, key management, and session drill-down intact.
- Updated the README page names. The merge keeps the existing `jsonc-parser` ES module build flag introduced on main.

### 2026-12-22 - Switch between Chinese and English

- Added a persistent language switch for all desktop pages, menus, dialogs and status messages. Preserved session content and added offline tests for localized messages and older quota snapshots.
- New plugin installations use the selected language for stop messages. Existing routing installations remain unchanged.

### 2026-12-22 - Handle GitHub merge dates across time zones

- Updated the range checker to recognize GitHub's UTC date when its recorded commit offset falls on a different day. PR #1 landed at 23:14 on December 22 local time, already December 23 UTC.
- Kept the local date requirement for contributor commits and the staged Git hook.

### 2026-12-23 - Integrate English UI, startup fixes, and change tracking in PR #1

- Combined the English desktop interface, multilingual routing tests, Windows startup fix, and contributor guides for the first pull request to main.
- Added local commit checks and GitHub Actions validation. The private repository's current plan does not enforce the check as a merge requirement, so maintainers must confirm that the ssot job passed before merging.

### 2026-12-22 - Check the project record on every commit

- Added Git hooks that check the staged entry against the committer's local date and earlier records. Run `npm run hooks:install` in a new checkout to enable them.
- Added a GitHub Actions check for each commit in a branch push or pull request. A later entry cannot hide an earlier omission.
- Added temporary repository tests for invalid entries, merge history, and commits that bypass local hooks.

### 2026-12-22 - Establish the project change record

- Added `Project_SSOT.md` and reconstructed the first four changes from Git history.
- Linked the record from the README and updated the contributor instructions to require a dated entry with every project change.

### 2026-12-22 - Adopt English throughout ArgusLens and fix startup (2786291)

- Converted the interface, date and number formatting, account messages, router errors, logs, metadata, and test examples to English. Adjusted the layout for longer labels and preserved multilingual prompt matching with Unicode escapes and regression tests.
- Selected the ES module entry for `jsonc-parser` in the build so development and packaged versions can start without the missing `./impl/format` error.
- Rewrote the README, added design and contributor guides, and established English as the language for future contributions. Added ignore rules for dependencies and generated builds.

### 2026-12-22 - Automate Windows packaging (a34b647)

- Added the GitHub Actions packaging workflow. It runs on manual dispatch or pushes that change the workflow file and retains the Windows installer artifact for seven days.

### 2026-12-22 - Introduce the desktop monitor and optional router (c1b0a04)

- Built the Electron and React dashboard for OpenCode V2 sessions, model calls, token usage, subscription quotas, and DeepSeek balances.
- Added encrypted key storage, optional subscription routing, configuration backup and restore, and a routing log. Free fallback requires explicit consent.
- Added offline tests and build scripts for the Windows NSIS installer and macOS disk image.

### 2026-12-22 - Create the repository (4f37f4d)

- Added the initial README with the project name `arguslens-windows`.
