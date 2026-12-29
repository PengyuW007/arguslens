#!/usr/bin/env bash
# Copyright 2026 PengyuW007
# https://github.com/PengyuW007/arguslens
# SPDX-License-Identifier: MPL-2.0

# Disposable Docker Desktop services. Only synthetic identities reach these ports.
set -euo pipefail
postgres=docker.io/library/postgres:17
mailpit=docker.io/axllent/mailpit:v1.22.3@sha256:f7f7c31de4de59540ad6515a0ca057a77525bca2069b6e747d873ca66c10fe08
gotrue=docker.io/supabase/gotrue:v2.186.0@sha256:f2112b9289422f205df4ea15b8b550d425ae42528ea54521faa32cc7b62490de
postgrest=docker.io/postgrest/postgrest:v14.3@sha256:7c5840727ad683b0fdbfb9810930665b34f8b44884a4dc740aa8844748a2b85e

# A registry error may contain credentials or a signed URL. Log only known categories.
pull(){
  local image=$1 attempt delay=5 error status reason retry
  for attempt in 1 2 3; do
    if error=$(docker pull --quiet "$image" 2>&1); then
      return 0
    else
      status=$?
    fi
    retry=false
    if grep -Eiq 'pull rate limit|data limit exceeded|quota exceeded' <<<"$error"; then
      reason="registry quota exhausted"
    elif grep -Eiq 'unauthorized|denied|forbidden|authentication required|x509:' <<<"$error"; then
      reason="access or certificate error"
    elif grep -Eiq 'manifest unknown|no matching manifest|invalid reference|digest mismatch|not found' <<<"$error"; then
      reason="image reference or digest error"
    elif grep -Eiq '(^|[[:space:]])(408|429|500|502|503|504)([[:space:]:]|$)|too many requests|bad gateway|service unavailable|gateway timeout|internal server error' <<<"$error"; then
      reason="temporary registry error"
      retry=true
    elif grep -Eiq 'timed? out|timeout|connection reset by peer|unexpected EOF|temporary failure in name resolution|context deadline exceeded' <<<"$error"; then
      reason="network interruption"
      retry=true
    else
      reason="unrecognized error"
    fi
    printf 'Pull failed for %s (attempt %d/3, exit %d, %s).\n' "$image" "$attempt" "$status" "$reason" >&2
    if [[ $attempt == 3 || $retry == false ]]; then
      return "$status"
    fi
    printf 'Retrying in %d seconds.\n' "$delay" >&2
    sleep "$delay"
    delay=$((delay * 2))
  done
}

for image in "$postgres" "$mailpit" "$gotrue" "$postgrest"; do
  pull "$image"
done

prefix=argus-desktop-$$
cleanup(){
  docker rm -fv "${prefix}-db" "${prefix}-mail" "${prefix}-auth" "${prefix}-rest" >/dev/null 2>&1 || true
  docker network rm "${prefix}-net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create ${prefix}-net
run(){ docker run --pull=never -d --network ${prefix}-net --name "$@" ; }
jwt=$(openssl rand -hex 32)
run ${prefix}-db \
  -e POSTGRES_HOST_AUTH_METHOD=trust "$postgres"
run ${prefix}-mail -p 127.0.0.1:48925:8025 "$mailpit"
sleep 3
docker exec -i ${prefix}-db psql -U postgres <<'SQL'
create role anon;
create role service_role;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::json->>'sub')::uuid$$;
grant usage on schema auth to authenticated;
SQL
run ${prefix}-auth -p 127.0.0.1:48926:9999 \
  -e GOTRUE_API_HOST=0.0.0.0 \
  -e PORT=9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:48926 \
  -e GOTRUE_SITE_URL=http://localhost \
  -e GOTRUE_DB_DRIVER=postgres \
  -e GOTRUE_DB_DATABASE_URL="postgres://postgres@${prefix}-db/postgres?sslmode=disable&search_path=auth" \
  -e GOTRUE_JWT_SECRET=$jwt \
  -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_SMTP_HOST=${prefix}-mail \
  -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=test@example.org \
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify "$gotrue"
sleep 3
cat supabase/migrations/*.sql | docker exec -i ${prefix}-db psql -v ON_ERROR_STOP=1 -U postgres
run ${prefix}-rest -p 127.0.0.1:48927:3000 \
  -e PGRST_DB_URI=postgres://postgres@${prefix}-db/postgres \
  -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET=$jwt "$postgrest"
sleep 2
ARGUS_TEST_DB=${prefix}-db ARGUS_TEST_JWT=$jwt node tests/desktop-local.mjs
