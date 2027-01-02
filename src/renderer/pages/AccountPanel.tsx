// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {OpenAICredits} from '../../shared/OpenAICredits'
import {claudeSettings} from '../../shared/claude-status'
import type {Lens,Action} from '../../shared/ipc'
import {formatMoney,percentage} from '../../shared/count'
import {compactCount} from './UsageNumber'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ModelList,StatusBadge} from './ModelList'
import {SavedKey} from './SavedKey'
import {accountState,connectionMethod,localAccount} from '../quota-view'
import {canListClient,clientListings,codexSetupUrl,museSubscriptionsUrl,clientGuides,isDashScope,accountModels,directory,matchesModel,matchesProvider,type Catalog,type Discovery} from '../../shared/connections'
import type {ViewerClock} from '../../shared/useSystemTime'
import {displayValue,type Language,type Message} from '../../shared/i18n'

const instructions:Record<string,Message>={
  'mimo-plan':'setupMimoPlan',
  'mimo':'setupMimo',
  'tokenhub':'setupTokenhub',
  'tokenhub-hunyuan':'setupTokenhubHunyuan',
  'poe':'setupPoe',
  'huggingface':'setupHuggingface',
  'huggingface-org':'setupHuggingfaceOrg',
  'synthetic':'setupSynthetic',
  'novita':'setupNovita',
  'fal':'setupFal',
  'antigravity-credits':'setupAntigravityCredits',
  'ollama-cloud':'setupOllamaCloud',
  'venice':'setupVenice',
  'aihubmix':'setupAihubmix',
  'qoder':'setupQoder',
  'qoder-cn':'setupQoderCn',
  'stepfun':'setupStepfun',
  'doubao':'setupDoubao',
  'workbuddy':'setupWorkbuddy',
  'bailian':'setupBailian',
  'muse-app':'setupMuseApp',
  'meta-muse':'setupMetaMuse',
  'trae-cn':'setupTraeCn',
  'grok':'setupGrok',
  'antigravity':'setupAntigravity',
  'ark-coding-plan':'setupArkCodingPlan',
  'kiro':'setupKiro',
  'windsurf':'setupWindsurf',
}

const empty:Discovery={configuration:[],history:[],plugin:[],warnings:[]}
const filters=['allProviders','connected','canConnect','needsAttention','detectedOnly','localDetection','excludedMonitors','onlineCatalog'] as const

export function AccountPanel({lang,api,dashboard,busy,msg,act,t,time,clock,number,clear,initialMonitor}:{
  initialMonitor?:string,
  lang:Language,api:Lens,dashboard:any,busy:boolean,msg?:Message,act:(action:Action,input?:unknown)=>Promise<void>,
  clock:ViewerClock,t:(key:Message)=>string,time:(timestamp:number)=>string,number:(value:number)=>string,clear:()=>void
}){
  const [data,setData]=useState(empty)
  const [catalog,setCatalog]=useState<Catalog>({at:0,providers:{}})
  const [failed,setFailed]=useState(false)
  const [updating,setUpdating]=useState(false)
  const [loading,setLoading]=useState(true)
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState<typeof filters[number]>('allProviders')
  const [selected,select]=useState<string>(initialMonitor?'monitor:'+initialMonitor:undefined)
  const [loggingIn,setLoggingIn]=useState(false)
  const [region,setRegion]=useState('')
  useEffect(()=>{
    if(loggingIn)return ()=>{void api.cancelLogin()}
  },[loggingIn,api])
  const [remove,confirmRemoval]=useState(false)
  const sequence=useRef(0)
  const loaded=useRef(false)
  const missingClients=dashboard.meters.filter((m:any)=>m.error==='cliMissing'||m.error==='codexMissing').map((m:any)=>m.id).join(',')
  async function scan(installOnly=false){
    const request=++sequence.current
    setLoading(true)
    try{
      const partial=installOnly&&loaded.current
      const result=await api.discover(partial?'installations':undefined)
      if(request!==sequence.current)return
      if(result==='failed')throw Error()
      loaded.current=true
      setData(previous=>partial?{...previous,installations:result.installations}:result)
    }catch{if(request===sequence.current)setData(previous=>({...previous,warnings:['discovery']}))}
    finally{if(request===sequence.current)setLoading(false)}
  }
  useEffect(()=>{
    if(busy)return
    const rescan=()=>void scan(true)
    rescan()
    window.addEventListener('focus',rescan)
    return ()=>window.removeEventListener('focus',rescan)
  },[busy,missingClients])
  const status=dashboard.catalog
  useEffect(()=>{
    // A manual update may already have delivered this snapshot before the dashboard poll.
    if(status?.at===catalog.at&&status.failed===failed)return
    let active=true
    api.catalog().then(result=>{
      if(!active)return
      if(result==='failed'){setFailed(true);return}
      setCatalog(result)
      setFailed(result.failed)
    }).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false}
  },[status?.at,status?.failed])
  async function updateCatalog(){
    setUpdating(true)
    try{
      const result=await api.catalog(true)
      if(result==='failed')throw Error()
      setCatalog(result)
      setFailed(result.failed)
    }catch{setFailed(true)}
    finally{setUpdating(false)}
  }
  const syncing=updating||status?.updating
  const excluded:Record<string,'monitorPaused'|'monitorIgnored'>=dashboard.excluded??{}
  // Keep ignored providers recoverable without inventing local discovery evidence.
  const providers=useMemo(()=>directory(data,catalog.providers),[data,catalog.providers])
  const missing=Object.keys(excluded).filter(uid=>uid.startsWith('provider:')&&!providers.some(p=>p.uid===uid))
  const retained=missing.length?directory(empty,{},missing.map(uid=>uid.slice(9))).filter(p=>missing.includes(p.uid)):[]
  const entries=[...providers,...retained].map(entry=>{
    const {monitor}=entry
    const meter=monitor&&dashboard.meters.find((m:any)=>m.id===monitor.id)
    const saved=!!monitor&&dashboard.savedKeys?.[monitor.id]===true
    const hidden=excluded[entry.uid]
    const optional=monitor&&('optIn' in monitor||'sessionOnly' in monitor)
    const install=monitor&&data.installations?.[monitor.id]
    const installed=!!(install?.app||install?.cli)
    const state=hidden??(optional&&!dashboard.enabledClients?.[monitor.id]?'canConnect':
      install?.cli===false&&(installed||meter)?'pendingCheck':accountState(monitor,saved,meter,installed||entry.sources.size>0))
    const badge=hidden||install?.cli===false?state:
      ['codexSignedOut','clientSignedOut','harnessSignedOut','cursorExpired'].includes(meter?.error)?'signInNeeded':state
    const category=['pendingCheck','checkFailed','noPlanReading','noReadings','apiKey'].includes(state)?'needsAttention':state
    const models=accountModels(entry.models,meter?.rows?.[0]?.models)
    const method=connectionMethod(monitor,lang)
    const detected=installed||entry.sources.size>0||install?.cli!==false&&localAccount(monitor,meter)
    return {...entry,install,installed,hidden,models,meter,saved,state,badge,category,method,detected} as const
  }).sort((a,b)=>Number(b.state==='connected')-Number(a.state==='connected')||
    Number(b.installed)-Number(a.installed)||
    Number(!!b.monitor)-Number(!!a.monitor)||a.name.localeCompare(b.name))
  const query=search.trim().toLowerCase()
  const item=entries.find(e=>e.uid===selected)
  const id=item?.monitor?.id
  const listable=id&&!loggingIn&&!!api.clientModels&&!item.hidden&&item.install?.cli!==false&&canListClient(id,item.meter,dashboard.enabledClients?.[id]===true)
  const [listing,setListing]=useState<{id:string,ids:string[]}>()
  useEffect(()=>{
    if(!listable){setListing(undefined);return}
    let active=true
    const read=()=>api.clientModels(id).then(ids=>{
      if(active)setListing({id,ids:Array.isArray(ids)?ids:[]})
    }).catch(()=>{if(active)setListing({id,ids:[]})})
    void read()
    window.addEventListener('focus',read)
    return ()=>{active=false;window.removeEventListener('focus',read)}
  },[id,listable,item?.meter?.at])
  function open(uid?:string){
    clear()
    setRegion('')
    confirmRemoval(false)
    select(uid)
  }
  // The current reading owns check feedback, including after a later poll.
  useEffect(()=>{
    if(!busy&&msg&&(msg===item?.meter?.error||msg===item?.meter?.notice))clear()
  },[busy,msg,item?.meter?.error,item?.meter?.notice])
  const failedAction=msg&&['installFailed','installUnavailable','cliMissing','tccliProfile','kimiRegion','cliLaunch','cliVersion','clientNoAllowance','clientStale','clientTimeout','serviceUnavailable','loginFailed','failed','encryptionError','languageError','permissionDenied','invalidKey','invalidReading','tooManyChecks','checkKey','clientUnavailable','clientSignedOut','cursorExpired','cursorUnavailable','harnessSignedOut','harnessUnavailable','noReadings'].includes(msg)
  const feedback=msg&&msg!==item?.meter?.error&&msg!==item?.meter?.notice&&<p className={'dialog-message'+(failedAction?' quotaEmpty':'')} role="status" title={t(msg)}>{t(msg)}</p>
  if(item){
    const {name,monitor,meter,saved,models,state,sources,provider}=item
    const optional=monitor&&('optIn' in monitor||'sessionOnly' in monitor)
    const enabled=optional&&dashboard.enabledClients?.[monitor.id]===true
    const xai=monitor?.id==='xai'
    const pause=item.hidden?item.hidden==='monitorPaused':enabled||saved||meter?.cursorEnabled||state==='connected'
    const controls=(monitor||sources.size>0||item.hidden)&&<div className="monitor-control">
      <small>{t(!pause?'ignoreScope':id==='muse-app'?'musePauseScope':'monitorScope')}</small>
      <button disabled={busy||remove} onClick={()=>act('monitoring',{
        uid:item.uid,state:item.hidden?'restore':pause?'monitorPaused':'monitorIgnored'
      })}>{t(item.hidden?(pause?'resumeSource':'restoreSource'):(pause?'pauseSource':'ignoreSource'))}</button>
    </div>
    const key=monitor?.auth==='key'
    const dashScope=isDashScope(monitor?.id)
    const organization=monitor?.id==='huggingface-org'
    const router=monitor?.id==='openrouter'
    const cli=monitor?.id==='codex'||monitor?.id==='claude-code'
    const codex=monitor?.id==='codex'
    const step=codex&&['Get-AppxPackage','launch','initialize','account/read','account/rateLimits/read','apiKey','amazonBedrock'].includes(meter?.codexStep)?meter.codexStep:null
    const source=codex&&['Desktop','CLI'].includes(meter?.codexSource)?'Codex '+meter.codexSource:null
    const install=item.install
    const noAllowance=state==='noPlanReading'||state==='apiKey'||state==='noReadings'
    const guide=monitor&&clientGuides[monitor.id]
    const cliFound=install?.cli===true
    const lastMissing=meter?.error==='cliMissing'||meter?.error==='codexMissing'
    const missing=install?.cli===false||lastMissing&&!cliFound
    const installOnly=id==='aihubmix'
    const guided=monitor&&state!=='connected'&&!noAllowance&&!meter?.notice&&
      (install?.release||id==='kiro'&&cliFound)&&(!installOnly||!cliFound)&&
      (!meter?.error||missing||lastMissing||meter.error==='kimiRegion'||item.badge==='signInNeeded')
    const needsInstall=!cliFound&&(!codex||missing)
    const progress=dashboard.setupProgress
    const selectRegion=id==='kimi-code'
    async function startSetup(){
      clear()
      setLoggingIn(true)
      try{
        await act('accountLogin',{id,install:needsInstall,...selectRegion?{region}:{}})
      }finally{setLoggingIn(false)}
    }
    const listed=listable&&listing?.id===id?listing.ids:undefined
    const automatic=id==='copilot'&&listed?.includes('auto')
    const clientIds=automatic?listed?.filter(name=>name!=='auto'):listed
    const setup=optional&&<>
      {(id!=='meta-muse'||missing||!meter||item.badge==='signInNeeded')&&<p>{t(cliFound&&monitor.id==='grok'?'grokReady':cliFound&&monitor.id==='meta-muse'?'museReady':instructions[monitor.id])}</p>}
      {'sessionOnly' in monitor&&!('rememberSession' in monitor)&&monitor.id!=='bailian'&&<p>{t('privateScope')}</p>}
      {guide&&(missing||meter?.error==='cliVersion')&&<button onClick={()=>api.openBulletin(guide)}>{t('installGuide')} ↗</button>}
      <small>{t('pollScope')}</small>
    </>
    const canLogin=router?!saved:cli&&!missing&&step!=='Get-AppxPackage'&&step!=='launch'&&(!meter||meter.error||!meter.rows&&!meter.notice)
    return <>
      <div className="connection-tools">
        <button disabled={busy} onClick={()=>open()}>{t('back')}</button>
        <b className="provider-title" title={name}>{name}</b>
        <StatusBadge state={item.badge} t={t}/>
      </div>
      <div className="connection-scroll connection-detail" key={item.uid}>
        <small>{[item.method,provider,dashScope?t('modelRateLimits'):t(monitor?.metric||'noQuotaSupport'),
          meter?.at&&t('lastCheck')+' '+time(meter.at),meter?.previousAt&&t('previousReading')+' '+time(meter.previousAt)].filter(Boolean).join(' · ')}</small>
        {!item.hidden&&monitor&&<div className="connection-result" role="status">
          <small>{[install?.app&&t('appHint'),cliFound&&t('cliFound'),
            !missing&&!key&&meter?.error!=='tccliProfile'&&(noAllowance?t('clientResponded'):state==='connected'||meter?.notice==='statusLineWaiting'||meter?.notice==='sharedPool'?t('loginVerified'):
              !['clientSignedOut','codexSignedOut','harnessSignedOut','cursorExpired'].includes(meter?.error)&&t('loginUnknown')),
            state==='connected'&&t(monitor.metric==='connectionOnly'?'accessVerified':'readingReady'),
            !!clientIds?.length&&t('clientListing')+' '+t(clientIds.length===1?'oneModel':'modelCount').replace('{count}',number(clientIds.length)),
            !missing&&meter?.identity].filter(Boolean).join(' · ')}</small>
          {missing?!codex&&!guided&&<p>{t('cliMissing')}</p>:lastMissing?<p>{t('checkAfterInstall')}</p>:
            meter?.error&&!(guided&&(meter.error==='kimiRegion'||item.badge==='signInNeeded'))&&<p className={item.badge==='checkFailed'?'quotaEmpty':'quotaLow'}>
              {t(meter.error==='clientSignedOut'&&'sessionOnly' in monitor?'sessionExpired':meter.error)}
              {meter.error==='clientUnavailable'&&' · '+t('retryProvider')}
              {step&&<small> · {[source,step==='apiKey'?t('apiKey'):step,meter.codexTimeout&&displayValue(lang,'timeout')].filter(Boolean).join(' · ')}</small>}
            </p>}
          {!missing&&meter?.notice&&<p>{t(meter.notice)}</p>}
          {noAllowance&&<div>
            <code>muse usage --json{state==='noPlanReading'?' · no_allowance':state==='apiKey'?' · api_key':''}</code>
            {' '}<button onClick={()=>api.openBulletin(museSubscriptionsUrl)}>Muse Code · {t('subscription')} ↗</button>
          </div>}
        </div>}
        {item.hidden?<>{controls}{feedback}</>:<>
        {!monitor&&feedback}
        {loggingIn?<div role="status" className="client-onboarding">
          <p>{t(progress?.stage??(guided?needsInstall?'downloadingClient':'checking':'loginWaiting'))}
            {progress?.percent!=null&&' '+number(progress.percent)+'%'}</p>
          <button onClick={()=>api.cancelLogin()}>{t('cancel')}</button>
        </div>:guided?<div className="client-onboarding">
          {msg==='museKeychain'&&<p className="quotaEmpty" role="alert">{t(msg)}</p>}
          {needsInstall&&<p>{t('installConsent').replace('{name}',name).replace('{version}',install.release)}</p>}
          {!installOnly&&<p>{t('checkConsent')}</p>}
          {id==='kiro'&&<p>{t('builderLogin')}</p>}
          {selectRegion&&<select aria-label={t('loginRegion')} value={region} disabled={busy} onChange={e=>setRegion(e.target.value)}>
            <option value="">{t('loginRegion')}</option>
            <option value="mainland-cn">{t('kimiMainland')}</option>
            <option value="global">{t('kimiGlobal')}</option>
          </select>}
          <button className="primary setup-client" disabled={busy||selectRegion&&!region} onClick={startSetup}>
            {t(installOnly?'installOnly':needsInstall?'installConnect':'autoConnect')}
          </button>
        </div>:canLogin&&monitor&&<>
          <button className="primary account-login" disabled={busy||remove} onClick={async()=>{
            clear()
            setLoggingIn(true)
            try{await act('accountLogin',monitor.id)}finally{setLoggingIn(false)}
          }}>{t('loginButton').replace('{name}',name)}</button>
          <p>{t(router?'routerConsent':'clientConsent')}</p>
        </>}
        {state==='connected'&&(optional||codex||id==='copilot'||id==='claude-code'||id==='kimi-code')&&!!meter?.rows?.length&&<div className="client-readings">
            {id==='muse-app'&&meter.planName&&<div><small>{t('cursorTier')}</small><strong>{meter.planName}</strong></div>}
            {meter.rows.map((row:any,index:number)=>{
              const title=row.group==='Session'?t('sessionWindow'):row.group
              const period=row.period==='hours'?number(row.hours)+' '+t('hours'):
                row.period==='subscription'&&title?'':row.period?t(row.period):''
              const amount=row.unit?number(row.value)+' '+t(row.unit==='points'?'pointUnit':'creditUnit'):
                row.currency?row.currency+' '+formatMoney(row.value,row.currency):
                row.value===null&&id==='copilot'?t('unlimitedWindow'):
                row.value===null?'0 '+t('creditUnit'):percentage(row.value)
              const reset=codex&&row.reset<1e11?row.reset*1000:row.reset
              return <div key={index}>
                <small>{[title,period,t('remaining')].filter(Boolean).join(' · ')}</small>
                <strong>{amount}</strong>
                {!!reset&&<small>{t('reset')} · {time(reset)}</small>}
              </div>
            })}
            {id==='muse-app'&&<>
              {meter.weeklyTokens&&<div><small>{t('museWeeklyTokens')}</small><strong>{meter.weeklyTokens}</strong></div>}
              {meter.additionalTokens&&<div><small>{t('museExtraTokens')}</small><strong>{meter.additionalTokens}</strong></div>}
              {meter.extraUSD!=null&&<div><small>{t('extraUsageBalance')}</small><strong>USD {formatMoney(meter.extraUSD,'USD')}</strong></div>}
              {meter.billingPeriodEnd&&<div><small>{t('billingPeriodEnd')}</small><strong>{time(meter.billingPeriodEnd)}</strong></div>}
            </>}
          </div>}
        {automatic&&<p className="copilot-auto">{t('copilotAuto')}</p>}
        {optional&&(state==='connected'||noAllowance||guided)?
          <details className="client-setup"><summary>{t('setupGuide')}</summary>{setup}</details>:setup}
        {monitor?.id==='gemini'&&<p>{t('geminiScope')}</p>}
        {xai&&<p>{t('teamScope')}</p>}
        {key&&instructions[monitor.id]&&<p>{t(instructions[monitor.id])}</p>}
        {key&&!router&&!xai&&!dashScope&&!instructions[monitor.id]&&<p>{t(monitor.id==='gemini'?'geminiReason':'keyReason')}</p>}
        {router&&saved&&<p>{t('routerExisting')}</p>}
        {monitor&&!optional&&!key&&!meter&&!missing&&monitor.id!=='cursor'&&msg!=='noReadings'&&<p>{t('noReadings')}</p>}
        {monitor?.id==='copilot'&&state!=='connected'&&!missing&&!guided&&<p>{t('copilotLogin')}</p>}
        {monitor?.id==='kimi-code'&&state!=='connected'&&!guided&&<p>{t('kimiLogin')}</p>}
        {dashScope&&<p>{t('workspaceScope')}</p>}
        {!dashScope&&monitor?.metric==='connectionOnly'&&<p>{t('connectionHelp')}</p>}
        {meter?.creditError&&<p className="quotaLow">{t('balance')} · {t(meter.creditError)}</p>}
        {monitor?.metric==='subscription'&&key&&monitor.id!=='go'&&!instructions[monitor.id]&&<p>{t('planHelp')}</p>}
        {codex&&missing&&!guided?<>
          <p>{t('codexMissing')}</p>
          <p>{lang==='zh'?<>ChatGPT (Codex) / Codex CLI · {t('clientMissing')}</>:
            <>ChatGPT sign-in alone cannot provide a quota reading. Update the ChatGPT desktop app to use Codex or install the official Codex CLI. Sign in with your ChatGPT account, then choose “{t('clientCheck')}”.</>}</p>
          <button className="codex-setup" onClick={()=>api.openBulletin(codexSetupUrl)}>Codex CLI ↗</button>
        </>:null}
        {monitor?.id==='cursor'&&<p>{t('cursorScope')}</p>}
        {monitor?.id==='cursor'&&(!meter?.cursorEnabled||meter.error)&&<button className="primary" disabled={busy} onClick={()=>act('cursorConnect')}>{t('cursorConnect')}</button>}
        {monitor?.id==='cursor'&&meter?.cursorEnabled&&<button disabled={busy} onClick={()=>act('cursorDisconnect')}>{t('cursorDisconnect')}</button>}
        {monitor?.id==='cursor'&&<button onClick={()=>api.openBulletin('https://cursor.com/dashboard?tab=usage')}>{t('cursorUsage')} ↗</button>}
        {monitor?.id==='harness'&&meter?.profileUnavailable&&<>
          <p className="quotaLow">{t('walletOK')} {t(meter.profileBlock==='blocked'?'profileBlocked':meter.profileBlock==='challenge'?'profileChallenge':'profileUnavailable')}</p>
          {meter.previousContact&&<p>{t('contactPrevious')} · {meter.previousContact.value} · {time(meter.previousContact.at)}</p>}
          {meter.profileBlock&&<p>{t('profileRetry')}</p>}
        </>}
        {monitor?.auth==='desktop'&&<p>{t('harnessHelp')}</p>}
        {codex&&!missing&&<p>{meter?.error==='noQuotaSupport'?'ChatGPT · '+t('subscription'):t('codexMonitorHelp')}</p>}
        {monitor&&'help' in monitor&&!(state==='connected'&&meter?.rows?.length&&
          (id==='copilot'||id==='kimi-code'||id==='claude-code'))&&<p>{t(monitor.help)}</p>}
        {monitor?.id==='claude-code'&&<details><summary>statusLine · settings.json</summary>
          <textarea readOnly rows={6} style={{width:'100%'}} value={claudeSettings} onFocus={e=>e.target.select()}/>
        </details>}
        {controls}
        {key&&<form id="account-key" onSubmit={async event=>{
          event.preventDefault()
          const form=event.currentTarget
          const data=new FormData(form)
          const input=String(data.get('key')||'').trim()
          const workspace=String(data.get('workspace')||'').trim()
          if((dashScope||organization)&&!!workspace!==!!input){
            const field=form.querySelector<HTMLInputElement>(input?'#workspace-id':'#monitor-key')!
            field.setCustomValidity(t(organization?'organizationRequired':'workspaceRequired'))
            field.reportValidity()
            field.setCustomValidity('')
            return
          }
          form.reset()
          await act(input?'save':'sync',input?{id:monitor.id,key:input,...((dashScope||organization)&&{workspace})}:monitor.id)
        }}>
          {saved&&!busy&&!remove&&<SavedKey api={api} id={monitor.id} t={t}/>}
          {organization&&<>
            <label htmlFor="workspace-id">{t('organization')}</label>
            <input id="workspace-id" name="workspace" required={!saved} autoComplete="off" maxLength={96} disabled={busy||remove}/>
          </>}
          {dashScope&&<>
            <label htmlFor="workspace-id">{t('workspaceID')}</label>
            <input id="workspace-id" name="workspace" required={!saved} autoComplete="off" pattern="llm-[a-z0-9]{1,59}"
              placeholder="llm-…" disabled={busy||remove}/>
          </>}
          <label htmlFor="monitor-key">{saved&&t('edit')+' '}{xai?t('teamKey'):t('apiKey')}</label>
          <input id="monitor-key" name="key" type="password" autoComplete="off" disabled={busy||remove}
            required={!saved} pattern={xai?'xai-[a-zA-Z0-9_\\-]{16,256}':'.*\\S.*'} placeholder={t(saved?'keepSavedKey':'enterKey')}/>
          <small>{xai?t('teamPrivacy'):t('keyPrivacy')}</small>
        </form>}
        {monitor?.id==='openai-api'&&<OpenAICredits display={{time,clock}} compact open={api.openBulletin} preview={api.previewGrants}/>}
        {!monitor&&<p>{t('noMonitor')}</p>}
        </>}
        <small>{[...Array.from(sources,t),...(item.online?['Models.dev']:[])].join(' · ')}</small>
        {id!=='muse-app'&&(listable&&!clientIds&&!models.size?<p>{t('loadingClientModels')}</p>:
          <ModelList models={clientIds?.length?clientListings(models,clientIds):models} access={meter?.rows?.[0]?.models?meter.rows[0]:undefined}
            initial={matchesProvider(item,query)?'':search} t={t} number={number}/>)}
      </div>
      {!item.hidden&&monitor&&<div className="form-actions">
        {remove?<>
          <span>{t('confirmKeyRemoval').replace('{name}',name)}</span>
          <button onClick={()=>confirmRemoval(false)}>{t('cancel')}</button>
          <button className="quotaEmpty" onClick={()=>{confirmRemoval(false);act('save',{id:monitor.id,remove:true})}}>{t('removeKey')}</button>
        </>:<>
          {!(msg==='cliMissing'&&missing)&&!(guided&&msg==='museKeychain')&&feedback}
          {saved&&<button disabled={busy} onClick={()=>{clear();confirmRemoval(true)}}>{t('remove')}</button>}
          {enabled&&<button disabled={busy} onClick={()=>act('monitoring',{uid:item.uid,state:'disconnect'})}>{t('cursorDisconnect')}</button>}
          {guided?<button disabled={busy||loading} onClick={()=>scan(true)}>{t('rescan')}</button>:
            optional&&!enabled?<button className="primary" disabled={busy} onClick={()=>act('monitoring',{uid:item.uid,state:'connect'})}>{t('connectSync')}</button>:key?<button className="primary" disabled={busy} form="account-key">{t('save')}</button>:
            <button className="primary" disabled={busy} onClick={()=>act('sync',monitor.id)}>{t(monitor.id==='cursor'||'sessionOnly' in monitor||missing?'sync':'clientCheck')}</button>}
        </>}
      </div>}
    </>
  }
  function inFilter(e:typeof entries[number],f:typeof filter){
    if(f==='excludedMonitors')return !!e.hidden
    if(e.hidden)return false
    if(f==='localDetection')return e.detected
    if(f==='onlineCatalog')return e.online
    return f==='allProviders'||f===e.category
  }
  const results=entries.filter(e=>inFilter(e,filter)&&(matchesProvider(e,query)||e.method.toLowerCase().includes(query)||
    Array.from(e.models.values()).some(model=>matchesModel(model,query))))
  return <>
    <div className="connection-tools">
      <input type="search" aria-label={t('providerSearch')} placeholder={t('providerSearch')}
        value={search} onChange={e=>setSearch(e.target.value)}/>
      <button className="primary" onClick={()=>{setSearch('');setFilter('canConnect')}}>+ {t('addConnection')}</button>
    </div>
    <div className="connection-filters">{filters.map(f=>
      <button key={f} aria-pressed={filter===f} className={filter===f?'on':''} onClick={()=>{if(f==='excludedMonitors')setSearch('');setFilter(f)}}>{t(f)} {compactCount(entries.filter(e=>inFilter(e,f)).length)}</button>)}</div>
    <div className="catalog-status">
      <b>Models.dev</b>
      <span role="status" className={failed&&!syncing?'quotaLow':''}>
        {syncing?t('updatingCatalog'):failed?t(catalog.at?'catalogCached':'catalogUnavailable'):''}
        {!syncing&&!!catalog.at&&' '+t('catalogTime').replace('{time}',time(catalog.at))}
      </span>
      <button disabled={syncing} onClick={updateCatalog}>{t('updateCatalog')}</button>
    </div>
    <div className="connection-scroll" key={filter+query}>
      {results.map(e=><button key={e.uid} className="provider-row" onClick={()=>open(e.uid)}>
        <span className="provider-title" title={e.name+' · '+e.provider}><b>{e.name}</b><small title={number(e.models.size)}>
          {[e.method,e.models.size>0&&t(e.models.size===1?'oneModel':'modelCount').replace('{count}',compactCount(e.models.size)),
            e.detected&&t('localDetection'),e.online&&'Models.dev'].filter(Boolean).join(' · ')}
        </small></span>
        <StatusBadge state={e.badge} t={t}/>
        <span>{t(isDashScope(e.monitor?.id)?'modelRateLimits':e.monitor?.metric||'noQuotaSupport')}</span>
        <b>{t(!e.monitor?'providerView':e.state==='canConnect'?'connect':'manage')} ›</b>
      </button>)}
      {!results.length&&<p>{loading?t('checking'):t(!query&&filter==='excludedMonitors'?'noExcluded':!query&&filter==='canConnect'?'noAvailableMonitors':!query&&filter==='detectedOnly'?'noDetectedProviders':'noProviderMatches')}</p>}
    </div>
    <div className="form-actions">
      {feedback??<span>{data.warnings.length?t('unavailableSources').replace('{sources}',data.warnings.map(w=>
        w==='history'||w==='discovery'?t(w):w).join(' / ')):t(filter==='detectedOnly'?'detectedHint':'providerHint')}</span>}
      <button disabled={loading} onClick={()=>scan()}>{loading?t('checking'):t('rescan')}</button>
    </div>
  </>
}
