# Official Intelligence deployment

This optional service reads three publisher feeds and unofficial mirrors of thsottiaux, OpenAIDevs and sama. It does not require an enrolled desktop, a user session, or access to the monitoring tables. The mobile shell still requires sign-in. Public deadlines are estimates. Collection never changes account readings, routing or the model catalog.

## Read contract

Call `GET /rest/v1/rpc/read_public_intelligence` on the configured Supabase project with the project publishable key in `apikey`. Send no bearer token, cookies, parameters or request body. Disable redirects and HTTP caching. Clients never call the collector or the write RPC.

The response contains `now` in Unix milliseconds, `sources` keyed by `OpenAI`, `Cursor` and `Gemini`, and up to 40 `items`, newest first. Each source reports `checked` (last success in milliseconds, zero before first success) and `failed` (latest attempt failed or no success). Each item has only `source`, `topic` (`model`, `product` or `plan`), `title`, `description`, `at` (publication in milliseconds) and `url`. The title and excerpt are limited to 220 and 600 UTF-16 units. A publisher may have no matching stories. A failed check or a success at least an hour old requires an outdated label. Discard that publisher's items 24 hours after its last success.

The optional resets field carries checked, failed (including partial failures) and up to 80 posts with url, reference, at, text and reply. Only canonical Tibo and pinned Bluesky links qualify. Treat these as public claims. They carry no entitlement or recovery information.

The optional `social` object is keyed by `thsottiaux`, `OpenAIDevs` and `sama`. Each author has independent `checked`, `failed` and `items` fields. An item has only `url`, `topic`, `at` and a `title` of up to 820 UTF-16 units. The collector keeps up to 20 posts per author. The read uses the publisher expiry rules. Older clients ignore the new field. A deferred check omits that author from the write, a failed check sends null and a successful check sends an array. The social cache never enters translation or account monitoring.

The worker reads retry times before contacting the two RSS hosts or Bluesky. Each failed teapawt.net timeline or reply feed can use the corresponding ruf.st feed. Tibo also has one shared Bluesky request. Successful ruf.st checks defer the corresponding feed for 40 minutes. HTTP 429 defers the host for at least 15 minutes or the longer Retry-After period. A fresh alternative can supply an author's posts. Missing Tibo timeline or reply coverage marks reset checks partial. A failed schedule read skips social polling for that round.

## Operator rollout

Apply the original and translation migrations in order, then [public resets](migrations/20261226113500_public_resets.sql) and [public social feeds](migrations/20261227015054_public_social_feeds.sql) before replacing the worker. Keep the existing schedule. Verify all three social checks and the public reset clock with zero devices, review the new backend digest and publish the updated mobile reader.

1. In the configured Supabase project, review and apply [the isolated migration](migrations/20261226012946_cloud_intelligence.sql). Expose only the existing API schemas, never `argus_news`. Verify that public RPCs are available in the Data API. The migration creates no scheduled calls. No desktop re-enrollment is needed.
2. Enable [Cron, pg_net and Vault](https://supabase.com/docs/guides/functions/schedule-functions). Generate a dedicated random 32-byte secret as 64 lowercase hex characters. Use the dashboard secret editors to store it in both the Edge Function secret `INTELLIGENCE_TOKEN` and Vault secret `argus_intelligence_token`. Set Vault secret `argus_intelligence_origin` to the same project's exact HTTPS origin, such as `https://projectref.supabase.co`, with no trailing slash. Do not use a project API key as the trigger secret. Restrict database login access because pg_net queues request headers temporarily. Rotate both copies together.
3. Check that the runtime supplies [SUPABASE_URL and SUPABASE_SECRET_KEYS](https://supabase.com/docs/guides/functions/secrets) with a default server secret. Only the collector uses that key for the service-only schedule read (`GET /rest/v1/rpc/read_social_schedule`), collection write (`POST /rest/v1/rpc/store_public_intelligence`) and optional translation RPCs. Keep it out of Vault jobs, browsers, mobile builds and logs. Keep the project URL under operator control.
4. From the reviewed repository root, use Deno 2 and the Supabase CLI. The local bundle includes the shared parser outside the function directory. Use an isolated CLI working directory so deployment uploads only this worker. Replace `PROJECT_REF` with the intended project reference. Only the collector disables the gateway JWT check. Its handler checks the dedicated header before any external request.

   ```sh
   mkdir -p out/intelligence-deploy/supabase/functions/cloud-intelligence
   deno bundle --check --no-lock --config supabase/functions/cloud-intelligence/deno.jsonc \
     supabase/functions/cloud-intelligence/index.ts \
     -o out/intelligence-deploy/supabase/functions/cloud-intelligence/index.ts
   supabase functions deploy cloud-intelligence --project-ref PROJECT_REF \
     --workdir out/intelligence-deploy --no-verify-jwt
   ```

5. Verify that a GET and an unauthorized POST to the collector return 405 and 401. Verify that anonymous and authenticated clients can call the read RPC, cannot execute the write RPC and cannot access the private schema through REST. Inspect database grants and run security advisors. Run [the schedule SQL](cloud-intelligence-schedule.sql) once as the operator. It registers one named job at minutes 7 and 37 every hour UTC. Missing or malformed Vault entries suppress the request. Inspect Cron history, HTTP responses and source timestamps after the next runs. A successful enqueue alone does not confirm ingestion. An authorized response lists failed publishers, with HTTP 502 if all failed and 503 on storage failure.
6. Repeat the [mobile backend approval](../docs/deployment.md#mobile-pages-releases) before publication. Review the worker's dependencies in `src/main/intelligence.ts`, `src/shared/news.ts` and `src/shared/connections.ts` whenever rebuilding. Confirm a signed-in account with zero devices can read the feed. To pause, run `select cron.unschedule('argus-cloud-intelligence');`, disable the function and rotate the trigger secret. Cached news expires automatically. Revoking the read RPC from both client roles immediately restores desktop-only news on the next request.

## Free plan budget

[Supabase Free](https://supabase.com/pricing) includes 500 MB of database space per project and 5 GB of uncached egress. Free projects may pause after a week of inactivity. A 31-day month schedules 1,488 invocations against the shared [500,000 monthly Edge Function allowance](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations). This excludes retries and other functions. The [runtime limits](https://supabase.com/docs/guides/functions/limits) include 256 MB memory, 2 seconds of CPU and 150 seconds of worker lifetime on Free. Collection uses three parallel 12-second downloads capped at 3 MiB each and an 8-second write timeout. The database keeps three status rows and at most 120 articles. Check Cron history retention separately.

Social collection adds a two-second schedule read, four primary feeds, up to four alternate RSS requests and one Bluesky request. Each social download has a six-second timeout and a 1 MiB limit. The database also keeps up to 60 social posts, 80 reset posts, four check rows and seven retry deadlines. Measure CPU use, response sizes and total run time after enabling backups, including optional translation. The scheduled request times out after 30 seconds.

Client reads use the Data API and consume egress. Measure the full response including social posts and reset history before estimating traffic. The app reads on mount, on reconnect and every 30 minutes while visible, with five-minute backoff on failure. A publishable key is public. Monitor usage and set gateway controls for abuse as needed. Check the project's remaining allowance before rollout. No paid upgrade is required by the implementation.

## Local verification

Use synthetic data only. Run `node --test tests/cloud-intelligence.test.mjs` and run [the SQL checks](../tests/cloud-intelligence.sql) in a disposable, newly migrated PostgreSQL database with the Supabase roles. The checks roll back their fixtures. For isolated Chrome screenshots, set `MOBILE_BROWSER` to Playwright Core's absolute `index.mjs` path and run `node tests/cloud-intelligence-ui.mjs`. All browser requests are intercepted. Screenshots go under `out/cloud-intelligence/`.

## Optional Chinese translations

Review [MyMemory terms](https://mymemory.translated.net/terms-and-conditions) before enabling. Only public titles and summaries are sent to the anonymous GET endpoint. The provider and its translation partners may process those texts. Never supply an email, billing account or paid key. The [anonymous allowance](https://mymemory.translated.net/doc/usagelimits.php) is 5,000 characters per day. This worker reserves at most 4,500 UTF-8 bytes over any 24 hours and splits requests into segments of at most 500 bytes. Other traffic sharing the outbound IP can reduce availability.

Apply [the translation migration](migrations/20261226021604_intelligence_translation.sql) after the original migration. Rebuild and deploy the collector as above. Set the Edge Function secret `TRANSLATE_PUBLIC_NEWS` to `true` to enable the optional step. Leave the existing schedule unchanged. Set the flag to `false` to stop further translation requests. Cached translations remain available. Renew backend approval before mobile publication.

For deployments without access to project secret management, the operator can opt in for this bundle only. In the generated entrypoint only, replace `Deno.env.get("TRANSLATE_PUBLIC_NEWS")` with `(Deno.env.get("TRANSLATE_PUBLIC_NEWS") ?? "true")` before uploading. The hosted runtime does not support setting the variable at startup. An explicit project setting takes precedence. Redeploy the plain bundle to remove this default.

The collector uses a local glossary and identifier patterns in `functions/cloud-intelligence/terms.ts`. Add new names there and rebuild the worker. It skips translation requests for fields made entirely of protected terms. Do not clear the entire cache for glossary changes. Correct existing translations only after verifying the URL, original text and previous translation still match.

One article per successful run is eligible, newest first. Backfill may take several days. Timeouts, quota exhaustion and invalid responses leave originals visible. An attempted article can retry after six hours. Check machine translations against the publisher before relying on them. Test [translation permissions and invalidation](../tests/intelligence-translation.sql) on a disposable database only.
