// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {desktopLogin} from './handler.ts'

const env=(name:string)=>Deno.env.get(name)??''
Deno.serve(desktopLogin({
  url:env('SUPABASE_URL').replace(/\/$/,''),
  anon:env('SUPABASE_ANON_KEY'),
  service:env('SUPABASE_SERVICE_ROLE_KEY')
}))
