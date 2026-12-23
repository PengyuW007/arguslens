import React,{useEffect,useRef} from 'react'
import {displayValue,quotaStatus,type Message} from '../../shared/i18n'
import {expandedQuota,quotaLevel} from '../quota-view'
import type {useQuotaPreferences} from '../hooks/useQuotaPreferences'
import type {Action} from '../../shared/ipc'
import type {Display} from '../display'

const brands=['OpenCode Go','Codex','DeepSeek API']

export type Settings='accounts'|'routing'|null

export function Quota({d,ui,views,settings,showSettings,busy,msg,act}:{
 d:any,ui:Display,views:ReturnType<typeof useQuotaPreferences>,
 settings:Settings,showSettings:(next:Settings)=>void,
 busy:boolean,msg?:Message,act:(key:Action,value?:unknown)=>void
}){
 const {lang,t,time,number}=ui
 const {layout,switchLayout,preferences,expand}=views
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 function period(row:any){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return row.period?t(row.period):row.title||''
 }
 const meters:any[]=d.meters||[]
 const names=brands.filter((_,i)=>meters[i]?.rows?.length&&!meters[i].error)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const anyOpen=names.some(isOpen)
 function percent(n:number){
   return <span className={'quota-value '+(quotaLevel(n)||'')}>
     <span className="progress-track"><span style={{width:Math.max(0,Math.min(100,n))+'%'}}/></span>
     <b>{number(n)}%</b>
   </span>
 }
 function rowStatus(row:any){
   const level=quotaLevel(row.value)
   return level&&(!row.state||row.state==='ok')?t(level):quotaStatus(lang,row.state)
 }
 function meterGroup(m:any,i:number){
   const name=brands[i],balance=name==='DeepSeek API'
   const rows=m.error?[]:m.rows||[]
   const open=rows.length>0&&isOpen(name)
   const limiting=rows.find((r:any)=>r.value===m.left)||rows[0]
   const level=balance?m.left?null:'noBalance':quotaLevel(m.left)
   const state=m.error?t(m.error):!limiting?t('checking'):level?t(level):quotaStatus(lang,limiting.state)
   const badge=<span className={'quota-state '+(m.error?'quotaEmpty':limiting?level||'good':'')}>{state}</span>
   if(layout==='cards')return <article key={name} className="quota-card">
     <div className="panel-heading"><h3>{name}</h3>{badge}</div>
     <small>{t(balance?'monitorOnly':'subscription')}</small>
     {!limiting?<div className="card-total">—</div>:balance?rows.map((r:any,j:number)=>
       <div key={j}>
         <div className="card-total"><small>{r.currency}</small>{r.value}</div>
         <div className="card-period">{t('paid')}<b>{r.paid}</b></div>
         <div className="card-period">{t('bonus')}<b>{r.bonus}</b></div>
       </div>):<>
       <div className="card-total">{percent(m.left)}<small>{t('remaining')}</small></div>
       {rows.map((r:any,j:number)=><div key={j} className="card-period">
         <span>{period(r)}<small>{rowStatus(r)}</small></span>
         <b className={quotaLevel(r.value)||undefined}>{number(r.value)}%</b>
         <small>{t('reset')} {time(r.reset)}</small>
       </div>)}
     </>}
     <small className="card-check">{t('lastCheck')}<span>{time(m.at)}</span></small>
   </article>
   return <section className="quota-group" key={name}>
     <button className="quota-line quota-summary" disabled={!rows.length} aria-expanded={open} onClick={()=>expand([name],!open)}>
       <b><span aria-hidden="true">{rows.length?open?'⌄':'›':'·'}</span>{name}</b>
       {!limiting?<span>—</span>:balance?<b>{rows.map((r:any)=>r.currency+' '+r.value).join(' · ')}</b>:percent(m.left)}
       <span>{balance?t('monitorOnly'):limiting?period(limiting):'—'}</span>
       {badge}
       <span>{time(m.at)}</span>
     </button>
     {open&&rows.map((r:any,j:number)=>balance?
       <div className="quota-line quota-detail" key={j}><span>{r.currency}</span><b>{r.value}</b><span>{t('paid')} {r.paid}</span><span>{t('bonus')} {r.bonus}</span></div>:
       <div className="quota-line quota-detail" key={j}><span>{period(r)}</span>{percent(r.value)}<span>{time(r.reset)}</span><span className={quotaLevel(r.value)||undefined}>{rowStatus(r)}</span></div>)}
   </section>
 }
 return <div className="quota-page">
     <div className="page-title"><h2>{t('quota')}</h2>
       <div className="quota-switch" role="group" aria-label={t('view')}>
         {(['cards','list'] as const).map(view=><button key={view} aria-pressed={layout===view} onClick={()=>switchLayout(view)}>
           <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
             <path d={view==='cards'?'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z':'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'}/>
           </svg>{t(view)}
         </button>)}
       </div>
       <div className="quota-actions">
         {layout==='list'&&<button className="expand-all" disabled={!names.length} onClick={()=>expand(names,!anyOpen)}>{t(anyOpen?'collapseAll':'expandAll')}</button>}
         <button className="primary" onClick={()=>{showSettings('accounts')}}>{t('accountSettings')}</button>
         <button onClick={()=>{showSettings('routing')}}>{t('routeSettings')}</button>
       </div>
     </div>
     {layout==='cards'?<div className="quota-cards">
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </div>:<article className="quota-list">
       <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </article>}
     <small>{t('quotaNote')}</small>
     {settings&&<dialog ref={dialog} className="settings" aria-labelledby="settings-title" onClose={()=>showSettings(null)}>
       <div className="panel-heading"><h2 id="settings-title">{t(settings==='accounts'?'accountSettings':'routeSettings')}</h2>
         <button aria-label={t('close')} onClick={()=>dialog.current?.close()}>×</button>
       </div>
       {settings==='accounts'?<div><p className="help-text">{t('keyHelp')}</p>
         <div className="connection-results">
           {meters.map((m,i)=><div key={brands[i]}><b>{brands[i]}</b>
             <span className={m.error?'quotaEmpty':''}>{m.error?t(m.error):m.rows?.length?displayValue(lang,'ok'):t('checking')}</span>
             <small>{time(m.at)}</small>
           </div>)}
         </div>
         <form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>
           {['go','deepseek'].map((n,i)=>{
             const name=i?'DeepSeek':'Go',label=name+' '+t('apiKey')
             const saved=d.savedKeys?.[n]?t('storedLocally'):undefined
             return <div className="key-row" key={n}>
             <input name={n} type="password" autoComplete="off" placeholder={saved?label+' · '+saved:label} aria-label={label} aria-description={saved}/>
             <label><input type="checkbox" name={'remove'+n}/> {t('remove')} {name} {t('key')}</label>
           </div>})}
           <div className="form-actions"><span>{t('codexCliHelp')}</span><button className="primary" disabled={busy}>{t('save')}</button></div>
         </form>
       </div>:<div><div className="panel-heading"><div><h3>{t('routing')}</h3><small>{t('routeOrder')}</small></div><span className={'tag '+(d.installed?'good':'')}>{t(d.installed?'active':'inactive')}</span></div>
         <p className="help-text">{t('routingHelp')}</p>
         <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
           <label className="free-option"><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> {t('free')}</label>
           <div className="form-actions"><button disabled={busy||d.installed} className="primary">{t('enable')}</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>{t('restore')}</button></div>
         </form>
       </div>}
       {msg&&<p className="dialog-message" role="status">{t(msg)}</p>}
     </dialog>}
   </div>
}
