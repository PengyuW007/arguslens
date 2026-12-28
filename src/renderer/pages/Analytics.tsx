// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useMemo,useState} from 'react'
import {compactCount,formatMoney,percentage,formatNumber} from '../../shared/count'
import type {Lens} from '../../shared/ipc'
import {measure,ranges,sources,type Activity,type Analysis,type Measurement,type RangeDays} from '../../shared/usage'
import type {Display} from '../display'
import {useUsageNumbers} from './UsageNumber'
import {HistoryWarning,Trends,useTrend,type useTrendSelection} from './Trends'

const metrics=['usd','tokens','calls','cache'] as const
const projectMetrics=['usd','tokens','calls','seconds'] as const
type Metric=typeof metrics[number]
type MeasureKey=Metric|'seconds'
type Props={
 api:Lens,ui:Display,busy:boolean,catalogAt:number,selection:ReturnType<typeof useTrendSelection>,
 showTrends:boolean,setTrends:(next:boolean)=>void,origin:0|1|null,back:()=>void
}
function value(m:MeasureKey,row:Measurement){
 if(m==='cache')return row.inputVolume?100*row.cacheRead/row.inputVolume:null
 if(m==='usd')return row.recorded+row.catalogPrice?row.usd:null
 if(m==='seconds')return row.timed?row.elapsed/row.timed/1000:null
 return row[m]
}
function label(ui:Display,m:MeasureKey,n:number|null){
 if(m==='cache')return percentage(n,true)
 if(n===null)return '—'
 if(m==='usd')return '$'+formatMoney(n)
 return m==='seconds'?ui.t('durationSeconds').replace('{n}',compactCount(n)):compactCount(n)
}

function summarize(result:Analysis,provider:string){
 const selected=result.rows.filter(r=>!provider||r.provider===provider)
 const rows=selected.filter(r=>r.day)
 const days=Map.groupBy(rows,r=>r.day)
 const daily=result.days.map(day=>({day,...measure(days.get(day)??[])}))
 const projects=Array.from(Map.groupBy(rows,r=>r.project),([name,items])=>({
   name,items,...measure(items)
 }))
 return {daily,rows,projects,total:measure(rows),previous:measure(selected.filter(r=>!r.day))}
}

type Daily=ReturnType<typeof summarize>['daily']
const formats=['csv','json'] as const
function download(daily:Daily,ui:Display,format:typeof formats[number]){
 const {t,clock:{zone}}=ui
 const rows=daily.map(r=>({
   date:r.day,estimatedUsd:value('usd',r),tokens:r.tokens,calls:r.calls,averageSeconds:value('seconds',r),
   timedCalls:r.timed,pricedCalls:r.recorded+r.catalogPrice,planCalls:r.subscription,unpricedCalls:r.unpriced
 }))
 let file:Blob
 if(format==='json'){
   file=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'})
 }else{
   const headings=[t('usageDate'),t('estimatedCost'),t('usageTokens'),t('usageCalls'),t('averageSeconds'),
     t('timedCalls'),t('pricedCalls'),t('planCalls'),t('unpricedCalls')]
   const csv=[headings.join(','),...rows.map(row=>Object.values(row).join(','))].join('\r\n')
   file=new Blob([ui.lang==='zh'?'\uFEFF':'',csv],{type:'text/csv;charset=utf-8'})
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file)
 a.download='ArgusLens-'+daily[0].day+'-'+daily.at(-1)!.day+'-'+zone.replaceAll('/','-')+'.'+format
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function ExportMenu({ui,daily}:{ui:Display,daily?:Daily}){
 const title=ui.t('analyticsExport')
 return <>
   <button className="export-trigger" popoverTarget="export-formats" title={title} aria-label={title} disabled={!daily}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
       <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>
     </svg>
     <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3h8L5 7z" fill="currentColor"/></svg>
   </button>
   {daily&&<div id="export-formats" popover="auto" role="group" aria-label={title}>
     {formats.map(format=><button key={format} popoverTarget="export-formats" popoverTargetAction="hide"
       onClick={()=>download(daily,ui,format)}>
       <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
         <path d={format==='csv'?'M2 3h16v14H2zM2 8h16M2 12.5h16M8 8v9':'M8 2Q5 2 5 5v2q0 3-3 3 3 0 3 3v2q0 3 3 3M12 2q3 0 3 3v2q0 3 3 3-3 0-3 3v2q0 3-3 3'}/>
       </svg>
       {ui.t('exportFormat').replace('{format}',format.toUpperCase())}
     </button>)}
   </div>}
 </>
}

function Chart({daily,metric,title,ui}:{ui:Display,daily:Daily,metric:Metric,title:string}){
 const [index,focus]=useState<number>()
 const points=daily.map(r=>value(metric,r))
 const max=Math.max(...points.map(n=>n??0))
 const x=(i:number)=>100*i/(daily.length-1)
 const y=(n:number)=>max?100-100*n/max:100
 const active=index??daily.length-1
 const point=daily[active]
 const segments:string[]=[]
 points.forEach((n,i)=>{
   if(n===null)return
   const pair=x(i)+','+y(n)
   if(points[i-1]==null)segments.push(pair)
   else segments[segments.length-1]+=' '+pair
 })
 return <article className="analysis-chart">
   <div className="page-title"><h3>{title}</h3><span>{point.day}　<b>{label(ui,metric,points[active])}</b></span></div>
   <div className="plot" onMouseLeave={()=>focus(undefined)} onBlur={()=>focus(undefined)}>
     {[0,1,2,3].map(i=><small key={i} style={{top:i*100/3+'%'}}>{max||i===3?label(ui,metric,max*(3-i)/3):''}</small>)}
     <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
       <defs><linearGradient id="analysis-fill" x2="0" y2="1">
         <stop stopColor="currentColor" stopOpacity=".28"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
       </linearGradient></defs>
       {segments.map((segment,i)=>{
         const from=segment.split(',')[0],to=segment.split(' ').at(-1)!.split(',')[0]
         return <g key={i}>
           <polygon fill="url(#analysis-fill)" points={from+',100 '+segment+' '+to+',100'}/>
           <polyline points={segment} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
         </g>
       })}
     </svg>
     {daily.map((r,i)=>{
       const n=points[i]
       return <React.Fragment key={r.day}>
         {n!==null&&<i className={i===active?'highlight':''} style={{left:x(i)+'%',top:y(n)+'%'}}/>}
         <button style={{left:x(i)+'%',width:(i===0||i===daily.length-1?50:100)/(daily.length-1)+'%'}} aria-label={r.day+' '+label(ui,metric,n)}
           onFocus={()=>focus(i)} onMouseEnter={()=>focus(i)} onClick={()=>focus(i)}/>
       </React.Fragment>
     })}
     <div>{Array.from({length:7},(_,i)=><small key={i}>{daily[Math.round(i*(daily.length-1)/6)].day.slice(5)}</small>)}</div>
   </div>
 </article>
}

const colors=['var(--accent)','#78aafa','#b19af8','#f1bd70','#62778c']
function Distribution({rows,ui,metric,providers=false}:{rows:Activity[],ui:Display,metric:Metric,providers?:boolean}){
 const models=useMemo(()=>Array.from(Map.groupBy(rows,r=>providers?r.provider:r.model),([id,items])=>({name:providers?sources.get(id)?.name??id:id,...measure(items)})),[rows,providers])
 const sum=measure(models)
 const key=metric==='cache'||!sum[metric]?'calls':metric
 const sorted=models.filter(m=>m[key]>0).sort((a,b)=>b[key]-a[key])
 const slices=sorted.slice(0,5).map(m=>({name:m.name||'—',amount:m[key]}))
 if(sorted.length>5)slices[4]={name:ui.value('other'),amount:measure(sorted.slice(4))[key]}
 let end=0
 const stops=slices.map(({amount},i)=>{
   const start=end
   end+=amount*100/sum[key]
   return colors[i]+' '+start+'% '+end+'%'
 })
 const unit=ui.t(key==='usd'?'usageCost':key==='calls'?'usageCalls':'usageTokens')
 if(providers)return <article className="analysis-providers">
   <div className="page-title"><h3>{ui.t('providerShare')}</h3><small>{unit}</small></div>
   {slices.map((s,i)=><div key={i} className="share-row" title={s.name+' · '+label(ui,key,s.amount)}>
     <div><span>{s.name}</span><b>{percentage(s.amount*100/sum[key])}</b></div>
     <div className="progress-track"><span style={{width:s.amount*100/sum[key]+'%',background:colors[i]}}/></div>
   </div>)}
   {key==='usd'&&<small>{ui.t('usageNotPriced')}</small>}
 </article>
 return <article className="analysis-models">
   <div className="page-title"><h3>{ui.t('models')}</h3><small>{unit}</small></div>
   <div className="model-split">
     <div className="model-ring" style={{background:'conic-gradient('+stops.join(',')+')'}}><b>{compactCount(sorted.length)}</b></div>
     <div>{slices.map((s,i)=><div key={i} title={s.name+' · '+label(ui,key,s.amount)}>
       <i style={{background:colors[i]}}/><span>{s.name}</span><b>{percentage(s.amount*100/sum[key])}</b>
     </div>)}</div>
   </div>
 </article>
}

function Projects({projects,metric,ui}:{projects:ReturnType<typeof summarize>['projects'],metric:Metric,ui:Display}){
 const [all,expand]=useState(false)
 const sorted=projects.toSorted((a,b)=>(value(metric,b)??-1)-(value(metric,a)??-1)||b.calls-a.calls)
 const cells=(r:Measurement)=>projectMetrics.map(m=><span key={m} data-active={m===metric} title={formatNumber(value(m,r),m==='usd'?'money':'count','detail')}>{label(ui,m,value(m,r))}</span>)
 return <article className="analysis-projects">
   <div className="page-title"><h3>{ui.t('projects')} · {compactCount(projects.length)}</h3>
     {projects.length>5&&<button onClick={()=>expand(!all)}>{ui.t(all?'topProjects':'allProjects')}</button>}
   </div>
   <div className="project-line"><small>{ui.t('projectDirectory')}</small><small>{ui.t('usageCost')}</small><small>{ui.t('usageTokens')}</small><small>{ui.t('usageCalls')}</small><small>{ui.t('averageTime')}</small></div>
   {sorted.slice(0,all?undefined:5).map(r=><details key={r.name}>
     <summary className="project-line"><span title={r.name}>{r.name.split(/[\\/]/).filter(Boolean).at(-1)||r.name||ui.t('unknownDirectory')}</span>{cells(r)}</summary>
     <small>{r.name||ui.t('unknownDirectory')} · {ui.t('cacheHitRate')} {label(ui,'cache',value('cache',r))} · {ui.t('projectTimed').replace('{n}',ui.number(r.timed))} · {ui.t('projectPriced').replace('{n}',ui.number(r.recorded+r.catalogPrice))}</small>
     {Array.from(Map.groupBy(r.items,item=>JSON.stringify([item.provider,item.model])),([key,items])=>
       <div className="project-line" key={key}><span>{items[0].provider} / {items[0].model||'—'}</span>{cells(measure(items))}</div>)}
   </details>)}
 </article>
}

function Heatmap({result,provider,ui}:{result:Analysis,provider:string,ui:Display}){
 const bins=useMemo(()=>{
   const counts=Array<number>(168).fill(0)
   for(const group of result.activity){
     if(!provider||group.provider===provider)group.hours.forEach((count,i)=>counts[i]+=count)
   }
   return counts
 },[result,provider])
 const [chosen,choose]=useState<number>()
 const [hover,preview]=useState<number>()
 const peak=Math.max(...bins)
 const active=chosen??bins.indexOf(peak)
 const weekday=new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{weekday:'short',timeZone:'UTC'})
 const days=Array.from({length:7},(_,i)=>weekday.format(Date.UTC(2024,0,i+1)))
 const hour=(n:number)=>String(n).padStart(2,'0')
 const describe=(i:number)=>days[Math.floor(i/24)]+' '+hour(i%24)+':00–'+hour(i%24+1)+':00 · '+ui.t('usageCalls')+' '+ui.number(bins[i])
 function move(e:React.KeyboardEvent<HTMLButtonElement>,i:number){
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[e.key]
   if(delta===undefined)return
   e.preventDefault()
   const next=Math.min(167,Math.max(0,i+delta))
   e.currentTarget.parentElement?.querySelectorAll('button')[next].focus()
 }
 return <article className="analysis-heat">
   <div className="page-title"><h3>{ui.t('activityGrid')}</h3><b>{describe(hover??active)}</b></div>
   <div className="heat-grid" role="group" aria-label={ui.t('activityHelp')} onMouseLeave={()=>preview(undefined)}>
     <span/>{bins.slice(0,24).map((_,h)=><small key={h}>{hour(h)}</small>)}
     {bins.map((count,i)=><React.Fragment key={i}>
       {i%24===0&&<small>{days[i/24]}</small>}
       <button tabIndex={active===i?0:-1} aria-label={describe(i)} aria-pressed={active===i}
         style={{background:'color-mix(in srgb,var(--accent) '+(peak?count*100/peak:0)+'%,#213142)'}}
         onMouseEnter={()=>preview(i)} onFocus={()=>{preview(undefined);choose(i)}} onClick={()=>choose(i)} onKeyDown={e=>move(e,i)}/>
     </React.Fragment>)}
   </div>
   <small>{ui.t('activityHelp')} · {ui.clock.zone}</small>
 </article>
}

export function Analytics(props:Props){
 const {api,ui,busy,catalogAt,selection,showTrends,setTrends,origin,back}=props
 const {t}=ui
 const [range,setRange]=useState<RangeDays>(30)
 const {provider,filter}=selection
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,showTrends?'trends':'overview')
 const [metric,select]=useState<Metric>('usd')
 const result=useTrend(api,range,busy||showTrends,catalogAt,ui.clock)
 const summary=useMemo(()=>result&&summarize(result,provider),[result,provider])
 const providers=useMemo(()=>new Set([...(result?.rows.map(r=>r.provider)??[]),...(provider?[provider]:[])]),[result,provider])
 const titles={usd:t('estimatedCost'),tokens:t('usageTokens'),calls:t('modelCalls'),cache:t('cacheHitRate')}
 const current=summary?.total
 const active=current&&value(metric,current)===null?'tokens':metric
 return <div className="analytics-page" ref={root}>
   <output ref={hint} className="number-hint" hidden/>
   <div className="page-title">
     <div className="analysis-heading">
       {origin!==null&&<button className="analytics-back" onClick={back}>‹ {t('back')}{' · '}{t(origin?'quota':'taskAnalysis')}</button>}
       <h2>{t('analytics')}</h2>
     </div>
     {!showTrends&&<div className="trend-tools">
       <select aria-label={t('usageProvider')} value={provider} onChange={e=>filter(e.target.value)}>
         <option value="">{t('monitoredProviders')}</option>
         {[...providers].sort().map(p=><option key={p} value={p}>{sources.get(p)?.name??p}</option>)}
       </select>
       <div className="languages" role="group" aria-label={t('analyticsRange')}>
         {ranges.map(n=><button key={n} aria-pressed={range===n} onClick={()=>setRange(n)}>{t('analyticsDays').replace('{n}',String(n))}</button>)}
       </div>
       <ExportMenu ui={ui} daily={summary?.total.calls&&!result?.error&&!result?.historyErrors?.length?summary.daily:undefined}/>
     </div>}
   </div>
   <div className="quota-switch analysis-tabs" role="group" aria-label={t('view')}>
     <button aria-pressed={!showTrends} onClick={()=>setTrends(false)}>{t('usageOverview')}</button>
     <button aria-pressed={showTrends} onClick={()=>setTrends(true)}>{t('trends')}</button>
   </div>
   {!showTrends&&<HistoryWarning result={result} ui={ui}/>}
   {showTrends?<Trends {...{api,ui,busy,catalogAt,selection}}/>:!summary||!result?<article className="empty" role="status">{result===null?t('unavailableSources').replace('{sources}',t('history')):t('loading')}</article>:
   !summary.total.calls?<article className="empty">{t('noUsage')}</article>:<>
     <div className="analysis-metrics">{metrics.map(m=>{
       const n=value(m,summary.total),prior=value(m,summary.previous)
       const change=n===null||prior===null?null:m==='cache'?n-prior:prior?(n-prior)*100/prior:null
       const delta=change===null?'—':(change>0?'+':'')+(m==='cache'?t('rateChange').replace('{n}',ui.number(Number(change.toFixed(2)))):percentage(change))
       const coverage=m==='usd'?summary.total.recorded+summary.total.catalogPrice:null
       return <button key={m} disabled={n===null} aria-pressed={active===m} onClick={()=>select(m)}>
         {titles[m]}<b>{label(ui,m,n)}</b>
         <small title={m==='cache'?t('cacheHitHelp'):m==='usd'?t('pricedCoverage'):undefined}>
           {change===null?'—':t('analyticsCompare').replace('{n}',String(range)).replace('{change}',delta)}
           {coverage!==null&&<span>{compactCount(coverage)} / {compactCount(summary.total.calls)}</span>}</small>
       </button>
     })}</div>
     <div className="analysis-grid">
       <Chart ui={ui} key={range} daily={summary.daily} metric={active} title={t('daily')+' · '+titles[active]}/>
       <Distribution rows={summary.rows} ui={ui} metric={active}/>
       <Projects projects={summary.projects} ui={ui} metric={active}/>
       <Distribution rows={summary.rows} ui={ui} metric={active} providers/>
       <Heatmap ui={ui} result={result} provider={provider}/>
     </div>
     <small>{t('estimateHelp')} {t('sharedHelp')}</small>
   </>}
 </div>
}
