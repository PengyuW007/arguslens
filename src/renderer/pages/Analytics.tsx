// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useMemo,useState} from 'react'
import {compactCount,percentage,formatNumber} from '../../shared/count'
import {Money,Percent,PercentChange} from '../../shared/NumberDetail'
import type {Lens} from '../../shared/ipc'
import {measure,type Activity,type Analysis,type Measurement} from '../../shared/usage'
import type {Display} from '../display'
import {dayCount} from '../../shared/calendar'
import {UsageFilters,providerName,slotLabel,type Filters,type Drill} from './UsageFilters'
import {ExportMenu} from './ExportMenu'
import {UsageNumber,useUsageNumbers} from './UsageNumber'
import {HistoryWarning,Trends,useTrend,type useTrendSelection} from './Trends'
import {usePreference} from '../hooks/useQuotaPreferences'

const projectMetrics=['usd','tokens','calls','seconds'] as const
type Metric='usd'|'tokens'
type MeasureKey=typeof projectMetrics[number]|'cache'
type Props={
 api:Lens,ui:Display,busy:boolean,catalogAt:number,selection:ReturnType<typeof useTrendSelection>,
 showTrends:boolean,setTrends:(next:boolean)=>void,back?:()=>void,
 heat:boolean,setHeat:(next:boolean)=>void,filters:Filters,inspect:(drill:Drill)=>void
}
function value(m:MeasureKey,row:Measurement){
 if(m==='cache')return row.inputVolume?100*row.cacheRead/row.inputVolume:null
 if(m==='usd')return row.recorded+row.catalogPrice?row.usd:null
 if(m==='seconds')return row.timed?row.elapsed/row.timed/1000:null
 return row[m]
}
function label(ui:Display,m:MeasureKey,n:number|null,mode:'compact'|'detail'='compact'){
 if(n===null)return '—'
 if(m==='usd')return '$'+formatNumber(n,'money',mode)
 if(m==='cache')return formatNumber(n,'hitRate',mode)
 if(m==='seconds')return ui.t('durationSeconds').replace('{n}',formatNumber(n,'duration',mode))
 return formatNumber(n,'count',mode)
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
function dailyRows(daily:Daily,ui:Display){
 const {t}=ui
 const rows=daily.map(r=>({
   date:r.day,estimatedUsd:value('usd',r),tokens:r.tokens,calls:r.calls,averageSeconds:value('seconds',r),
   timedCalls:r.timed,pricedCalls:r.recorded+r.catalogPrice,planCalls:r.subscription,unpricedCalls:r.unpriced
 }))
 const headings=[t('usageDate'),t('estimatedCost'),t('usageTokens'),t('usageCalls'),t('averageSeconds'),
   t('timedCalls'),t('pricedCalls'),t('planCalls'),t('unpricedCalls')]
 return {headings,rows}
}

type Inspect=(drill:Drill)=>void
type ChartMode='bar'|'line'|'both'
function Chart({daily,metric,ui,inspect,mode,result,provider}:{ui:Display,daily:Daily,metric:Metric,inspect:Inspect,mode:ChartMode,result:Analysis,provider:string}){
 const hourly=daily.length===1&&Array.isArray(result.hourly)
 const day=daily[0].day
 const currentHour=Number(new Intl.DateTimeFormat('en-US',{timeZone:ui.clock.zone,hour:'2-digit',hourCycle:'h23'}).format(result.at))
 const rows=hourly?Array.from({length:24},(_,hour)=>({day,...measure(result.hourly!.filter(r=>r.hour===hour&&(!provider||r.provider===provider))),hour})):
   daily.map(row=>({...row,hour:undefined}))
 const peak=Math.max(0,...rows.map(row=>value(metric,row)??0))
 const crossYear=!hourly&&daily[0].day.slice(0,4)!==daily.at(-1)!.day.slice(0,4)
 const step=hourly?3:Math.ceil(rows.length/(crossYear?9:14))
 const point=(n:number)=>peak?100-n*100/peak:100
 const segments:string[]=[]
 let segment:string[]=[]
 rows.forEach((row,i)=>{
   const n=value(metric,row)
   if(n===null||!row.calls){if(segment.length)segments.push(segment.join(' '));segment=[];return}
   segment.push(((i+.5)*100/rows.length)+','+point(n))
 })
 if(segment.length)segments.push(segment.join(' '))
 return <div className="day-scroll" data-years={crossYear}><div className="daily-chart" data-mode={mode} style={{minWidth:rows.length*(hourly?20:9)}}>
   {mode!=='bar'&&<svg className="chart-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     {segments.map((points,i)=><polyline key={i} points={points} vectorEffect="non-scaling-stroke"/>)}
     {rows.map((row,i)=>{const n=value(metric,row);return n!==null&&row.calls>0?<circle key={i} cx={(i+.5)*100/rows.length} cy={point(n)} r="0.5"/>:null})}
   </svg>}
   {rows.map((row,i)=>{
     const n=value(metric,row),usd=value('usd',row)
     const future=hourly&&day===ui.clock.day&&i>currentHour
     const period=hourly?day+' '+String(i).padStart(2,'0')+':00':row.day
     const tooltip=future?ui.t('chartFuture'):!row.calls?ui.t('chartMissing'):ui.t('usageCalls')+'  '+ui.number(row.calls)+' · '+ui.t('usageTokens')+'  '+ui.number(row.tokens)+' · '+ui.t('cost')+'  '+(usd===null?ui.t('chartUnpriced'):label(ui,'usd',usd,'detail'))
     const slot=hourly?((new Date(day).getUTCDay()+6)%7)*24+i:undefined
     return <button key={period} aria-label={period+' · '+tooltip} data-tooltip={tooltip} aria-disabled={!row.calls||future} data-state={future?'future':!row.calls?'missing':n===null?'unpriced':n===0?'zero':'value'}
       onClick={()=>{if(row.calls&&!future)inspect({day:row.day,slot})}}>
       {mode!=='line'&&n!==null&&row.calls>0&&<i style={{height:(peak?n*100/peak:0)+'%'}}/>}
       <small>{i%step===0&&(hourly?String(i).padStart(2,'0')+':00':crossYear?row.day:row.day.slice(5))}</small>
     </button>
   })}
 </div>{hourly&&<small className="chart-legend">· {ui.t('chartMissing')}　– {ui.t('chartFuture')}　? {ui.t('chartUnpriced')}　0 {ui.t('chartZero')}</small>}</div>
}

function Ranking({rows,ui,metric,providers=false,inspect}:{rows:Activity[],ui:Display,metric:Metric,providers?:boolean,inspect:Inspect}){
 const {t}=ui
 const groups=Map.groupBy(rows,r=>providers?r.provider:JSON.stringify([r.provider,r.model]))
 const sorted=Array.from(groups,([key,items])=>({
   key,provider:items[0].provider,model:items[0].model,n:value(metric,measure(items))
 })).sort((a,b)=>(b.n??-1)-(a.n??-1))
 const total=value(metric,measure(rows))
 return <article>
   <h3>{t(providers?'providerShare':metric==='usd'?'modelCosts':'modelUsage')} <small>{compactCount(groups.size)}</small></h3>
   <div className="rank-list">
     {sorted.map(({key,n,provider,model})=>{
       const name=providers?providerName(provider):model||'—'
       const share=n!==null&&total?n/total*100:null
       const detail=providerName(provider)+(providers?'':' / '+name)+' · '+label(ui,metric,n,'detail')+' · '+formatNumber(share,'percent','detail')
       return <button key={key} className="rank-row" title={detail} aria-label={detail}
         onClick={()=>inspect(providers?{provider}:{provider,model})}>
         <span>{name} ↗</span>
         <i><i style={{width:(share??0)+'%'}}/></i>
         <span>{label(ui,metric,n)}</span>
         <b>{percentage(share)}</b>
       </button>
     })}
   </div>
 </article>
}

function Projects({projects,metric,ui}:{projects:ReturnType<typeof summarize>['projects'],metric:Metric,ui:Display}){
 const [all,expand]=useState(false)
 const sorted=projects.toSorted((a,b)=>(value(metric,b)??-1)-(value(metric,a)??-1)||b.calls-a.calls)
 const cells=(r:Measurement)=>projectMetrics.map(m=><span key={m} data-active={m===metric} title={label(ui,m,value(m,r),'detail')}>{label(ui,m,value(m,r))}</span>)
 return <article className="analysis-projects">
   <div className="page-title"><h3>{ui.t('projects')} · {compactCount(projects.length)}</h3>
     {projects.length>5&&<button onClick={()=>expand(!all)}>{ui.t(all?'topProjects':'allProjects')}</button>}
   </div>
   <small>{ui.t('projectHelp')}</small>
   <div className="project-line"><small>{ui.t('projectDirectory')}</small><small>{ui.t('usageCost')}</small><small>{ui.t('usageTokens')}</small><small>{ui.t('usageCalls')}</small><small>{ui.t('averageTime')}</small></div>
   {sorted.slice(0,all?undefined:5).map(r=><details key={r.name}>
     <summary className="project-line"><span title={r.name}>{r.name.split(/[\\/]/).filter(Boolean).at(-1)||r.name||ui.t('unknownDirectory')}</span>{cells(r)}</summary>
     <small>{r.name||ui.t('unknownDirectory')} · {ui.t('cacheHitRate')} {label(ui,'cache',value('cache',r))} · {ui.t('projectTimed').replace('{n}',compactCount(r.timed))} · {ui.t('projectPriced').replace('{n}',compactCount(r.recorded+r.catalogPrice))}</small>
     {Array.from(Map.groupBy(r.items,item=>JSON.stringify([item.provider,item.model])),([key,items])=>
       <div className="project-line" key={key}><span>{items[0].provider} / {items[0].model||'—'}</span>{cells(measure(items))}</div>)}
   </details>)}
 </article>
}

function Heatmap({result,provider,ui,inspect}:{result:Analysis,provider:string,ui:Display,inspect:Inspect}){
 const bins=useMemo(()=>{
   const counts=Array<number>(168).fill(0)
   for(const group of result.activity){
     if(!provider||group.provider===provider)group.hours.forEach((count,i)=>counts[i]+=count)
   }
   return counts
 },[result,provider])
 const [chosen,choose]=useState<number>()
 const peak=Math.max(...bins)
 const active=chosen??bins.indexOf(peak)
 const weekday=new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{weekday:'short',timeZone:'UTC'})
 const days=Array.from({length:7},(_,i)=>weekday.format(Date.UTC(2024,0,i+1)))
 const hour=(n:number)=>String(n).padStart(2,'0')
 const describe=(i:number)=>slotLabel(ui,i)+' · '+ui.number(bins[i])+' '+ui.t('calls')
 function move(e:React.KeyboardEvent<HTMLButtonElement>,i:number){
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[e.key]
   if(delta===undefined)return
   e.preventDefault()
   const next=Math.min(167,Math.max(0,i+delta))
   e.currentTarget.parentElement?.querySelectorAll('button')[next].focus()
 }
 return <div className="heat-grid" role="group" aria-label={ui.t('activityHelp')}>
     <span/>{bins.slice(0,24).map((_,h)=><small key={h}>{hour(h)}</small>)}
     {bins.map((count,i)=><React.Fragment key={i}>
       {i%24===0&&<small>{days[i/24]}</small>}
       <button tabIndex={active===i?0:-1} aria-label={describe(i)} data-tooltip={describe(i)} aria-disabled={!count}
         style={{background:'color-mix(in srgb,var(--accent) '+(peak?count*100/peak:0)+'%,var(--track))'}}
         onFocus={()=>choose(i)} onClick={()=>{if(count)inspect({slot:i})}} onKeyDown={e=>move(e,i)}/>
     </React.Fragment>)}
   </div>
}

export function Analytics(props:Props){
 const {api,ui,busy,catalogAt,selection,showTrends,setTrends,back,filters,heat,setHeat,inspect}=props
 const {t}=ui
 const {provider,dates}=filters
 const range=dayCount(dates)
 const [dialog,open]=useState<'projects'|'periods'>()
 const [mode,setMode]=usePreference<ChartMode>('costChartMode',raw=>raw==='line'||raw==='both'?raw:'bar',value=>value)
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,JSON.stringify([showTrends,heat,dates,provider,dialog]))
 const result=useTrend(api,range,busy,catalogAt,ui.clock,dates)
 const summary=useMemo(()=>result&&summarize(result,provider),[result,provider])
 const providers=useMemo(()=>result?.rows.filter(r=>r.day).map(r=>r.provider)??[],[result])
 const metric=showTrends?'usd':'tokens'
 const total=summary?.total
 const usd=total?value('usd',total):null
 const prior=summary?value('usd',summary.previous):null
 const peak=summary&&usd!==null?Math.max(...summary.daily.map(row=>row.usd)):null
 const delta=usd!==null&&prior?(usd-prior)*100/prior:null
 const cards:[string,React.ReactNode][]=total?(showTrends?[
   [t('estimatedCost'),<Money prefix="$" value={usd}/>],
   [t('averageCost'),<Money prefix="$" value={usd===null?null:usd/range}/>],
   [t('peakCost'),<Money prefix="$" value={peak}/>],
   [t('costChange'),<PercentChange value={delta}/>]
 ]:[
   [t('modelCalls'),total.calls],
   [t('totalTokens'),total.tokens],
   [t('cacheHitRate'),<Percent fixed value={value('cache',total)}/>],
   [t('dailyAverage'),Math.round(total.tokens/range)]
 ]):[]
 return <div className="analytics-page" ref={root}>
   <output ref={hint} className="number-hint" hidden/>
   <div className="usage-toolbar">
     <div className="analysis-heading">
       {back&&<button className="analytics-back" onClick={back} title={t('quota')}>‹ {t('back')}</button>}
       <div className="usage-tabs" role="group" aria-label={t('view')}>
         <button aria-pressed={!showTrends} onClick={()=>setTrends(false)}>{t('usageOverview')}</button>
         <button aria-pressed={showTrends} onClick={()=>setTrends(true)}>{t('trends')}</button>
       </div>
       <button title={t('projectHelp')} aria-haspopup="dialog" disabled={!total?.calls} onClick={()=>open('projects')}>{t('projects')}</button>
       {showTrends&&<button className="compare-periods" onClick={()=>open('periods')}>{t('periods')}</button>}
     </div>
     <UsageFilters ui={ui} filters={filters} providers={providers}/>
   </div>
   <HistoryWarning result={result} ui={ui}/>
   {!summary||!result||!total?<article className="empty" role="status">{result===null?t('unavailableSources').replace('{sources}',t('history')):t('loading')}</article>:
   !total.calls?<article className="empty">{t('noUsage')}</article>:<>
     <div className="token-summary">{cards.map(([key,n])=><article key={key}>
       <span>{key}</span><b>{typeof n==='number'?<UsageNumber ui={ui} amount={n}/>:n}</b>
     </article>)}</div>
     <div className="usage-split" key={JSON.stringify([metric,provider,dates])}>
       <Ranking rows={summary.rows} {...{ui,metric,inspect}}/>
       <Ranking rows={summary.rows} {...{ui,metric,inspect}} providers/>
     </div>
     <article className="chart-panel">
       <div className="detail-bar">
         {showTrends?<h3>{t(range===1?'hourlyCost':'dailyCost')} · USD</h3>:<div className="usage-tabs">
           <button aria-pressed={!heat} onClick={()=>setHeat(false)}>{t(range===1?'hourlyTokens':'dailyUsage')}</button>
           <button aria-pressed={heat} onClick={()=>setHeat(true)}>{t('activityGrid')}</button>
         </div>}
         {showTrends?<small title={t('pricedCalls')+' '+ui.number(total.recorded+total.catalogPrice)+' / '+ui.number(total.calls)+' · '+t('estimateHelp')+' '+t('sharedHelp')}>
           {t('pricedCalls')} {compactCount(total.recorded+total.catalogPrice)} / {compactCount(total.calls)}
         </small>:<small title={heat?t('activityHelp'):undefined}>
           {heat||range===1?ui.clock.zone:t('usageTokens')}
         </small>}
         <div className="chart-actions">
           {(showTrends||!heat)&&<div className="usage-tabs chart-modes" role="group" aria-label={t('chartMode')}>{(['bar','line','both'] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{t(m==='bar'?'chartBar':m==='line'?'chartLine':'chartBoth')}</button>)}</div>}
           <ExportMenu ui={ui} dates={dates} disabled={!!result.error||!!result.historyErrors?.length} contents={()=>dailyRows(summary.daily,ui)}/>
         </div>
       </div>
       {heat&&!showTrends?<Heatmap {...{result,provider,ui,inspect}}/>:
         <Chart daily={summary.daily} {...{metric,ui,inspect,mode,result,provider}}/>}
     </article>
   </>}
   {dialog&&<dialog className="usage-dialog" ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>open(undefined)}>
     <output className="number-hint" hidden/>
     <form method="dialog"><button aria-label={t('close')}>×</button></form>
     {dialog==='projects'?summary&&<Projects projects={summary.projects} {...{ui,metric}}/>:
       <Trends {...{api,ui,busy,catalogAt,selection}}/>}
   </dialog>}
 </div>
}
