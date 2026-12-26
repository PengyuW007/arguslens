-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

-- Operator opt-in only. Enable Cron, pg_net and Vault and provision the two secrets first.
-- The job contains secret names only. Never queue a database or service-role key.
select cron.schedule('argus-cloud-intelligence', '7,37 * * * *', $job$
  select net.http_post(
    url := origin || '/functions/v1/cloud-intelligence',
    headers := jsonb_build_object('Content-Type','application/json','x-intelligence-token',token),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  from (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'argus_intelligence_origin') as origin,
      (select decrypted_secret from vault.decrypted_secrets where name = 'argus_intelligence_token') as token
  ) secrets
  where origin ~ '^https://[a-z0-9]+[.]supabase[.]co$' and token ~ '^[a-f0-9]{64}$'
$job$);
