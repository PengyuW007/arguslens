#!/usr/bin/env bash
# Copyright 2026 PengyuW007
# https://github.com/PengyuW007/arguslens
# SPDX-License-Identifier: MPL-2.0

# Disposable Docker Desktop services. Only synthetic identities reach these ports.
set -eu
prefix=argus-desktop-$$
cleanup(){
  docker rm -fv "${prefix}-db" "${prefix}-mail" "${prefix}-auth" "${prefix}-rest" >/dev/null 2>&1 || true
  docker network rm "${prefix}-net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create ${prefix}-net
run(){ docker run -d --network ${prefix}-net --name "$@" ; }
jwt=$(openssl rand -hex 32)
run ${prefix}-db \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17
run ${prefix}-mail -p 127.0.0.1:48925:8025 public.ecr.aws/supabase/mailpit:v1.22.3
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
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify public.ecr.aws/supabase/gotrue:v2.186.0
sleep 3
cat supabase/migrations/*.sql | docker exec -i ${prefix}-db psql -v ON_ERROR_STOP=1 -U postgres
run ${prefix}-rest -p 127.0.0.1:48927:3000 \
  -e PGRST_DB_URI=postgres://postgres@${prefix}-db/postgres \
  -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET=$jwt public.ecr.aws/supabase/postgrest:v14.3
sleep 2
ARGUS_TEST_DB=${prefix}-db ARGUS_TEST_JWT=$jwt node tests/desktop-local.mjs
