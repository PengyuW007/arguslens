// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {providerRead} from './handler.ts'

const env = (name:string) => Deno.env.get(name) ?? ''
Deno.serve(providerRead({
  url:env('SUPABASE_URL').replace(/\/$/, ''), anon:env('SUPABASE_ANON_KEY'),
  enabled:env('PROVIDER_READ_ENABLED'),
  origin:env('PROVIDER_MOBILE_ORIGIN'), secret:env('PROVIDER_TICKET_KEY'),
  app:{slug:env('COPILOT_APP_SLUG'), client:env('COPILOT_CLIENT_ID')}
}))
