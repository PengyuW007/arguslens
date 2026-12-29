// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {OpenAICredits} from '../../shared/OpenAICredits'
import {claudeSettings} from '../../shared/claude-status'
import type {Lens,Action} from '../../shared/ipc'
import {compactCount} from './UsageNumber'
import React,{useEffect,useMemo,useState} from 'react'
import {ModelList,StatusBadge} from './ModelList'
import {SavedKey} from './SavedKey'
import {accountState,connectionMethod,localAccount} from '../quota-view'
import {codexSetupUrl,isDashScope,accountModels,directory,matchesModel,matchesProvider,type Catalog,type Discovery} from '../../shared/connections'
import type {ViewerClock} from '../../shared/useSystemTime'
import {displayValue,type Language,type Message} from '../../shared/i18n'

const instructions:Record<string,string>={
  'mimo-plan':'Use a tp- personal Token Plan key for the China endpoint. This shows the current credit period.',
  'mimo':'Use a regular sk- key. Available funds include grants and available credit, less frozen funds.',
  'tokenhub':'Set up a tccli profile named arguslens with only tokenhub:DescribeTokenPlanPersonalPackage. Reads the personal package total and usage, separate from Hunyuan.',
  'tokenhub-hunyuan':'Set up a tccli profile named arguslens with only tokenhub:DescribeTokenPlanPersonalPackage. Reads the personal Hunyuan package.',
  'poe':'Use a Poe API key. The point balance includes plan and add-on points.',
  'huggingface':'Use a fine-grained token with only billing read permission. Personal credits cover multiple Hub products.',
  'huggingface-org':'Use the organization slug and a fine-grained token with only billing read permission for that organization. No personal fallback.',
  'synthetic':'Use a Synthetic API key. Weekly credit replenishment is separate from a full quota reset.',
  'novita':'Use a Novita API key. Available funds are separate from cash, credit limits and outstanding invoices.',
  'fal':'Use a key restricted to billing:usage:read. Only the current account balance is requested.',
  'antigravity-credits':'Use Antigravity CLI 1.5.22 or later with an eligible personal Google AI Pro or Ultra login. This runs /credits in print mode separately from model quotas. The CLI may start your configured MCP servers. If credits are disabled, a balance may be unavailable.',
  'ollama-cloud':'Use an Ollama Cloud API key. Included usage and purchased USD credit are shown separately.',
  'venice':'Use a VENICE_INFERENCE_KEY_ key with spending restricted. USD, DIEM and bundled credits are separate.',
  'aihubmix':'Sign in to the official AIHubMix CLI first. Its login has management access. ArgusLens runs only me --json to read the identity and USD balance.',
  'qoder':'Sign in to qoder.com to check the base quota. Shared quotas are excluded.',
  'qoder-cn':'Sign in to qoder.com.cn to check the base quota. Shared quotas are excluded.',
  'stepfun':'Sign in to StepFun China to check rolling windows or subscription credit remaining. Top-ups are excluded.',
  doubao:'Sign in to Doubao China for personal membership windows. Enterprise, promotional and Volcengine Ark quotas are separate.',
  'workbuddy':'Sign in to WorkBuddy China to check credit packages. Shared CodeBuddy credits appear here once.',
  bailian:'Sign in to Bailian (China) in a private window. This console session can have wider access. ArgusLens requests only your profile and Coding Plan. Closing ArgusLens, pausing or disconnecting clears the session. No API key is needed.',
  'meta-muse':'Sign in with muse login in Muse Code 1.4.20 or later. This runs muse usage --json to read the current coding allowance. Muse web and API spending are separate.',
  'trae-cn':'Sign in to TRAE China. This checks the personal credit summary using a temporary web session. No IDE token or device identifier is required.',
  grok:'Sign in to Grok Build. Version 2 uses grok usage --json. Version 1 uses the current .grok/auth.json login to read SuperGrok billing from Grok. This weekly reading takes priority over the shared Cursor pool.',
  antigravity:'Sign in to Antigravity CLI 1.5.22 or later. This runs agy usage --json for model groups. Connect Antigravity Model Credits separately for the credit balance.',
  'ark-coding-plan':'Sign in with arkcli auth login volc-sso. This runs arkcli usage plan for your personal Coding Plan. Team seats and API spending are excluded.',
  kiro:'Sign in to Kiro CLI. Allow the current login in data.sqlite3 to request base credit usage from AWS CodeWhisperer. Bonus credits and overages are excluded. Renew expired sessions in Kiro.',
  windsurf:'Allow the editor login in state.vscdb to check visible quotas and extra usage balance. Devin Desktop takes priority over Windsurf. Renew expired sessions in the editor.'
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
  useEffect(()=>{
    if(loggingIn)return ()=>{void api.cancelLogin()}
  },[loggingIn,api])
  const [remove,confirmRemoval]=useState(false)
  async function scan(){
    setLoading(true)
    try{
      const result=await api.discover()
      if(result==='failed')throw Error()
      setData(result)
    }catch{setData({...empty,warnings:['discovery']})}
    finally{setLoading(false)}
  }
  useEffect(()=>{scan()},[])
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
    const state=hidden??(optional&&!dashboard.enabledClients?.[monitor.id]?'canConnect':accountState(monitor,saved,meter,entry.sources.size>0))
    const category=state==='pendingCheck'||state==='checkFailed'?'needsAttention':state
    const models=accountModels(entry.models,meter?.rows?.[0]?.models)
    const method=connectionMethod(monitor)
    const detected=entry.sources.size>0||localAccount(monitor,meter)
    return {...entry,hidden,models,meter,saved,state,category,method,detected} as const
  }).sort((a,b)=>Number(b.state==='connected')-Number(a.state==='connected')||
    Number(!!b.monitor)-Number(!!a.monitor)||a.name.localeCompare(b.name))
  const query=search.trim().toLowerCase()
  const item=entries.find(e=>e.uid===selected)
  function open(uid?:string){
    clear()
    confirmRemoval(false)
    select(uid)
  }
  const failedAction=msg&&['loginFailed','failed','encryptionError','languageError','permissionDenied','invalidKey','invalidReading','tooManyChecks','checkKey','clientUnavailable','clientSignedOut','cursorExpired','cursorUnavailable','harnessSignedOut','harnessUnavailable','noReadings'].includes(msg)
  const feedback=msg&&<p className={'dialog-message'+(failedAction?' quotaEmpty':'')} role="status" title={t(msg)}>{t(msg)}</p>
  if(item){
    const {name,monitor,meter,saved,models,state,sources,provider}=item
    const optional=monitor&&('optIn' in monitor||'sessionOnly' in monitor)
    const enabled=optional&&dashboard.enabledClients?.[monitor.id]===true
    const xai=monitor?.id==='xai'
    const pause=item.hidden?item.hidden==='monitorPaused':enabled||saved||meter?.cursorEnabled||state==='connected'
    const controls=(monitor||sources.size>0||item.hidden)&&<div className="monitor-control">
      <small>{t(pause?'monitorScope':'ignoreScope')}</small>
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
    const missing=meter?.error==='codexMissing'||step==='Get-AppxPackage'||step==='launch'
    const canLogin=router?!saved:cli&&!missing&&(!meter||meter.error||!meter.rows&&!meter.notice)
    return <>
      <div className="connection-tools">
        <button disabled={busy} onClick={()=>open()}>{t('back')}</button>
        <b className="provider-title" title={name}>{name}</b>
        <StatusBadge state={state} t={t}/>
      </div>
      <div className="connection-scroll connection-detail" key={item.uid}>
        <small>{item.method&&item.method+' · '}{provider} · {dashScope?'Model rate limits':t(monitor?.metric||'noQuotaSupport')} {meter?.at?' · '+time(meter.at):''}</small>
        {controls}
        {item.hidden?feedback:<>
        {!monitor&&feedback}
        {loggingIn?<div role="status">
          <p>{t('loginWaiting')}</p>
          <button onClick={()=>api.cancelLogin()}>{t('cancel')}</button>
        </div>:canLogin&&monitor&&<>
          <button className="primary account-login" disabled={busy||remove} onClick={async()=>{
            clear()
            setLoggingIn(true)
            try{await act('accountLogin',monitor.id)}finally{setLoggingIn(false)}
          }}>{t('loginButton').replace('{name}',name)}</button>
          <p>{t(router?'routerConsent':'clientConsent')}</p>
        </>}
        {optional&&<>
          <p>{instructions[monitor.id]}</p>
          {'sessionOnly' in monitor&&monitor.id!=='bailian'&&<p>Use the private window. This session can have wider access. Close it to cancel if sign-in fails. Pausing, disconnecting or quitting clears the session.</p>}
          <p>Checks run every minute until you pause or disconnect. Readings stay on this desktop. No prompts are sent.</p>
        </>}
        {monitor?.id==='gemini'&&<p>Google AI Pro and Ultra usage in Gemini Apps is unavailable here. Use Google Antigravity for its separate coding quotas.</p>}
        {xai&&<p>Use an xAI team management key with only <code>team-token:endpoint:ListPrepaidBalanceChanges</code>. This checks the API team's prepaid USD balance every minute. Grok subscriptions are separate.</p>}
        {key&&instructions[monitor.id]&&<p>{instructions[monitor.id]}</p>}
        {key&&!router&&!xai&&!instructions[monitor.id]&&<p>{t(monitor.id==='gemini'?'geminiReason':'keyReason')}</p>}
        {router&&saved&&<p>{t('routerExisting')}</p>}
        {monitor&&!key&&!meter&&monitor.id!=='cursor'&&<p>{t('noReadings')}</p>}
        {monitor?.id==='copilot'&&<p>{t('copilotLogin')}</p>}
        {monitor?.id==='kimi-code'&&<p>{t('kimiLogin')}</p>}
        {dashScope&&<p>Use a standard Model Studio API key and workspace ID from the selected region. Limits are maximum rates per model. Check the provider console for credit or plan usage. Coding Plan and Token Plan keys are unsupported.</p>}
        {!dashScope&&monitor?.metric==='connectionOnly'&&<p>{t('connectionHelp')}</p>}
        {meter?.creditError&&<p className="quotaLow">{t('balance')} · {t(meter.creditError)}</p>}
        {monitor?.metric==='subscription'&&key&&monitor.id!=='go'&&!instructions[monitor.id]&&<p>{t('planHelp')}</p>}
        {codex&&meter?.error==='codexMissing'?<>
          <p>{t('codexMissing')}</p>
          <p>{lang==='zh'?<>ChatGPT (Codex) / Codex CLI · {t('clientMissing')}</>:
            <>ChatGPT sign-in alone cannot provide a quota reading. Update the ChatGPT desktop app to use Codex or install the official Codex CLI. Sign in with your ChatGPT account, then choose “{t('clientCheck')}”.</>}</p>
          <button className="codex-setup" onClick={()=>api.openBulletin(codexSetupUrl)}>Codex CLI ↗</button>
        </>:meter?.error&&<p className="quotaEmpty">
          {t(meter.error)}
          {step&&<small> · {[source,step==='apiKey'?t('apiKey'):step,meter.codexTimeout&&displayValue(lang,'timeout')].filter(Boolean).join(' · ')}</small>}
        </p>}
        {monitor&&meter?.identity&&<strong>{meter.identity}</strong>}
        {meter?.notice&&<p>{t(meter.notice)}</p>}
        {monitor?.id==='cursor'&&<p>The X Subscription shares a weekly pool with Grok. A current weekly Grok Build reading takes priority here. Pause Grok Build to use the Cursor account instead.</p>}
        {monitor?.id==='cursor'&&(!meter?.cursorEnabled||meter.error)&&<button className="primary" disabled={busy} onClick={()=>act('cursorConnect')}>{t('cursorConnect')}</button>}
        {monitor?.id==='cursor'&&meter?.cursorEnabled&&<button disabled={busy} onClick={()=>act('cursorDisconnect')}>{t('cursorDisconnect')}</button>}
        {monitor?.id==='cursor'&&<button onClick={()=>api.openBulletin('https://cursor.com/dashboard?tab=usage')}>{t('cursorUsage')} ↗</button>}
        {monitor?.id==='harness'&&meter?.profileUnavailable&&<>
          <p className="quotaLow">Wallet verified. {meter.profileBlock==='blocked'?'CloudFront returned HTTP 403 for the profile request.':
            meter.profileBlock==='challenge'?'The profile request requires browser verification.':'The account profile is unavailable.'}</p>
          {meter.previousContact&&<p>Last known contact · {meter.previousContact.value} · {time(meter.previousContact.at)}</p>}
          {meter.profileBlock&&<p>ArgusLens retries the profile after 15 minutes. Choose “{t('clientCheck')}” to retry now.</p>}
        </>}
        {monitor?.auth==='desktop'&&<p>{t('harnessHelp')}</p>}
        {codex&&!missing&&<p>{meter?.error==='noQuotaSupport'?'ChatGPT · '+t('subscription'):t('codexMonitorHelp')}</p>}
        {monitor&&'help' in monitor&&<p>{t(monitor.help)}</p>}
        {monitor?.id==='claude-code'&&<details><summary>statusLine · settings.json</summary>
          <textarea readOnly rows={6} style={{width:'100%'}} value={claudeSettings} onFocus={e=>e.target.select()}/>
        </details>}
        {key&&<form id="account-key" onSubmit={async event=>{
          event.preventDefault()
          const form=event.currentTarget
          const data=new FormData(form)
          const input=String(data.get('key')||'').trim()
          const workspace=String(data.get('workspace')||'').trim()
          if((dashScope||organization)&&!!workspace!==!!input){
            const field=form.querySelector<HTMLInputElement>(input?'#workspace-id':'#monitor-key')!
            field.setCustomValidity(organization?'Enter the organization and token together.':'Enter both the workspace ID and the API key.')
            field.reportValidity()
            field.setCustomValidity('')
            return
          }
          form.reset()
          await act(input?'save':'sync',input?{id:monitor.id,key:input,...((dashScope||organization)&&{workspace})}:monitor.id)
        }}>
          {saved&&!busy&&!remove&&<SavedKey api={api} id={monitor.id} t={t}/>}
          {organization&&<>
            <label htmlFor="workspace-id">Organization</label>
            <input id="workspace-id" name="workspace" required={!saved} autoComplete="off" maxLength={96} disabled={busy||remove}/>
          </>}
          {dashScope&&<>
            <label htmlFor="workspace-id">Workspace ID</label>
            <input id="workspace-id" name="workspace" required={!saved} autoComplete="off" pattern="llm-[a-z0-9]{1,59}"
              placeholder="llm-…" disabled={busy||remove}/>
          </>}
          <label htmlFor="monitor-key">{saved&&t('edit')+' '}{xai?'Read-only team key':t('apiKey')}</label>
          <input id="monitor-key" name="key" type="password" autoComplete="off" disabled={busy||remove}
            required={!saved} pattern={xai?'xai-[a-zA-Z0-9_\\-]{16,256}':'.*\\S.*'} placeholder={t(saved?'keepSavedKey':'enterKey')}/>
          <small>{xai?'Encrypted locally after a successful check. Never enter a full-access key.':t('keyPrivacy')}</small>
        </form>}
        {monitor?.id==='openai-api'&&<OpenAICredits display={{time,clock}} compact open={api.openBulletin} preview={api.previewGrants}/>}
        {!monitor&&<p>{t('noMonitor')}</p>}
        </>}
        <small>{[...Array.from(sources,t),...(item.online?['Models.dev']:[])].join(' · ')}</small>
        <ModelList models={models} access={meter?.rows?.[0]?.models?meter.rows[0]:undefined}
          initial={matchesProvider(item,query)?'':search} t={t} number={number}/>
      </div>
      {!item.hidden&&monitor&&<div className="form-actions">
        {remove?<>
          <span>{t('confirmKeyRemoval').replace('{name}',name)}</span>
          <button onClick={()=>confirmRemoval(false)}>{t('cancel')}</button>
          <button className="quotaEmpty" onClick={()=>{confirmRemoval(false);act('save',{id:monitor.id,remove:true})}}>{t('removeKey')}</button>
        </>:<>
          {feedback}
          {saved&&<button disabled={busy} onClick={()=>{clear();confirmRemoval(true)}}>{t('remove')}</button>}
          {enabled&&<button disabled={busy} onClick={()=>act('monitoring',{uid:item.uid,state:'disconnect'})}>Disconnect</button>}
          {optional&&!enabled?<button className="primary" disabled={busy} onClick={()=>act('monitoring',{uid:item.uid,state:'connect'})}>Connect and sync</button>:key?<button className="primary" disabled={busy} form="account-key">{t('save')}</button>:
            <button className="primary" disabled={busy} onClick={()=>act('sync',monitor.id)}>{t(monitor.id==='cursor'?'sync':'clientCheck')}</button>}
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
          {[e.method,(!e.method||e.models.size>0)&&t(e.models.size===1?'oneModel':'modelCount').replace('{count}',compactCount(e.models.size)),
            e.detected&&e.method!=='Local sign-in'&&t('localDetection'),e.online&&'Models.dev'].filter(Boolean).join(' · ')}
        </small></span>
        <StatusBadge state={e.state} t={t}/>
        <span>{t(e.monitor?.metric||'noQuotaSupport')}</span>
        <b>{t(!e.monitor?'providerView':e.state==='canConnect'?'connect':'manage')} ›</b>
      </button>)}
      {!results.length&&<p>{loading?t('checking'):t(!query&&filter==='excludedMonitors'?'noExcluded':!query&&filter==='canConnect'?'noAvailableMonitors':!query&&filter==='detectedOnly'?'noDetectedProviders':'noProviderMatches')}</p>}
    </div>
    <div className="form-actions">
      {feedback??<span>{data.warnings.length?t('unavailableSources').replace('{sources}',data.warnings.map(w=>
        w==='history'||w==='discovery'?t(w):w).join(' / ')):t(filter==='detectedOnly'?'detectedHint':'providerHint')}</span>}
      <button disabled={loading} onClick={scan}>{loading?t('checking'):t('rescan')}</button>
    </div>
  </>
}
