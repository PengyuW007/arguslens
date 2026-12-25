import {macSync} from './handler.ts'

const env=(name:string)=>Deno.env.get(name)??''
Deno.serve(macSync({
  url:env('SUPABASE_URL').replace(/\/$/,''),
  anon:env('SUPABASE_ANON_KEY'),
  service:env('SUPABASE_SERVICE_ROLE_KEY')
}))
