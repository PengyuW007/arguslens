# Mobile provider reads

The signed-in mobile **Account & devices → Manage AI accounts** screen sends JSON POST requests to `/functions/v1/provider-read`. This stateless Edge Function does not use a service-role key, access database tables or change desktop grants. Its only provider writes are GitHub's device authorization and token exchange. It never submits inference requests or buys credits.

## Browser and proxy boundaries

The mobile CSP allows connections to the site itself and the configured Supabase origin. The three adapters below require the proxy for authorization or permission checks. The browser never switches a local credential to a proxy after a failed request. There is no local credential store, browser-only provider adapter or scheduled cloud reader. A valid Supabase session is required for discovery, provider calls and desktop reads. The latter two can succeed or fail independently.

On December 26, 2026, credential-free OPTIONS checks used the production mobile origin and the authorization header for GET routes. These are point-in-time observations. They do not establish entitlement or prove what authenticated responses will contain.

| Provider | Observed browser constraint | Decision |
| --- | --- | --- |
| OpenCode Go | The usage route allowed any origin. The required Console `/v2/me` permission check allowed only `https://opencode.ai`. | Verify the exact grant and read usage together in the proxy on every check. |
| xAI | Both management key validation and the prepaid balance route with a synthetic team ID returned 204 without an allowed origin. | Keep team and ACL validation together with the balance request in the proxy. |
| GitHub Copilot | [REST supports CORS](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests). The device code and token exchange routes on github.com returned 404 for OPTIONS with no allowed origin. This alone cannot establish the behavior of a simple POST. | Keep the verified Plan-only app, device exchange and user token in the function. Do not accept personal tokens or expose the GitHub token to the browser. |

For other credentials, see the [DeepSeek and OpenRouter assessment](../src/mobile/account-prototype/RESEARCH.md). Allowing a browser request cannot establish read-only access. Keep the CSP unchanged until a complete least-privilege flow can be verified.

## Configuration and release

1. Use a separate staging project and a trusted HTTPS origin. Set `PROVIDER_MOBILE_ORIGIN` to that exact origin without a trailing slash. Production uses `https://arguslens-mobile.pages.dev`. The function uses the project's built-in `SUPABASE_URL` and `SUPABASE_ANON_KEY`. It validates bearer tokens with the project's Auth server before processing any provider input. Anonymous sessions are denied. Keep [gateway JWT verification](https://supabase.com/docs/guides/functions/auth-headers) enabled. The additional Auth check rejects requests made with only a publishable key.
2. Provision `PROVIDER_TICKET_KEY` in the Edge secret manager as 32 independent random bytes encoded in base64. Never reuse a signing key, project key or another environment's key. Do not put secrets in the mobile bundle, logs or repository. Disable request and response body capture in observability tools. Apply gateway rate limits for authenticated users and GitHub device starts.
3. To enable Copilot, register a dedicated public GitHub App with device flow enabled, expiring user tokens, only **Account permissions → Plan → Read-only**, no webhook and no additional permissions. Set `COPILOT_APP_SLUG` and `COPILOT_CLIENT_ID`. Leave both unset to omit this option. Do not reuse the Supabase sign-in app. The function checks the [public registration](https://docs.github.com/en/rest/apps/apps#get-an-app) before starting authorization and reading usage. It accepts only Plan read and optional metadata read. It discards refresh tokens.
4. Deploy `provider-read` with the matching function configuration. Leave `PROVIDER_READ_ENABLED` unset in production. On staging, set it to the exact comma-separated IDs under test (`go`, `xai` or `copilot`). Unknown IDs and wildcards never enable a provider. When none are enabled the handler returns 503 to authenticated callers without reading the submitted body. Verify OPTIONS, authentication rejection, wrong-session ticket rejection and redaction with disposable test identities. No schema migration or desktop update is required.
5. Verify the provider contracts below against approved test accounts before release. The offline tests use synthetic responses. Stop rollout if any scope, sign, reset or field differs. Never add model, write or wildcard scopes to work around a denial. Follow the [mobile rollout checks](mobile-read.md#rollout-and-access) and renew backend approval only after review. Enable only individually verified providers in production, then publish the matching client.
6. For rollback, remove affected IDs from the allowlist or unset it to block all provider calls, including refreshes and device polls. Rotate the ticket key to prevent reuse if the provider is re-enabled before tickets expire. Restore the previous compatible site. Rotation invalidates all existing tickets. Revoke any exposed credentials at the provider.

## Production trial on December 28, 2026 (UTC)

The operator approved a production trial of `go`, `xai` and `copilot` for signed-in users before dedicated account testing was complete. The only production change was setting `PROVIDER_READ_ENABLED` on the existing deployment. The mobile client at `ce7b8f1e204d` already supports all three. Refresh **Manage AI accounts** to repeat discovery.

The hosted gateway and public GitHub App checks passed. Synthetic tests covered individual enablement, session isolation and withdrawal. The trial still needs the provider comparisons below. Treat an empty report as unknown and remove any provider that fails its contract. This approval covers only this trial. Keep new deployments disabled by default.

## Contracts to verify

- [OpenCode credential inspection](https://opencode.ai/docs/console/api/management) must return a restricted personal or service key with exactly `usage:read`. This grant can expose workspace usage. Check that [Go usage](https://opencode.ai/docs/console/go/) accepts that permission on the intended plan. The Go documentation does not guarantee that combination. Compare the three remaining percentages and reset times against Console. A rejected key produces no reading.
- [xAI key validation](https://docs.grok.com/developers/rest-api-reference/management/auth) must report a matching team scope and only `team-token:endpoint:ListPrepaidBalanceChanges`. Confirm this exact ACL in the team console. The [billing endpoint](https://docs.grok.com/developers/rest-api-reference/management/billing) includes history. The response is reduced to the negated signed total in USD cents, following the [ledger convention](https://github.com/xai-org/xai-proto/blob/main/proto/xai/management_api/v1/billing.proto). Compare with a known nonzero prepaid balance and check zero. Do not infer a postpaid spending limit.
- [GitHub device authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) must enforce the dedicated client ID and return a GitHub App user token. Compare [personal AI credit usage](https://docs.github.com/en/rest/billing/usage) for the current UTC month with the signed-in user's report. Empty reports stay unknown. Organization spending and remaining allowance are excluded.
- OpenRouter is excluded. The [current key response](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key) distinguishes management keys but does not establish a complete [Billing read-only grant](https://openrouter.ai/docs/guides/overview/auth/fine-grained-management-keys). A successful balance lookup cannot prove the absence of write permissions.

## Deployment checks

With operator approval, run `node tests/mobile-direct-smoke.mjs --production` from the repository root. It checks preflight, origin restrictions and rejection of unauthenticated requests using the built-in project URL and publishable key. It also checks the [public GitHub App](https://github.com/apps/arguslens-quota-reader) against the expected owner, app ID, public OAuth client ID, Plan read permission and empty event list. It never starts authorization. It cannot verify a signed-in user's access or prove that provider scopes work. Compare the deployed sources with the reviewed checkout and confirm the enable list separately.

If **AI accounts** fails to load the provider list, use **Check again**. An empty list or a confirmed disabled state has no section retry button. Use the header refresh after configuration changes to repeat discovery without reloading the tab. With a disposable signed-in staging account, verify that the `available` action returns only approved IDs for the current owner. Check the exact origin, ticket key format, explicit allowlist and optional GitHub settings above. An authenticated 503 can indicate an empty allowlist, missing configuration or an outage. Never infer a particular cause from that status alone. The client update is compatible with the existing function contract and requires renewed mobile backend approval.

### Diagnosing a 503 response

The earlier function returns an empty error object. To enable the additional guidance, review and deploy the updated `provider-read` and renew mobile backend approval before publishing the matching client. Older clients still receive HTTP 503. No database change or key rotation is necessary for this update.

Only after verifying the user and session can the function return one of these reasons. Both checks run before parsing the request body.

- `providers_disabled` means the allowlist contains no recognized provider. Confirm that the intended provider passed staging checks before enabling it.
- `setup_incomplete` means the ticket key cannot provide 32 bytes or the only requested provider is Copilot and its app settings are missing or malformed. Check the secret manager and public app registration. The response contains no setting values.

For other 503 responses, check service health, Auth and the deployed revision. A status code alone cannot establish whether provider access was revoked.

## Local verification

Run `node --test tests/mobile-direct.test.mjs`. With Chrome installed and `MOBILE_BROWSER` set to the absolute path of Playwright Core's index.mjs, run `node tests/mobile-direct-ui.mjs`. Set `SHOTS` to save screenshots. These tests use the mobile bundle and handler with intercepted traffic. Do not enter real credentials in a local preview.

## Acceptance record for each provider

Use a dedicated staging identity and a separate provider test account. Do not use a personal session. Record only the candidate revision, provider ID, UTC test time, pass or fail for each check and reviewer decision. Do not attach identifiers, codes, tokens, billing details or unredacted screenshots.

- Compare the grant with the exact permission listed above. Confirm the displayed measurement and period against the provider dashboard. Check an empty report or zero balance separately.
- Refresh, disconnect and reload. Confirm that a second Auth session cannot redeem the first session's ticket. Revoke the test credential at the provider and verify the next refresh fails without displaying an active connection.
- Remove the provider from the staging allowlist and verify outstanding reads and polls fail. Confirm no provider request bodies appear in logs. Keep the production provider disabled until all checks pass and the operator approves the reviewed revision.

## Local Copilot authorization

Run `node scripts/test-copilot-device.mjs --live` only for an approved authorization test. Open the printed loopback URL on this computer. Enter the displayed code on GitHub with a dedicated test account. Confirm the app name and Plan read permission. Never send the code to another person. Return to the local tab to verify the result and revoke the test grant in GitHub settings. Restart for a new code if it expires. The server exits five minutes after a terminal result. Stop it earlier with Ctrl+C.

The default check tests GitHub device authorization only. It does not sign in to Supabase, read usage, enable a provider or verify eligibility for personal billing reports.

For a separately authorized usage test, run `node scripts/test-copilot-device.mjs --live --usage`. Only approve with a dedicated test account. This mode uses the production adapter to resolve the GitHub login and request the current UTC month's personal AI credit usage once. Compare the displayed total with GitHub Billing for that month. Empty or unavailable reports do not establish zero usage. Close the result tab after checking it. The terminal never prints the login, tokens, report or total.

## Local OpenCode Go check

With a dedicated test workspace, run `node scripts/test-go-usage.mjs --live` and open the printed URL on this computer. The listener accepts one submission and expires after 30 minutes. Use a short-lived [Custom key](https://opencode.ai/docs/console/api/) with only Usage → Read. The broader Read only preset is unsuitable. The script checks the grant before fetching the three windows. Compare the remaining percentages and local reset times with Console, then revoke the key and close the page. Do not share the URL or key. A denial at the usage endpoint means that grant could not verify Go access. Never expand permissions for the test.
