// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {browserLogin,loginClient,MuseKeychainError,type DeviceNotice} from './account-login.ts'
import {clientInstallations} from './optional-clients.ts'
import {installRelease} from './client-install.ts'
import {releaseFor,setupID,type SetupID} from './tool-releases.ts'
import {codexCommand} from './quotas.ts'
import type {ClientPaths} from './client-usage.ts'
import type {Message} from '../shared/i18n.ts'

type Steps={
  current:(id:SetupID)=>boolean
  check:(id:SetupID,region?:'global'|'mainland-cn')=>Promise<string>
  notice:DeviceNotice
  progress:(stage:Message,percent?:number)=>void
  install?:typeof installRelease
  login?:typeof browserLogin
}

export async function setupClient(input:unknown,paths:ClientPaths,signal:AbortSignal,steps:Steps){
  if(!input||typeof input!=='object'||Array.isArray(input))return 'failed'
  const {id,install,region}=input as Record<string,unknown>
  if(!setupID(id)||typeof install!=='boolean'||Object.keys(input).some(k=>!['id','install','region'].includes(k)))return 'failed'
  if(id==='kimi-code'?region!=='global'&&region!=='mainland-cn':region!==undefined)return 'failed'
  const selected=region==='global'||region==='mainland-cn'?region:undefined
  if(id==='kimi-code'&&paths.env.KIMI_CODE_BASE_URL&&
    paths.env.KIMI_CODE_BASE_URL.replace(/\/+$/,'')!==(selected==='global'?'https://api.kimi.ai/coding/v1':'https://api.kimi.com/coding/v1'))return 'kimiRegion'
  const current=()=>!signal.aborted&&steps.current(id)
  if(!current())return 'failed'
  let found=clientInstallations(paths)[id]?.cli
  if(id==='codex'&&!found){
    try{await codexCommand(paths.home,paths.env);found=true}
    catch(error){if((error as {code?:string}).code!=='codexMissing')return 'codexUnavailable'}
  }
  if(!found){
    if(!install)return 'cliMissing'
    const release=releaseFor(id)
    if(!release)return 'installUnavailable'
    if(!current())return 'cancelled'
    steps.progress('downloadingClient')
    try{
      await (steps.install??installRelease)(paths.home,release,signal,percent=>steps.progress('downloadingClient',percent))
    }catch{return signal.aborted?'cancelled':'installFailed'}
    if(!clientInstallations(paths)[id]?.cli)return 'installFailed'
  }
  if(!current())return 'cancelled'
  if(id==='aihubmix')return 'clientInstalled'
  steps.progress('checking')
  const result=await steps.check(id,selected)
  if(!current())return 'cancelled'
  if(result!=='clientSignedOut'&&result!=='codexSignedOut')return result
  steps.progress('loginWaiting')
  const loginSignal=AbortSignal.any([signal,AbortSignal.timeout(180000)])
  try{
    if(id==='codex'||id==='claude-code')await loginClient(id,paths,loginSignal)
    else await (steps.login??browserLogin)(id,paths,loginSignal,steps.notice,selected)
  }catch(error){
    if(signal.aborted)return 'cancelled'
    return error instanceof MuseKeychainError?'museKeychain':'loginFailed'
  }
  if(!current())return 'cancelled'
  steps.progress('checking')
  return steps.check(id,selected)
}
