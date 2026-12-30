<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Sync and mobile deployment

[ArgusLens](../README.md) · [Desktop service](#use-a-different-supabase-project-optional) · [Mobile preview](#mobile-preview) · [Mobile Pages releases](#mobile-pages-releases) · [Development](../CONTRIBUTING.md)

These instructions are for operators and contributors. To use the hosted app, follow the [mobile guide](mobile.md). Run commands from the repository root with Node.js 24 and npm.

## Use a different Supabase project (optional)

1. Use a dedicated Supabase project. Apply [the desktop migration](../supabase/migrations/20261225020000_desktop.sql), [the reader migration](../supabase/migrations/20261225031244_mobile_reader.sql), [the Mac migration](../supabase/migrations/20261225035216_mac_device_keys.sql) and [the usage details migration](../supabase/migrations/20261225051000_task_calls.sql) in that order, skipping migrations already applied. Review the [enrollment migration and verifier rollout](../supabase/desktop-enrollment.md) before upgrading either platform. The enrollment migration disables the previous Windows upload path. Enable the Data API for the public schema. Verify row security and the authenticated grants before distributing configuration.
2. Enable email and password registration with email confirmation. Use the Confirm signup template with a link to `{{ .ConfirmationURL }}` and a trusted HTTPS Site URL. Allow simultaneous sessions. Enable GitHub and Google in Supabase Auth. Register the project's Auth callback (`https://PROJECT-REF.supabase.co/auth/v1/callback`) with each provider and keep provider secrets in Supabase. Add exactly `http://127.0.0.1:48929/auth/callback` to the Supabase redirect allowlist. Leave that port free on the desktop. No paid service is required by the client. Check sender restrictions and quota limits before inviting users.
3. Set both process environment variables from [the configuration template](../supabase/desktop.env.example) on each desktop before launch. Use the project's HTTPS URL without a trailing slash and its publishable key. Never distribute service-role keys or secret keys. The app does not load dotenv files. Fully restart the app after changing the environment. Setting either variable overrides both bundled values. An incomplete pair disables sign-in. Unset both to restore the built-in service.
4. Verify with two test users. Sign in on two installations with one email and confirm both devices appear. Switch one to the second email and confirm the first user's devices disappear and its key cannot publish for the second account.

Run `bash scripts/test-desktop-local.sh` from the repository root with Docker Desktop, Node 24 and OpenSSL for an isolated service test. It uses ports 48925–48927 and 48929, disposable Postgres, GoTrue, Mailpit and PostgREST, synthetic accounts and a local substitute for the Supabase gateway and external identity provider. Run `npm run compile` and `node_modules/.bin/electron tests/desktop-ui.mjs` for the mock dialog checks.

The script pulls public images from Docker Hub without requiring an AWS account. Mailpit, GoTrue and PostgREST use pinned versions and manifest digests. Postgres follows the latest 17.x patches. A transient pull failure gets at most two retries after 5 and 10 seconds. On failure, check the image name and error category in the log. Resolve access, quota or digest issues before trying again. `npm test` exercises the pull and cleanup paths offline using Bash (Git Bash on Windows).

See the [mobile read contract](../supabase/mobile-read.md) for rollout, enrollment, verification and limitations. The [platform diagnostics](../supabase/mobile-read.md#diagnostics) check local prerequisites only.

## Mobile preview

Run `npm run mobile:preview` and open [ArgusLens Mobile](http://127.0.0.1:4173/). Set `PORT` to change the port. The build uses the desktop project and publishable key, including paired environment overrides. Run `npm run mobile:build` to generate the static site in `out/mobile/`. Deploy only after completing the [reader migration and desktop upgrade](../supabase/mobile-read.md).

## Mobile sign-in

Allow the exact mobile home URL and the same URL ending in `?confirm=1` for verification. Enable confirmation using the standard confirmation template. For an isolated test project, set `MOBILE_AUTH_ENABLED=1`, `MOBILE_AUTH_URL`, `MOBILE_AUTH_KEY` and optionally `MOBILE_AUTH_PROVIDERS=google,github`. Both the login and the reader use the selected project. Use only publishable keys.

## Mobile provider checks

For isolated checks with approved test accounts, see the [Copilot test](../supabase/provider-read.md#local-copilot-authorization) and [OpenCode Go test](../supabase/provider-read.md#local-opencode-go-check). GitHub may return no personal usage data even after successful authorization. Only a measured zero appears as zero.

See [provider configuration and release](../supabase/provider-read.md#configuration-and-release) for the proxy and [official news deployment](../supabase/cloud-intelligence.md) for the public feed.

## Public model catalog

Before publishing the mobile model catalog, deploy the standalone `model-catalog` Edge Function to the configured Supabase project with JWT verification disabled **only for this public function**. Verify the anonymous GET and renew the mobile backend approval. No database or desktop update is needed.

## Mobile Pages releases

[Mobile Pages](../.github/workflows/mobile-pages.yml) tests and builds relevant pull requests to `main` without production secrets. Mobile source, shared modules, imported desktop helpers, package and build configuration and the workflow itself trigger publication on pushes to `main`. Documentation and desktop-only UI changes do not. The workflow publishes only `out/mobile` to the existing [production site](https://arguslens-mobile.pages.dev/).

Changes limited to the desktop integration script and its tests run Mobile Pages checks on pull requests only. The run summary reports one of three tiers. Every tier runs tests, two synthetic Chrome releases, provider UI checks and a mobile build.

- **Presentation** covers styles, PNGs, translations and display formatting. A matching security revision permits automatic publication.
- **Verified** covers other changes with matching approval, including polling, read-only snapshot interpretation and provider reading display in `src/mobile/ProviderReading.tsx`. These runs also test signed uploads and reader isolation in disposable Docker services.
- **Manual** applies whenever the full security revision differs or approval is absent. PR checks still run. Production blocks before upload until an operator approves the reviewed revision. This includes the initial migration to the new policy. CI never writes its own approval.

Keep authentication, authorization, exported fields, consent and network access in protected modules. Review new sensitive code paths and extend the protected list before merging. A file classifier cannot prove arbitrary code safe.

1. Confirm the existing Cloudflare Pages project `arguslens-mobile` uses production branch `main` and has no competing publisher. Set repository Actions secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Use a dedicated API token with Cloudflare Pages Edit limited to the target account. Never copy an interactive Wrangler login, OAuth credentials or database secrets.
2. Follow the [backend rollout checks](../supabase/mobile-read.md#rollout-and-access). Verify grants, reader denials, project settings, authentication redirects and compatible desktop uploads. From the reviewed clean main checkout run `node scripts/mobile-backend.mjs` and set repository Actions variable `MOBILE_BACKEND_REVISION` to its output only after verification. Recheck whenever that value changes. Remove the variable to suspend releases if permissions drift. CI cannot inspect live grants or apply migrations.
3. Retry the latest Mobile Pages run after correcting configuration. Production runs serialize and rebuild current main. A failed post-upload comparison does not undo publication. Inspect the deployment and restore a known compatible version in Pages if necessary.

For a local two-build test with Chrome installed, set `MOBILE_BROWSER` to the absolute path of Playwright Core’s `index.mjs` and run `node tests/mobile-release.mjs`. Set `SHOTS` to a screenshot directory if desired. The test replaces `out/mobile` with mock builds. Run `npm run mobile:build` before using the output again.

## Local provider connection prototype

Run `node scripts/preview-account-prototype.mjs --preview` and open [the local simulation](http://127.0.0.1:4174/). Each provider has one card with a [local icon](../src/mobile/account-prototype/ASSETS.md). Select a card to choose a product, region, plan or connection method. A single choice opens the permission review directly. Search by provider, product, plan or ID to move matching options to the top of the list. Nothing is selected at startup. Tap **View only** or swipe to see providers without supported connections.

Simulate success or failure after reviewing permissions. Retry returns to the review. Reopen a connected option to disconnect its sample. OpenRouter shares one sample between its two methods. Disconnect it before switching methods. Switch between English and Chinese at any step. Reload to start over. No credentials, real approvals or provider requests are involved.

Omit `--preview` to build only `out/mobile-account-prototype/`. This experiment is separate from the mobile site. See the [read-only access assessment](../src/mobile/account-prototype/RESEARCH.md) for the provider limitations. Run `node --test tests/mobile-account-prototype.test.mjs` for the flow and isolation checks. With Chrome installed, set `MOBILE_BROWSER` to the absolute path of Playwright Core’s `index.mjs` and run `node tests/mobile-account-prototype-ui.mjs`. Set `SHOTS` to save screenshots.
