# ArgusLens design

ArgusLens combines a read-only view of OpenCode V2, Codex and DeepSeek Harness activity with an optional plugin that runs inside OpenCode. The two processes exchange files under Electron's `userData` directory. Monitoring works without installing the plugin.

## macOS installer scheduling

GitHub Actions groups Mac builds by ref. Owner dispatches and pushes share a group so the latest request supersedes older work. Other dispatches use unique run IDs so a skipped job cannot cancel a valid build.

The dedicated Mac uses a user LaunchAgent with `KeepAlive` set to true and a 60-second `ThrottleInterval`. This restarts the listener after a clean exit or crash while limiting rapid retries. Preserve these settings when reinstalling the runner. Local builds need an awake Mac with the user signed in.

An independent Ubuntu job watches new main-branch requests. Only this job can cancel the original workflow and it never checks out code. After six 15-second waits it cancels unassigned runs. It allows assigned workers up to 18 minutes, covering the 15-minute build timeout and cleanup. A failure or loss of the runner triggers a read-only GitHub-hosted Apple Silicon job for the original SHA. This job tests and compiles the app, signs it ad hoc, verifies the signature and DMG, and uploads the installer to the recovery run. New requests supersede older recovery attempts. The observer uses a separate concurrency group to avoid cancelling a healthy local build.

## Usage values

The renderer uses one English compact number formatter with up to two decimal places for task counts, spending trends, model limits and request counts in both interface languages. Calculations use the original numbers. Currency and percentage formatting stays separate. Numeric buttons expose the localized value in accessible labels and hints. Each modal has its own hint above the backdrop. Only a user action writes the raw number to the clipboard. The renderer never reads the clipboard.

## Process boundaries

| Component | Responsibility |
| --- | --- |
| `src/main/main.ts` | Creates the window and menu, checks IPC senders, confirms routing changes and assembles dashboard snapshots. |
| `src/main/storage.ts`, `data.ts`, `quotas.ts`, `account-query.ts`, `adapters.ts` | Manage local files, read SQLite snapshots, query account services and convert responses to meter rows. |
| `src/main/catalog.ts` | Fetch, validate and cache public model metadata. |
| `src/main/routing.ts` | Installs the router, edits the global JSONC configuration and restores backups. |
| `src/preload/preload.ts` | Exposes the allowlisted channels in `src/shared/ipc.ts` on `window.lens` and requires a recent user gesture for saved key access. |
| `src/renderer/index.tsx`, `App.tsx` | Start React, poll the dashboard and retain navigation, filters and notices across pages. |
| `src/renderer/pages/`, `hooks/` | Render tasks, quotas, settings dialogs and routing records. The quota preference hook persists the view and expanded rows independently. |
| `src/shared/i18n.ts`, `task.ts` | Provide translations, locale formatting and session usage calculations without privileged APIs. |
| `src/opencode/index.js`, `policy.js`, `template.json` | Register OpenCode hooks, select eligible models and supply agent defaults for installation. The policy runs without filesystem or network access. |

The renderer is sandboxed with context isolation and no Node integration. Its content security policy blocks direct connections. The main process checks the sending frame on IPC calls and denies navigation and new windows. Keys travel from the settings form to the main process. The dashboard returns only file presence flags in `savedKeys` for registered key monitors. A saved indicator does not confirm that decryption or the latest account query succeeded.

### Desktop sync

Opening the ArgusLens menu requests the current desktop status without initiating a transfer. The menu shows sign-in or account access and a localized status summary. Selecting the account entry opens the dialog without a saved device selection. The renderer shows a single source as text and offers a collapsed source filter for multiple snapshots. It filters snapshots before calculating provider readings and UTC daily usage. Closing the dialog, stopping sync, losing the selected source or dropping below two sources restores the combined view. The filter never enters an IPC request.

The main process bundles the ArgusLens Supabase URL and publishable key for normal launches. Authenticated clients can use two invoker RPCs. A third RPC accepts only the server verifier role. Table grants are revoked and RLS stays enabled. If either desktop environment variable is present, the main process uses only the supplied pair and disables sign-in on missing or invalid values.

The main process owns password sign-in, registration, browser OAuth, token rotation, device registration and network requests. A separate IPC command returns view state only. The sandbox requires a user gesture for commands that change state or initiate traffic. The default path performs no desktop service requests. Electron safeStorage encrypts the session and opt-in flag under userData. The project URL selects the saved session. The Mac device UUID belongs to a project key. Other installations retain a random per-user UUID across sign-outs. Operations run serially so pending responses cannot repopulate a signed-out view.

The account dialog shows provider choices first and opens the email form on demand. Switching methods or changing between registration and sign-in clears the password and hides it again. The inbox screen acknowledges a sent link without assuming verification. Successful sign-in opens a local-only summary before account management.

The desktop clears the password field on submission and saves no password. Registration uses a confirmation link with a discarded PKCE verifier so the landing page cannot obtain a session. Sign in separately after confirmation. GitHub and Google sign-in open the configured Supabase authorization URL in the system browser. A fresh S256 challenge binds the grant to the main process. A single-use IPv4 loopback listener accepts only GET requests for the exact host and callback path on port 48929. Cancellation, timeout and completion close the listener. The main process exchanges the code and discards provider tokens.

The dialog keeps device selection above a scrolling list of expandable readings and UTC usage. Its footer keeps sync time, retry and stop actions visible. Both stop and sign-out require inline confirmation. The [mobile read contract](supabase/mobile-read.md) documents the separate authorization needed for mobile readers.

A successful exchange reads the owner's post-migration snapshots, then publishes the installation's latest collection as a heartbeat. Private functions check the authenticated owner and live session. Windows publication also requires a time-limited operator grant for that session and installation. The Windows client displays their UUIDs for verification if approval is missing. A Mac without a local device key can read remote data without collecting local history for export. A registered Mac checks its key and session with the service before collecting data. Viewing data never opts a later installation into publishing. Upgrades suspend previous opt-ins until the expanded scope is accepted. The desktop has no privileged key. Remote results stay in memory in the account dialog and never enter quota caches, alerts, routing, task data or the upload source. Network failures preserve the current view until retry, stop or sign-out. Server snapshots remain readable by the owning account until replaced or deleted. They are not end-to-end encrypted.

The setup command creates a Secure Enclave P-256 key and verifies a signature after reopening the wrapped key in a separate Swift process. The local file is owner-only. The operator pins the public key independently in a private table. Client sessions cannot add or replace pins. The first successful signed upload binds the pin to one account. A new login for that account uses the same pin. The key proves access to this Mac under its local account. It cannot establish which program ran there. Protect the Mac and the local user account.

The main process sends the wrapped key and a 32-byte digest to the helper over a pipe. The renderer cannot submit challenges, sign arbitrary data or access the key. The signed digest covers a versioned tuple of project, owner, session, device, key ID, one-use challenge and exact snapshot digest. The Edge Function authenticates the bearer token with GoTrue, retrieves the pinned key through a service-only RPC and checks the P-256 signature. The transaction rechecks the live session, challenge, owner, public key and revocation under locks, consumes the challenge and writes the snapshot. The Windows RPC rejects Mac publications. A Windows grant cannot replace an existing Mac snapshot. A missing proof or verifier failure blocks the upload.

The projection accepts registered monitor IDs, observation times, a user- and monitor-scoped HMAC made locally with a saved credential, numeric balances, quota windows, reset times and hourly provider totals. No original key, masked email, model list, session identifier, prompt, path or log is included. Matching credentials select the newest valid reading. Different keys and uncertain client identities remain separate even if they might belong to one billing account. The summary never adds balances.

The desktop account dialog uses UTC hours from midnight through the current instant. Local trends retain their local calendar. Repeated snapshots replace previous values. Equal provider, UTC hour, call count and token count are counted once across devices, even if price estimates differ. Independent matching hours can collapse and partially overlapping hours can double count. Per-device views preserve each source. The mobile task view independently reconciles calls using the V1 detail stream. USD excludes unpriced calls and can include catalog estimates.

### Account sign-in

The renderer translates sign-in instructions and status codes using the current interface language. The account footer displays feedback on a single line beside the actions. Long messages retain their full text in the status region and tooltip.

The preload requires user activation for sign-in. The focused main window can start one three-minute attempt for OpenRouter, Codex or Claude Code. The renderer supplies only a monitor ID. The main process runs fixed CLI arguments without a shell or captured output and refreshes only the selected monitor after a successful exit. CLI credentials stay with the client. Claude Code still needs a recent status line observation. Codex readings retain their existing role if routing was already enabled.

OpenRouter uses the system browser and a temporary IPv4 loopback listener. A single GET to the expected localhost authority and path must match a fresh random state. The main process exchanges the code with an S256 PKCE verifier at the fixed HTTPS endpoint without redirects. The existing encrypted save path checks the account. Login IPC returns only status codes. No login URL, verifier, code or credential is sent to the renderer by this flow. Cancellation or expiry stops the listener or CLI. A remote grant may outlive cancellation or local deletion.

### Saved API keys

The `savedKey` channel accepts a monitor ID and either `reveal` or `copy` from the focused main window. `src/main/saved-key.ts` validates the ID against registered API key monitors before reading the existing encrypted file. Each request decrypts the current file with `safeStorage` independently of quota checks. Only an explicit reveal returns a key to the renderer. The account panel keeps the revealed text separate from the replacement input, discards late replies on blur or unmount and masks the value after 30 seconds.

A fixed-height heading pairs the saved key label with localized status messages so feedback leaves the form in place. Copy writes directly to the system clipboard in the main process and returns a status. Each successful write restarts a 30-second timer. The app retains a digest and the list of clipboard formats for comparison. At expiry or normal exit, it attempts to clear only a matching clipboard. It cannot clear clipboard history or guarantee cleanup after a crash.

### Build and runtime paths

`scripts/build.mjs` writes `out/main.cjs` and `out/preload.cjs` side by side. The main process resolves the preload bridge, `renderer/index.html` and `opencode/` relative to its bundle directory. The renderer loads `ui.js`, `ui.css` and `assets/logo.svg`. Development and packaged builds share this layout inside the project and `app.asar`, respectively. When adding a runtime resource, include it in the build script and the `build.files` allowlist in `package.json`.

GitHub Actions builds both installers on every push to `main`. The macOS job runs only in `PengyuW007/arguslens` on the dedicated Mac runner first, with GitHub-hosted recovery. Automatic builds accept any actor who updates `main`, while manual builds require `PengyuW007`. Windows builds run on a GitHub-hosted runner.

The Node bundle uses esbuild's `mainFields: ['module', 'main']` to select the ES module entry for `jsonc-parser`. The UMD entry can leave relative imports such as `./impl/format` unresolved at startup, even when packaging succeeds.

## Header and interface language

All four pages share a centered content area up to 1944 px wide. The renderer calculates its margins from the viewport width so the document scrollbar fits in the right margin without moving the header or narrowing the page. Fixed panels account for the scrollbar width when aligning to the right edge. Short windows use the same compact header on every page.

The shared header separates the product name, page navigation and controls. The center navigation uses the pressed state to underline the active page. The product name opens a native popover with account access, language selection and About. The routing mode, sync button and notification bell share the right side. Hovering over the sync button or focusing it reveals the refresh schedule. Sync feedback appears over the page without moving the tables. The button keeps keyboard focus and ignores repeat activation while an action is pending. The progress animation respects reduced motion preferences.

Database errors appear independently of dismissible action messages. Only the sync confirmation expires automatically after five seconds.

The main process saves the selected language in `language.json` under userData. The renderer uses `i18n.ts` to format dates, numbers, labels and messages without resetting the current view. New plugin installations read the preference when reporting a stopped request. Existing installations keep their previous messages until reinstalled.

## Mobile monitoring

The standalone browser entry uses hash navigation. It has no IPC or control surface. Its CSP permits same-origin release checks and one configured Supabase origin. The integrated account screen supports password login, email verification and OAuth with PKCE. The account client keeps the refresh token in project-scoped session storage and clears it on logout. The reader consumes an account session and calls the account component for renewal. It never handles refresh tokens. Owner changes and sign-out clear its in-memory projection. Pending requests are canceled and responses must match the current owner. Expiry hides private readings even offline. The worker precaches the site root to avoid the Pages index redirect. Only exact static GETs without a query or authorization header are eligible. The reader always bypasses the HTTP cache.

The build embeds the package version and short commit or local identifier in the bundle, version.json and worker. The running label always comes from the executing bundle. A network-only metadata check runs on launch, page restoration, visibility, reconnect and every 15 minutes while visible. Prompts wait for signed-in use outside authentication callbacks. Dismissal lasts for that tab’s current page and release. Only a user request can message a matching waiting worker to skip waiting. The requesting page verifies its controller through a message channel before reloading once. Other tabs can adopt the controller without reloading their UI. A timeout leaves a retry action.

Worker installation fetches the static allowlist without credentials and verifies each file against the build digest before activation. Pages serves the root directly and must preserve original bytes. The deployment check compares the release document, worker, root, bundles, manifest and both icons with the local output. The backend approval digest covers tracked Supabase implementation files, desktop project configuration, shared desktop contract and mobile authentication and reader inputs. It records operator review and cannot detect out-of-band database changes.

The release gate hashes the complete staged security boundary on each run. It covers Supabase, desktop upload and consent, shared wire formats, mobile authentication and transport, preload, build and release controls. A source scan also flags common network and session access in mobile and shared modules. Protect these rules through repository review. The event diff only selects additional integration tests. Polling receives callbacks and expiry time without bearer credentials. Read-only decoding and polling require integration checks but reuse existing security approval. A missing or mismatched approval blocks publication even on a later cosmetic push.

A status-only check on startup and after the account dialog closes surfaces pending consent without enabling transfers. Failed exchanges identify the last stage without exposing request bodies.

A single desktop timer starts quota collection once a minute. Startup and scheduled uploads follow collection, with a 25-second deadline to isolate stalled providers. Late completion cannot publish a second time. A failed local Cursor database lookup produces a local cache notice without triggering dashboard failure handling.

Desktop collection excludes Cursor’s cached and missing account hints from failed provider IDs. Dashboard session, network and plan errors still flag Cursor. The snapshot carries only the provider ID for a failure, so mobile cannot determine whether authentication expired. The uploader retains the previous observation and its timestamp for a failed provider when available.

On foreground resume, the reader requests a new snapshot. Server time, receipt time and desktop collection time use Unix milliseconds. Either age above 180,000 ms triggers a device notice. A failed phone poll suppresses fresh alerts independently of device age. The 60,000 ms quota freshness limit still applies to each observation.

Each read replaces all devices from one database snapshot. Server time drives freshness between polls. Account identity uses the existing scoped pseudonym or installation and monitor. Failed polls retain the prior timestamp with a warning. The reader disables manual refresh during reads and while offline. Only the active request can clear the busy indicator. Online failures add a retry label to the refresh icon. A missing scope or reset remains unknown. No model list is inferred from a provider catalog. Mobile views never add balances.

The desktop streams OpenCode assistant rows joined to sessions and uses normalized Codex and Harness calls. Daily UTC groups retain the last 30 calendar days and combine older records for all-time totals. The catalog and monitor registry constrain provider names. Only catalog model IDs and allowlisted tiers leave the desktop. Other labels collapse to Unknown. A failed source or a serialized rollup over 280,000 bytes yields unavailable history. The mobile reader reconciles the V1 detail stream against these aggregates before combining histories. The eight cards and distribution use the same filtered buckets. Cache hit rate divides reads by input plus reads plus writes and stays undefined for zero denominator.

The authentication shell uses a single column on phones and gives the ArgusLens icon its own column at 850 CSS pixels and above. The sign-in and monitoring headers share a brand menu containing a language selector with one sliding highlight. Each option exposes its pressed state. The highlight moves instantly when reduced motion is enabled. `AuthText` stacks translations of application labels in one grid cell so either language can define the row height. The inactive translation is invisible and excluded from assistive technology. Keep credentials and user content out of this component. Changing language preserves the password input, while changing the authentication mode clears it.

Email registration discards its PKCE verifier as on desktop. Confirmation and resend links lead back to separate password sign-in. Never accept credentials from URL fragments. OAuth keeps a single short-lived S256 verifier in tab storage. The Auth client persists only the owner and refresh token for session restoration in that tab. It checks owner continuity on rotation, coalesces refresh calls, hides expired sessions and invalidates pending rotations before local sign-out. Server sign-out targets the current session. Browser storage is accessible to same-origin scripts.

Both clients use the shared compact count formatter at render time. Mobile keeps integer text exact through BigInt for review quotas. Usage aggregation and sorting retain numeric inputs. Money, percentages, times and source text keep their existing formats.

The three monitoring pages share a sticky title row with a safe-area offset and 44 px controls. Usage pairs a native device selector with an action. Quotas uses a menu button because the browser controls native picker placement. The menu follows the sticky toolbar and measures space inside the visual viewport, safe insets and bottom navigation. It prefers the lower side, switches above only when the full menu cannot fit below and more space is available above, and scrolls internally when necessary. Balances and percentages share the same caption and value styles. Intelligence pairs two dialog buttons. The separator disappears when only one action is available. The quota bulk action reserves space for both labels so toggling accounts keeps the sort menu in place.

The mobile LanguageProvider wraps the shell once. It reads only the local preference `arguslens.mobile.language` and uses the browser language as a fallback. Language changes update the document title and language without changing route keys. Both languages ship in the cached bundle. The mobile labels reuse desktop value and number formatting helpers. Task usage stores ISO dates separately for the applied filter and the draft. Usage and Intelligence share a native time dialog that reads the global language and initializes its draft from the active range on each open. A temporary history entry lets Back dismiss the dialog. Back, Escape and the header close button restore trigger focus without applying edits. The date grid can shrink below the native input width. Usage shows a short 30-day hint and gives screen readers the exact bounds. Only displayed dates are formatted, always in UTC. Quota times stay local and Intelligence timestamps stay in UTC.

The mobile brand button anchors a native popover below the header control. A temporary history entry lets Back dismiss the popover without changing the page hash. About reads the running release ID locally. The account summary counts devices received less than three minutes ago, excluding offline and failed reads. This count describes desktop delivery and does not establish quota freshness.

The signed-in account row opens the full-screen profile and moves focus to its X button. Closing the profile returns focus to the brand button. Neither the profile nor its sign-out confirmation repeats the language selector. Both sign-out actions pair a decorative icon with visible text.

The account profile lists devices and last receipt times and asks for confirmation before signing out. Quotas group windows by the scoped account and pool, keep uncertain identities separate and offer reset and remaining percentage sorts. Mobile Quotas shares the desktop three-account expansion default. In-memory overrides follow the scoped account and pool through sorting and snapshot replacement. The page groups outdated readings at the broadest applicable level (page, account or window) after deduplication. Observation times come from the selected meters, independently of the latest device receipt. A passed reset still requires confirmation. Offline or failed sync, a snapshot collected or received over three minutes ago, a failed monitor or a reading at least one minute old precludes current quota. The runtime always supplies authenticated data. Fixtures are only used in tests.

### Mobile usage

The desktop computes a 128-bit fingerprint from SHA-256 over a version tag, owner, namespaced session and native OpenCode message, Codex response or Harness event ID. For logs without that ID, the fallback uses the original session, turn, millisecond, settlement state, token vector and occurrence among identical events. This works for unchanged copies. Rewritten history or indistinguishable events split across files cannot be reconciled reliably. Device IDs, file paths, model labels and UTC group positions play no part in the fingerprint. Raw identifiers stay in the main process. The sharing upgrade requires fresh consent.

The [wire format](supabase/mobile-read.md#task-call-details) preserves per-device aggregates. The reader decodes only on the usage page and caches by snapshot and UTC day. It verifies indices, unique IDs, call counts and each token category before accepting a stream. Within a range, the first copy wins in server order (most recently received first). Filtering a single device retains its own copy. Legacy, invalid and uncovered aggregates trigger an incomplete notice when multiple devices contribute.

Mount the default export from `src/mobile/usage/index.tsx` at `#usage` inside the mobile shell. Usage defaults to all devices. The device picker beside the title uses a native select so opening it never pushes the overview down. Device options come from the entire snapshot, keeping the selection available even in a range with no calls. Hide the picker when fewer than two devices have records. Group the dialog trigger with the device picker in the sticky toolbar. Keep all seven presets and Custom in the time dialog. Presets apply immediately and label the trigger. Custom reveals date fields and requires Apply. The presets and the native Custom dialog update the same summary and sorted table without resetting the device or sort order.

Sort the complete breakdown before taking ten rows per page. Reset pagination on filter or sort changes and clamp it when a snapshot shrinks. Use the shared compact formatter only after aggregation. Translate known reasoning tiers only when rendering Chinese labels. Keep the original tier as the grouping key, even when two tiers share a label.

The optional `now` timestamp in milliseconds anchors UTC dates to the snapshot and defaults to mount time. Only offsets 0 through 29 represent exact days. A UTC day number of zero marks collapsed older history. Legacy snapshots used offset 30 or greater. Invalid ranges block Apply, and a selection outside a refreshed window hides totals until corrected.

The page owns its scoped CSS and receives individually identified calls plus any uncovered aggregate usage buckets. Each bucket represents a device, a day offset from today, a provider, a model and a reasoning tier. Use the full device ID for filtering and an optional `deviceLabel` for display. A `recordId` must survive migration and identify one call or a guaranteed disjoint immutable batch across the owner’s devices. Never derive it from a device, model, date or count. With multiple contributing devices, omit unidentified buckets and flag incomplete coverage. Single-device views retain local rollups. Filtering and deduplication precede aggregation so the cards and sortable rows share the same counts and cache formula as the desktop overview. The page runs without IPC, storage or network access.

## Session timeline

Every two seconds the renderer requests a dashboard snapshot. The main process shares one in-flight scan of Codex and DeepSeek Harness session directories across the dashboard, trends and provider discovery. `local-history.ts` reads appended records from per-file byte offsets. Partial lines or frames are retried, replaced and truncated files are reindexed, and missing files leave the in-memory cache. The index stores normalized events and identifiers. Calls carry the recorded model and provider. The renderer receives session titles, directories, timestamps, outcomes and counts. Prompts, tool output, raw responses and response IDs from these clients stay out of IPC.

Codex uses `token_usage_record` for each metered rollout and falls back to `event_msg.token_count` with last usage in older files. Repeated cumulative totals within legacy records and duplicate response IDs are ignored. Files with the same thread ID are merged. Cached input and reasoning output move into separate columns. DeepSeek Harness uses the settled usage or final stream usage from each assistant message or attempt. A zero-usage attempt appears as interrupted in details. The reader uses Zstandard block headers to isolate each complete compressed frame and retries an unfinished frame on the next scan.

The combined list uses namespaced IDs for native clients and keeps detail for the latest 200 sessions by activity time. All local usage contributes to the overview. The OpenCode routing log is matched only to OpenCode sessions. Native sessions remain available if the OpenCode database is missing or unreadable.

If the OpenCode database exists, the main process opens it read-only and starts a transaction. It selects up to 200 sessions by update time from `session_v2`. In `session_message` sequence order, each user message starts a turn. Tool records from `session_part` link delegations to turns by message ID. Prompt previews are limited to 220 characters and delegation descriptions to 180.

The **All sessions** row sits between the search field and the scrollable tree so it remains available even when no sessions match. The renderer requests the full overview with `dashboard(true)` only while viewing **All sessions**. Within the same transaction, the main process counts sessions and combines the recent rows with assistant messages streamed from older sessions. The join excludes orphan messages. Only aggregate counts and token totals for older sessions reach the renderer.

For **All sessions**, `timelineRows` reads assistant calls newest first and tracks the current group separately for each session. A change in provider ID, model ID or variant starts a new group, including a return to a previous combination. The renderer keeps the latest 200 groups after grouping the full detail window. In session details it merges only adjacent calls in the same turn after including planned routes and other events.

Each group retains the original calls for expansion and takes its timestamp, agent and request status from the latest call. The status cell also counts earlier failures, interruptions, cancellations and aborts that differ from the current status. Groups sum the five token categories and report a cost only when all calls have valid prices. The snapshot preserves missing cache writes separately from numeric totals. Any missing write makes the grouped write count unknown. Dedicated plans take precedence over recorded costs. Other calls retain valid recorded amounts or use exact catalog rates for reported tokens. A single catalog estimate marks the full group as estimated. The USD header explains pricing. Amounts stay on one line, with the source in the hover hint and accessible label. Copying preserves the raw amount. Shared providers can show API equivalents in both the timeline and spending trends. Only the timeline uses grouped rows. The cards and model breakdown use the original records.

`task.ts` groups sessions by `parent_id` after filtering by title or directory. A child stays accessible when its parent falls outside the results or snapshot. Selection and usage operate on the filtered sessions before collapsing branches. Selecting a result or following a link expands its ancestors in the full list. Timeline links and parent and child navigation clear the search and turn filters. Links to sessions outside the snapshot are disabled.

The first two summary cards share the sidebar width, including the 8 px gap between them. The sidebar uses 27% of the content width within a 288–420 px range at supported desktop sizes. The other six cards divide the space above the timeline equally. All eight stay on one row. Below 1200 px descriptions move to tooltips. Total tokens sums all five raw counts. Cache hit rate uses aggregate cache reads divided by input plus cache reads and writes, with no percentage for a zero denominator.

The model breakdown takes 36% to 46% of the sidebar height according to its content. The tree and breakdown scroll separately from the timeline. The two tables keep their headers visible. Each timeline row uses the same columns for the five token counts, their sum, cost or plan and status. Prompts, delegations and planned routes can span the token columns. Horizontal scrolling stays inside the timeline and keeps the time and event type visible. The single-session view also pins the status column.

Both task tables map the four standard reasoning tiers to ascending bars. **All sessions** combines the model, provider and tier in one column and shows common statuses with icons and localized labels. Token columns reserve at least 60 px each. The cost column starts at 62 px and expands for long amounts. Round only the displayed amount to cents and show positive sub-cent amounts as `<0.01`. A vertical rule separates amounts from statuses. The overview omits the generated source prefix from a title when the adjacent agent identifies the same source. The full title remains available on hover. Both languages reserve 132 px for timestamps and 36 px for the overview header. Summary captions reserve two lines when visible so wrapping does not move the tables. Single-session rows keep separate model and tier columns and pair icons with short status labels. Custom tier names and unrecognized request statuses stay as text.

The renderer saves collapsed parent IDs for the full list in local storage under `collapsedSessions`. Missing or unreadable preferences start expanded. If storage is unavailable, changes still work in memory. Each search starts expanded and keeps its own temporary set of collapsed IDs. Refreshes preserve both sets. The bulk action collapses every parent in the current list, including hidden descendants, if any visible branch is open. Otherwise it expands all branches.

The list and detail header show a run as active when `time_busy` is present and newer than `time_idle`, including when the idle timestamp is missing. Otherwise the [last execution outcome](https://github.com/anomalyco/opencode/blob/60479f0e9b85a005b5f6d9291c28a56e9dd20ee1/packages/schema/src/session.ts) comes from `session_v2.idle_outcome` (`succeeded`, `failed` or `interrupted`). A missing outcome maps to idle. Unrecognized values appear in the unknown icon's tooltip and accessible name. Historical idle events use their own `outcome`. Assistant rows use the request's `finish` reason or fall back to its completion timestamp.

For individual sessions, the renderer filters rows by session ID and optional turn ID before computing usage. Both views use the same aggregation function. Each assistant message counts as one model call, even when token counts or model metadata are missing. The same pass sums input, output, reasoning, cache read and cache write tokens and groups calls by the recorded provider ID, model ID and variant. Each group adds the same five values once per call to its token total. Groups remain sorted by descending call count. Missing token counts contribute zero. Missing identifiers stay in the breakdown so its counts always add up to the overview total.

The timeline joins the last 200 log entries to sessions using the final eight characters of the session ID. For a selected turn, it also limits matches to the interval before the next user message. Suffix collisions and timing differences can produce misleading matches, so these planned routes never contribute to usage or supply missing model details.

## Quota drawer

The quota page filters account names and monitor IDs locally. Default expansion uses the full account count. Search leaves trend queries, alerts and routing unchanged. The summary uses the same subscription window for the percentage, period and reset time. The card grid uses auto-fill with a 270 px minimum column width, capped at the available width. Cards stretch to the tallest card in their row and align their timestamps at the bottom. The preview shows the first three details in provider order. A native modal dialog shows the complete set from the same snapshot and scrolls independently. Cards and rows reuse the alert timestamp parser for countdowns.

The quota page keeps the account view mounted behind a native modal dialog. The full-height right drawer uses 45% of the viewport width, clamped to 440–640 px. It groups period totals in three columns and places pricing notes below provider details. Its body scrolls independently and mounts only the active view. The page owns the provider, interval and selected period so closing the drawer stops trend polling without losing the selection. The sticky account header counts only expandable rows and sends bulk changes to the existing quota preference hook.

## Spending trends

The existing dashboard channel accepts the three fixed interval names in `shared/usage.ts` alongside the boolean task selector. Opening the trend panel, changing intervals, finishing a sync or receiving a new catalog timestamp triggers a separate query. While the panel is open, it repeats once a minute independently of the task timer. No new preload method, user-supplied SQL, account request or routing input is involved.

`main/usage.ts` streams one read-only join of assistant messages with existing V2 sessions. The query spans eight local calendar periods through the current millisecond. Start times use calendar arithmetic across month lengths and daylight saving changes. Each call enters the latest period starting at or before its creation time. OpenCode contributes registered provider IDs. The same aggregation accepts native client usage by recorded provider ID. Additional provider IDs appear in the filter with unpriced totals. A single provider group covers all matching monitors and expands into exact model IDs. An absent model stays in its own group. Each provider and period retains at most 20 recent call summaries alongside the full totals. No prompts, session titles, credentials or routing decisions enter the trend response.

Dedicated subscription providers bypass monetary estimates. Shared provider IDs such as `openai` can use API equivalents because the estimate describes usage without identifying the billing account. Recorded nonnegative costs, including zero, take precedence over the catalog. Native Codex supplies normalized token categories without a cost, so trends price each deduplicated response once using the same catalog calculation as the timeline. Malformed costs stay unpriced.

With no recorded cost, an unambiguous provider and model can use the cached base rates per million tokens. Input and output counts must be present. Reasoning uses the output rate and each used cache category needs its own rate. Optional missing token categories contribute zero. Invalid counts, no usage or a missing required rate leave the entire call unpriced. The catalog snapshot may predate cache pricing support. Discounts and historical or tiered prices are outside this estimate. Official readings never enter the sum.

## Account discovery

Connection rows and detail headers share localized SVG status badges. Model cards derive visibility from the per-key listing and label missing capability data as unknown. No additional provider requests are made.

The dialog and dashboard share one language preference. The panel translates status codes and discovery sources at render time. Switching languages preserves the selected provider, filter, search and unsaved key. Provider and model identifiers retain their original spelling.

`src/renderer/pages/AccountPanel.tsx` requests discovery on open and manual rescan. The main process uses `discovery.ts` to extract provider and model names under the global `provider` property in both JSON and JSONC files. It skips includes, environment expansion and project configuration. A separate read-only SQLite query selects distinct pairs from assistant messages across all OpenCode sessions. The main process merges distinct provider and model pairs from metered native calls. Unreadable sources produce independent warnings. Discovery does not run on the two-second dashboard timer.

New plugin installations save provider and model IDs from the existing model list call during route selection in `listed-models.json`. This optional snapshot may be stale. Older installations continue without this source. Discovery never changes routing eligibility or requires plugin installation.

`connections.ts` merges exact provider IDs and deduplicates model IDs within each provider. Only registered monitors can select credential files and query endpoints. Directory suggestions and observed models do not establish account access. In particular, OpenAI model history does not identify the account signed into the Codex CLI. A key change targets one registered API monitor and refreshes only its meter.

### Public model catalog

After taking the single-instance lock, the desktop main process checks the age of `models-dev.json` at startup and hourly. A missing or day-old snapshot triggers a GET to [Models.dev v1](https://models.dev/api.json). The quota helper skips this step. Manual refresh bypasses the age check and shares any pending request. Redirects are disabled. The request times out after 20 seconds and the decoded response is limited to 24 MiB.

`catalog.ts` validates IDs against dictionary keys and copies only names, IDs, token limits, base prices, reasoning, tool calling and modality lists. It applies the same checks to the disk cache. Empty or invalid responses and write failures leave the prior snapshot intact. Future timestamps and unreadable caches trigger a fresh download. The dashboard carries only the timestamp and update flags. The account dialog reads the snapshot via `catalog()` and can request a refresh with `catalog(true)`. Searching, filtering and showing more rows happen locally.

Exact provider and model IDs join local evidence with the catalog. A model can have several sources. Multimodal support means more than one distinct reported input or output modality. Missing data stays unknown. Catalog entries never select a credential, endpoint, executable or routing candidate. The plugin uses its own OpenCode model list and eligibility checks.

### Monitor registration

Declare the stable monitor ID, provider ID, display name, authentication method and metric in `src/shared/connections.ts`. Supply a matching entry in `src/main/adapters.ts` with the fixed HTTPS endpoint or registered CLI command and a parser for that metric. The main process validates key changes and refresh targets against local registrations. Keep credential handling in the main process and test each parser with synthetic responses. A monitor registration grants no routing privileges.

The dashboard resolves each reading by monitor ID. Codex and OpenAI API have separate selectors for the same `openai` provider. Each account overlays its own visible model IDs on a copy of the directory list. An exact match preserves local evidence and catalog metadata. This overlay never changes detection filters, the public cache or routing candidates.

### Account requests

`account-query.ts` sends HTTPS GET requests only to registered endpoints. It disables redirects and ambient credentials, uses a ten-second deadline per monitor and limits each decoded body to 8 MiB. Keys stay in request headers. Gemini uses `x-goog-api-key`, Anthropic uses `x-api-key` with the API version, and the [GLM plan clients](https://github.com/zai-org/zai-coding-plugins/blob/main/plugins/glm-plan-usage/skills/usage-query-skill/scripts/query-usage.mjs) use the raw Authorization header. Harness uses its local Platform grant as described below. Other services use bearer authentication. No request follows an endpoint from a response, configuration file or catalog.

- OpenRouter reads `/api/v1/key` first. It takes `limit_remaining` directly from the provider and keeps effective budgets separate. When `/api/v1/credits` succeeds, the account balance is total credits minus total usage. A failure of this second request leaves key data intact. After a 403, timed refreshes skip the balance check until a manual check or restart.
- [Vercel AI Gateway](https://vercel.com/docs/ai-gateway/sdks-and-apis/rest-api) returns decimal strings for team `balance` and lifetime `total_used` through `/v1/credits`. Token Pass allowances stay outside the balance.
- Moonshot keeps the provider's available balance even when cash is negative. Zhipu AI and Z.AI recognize the documented window types and units. MiniMax uses the general pool and excludes unlimited windows from the minimum. An all-unlimited plan has a null minimum and labeled rows.
- Connection checks retain only model IDs and a pagination flag from the first page. Zen requires the authenticated Console model list and keeps only the `opencode` group. The public inference list alone cannot verify credentials. The app does not request [workspace exports](https://opencode.ai/docs/console/api/usage-export/), [OpenAI organization costs](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/costs), [Anthropic analytics](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api) or [MiniMax admin balances](https://platform.minimax.io/docs/api-reference/admin/overview.md).

Only normalized readings and fixed error codes reach the dashboard. HTTP 401, 403 and 429 have distinct messages. An invalid response clears the previous reading. A successful connection check has rows and a null `left`. A missing key never triggers an HTTP request. Removing a new monitor deletes its snapshot as well as the encrypted key.

### OpenAI API credit visibility

The [public API specification](https://github.com/openai/openai-openapi/blob/master/openapi.yaml) documents model listing and organization costs. It provides no equivalent to the DeepSeek remaining-balance fields or a grant ledger. Organization costs require an admin key and report charges. Neither charges nor model visibility establish a wallet balance. The monitor stays connection-only and uses its existing refresh schedule. Connection-only snapshot rows are discarded during projection and mobile quota aggregation, including stale or malformed currency rows.

The user-activated, focused desktop window can request a one-time preview through a parameterless IPC call. Each attempt opens a new in-memory Electron session with a fixed destination, restricted HTTPS navigation, sandboxing, no preload, no Node integration and no popup, permission or download access. Blocked redirects and unrecognized rows offer recovery within the same private window. HTTP verification pages can finish loading. Closing the window clears the session. ArgusLens never imports browser cookies, reads tokens, intercepts login traffic or replays private API calls.

On the Credit grants page, the isolated reader checks for one rendered table with recognized headers. After the user confirms the organization, the reader checks the origin and path again and reads the displayed cells. The parser accepts up to 200 rows, parses USD into integer cents and keeps calendar dates without inventing a cutoff time. Unknown formats, ambiguous duplicates or contradictory dates invalidate the reading. Expired and exhausted rows contribute nothing. A visible subtotal can omit other pages. Classification requires an explicit Type label. Neither grant duration nor the original amount identifies the source.

Only sanitized grant amounts, category labels, dates and the observation time reach the requesting view. No organization identifier or raw page content is retained. Each preview replaces the previous one in component memory and clears after five minutes. The seven-day warning is local to this preview. No preview enters quota caches, background alerts, mobile snapshots or routing. Desktop also accepts two exact billing destinations through the external-link handler. Mobile renders a single pair of referrer-free links across devices.

### DeepSeek Harness Desktop

The main process reads the version 1 default Platform grant from the Harness home on each account refresh. It accepts only the official Platform issuer and sends the grant in the `x-dsh-auth-token` header to two fixed HTTPS GET paths on `platform.deepseek.com`, `/auth-api/v0/users/current` and `/api/v0/users/get_user_summary`. The integration follows the Desktop 0.2.2-rc.5 account protocol and may require updates if Harness changes its local format or endpoints. Neither the device record nor a user-supplied URL can select a destination.

The two checks share a deadline. A missing profile leaves wallet data available. Authentication failures or a changed grant discard both readings. The adapter sums decimal recharge and bonus amounts separately for each currency. Only masked contact details, normalized wallet rows and fixed status codes can leave the main process. The Harness monitor stays in memory, outside key management, routing files and routing refreshes. Usage retains the provider ID `deepseek-account`.

### Local client readings

The main process keeps client readings in memory. Routine refreshes detect clients independently. Routing refreshes exclude all four. Client presence does not establish that calls from a matching provider were covered by a subscription.

- The Copilot CLI runs in headless stdio mode with auto-update disabled. The SDK transport sends only `connect`, `auth.getStatus` and `account.getQuota`. No session is opened. The adapter accepts known quota buckets and validates percentages and reset dates.
- The [Kimi Code account client](https://github.com/MoonshotAI/kimi-code/blob/main/packages/account/src/managed-usage.ts) defines the usage response. The monitor uses the access token in `credentials/kimi-code.json` for one HTTPS GET to the selected official region. It checks the token again after the response, never refreshes credentials and rejects custom destinations. Five-hour, seven-day and monthly total ratios are converted to percentages remaining.
- Claude Code login detection is independent of its optional status line. The user-installed command writes only timestamps and numeric usage windows in `arguslens-limits.json` under the Claude config directory. These observations describe the latest local status line and carry no account identifier. A signed-out CLI, a missing snapshot or an observation at least one minute old cannot supply a quota.
- Cursor uses a read-only cached email hint before authorization. An isolated sandboxed window without preload opens the official dashboard on explicit request. Its dedicated persistent Electron partition handles cookies. The main process records an enable flag only after profile confirmation. It checks two fixed Cursor endpoints with session cookies, blocks redirects, caps responses at 1 MiB and limits each request to ten seconds. It returns masked identity and normalized plan readings only. Reported total usage percentage takes precedence over the remaining or spent fraction of a positive limit. Amounts use USD cents. Overages do not reduce the included allowance twice. Disconnect clears the partition and invalidates pending results. No editor tokens or browser cookies are imported.

## Quota refresh

The focused account dialog sends a user-activated monitoring command. The main process saves exclusions and per-monitor generations in local `monitoring.json`. Keys use the directory UID, either a registered monitor ID or an informational provider ID. Provider IDs never become paths or refresh targets. Missing preferences retain the previous polling behavior. An ignored provider remains recoverable even after discovery evidence disappears.

Changing a monitor invalidates its local reading. Polling, manual refresh and the separate routing helper check exclusions. Generations reject late results across pause and resume. The plugin treats excluded or mismatched readings as unknown under the existing freshness and fallback policy. The dashboard omits excluded meters and masks their saved-key flags for intelligence selection. History collection remains independent.

Excluded readings never enter the failed-reading list used for sync recovery. A preference change invalidates pending snapshot preparation and Mac signing, then queues a replacement for an enabled publisher. Requests already sent cannot be recalled. Only this installation's snapshot is replaced. Other devices retain their own observations.

Each account in the list uses a controlled [shadcn/ui Collapsible](https://ui.shadcn.com/docs/components/radix/collapsible). The local wrapper in `collapsible.tsx` imports the individual Radix package. The entire summary is the trigger, and its state controls the SVG chevron. Rows without details are disabled. Refreshes can temporarily hide details without overwriting the saved expansion preference.

The main process shares one pending refresh across concurrent background callers. Startup and manual sync include configured connection checks. The minute timer only checks usage, budgets, balances and subscriptions. A key change waits for pending work and refreshes only that monitor. The routing helper checks only Go and Codex. Codex uses `codex app-server` for `account/read` before `account/rateLimits/read`. Only a null account indicates a signed-out session. Missing executables and failed checks have separate states. NVM discovery prefers the active bin directory, then the newest version with both Node and Codex. Only the child process receives the adjusted PATH. Subscription meters use the lowest remaining percentage across limited windows. The summary identifies the lowest remaining window and flags positive quota at or below 10%. Details preserve provider status and use the same quota thresholds for normal or omitted states. DeepSeek records whether any balance is positive for monitoring only.

Each meter contains a timestamp and a `left` value. A failed query writes `null` and a language-independent error code. The router treats future timestamps and readings at least 60 seconds old as unknown. If a required reading is missing, the plugin can invoke the executable in `runtime.json` with `--refresh-quotas`. It shares an in-flight helper and waits up to about 16.5 seconds for updates. A failed reading suppresses another refresh for 15 seconds.

### Public intelligence

The main process matches a fixed source registry to saved monitor flags and Codex CLI results. The renderer requests a snapshot on account or preference changes and every 30 seconds. It can suppress sources but cannot specify request destinations. The main process shares pending requests by URL and keeps a five-minute memory cache with a 15-minute retry interval after repeated failures. A failed feed retains its previous items for the session and cannot trigger alerts. No public feeds run in the routing helper.

Requests omit credentials, reject redirects and stop at 12 seconds or 1 MiB per feed. The parser rejects DTDs and entities, checks social authors and constructs canonical X links from numeric post IDs. The backup uses a fixed Bluesky repository. Service links must match the configured HTTPS origin. The renderer displays plain text and can ask the main process to open only links present in its parsed cache.

The renderer merges repeated URLs, matches mirror copies by author, timestamp and text, and stores read identifiers, follows and paused feeds locally. It displays source dates in local time and UTC. The bell includes eligible unread items separately from meter alerts. Neither topic classification nor the associated monitor list establishes entitlement or recovery.

Intelligence uses Chromium's customizable select controls. Each picker anchors to the lower left of its own control and scrolls internally. Topic counts use the results before topic selection. The detail pane takes the first three other posts with an overlapping account from the filtered, newest-first list. Selecting one uses the same read tracking and list selection as opening it directly. The account snapshot uses existing dashboard data and hides amounts from failed, future or minute-old readings. These views issue no additional requests.

The main process counts distinct failed meter timestamps within a two-minute freshness window. It skips known credential and local CLI setup errors. After two failures it checks registered official feeds through the same cache and pause controls. It uses explicit status fields or leading report headers and considers the latest update per incident URL from the past week. A matching resolution ends polling until the failure streak clears. The quota page links to reports in both layouts. These reports never establish the cause of a failure or affect routing.

Social feeds exclude GitHub version streams and the separate Sam Altman reply feed. The renderer links revisions before filtering so short replies can still change a countdown. Only quota and plan updates, model releases and major features reach Intelligence. Features require a source follow for bell alerts.

The session cache retains up to 200 items per social feed, keeping displaced entries for at most seven days. The renderer reconstructs reset threads in publication order. A quoted post URL or mirrored parent must match the author and an account. Without a reference, a recognizable update needs one compatible recent candidate within 48 hours. Ambiguous matches stay separate. Restarting rebuilds history from available feeds. A missing reply or a paused source can leave a thread incomplete.

The parser handles numeric durations, ISO dates, English month names, relative days and selected Chinese expressions. It uses explicit offsets and selected fixed zone abbreviations, or checks US regional wall times against daylight saving transitions. A correction with only a zoned time can retain the original target day. The latest revision owns the countdown and a separate final 30-minute read marker. Expiry, cancellation and reported completion suppress scheduled alerts independently of subscription meter checks.

`renderer/early-resets.ts` matches active reset threads to limited subscription rows at render time. It checks the feed's account IDs and product or region cues on shared feeds. Explicit moves can match the provider's original local minute after time zone conversion. The most recent named period takes precedence, including 168-hour Codex weeks. Unscoped posts apply to the next scheduled window. Conflicting estimates leave the provider time in place. Card and list views mark the earlier time with a purple dot and keep the provider reading in the tooltip. Opening a source uses the existing Intelligence selection and read tracking. Meter data, alert keys and routing inputs remain unchanged.

### Mobile intelligence

The desktop reuses the enabled feed results, story corrections and early reset matching. It exports matched window indices, estimates, deadlines and up to 40 recent model or feature headlines without source URLs. The mobile view deduplicates headlines and evaluates the desktop default thresholds on the latest account reading. Offline, failed or minute-old readings cannot generate active alerts or forecasts. A replacement snapshot removes withdrawn matches. No durable episode history or push notification is generated.

The reader supplies the snapshot for the intelligence page. Each item represents one thread with its latest revision first. Times are UTC milliseconds relative to the Unix epoch. The snapshot time drives all comparisons. The single-choice shortcuts and multi-select panel share one type selection. The navigation row marks All or one type as current. Combinations use removable chips and leave all shortcuts unmarked. Removing the penultimate type restores the underline on the remaining type. Shortcuts preserve every other filter. Usage and intelligence share the time dialog, with separate presets, date bounds and validation. Presets apply immediately. Custom commits dates only on Apply. The intelligence filter panel edits and resets only types, providers and states. Its result count uses the applied time range. The provider list measures rendered rows and collapses after one. The expanded viewport shows two full rows and adds a fading preview at the measured start of the third row. Searching the expanded list narrows the available choices without changing the selected providers or result count. English uses a two-column type grid and a segmented status control with three choices above two. Simplified Chinese retains a single row for each group. Thin dividers separate unselected neighbors and each selected status has a mint highlight. At 760 px the mobile bottom sheet becomes a centered dialog.

Active alerts and forecasts use cards. Announcements and past events use single-column lists with separators. Announcement summaries combine attribution and the history control in one row. When the feed contains only one section, omit the repeated heading and count unless the section is History.

The desktop sends up to 220 UTF-16 code units of URL-stripped post text in the title field without a separate summary. The mobile reader marks these posts for regular-weight paragraph display and retains the title for deduplication. Publication depends on topic even when the summary is absent. Structured announcements omit blank or identical summaries.

The panel previews a draft against deduplicated threads. A thread must match at least one value in each nonempty group. Missing provider names appear as Unspecified. Active includes alerts awaiting a reading and current forecasts. Published covers both news types. The latest revision determines date membership. Presets include the snapshot day and custom dates include both UTC endpoints, capped at the snapshot time. Applying filters keeps all revisions for each matching thread.

Active cards show reset times directly. For positive forecast leads of at least one minute, the mobile card rounds the timestamp difference to the nearest minute before splitting it into hours and minutes. Shorter positive leads use a separate label. This formatting leaves reset timestamps and recovery checks unchanged. History cards keep those times in the source disclosure with the revision timeline. Cancelled and expired forecasts move to history. Alerts await a new reading after the official reset and only an explicit recovery flag moves them to history. The page has no network, IPC, storage or routing access.

### In-app alerts

`renderer/alerts.ts` evaluates normalized meters on dashboard updates. It rejects errors, future readings and readings at least 60 seconds old. Low balances use the reported amount per monitor and currency, including team credit and authorized OpenRouter account credit. Key limits, effective budgets and lifetime spend cannot trigger balance alerts. Subscription windows need remaining quota below 100% and a reset strictly after now and at most 24 hours away for reset alerts. Low quota is evaluated separately at or below the configured percentage (10% by default), even without a reset timestamp. Unlimited and expired windows do not qualify. The list uses 320 px above 1000 px window width and 290 px otherwise, with a 60 vh height limit. Settings retain their respective 440 px and 410 px widths. The global header bell groups balance and quota alerts before upcoming resets, which are ordered by time.

The renderer stores switches and currency thresholds in `alertOptions` and dismissal keys in `dismissedAlerts` in local storage. Each balance key covers one monitor and currency until recovery or removal. A failed poll cannot rearm it. Low quota keys distinguish the monitor, period, duration and known reset. A fresh recovery clears the corresponding dismissal. Each reset key includes the monitor, period, duration and reset time and expires at that reset. Active alerts are recomputed as a set, without a notification queue. The plugin does not read these preferences.

## Routing decisions

The prompt hook handles `go-auto`, `go-dev`, `go-expert`, and `go-deep`, plus child sessions of `go-auto`. The delegation hook selects a model for new subagent calls from `go-auto`. Prompt length, keywords, and the selected agent determine the requested reasoning tier.

| Tier | Typical work | Agent rule |
| --- | --- | --- |
| `low` | Short questions and read-only exploration | `explore` always uses this tier. |
| `medium` | Implementation, tests, and routine debugging | Minimum for `general` and `go-dev`. |
| `high` | Refactoring or investigating complex failures | Minimum for `go-expert`. |
| `xhigh` | Distributed systems or complex migrations | Required for `go-deep`. |

Selection filters the OpenCode model list for provider, availability, supported variants, and any explicit endpoint overrides. It skips providers in cooldown.

1. With positive Go quota, prefer `deepseek-v4.1-flash` for low-tier work and `gpt-6-luna` for higher tiers. Try the other model if the preferred one is unavailable.
2. With positive Codex quota, require an active OpenAI OAuth connection and zero reported model costs. Try `gpt-6-luna`, then `gpt-5.6-luna`. At selection and request time, accept the [OpenCode 2.4.4 subscription marker](https://github.com/anomalyco/opencode/blob/v2.4.4/packages/core/src/plugin/provider/openai.ts#L292-L302) (an empty cost array) only for enabled chat models with matching model and API IDs, the built-in OpenAI Responses package and the exact ChatGPT Codex endpoint. Missing costs and nonzero rates remain ineligible. Free fallback still requires explicit zero rates.
3. Only with explicit consent, consider `opencode/big-pickle` if its reported costs are zero. Otherwise return a stop decision.

At 10% quota or less, the subscription's requested Luna tier drops by one level where possible. Go also prefers Flash for medium work at that threshold. The direct DeepSeek provider is never a candidate.

After a tool call the plugin can switch models for the next request. A recognized quota failure puts the provider in cooldown for 60 seconds. The retry hook permits a different provider only before attempt three. The request-time guard checks eligibility again. It can substitute a model from the same provider. A provider change at that boundary stops the current request, even if a new primary model has been selected for the session.

### Routing records

The renderer displays the latest 200 entries from the dashboard snapshot in reverse log order. A local, case-insensitive search matches the recorded session suffix or model reference. Selecting a session suffix fills and selects the search text. Filtering leaves the snapshot and the task timeline unchanged.

The nine columns separate time, session, quota snapshot, trigger, agent, decision, fallback reason, model and tier. Neutral trigger badges use `kind`, with `prompt` labeled **New task**. Plugin startup and refresh errors without a kind show **System**. The renderer displays the logged `agent` and `reason` and translates known parts of `note` on separate lines. Unknown reasons retain their text. The renderer never infers why a provider was skipped from the quota readings.

The renderer moves standard reasoning suffixes from the model reference to the shared tier indicator. When the selected variant differs from the requested `tier`, the tooltip and accessible name include both. Without a standard suffix the indicator uses the logged difficulty. Search still matches the original reference. Neither field confirms that an assistant call took place.

## Installation and recovery

Setup reads `out/opencode/template.json` and copies `index.js` and `policy.js` into `userData/quota-router/` with an ES module package manifest. The installed entry point resolves its policy locally and reads meters from its parent directory. The refresh command uses the packaged executable alone or Electron with the checkout path during development.

Setup parses the global JSONC file, checks for conflicts, and edits individual keys. It preserves existing agent definitions where present and replaces a known legacy instruction in `go-auto` to respect router stops. It sets `default_agent` to `go-auto` and appends the plugin path. It does not copy the entire template over the user's configuration.

| File under `userData` | Purpose |
| --- | --- |
| `models-dev.json` | Last successful public catalog snapshot and download timestamp. |
| `<monitor-id>.key` | API keys encrypted by Electron `safeStorage`. Existing Go and DeepSeek paths remain unchanged. |
| `<monitor-id>.meter` | Latest normalized reading or error, including visible model IDs for connection checks. |
| `quota-router/`, `runtime.json`, `routing.json` | Installed plugin, helper launch command, and fallback consent. |
| `original.json`, `installed.txt` | Original file contents and existence flag, plus the exact installed configuration. |
| `decisions.jsonl` | Routing decisions and metadata without prompt bodies. The log rotates to `.old` above 512,000 bytes. |

Setup checks the original file again before replacing it. Restore compares the current configuration with the installed copy. On a match it restores the previous contents or removes the file created by setup, then removes the installation marker. Other local files remain. Configuration copies and logs can contain sensitive information and should stay private.

Keep future project text in English. Preserve user content, provider identifiers, and multilingual prompt recognition across changes.

## Application icons

The SVG master supplies the desktop interface. At compile time, resvg renders the rounded Windows icon at ten sizes and the inset macOS PNG for electron-builder to convert to ICNS. NSIS uses the same ICO for installation and removal. The DMG uses the application icon.

Mobile PNGs use a full background so the device can apply its own shape. The maskable version reduces the mark to fit the safe circle. The service worker verifies all three PNGs with the rest of the release.

## License and source delivery

Both About dialogs render plain text embedded by esbuild. The PWA caches the notices with the integrity-checked application script. Desktop provides a selectable address while navigation and new windows stay blocked. No renderer filesystem access or new IPC channel is needed.

The build uses the full Git revision of a clean source checkout or a commit expanded by Git archive. MOBILE_COMMIT and ARGUS_RELEASE pin expected mobile and desktop revisions respectively. A mismatch or dirty release fails the build. An unpinned build without a verified revision displays a local source message. The desktop archive includes the legal documents, and Electron and Chromium notices are copied into the resources directory.
