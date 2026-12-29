# Mobile monitoring integration

## Rollout and access

1. Keep the public preview separate during cutover. Apply `20261225020000_desktop.sql`, `20261225031244_mobile_reader.sql` `20261225035216_mac_device_keys.sql` and `20261225051000_task_calls.sql` in order, skipping applied versions. Keep `argus_private` outside exposed schemas. The reader migration revokes direct table access and hides legacy snapshots until replaced. Older desktop versions lose sync and must upgrade. The third migration reserves the previous publication RPC for Windows. The fourth adds a separate size allowance for call details.
2. Before upgrading either desktop, deploy the updated `supabase/functions/mac-sync` with the matching project URL. Use the [Edge Function environment](https://supabase.com/docs/guides/functions/secrets) for `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Keep service credentials off every client. Confirm gateway compatibility with the project JWT signing keys.
3. Register the Mac public key as described below. Restart the upgraded app, sign in with the intended account and choose **Enable sync**. Review the expanded sharing scope. Verify signed writes and reader denials with synthetic accounts on staging before production.
4. Connect the mobile account entry to the reader. Check concurrent sessions, sign-out, offline expiry and root navigation with the matching project and publishable key before changing the public site. To roll back, suspend publication and keep direct table access revoked.

### Mobile Pages approval

Review all protected changes since the last approved revision, including changes that predate the current pull request. Check desktop IPC and external link restrictions, the provider authorization and display boundary, and the release workflow and classifier. Verify the live project settings, authentication redirects, grants, reader denials and signed desktop uploads before approving a release. Offline simulations exercise failure handling only.

Run `node scripts/mobile-backend.mjs` in the reviewed clean main checkout. Only an operator who has completed these checks should set `MOBILE_BACKEND_REVISION` to the full result. Moving display code out of a protected module changes the revision once. Later edits confined to the reading display can reuse a matching approval while still running Docker checks. Missing or stale approval continues to block publication.

## Mac device setup

1. On the trusted Mac, run `npm run mac:bind` from the checkout with Node 24 and the Xcode command line tools. The same paired environment overrides as the desktop select the project. The command requires an unlocked Mac with a [Secure Enclave](https://developer.apple.com/documentation/security/protecting-keys-with-the-secure-enclave). It makes no service request and needs no Apple developer subscription.
2. Keep `~/Library/Application Support/ArgusLens/Device Keys/<project-host>/device.json` private. It contains the local wrapped key handle. The command verifies the key in a separate process and prints the SHA-256 fingerprint and path to `pin.sql`. Running it again verifies the same key. Never commit either file.
3. Check the target project and public key fingerprint directly on the trusted Mac. Apply only its verified `pin.sql` in the project's privileged SQL editor once. The script cannot overwrite an existing pin or clear revocation. Never register a key submitted through a browser or a user session. This independent setup is the source of device trust.
4. The first successful signed upload permanently assigns this pin to the authenticated account. Subsequent logins need no new grant. A changed account cannot use the pin. The two-minute challenge is single-use and bound to the project, live session, installation and key. Only the server verifier may complete an upload through `mac_exchange`. Bearer credentials alone never authorize Mac writes.
5. For loss or compromise, set `revoked = true` on the matching `argus_private.mac_keys` row and retain it. Replace the local files only after revocation and verify a fresh public pin independently. Sign-out ends a session and keeps the device key. Previously uploaded snapshots remain until separately removed. Local malware with access to the unlocked Mac account could request signatures. Device binding does not authenticate an application build.

## Mobile session interface

The account entry supplies `useMobileAuth()`. Pass its `session` and `refresh` to `useReader({session, refresh})` in `src/mobile/reader.ts`. A signed-in session supplies `owner`, `access` and `expires` in Unix milliseconds. Use null when signed out. Only the account layer holds the refresh token. The reader calls `refresh(): Promise<void>` when renewal is needed and waits for new session props. Pass the result to `<Monitor page={id} reader={reader}/>` for `quota`, `usage` or `intelligence`. The account panel can use `reader.data?.devices`. Keep the account entry responsible for sign-in, sign-out and language selection.

## Windows approval

Windows keeps the previous time-limited approval process. Verify the identity, installation and session directly on the Windows desktop through an independent channel. Never approve a self-reported request. Substitute the verified values in the administrative SQL editor and confirm exactly one inserted row.

```sql
insert into argus_private.writers(session_id, device, expires_at)
select id, '<installation-uuid>'::uuid, now() + interval '7 days'
from auth.sessions
where id = '<session-uuid>'::uuid and user_id = '<verified-owner-uuid>'::uuid;
```

Revoke with `delete from argus_private.writers where session_id = '<session-uuid>'::uuid`. A new Windows login needs a new grant.

## Diagnostics

- On the Windows test machine run `powershell.exe -NoProfile -File scripts/attestation/windows.ps1`. Unknown results remain null. The script checks the build floor, VBS, memory integrity and TPM readiness. The current unsigned NSIS preview has no trusted enclave. [TPM key protection](https://learn.microsoft.com/en-us/windows/security/information-protection/tpm/tpm-fundamentals) alone cannot identify this app. The [VBS enclave candidate](https://learn.microsoft.com/en-us/windows/win32/trusted-execution/vbs-enclaves) requires Windows 11 build 26100.2314 or later on client systems, VBS/HVCI and suitable signing. Verify the [remote attestation chain](https://learn.microsoft.com/en-us/azure/attestation/virtualization-based-security-protocol) and expected production enclave identity on real hardware. Enclave identity alone does not identify the surrounding Electron process. The trusted component must prevent arbitrary hosts from using it as a signing service.

## Current snapshot API

The only business read is `GET /rest/v1/rpc/read_monitor`. The database verifies the JWT subject against a live Auth session, then returns that owner, server time and all of that owner's approved snapshots in one read. Times are Unix milliseconds except UTC day numbers and provider resets converted at display time. Each device carries its UUID, platform, receipt time and the desktop projection. The projection includes meters, desktop cost summaries, UTC task buckets, optional call details, feed summaries, matched forecasts and availability flags. Treat approved desktops as trusted producers. No mobile command endpoint exists.

Windows publishes through `POST /rest/v1/rpc/publish_desktop` with `p_device`, `p_platform` and `p_payload`. A private function derives the owner, verifies the session-specific writer grant, checks collection time within two minutes of database time and rejects older revisions. Neither an owner field nor an editable claim can authorize it. A live session is a bearer credential. Keep desktop refresh and access tokens inside the desktop. Treat a stolen approved Windows session as a compromised installation.

### Desktop cost summaries

The optional `usageSlotsV1` object holds a `through` Unix millisecond timestamp and sparse `groups` of provider calls, tokens and estimated USD. Each `at` value starts a UTC quarter-hour. Coverage begins at the first quarter-hour boundary at or after `through` minus 26 hours. Only the final slot can be partial. The viewer selects its own calendar day from this window. Reject malformed, duplicate or out-of-window entries as a unit and fall back to the legacy `day` and `usage` hours. When part of a local day cannot be reconstructed, show the missing interval and exclude ambiguous hours.

The publisher derives the old UTC hours from the same data. It drops the optional cost window before dropping task timing if the 512 KiB base budget is exceeded. Existing V1 readers and database functions need no upgrade to accept these fields. Publishing requires renewed desktop consent.

### Task call details

Upgrade the database and Mac verifier first, then both desktop clients and the mobile site. Each writer must opt in again and upload one fresh snapshot. Existing snapshots remain readable. Neither a new grant for an already approved Windows session nor a new Mac pin is needed solely for this change.

The optional `taskCallsV1` string is standard base64. Each entry contains 16 fingerprint bytes followed by six unsigned base-128 integers, least significant group first, with the high bit set on continuation bytes. The integers are the zero-based index into `tasks`, input, output, reasoning, cache reads and cache writes. Each entry represents one call. The stream is part of the signed Mac payload and the approved Windows snapshot. No raw source identifiers or message text are sent.

The optional `taskSlotsV1` string contains one standard base64-encoded byte per call in the same order as `taskCallsV1`. Encode the full byte array once. Values 0 through 95 identify a UTC quarter-hour within the referenced day. Day zero requires 255 and carries no time of day. Publishers retain 31 UTC dates to support 30 local dates and require renewed consent before sharing slots. Timing counts against the 512 KiB base limit and can be omitted to preserve the existing call stream. No schema or RPC change is needed on a backend supporting V1 details.

Readers reject timing with mismatched lengths, invalid slots or slots starting after collection. Missing or rejected timing leaves the verified call stream usable for deduplication. Count a bucket only if its entire possible interval falls in the selected range. Flag unresolved overlaps and offer UTC or all-time reporting.

The database retains the 512 KiB limit for the rest of each snapshot. Call details can use up to 4 MiB encoded. When necessary, the desktop removes whole days from oldest to newest and sets `taskCallsFrom` to the inclusive lower UTC day number for the remaining details. Omission means full coverage. Day zero holds all activity older than the exact window. Older aggregates remain available individually. Invalid, incomplete or duplicate details cause fallback to the source aggregates. The mobile reader flags any aggregates excluded from a multi-device result.

The current protocol replaces the complete latest snapshot. It has no change cursor, durable episode history or model entitlement directory. Each subscription window appears once. Plan labels describe shared pools where the adapter reports a plan window. No individual model entitlement is inferred. Review aggregate export privacy, payload sizes, polling costs, desktop history scan time and grant operations before a broad rollout.

## Isolated verification

Run `npm test` and `bash scripts/test-desktop-local.sh`. The latter uses ephemeral P-256 keys, a disposable service token, Auth, PostgREST and the real handler with a loopback transport. For hardware coverage, run `npm run compile` followed by `ARGUS_TEST_ENCLAVE=1 bash scripts/test-desktop-local.sh`. It uses a fresh key in a temporary directory and never reads the registered device file. Run `deno check supabase/functions/mac-sync/index.ts` and `deno test tests/mac-binding.test.mjs` to verify runtime compatibility.

Use Chrome, Node 24, Docker, and an isolated installation of Playwright Core. The optional browser test uses port 49371 and builds a test entry in memory with injected synthetic sessions. Only GET requests to the loopback monitoring RPC are accepted. Build the ordinary site again afterward.

```sh
ARGUSLENS_SUPABASE_URL=https://local.supabase.co ARGUSLENS_SUPABASE_KEY=sb_publishable_local npm run mobile:build
MOBILE_BROWSER=/absolute/path/to/playwright-core/index.mjs bash scripts/test-desktop-local.sh
npm run mobile:build
```

## Reserved read contract

[MonitoringReader](../src/shared/monitoring-read.ts) defines version 1 request and response types only. These names are logical operations, not live RPCs. Start with the existing snapshots as a projection source for devices, accounts and quotas. Optional fields stay null when unavailable. Return unsupported for missing history or resources. Never infer empty usage from missing data.

- **Authorization.** Reuse the same Supabase identity. Verify the session and derive the owner on the server. Before offering mobile access, remove direct authenticated writes and require a trusted, revocable desktop enrollment bound to the session and device on every write. An independent read gateway must not confer a desktop grant. A caller-supplied device, user ID, platform, client type or editable metadata cannot authorize writes. Test same-user reader denial against direct REST and every write path, including edits to other devices. Revoke and clear private caches on account changes. Readers can authenticate, read and cache locally. No commands, remote refresh, preference writes or configuration endpoints.
- **Identity.** Preserve the installation UUID. Assign opaque owner-scoped source, account and quota IDs. A source follows its import lineage across migration. Map a credential pseudonym to a stable account only with reliable evidence. A device-scoped unknown must never merge on a display name. Stable quota IDs identify an account, window and entitlement scope independent of reset dates and devices. Quota observations carry a distinct row ID and version. Expose only masked labels and allowlisted aggregates. Never return keys, cookies, tokens, paths, configuration, logs or conversations.
- **Usage.** Project usage_rollups using half-open UTC bucket bounds, an IANA reporting zone, device, stable source, provider, model and original variant. Preserve null groups and separate tiers. Use the task aggregation in src/shared/task.ts, including assistant calls in child sessions. Sum input, output, reasoning, cache reads and cache writes. Recompute the cache hit fraction as reads divided by input plus reads plus writes, null at zero. Return decimal strings and counts per distribution group. Support all time, today and 7 or 30 calendar days including today. A migrated or copied call has one source owner per interval. Deduplicate before grouping or enforce exclusive ownership. Return device_required for cross-device usage without this guarantee. Equal counts and costs cannot prove equivalence. Today's desktop estimates do not meet this requirement. Model and variant exports and longer retention need a separate privacy review.
- **Accounts and quotas.** Project provider_accounts and quota_snapshots with the fields in the contract. Map shared windows to models through getQuotaModelMappings without duplicating amounts. Keep balances in their original currency. Compare validated collection times and monotonic source versions under server clock bounds. Quarantine future timestamps and reject older replayed revisions. Preserve the previous success and original timestamp through failures, reporting a sanitized error and stale status separately. Do not infer recovery when a countdown reaches zero. Keep official and predicted resets independent.
- **Intelligence.** Reuse src/renderer/early-resets.ts and src/renderer/alerts.ts for matching, freshness and thresholds. Separate public release and product data from private matches and alerts. Update one alert per owner, quota and episode from low to exhausted to recovery. A fresh recovery closes the episode. Replace or cancel forecasts explicitly. No raw provider response or private URL parameters in summaries.
- **Incremental reads.** Page in a deterministic order with an ID tie breaker. Bind opaque cursors to the verified owner, schema and filters. Return serverTime and lastSuccessfulSyncAt in UTC. A consistent initial snapshot and change watermark must share one database snapshot. Use a transactionally ordered change journal per owner. Bare timestamps and sequences allocated before commit can miss concurrent commits. Batch changed rows and tombstones, including invalidations for expiry and revocation. Apply by ID and version, then persist the cursor atomically with the local cache. Return cursor_expired for compacted history and rebuild from a consistent snapshot. Prefer changed aggregates, periodic freshness updates and batched upserts over per-call writes or repeated full reads.
