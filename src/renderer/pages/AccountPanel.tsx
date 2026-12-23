import type {Lens,Action} from '../../shared/ipc'
import React,{useEffect,useState} from 'react'
import {catalog,connectionState,directory,type Discovery} from '../../shared/connections'
import type {Message} from '../../shared/i18n'

const empty:Discovery={configuration:[],history:[],plugin:[],warnings:[]}
const filters=['allProviders','connected','canConnect','needsAttention','detectedOnly','providerDirectory'] as const


export function AccountPanel({api,dashboard,busy,act,t,time,number,clear}:{
  api:Lens,dashboard:any,busy:boolean,act:(action:Action,input?:unknown)=>Promise<void>,
  t:(key:Message)=>string,time:(timestamp:number)=>string,number:(value:number)=>string,clear:()=>void
}){
  const [data,setData]=useState(empty)
  const [loading,setLoading]=useState(true)
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState<typeof filters[number]>('allProviders')
  const [selected,select]=useState<string>()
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
  const entries=directory(data).map(entry=>{
    const {monitor,provider}=entry
    const meter=monitor&&dashboard.meters.find((m:any)=>m.id===monitor.id)
    const saved=!!monitor&&dashboard.savedKeys?.[monitor.id]===true
    const state=!monitor&&!entry.sources.size?'providerDirectory':connectionState(monitor,saved,meter)
    const category=state==='pendingCheck'||state==='checkFailed'?'needsAttention':state
    return {...entry,meter,saved,state,category,name:monitor?.name||catalog.get(provider)||provider} as const
  }).sort((a,b)=>Number(b.state==='connected')-Number(a.state==='connected')||
    Number(!!b.monitor)-Number(!!a.monitor)||a.name.localeCompare(b.name))
  const item=entries.find(e=>e.provider===selected)
  function open(provider?:string){
    clear()
    confirmRemoval(false)
    select(provider)
  }
  if(item){
    const {name,monitor,meter,saved,models,state,sources,provider}=item
    const key=monitor?.auth==='key'
    return <>
      <div className="connection-tools">
        <button disabled={busy} onClick={()=>open()}>{t('back')}</button>
        <b className="provider-title" title={name}>{name}</b>
        <span className="tag">{t(state)}</span>
      </div>
      <div className="connection-scroll connection-detail">
        <small>{provider} · {t(monitor?.metric||'noQuotaSupport')} {meter?.at?' · '+time(meter.at):''}</small>
        {meter?.error&&<p className="quotaEmpty">{t(meter.error)}</p>}
        {monitor?.auth==='cli'&&<p>{t('codexMonitorHelp')}</p>}
        {key&&<form id="account-key" onSubmit={async event=>{
          event.preventDefault()
          const form=event.currentTarget
          const input=String(new FormData(form).get('key')||'').trim()
          form.reset()
          await act(input?'save':'sync',input?{id:monitor.id,key:input}:monitor.id)
        }}>
          <label htmlFor="monitor-key">{name} {t('apiKey')} {saved?' · '+t('storedLocally'):''}</label>
          <input id="monitor-key" name="key" type="password" autoComplete="off" disabled={busy||remove}
            required={!saved} pattern=".*\S.*" placeholder={t(saved?'keepSavedKey':'enterKey')}/>
          <small>{t('keyPrivacy')}</small>
        </form>}
        {!monitor&&<p>{t('noMonitor')}</p>}
        <h3>{t('models')} ({number(models.size)})</h3>
        <small>{sources.size>0&&Array.from(sources,t).join(' / ')+' · '}{t(models.size?'unverifiedModels':'noModels')}</small>
        <ul>{Array.from(models).sort().map(model=><li key={model}>{model}</li>)}</ul>
      </div>
      {monitor&&<div className="form-actions">
        {remove?<>
          <span>{t('confirmKeyRemoval').replace('{name}',name)}</span>
          <button onClick={()=>confirmRemoval(false)}>{t('cancel')}</button>
          <button className="quotaEmpty" onClick={()=>{confirmRemoval(false);act('save',{id:monitor.id,remove:true})}}>{t('removeKey')}</button>
        </>:<>
          {saved&&<button disabled={busy} onClick={()=>confirmRemoval(true)}>{t('remove')}</button>}
          {key?<button className="primary" disabled={busy} form="account-key">{t('save')}</button>:
            <button className="primary" disabled={busy} onClick={()=>act('sync',monitor.id)}>{t('sync')}</button>}
        </>}
      </div>}
    </>
  }
  const query=search.trim().toLowerCase()
  const results=entries.filter(e=>(filter==='allProviders'||filter===e.category)&&
    [e.name,e.provider,...e.models].some(value=>value.toLowerCase().includes(query)))
  return <>
    <div className="connection-tools">
      <input type="search" aria-label={t('providerSearch')} placeholder={t('providerSearch')}
        value={search} onChange={e=>setSearch(e.target.value)}/>
      <button className="primary" onClick={()=>{setSearch('');setFilter('canConnect')}}>+ {t('addConnection')}</button>
    </div>
    <div className="connection-filters">{filters.map(f=>
      <button key={f} aria-pressed={filter===f} className={filter===f?'on':''} onClick={()=>setFilter(f)}>{t(f)} {number(f==='allProviders'?entries.length:entries.filter(e=>e.category===f).length)}</button>)}</div>
    <div className="connection-scroll" key={filter+query}>
      {results.map(e=><button key={e.provider} className="provider-row" onClick={()=>open(e.provider)}>
        <span className="provider-title" title={e.name}><b>{e.name}</b><small>{t(e.models.size===1?'oneModel':'modelCount').replace('{count}',number(e.models.size))}</small></span>
        <span className={e.state==='connected'?'connected':e.state==='checkFailed'?'quotaEmpty':''}>{t(e.state)}</span>
        <span>{t(e.monitor?.metric||'noQuotaSupport')}</span>
        <b>{t(!e.monitor?'providerView':e.state==='canConnect'?'connect':'manage')} ›</b>
      </button>)}
      {!results.length&&<p>{loading?t('checking'):t(!query&&filter==='canConnect'?'noAvailableMonitors':!query&&filter==='detectedOnly'?'noDetectedProviders':'noProviderMatches')}</p>}
    </div>
    <div className="form-actions">
      <span>{data.warnings.length?t('unavailableSources').replace('{sources}',data.warnings.map(w=>
        w==='history'||w==='discovery'?t(w):w).join(' / ')):t(filter==='detectedOnly'?'detectedHint':'providerHint')}</span>
      <button disabled={loading} onClick={scan}>{loading?t('checking'):t('rescan')}</button>
    </div>
  </>
}
