// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {randomUUID} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {desktopConfig} from '../src/main/desktop.ts'
import {checkKey,enclave,fingerprint,keyFolder,loadKey} from '../src/main/mac-sync.ts'

// Privileged bootstrap only. This text contains no handle, bearer token or signing secret.
// Validate all interpolated values even when reusing a local file.
export function pinSql(record){
  const key=fingerprint(record)
  const {url,device,publicKey}=record
  return `-- ArgusLens Mac for ${url}
-- Apply once after the device key migration. The first signed upload binds the account.
-- SHA-256 (base64) ${key}
do $pin$
begin
  insert into argus_private.mac_keys(project,device,key_id,public_key)
    values ('${url}','${device}','${key}','${publicKey}')
    on conflict do nothing;
  if not exists (select from argus_private.mac_keys where project='${url}' and device='${device}'
      and key_id='${key}' and public_key='${publicKey}' and not revoked) then
    raise exception 'Conflicting or revoked device key';
  end if;
end
$pin$;
`
}

export async function prepareMac(home,url,helper){
  const folder=keyFolder(home,url)
  mkdirSync(folder,{recursive:true,mode:0o700})
  const stat=lstatSync(folder)
  if(!stat.isDirectory()||stat.uid!==process.getuid()||stat.mode&0o077)throw Error('Insecure device folder')
  const manifest=join(folder,'pin.sql')
  const file=join(folder,'device.json')
  const create={mode:0o600,flag:'wx',flush:true}
  if(!existsSync(file)){
    if(existsSync(manifest))throw Error('Missing device key. Revoke the previous pin before replacement.')
    const record={url,device:randomUUID(),...await enclave(helper).create()}
    await checkKey(helper,record)
    writeFileSync(file,JSON.stringify(record),create)
  }
  const record=loadKey(home,url)
  await checkKey(helper,record)
  const sql=pinSql(record)
  if(!existsSync(manifest))writeFileSync(manifest,sql,create)
  if(!lstatSync(manifest).isFile()||readFileSync(manifest,'utf8')!==sql)throw Error('Unexpected device manifest')
  return {fingerprint:fingerprint(record),manifest}
}

if(import.meta.main){
  try{
    if(process.platform!=='darwin')throw Error('Run this on the target Mac.')
    const {url}=desktopConfig(process.env)
    const result=await prepareMac(homedir(),url,join(import.meta.dirname,'../out/mac-key'))
    console.log('Verified the local Mac key for',url)
    console.log('SHA-256 (base64)',result.fingerprint)
    console.log('One-time public pin file',result.manifest)
    console.log('No server changes were made.')
  }catch(error){
    console.error(error==='invalid-key'?'Secure Enclave unavailable. Unlock this Mac and retry.':
      'Could not prepare this Mac. Check the device files, permissions and project URL.')
    process.exitCode=1
  }
}
