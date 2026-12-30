// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useMemo,useState} from 'react'
import {compactCount,percentage,formatNumber} from '../../shared/count'
import {Money,Percent,PercentChange} from '../../shared/NumberDetail'
import type {Lens} from '../../shared/ipc'
import {measure,type Activity,type Analysis,type Measurement} from '../../shared/usage'
import type {Display} from '../display'
import {dayCount,weekdayIndex} from '../../shared/calendar'
import {UsageFilters,providerName,slotLabel,weekdayLabels,type Filters,type Drill} from './UsageFilters'
import {ExportMenu} from './ExportMenu'
import {UsageNumber,useUsageNumbers} from './UsageNumber'
import {HistoryWarning,Trends,useTrend,type useTrendSelection} from './Trends'
import {usePreference} from '../hooks/useQuotaPreferences'

const projectMetrics=['usd','tokens','calls','seconds'] as const
type Metric='usd'|'tokens'
type MeasureKey=typeof projectMetrics[number]|'cache'
export type HeatView=false|'date'|'hour'
type Props={
 api:Lens,ui:Display,busy:boolean,catalogAt:number,selection:ReturnType<typeof useTrendSelection>,
 showTrends:boolean,setTrends:(next:boolean)=>void,back?:()=>void,
 heat:HeatView,setHeat:(next:HeatView)=>void,filters:Filters,inspect:(drill:Drill)=>void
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
     const slot=hourly?weekdayIndex(day)*24+i:undefined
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

function heatCells(result:Analysis,provider:string,ui:Display){
 // Start with the selected calendar so a quiet date still contributes a zero.
 const days=new Map(result.days.map(day=>[day,Array<number>(24).fill(0)]))
 for(const group of result.activity){
   if(provider&&group.provider!==provider)continue
   const hours=days.get(group.day)!
   group.hours.forEach((n,h)=>hours[h]+=n)
 }
 const weekdays=Map.groupBy(days,([day])=>weekdayIndex(day))
 const labels=weekdayLabels(ui)
 const calls=(n:number)=>ui.number(n)+' '+ui.t(n===1?'call':'calls')
 const dayUnit=new Intl.NumberFormat(ui.lang,{style:'unit',unit:'day',unitDisplay:'long'})
 const describe=(rows:{day:string,count:number}[])=>rows.map(row=>row.day+' · '+ui.number(row.count)).join(', ')
 return Array.from({length:168},(_,i)=>{
   const weekday=Math.floor(i/24)
   const all=(weekdays.get(weekday)??[]).map(([day,hours])=>({day,count:hours[i%24]}))
   const count=all.reduce((sum,row)=>sum+row.count,0)
   const peak=Math.max(0,...all.map(row=>row.count))
   const slot=slotLabel(ui,i,labels)
   const total=all.length?ui.t('usageTotal')+' '+calls(count):ui.t('usageDate')+' —'
   const cell={dates:all,count,peak,slot,total,description:describe(all),label:labels[weekday]}
   if(result.days.length<=90)return {...cell,summary:undefined}
   // Break ties by most recent date, without changing the calendar order.
   const active=all.filter(row=>row.count>0)
   const dates=active.sort((a,b)=>b.count-a.count||b.day.localeCompare(a.day)).slice(0,5)
   const activeLabel=ui.lang==='zh'?ui.t('usageCalls')+' > 0':'Days with calls'
   const coverage=active.length+' / '+(ui.lang==='zh'?dayUnit.format(all.length):all.length)
   const peakLabel=ui.lang==='zh'?ui.t('peakCost'):'Daily peak'
   const peakCalls=calls(peak)
   const ranking=dates.length?'Top '+dates.length:ui.t('chartMissing')
   const description=[activeLabel+' '+coverage,peakLabel+' '+peakCalls,ranking,describe(dates),'Shift · '+ui.t('allProjects')].filter(Boolean).join(', ')
   return {...cell,summary:{dates,activeLabel,coverage,peakLabel,peakCalls,ranking,description}}
 })
}

function HeatDetail({cell,index,ui,expanded,grouped}:{cell:ReturnType<typeof heatCells>[number],index:number,ui:Display,expanded:boolean,grouped:boolean}){
 const {slot,total,peak}=cell
 const summary=expanded?undefined:cell.summary
 const dates=summary?.dates??cell.dates
 const columns=Math.max(1,Math.min(5,Math.ceil(dates.length/7)))
 // Anchor the first and last hours to opposite panel edges, including on resize.
 const position=(index%24)/23*100+'%'
 const day=grouped?undefined:dates[0]?.day
 return <div className="heat-detail" aria-hidden="true" style={{left:position,transform:'translateX(-'+position+')',width:!grouped||summary?'max-content':Math.max(270,columns*216)}}>
   <div><b>{day&&<time dateTime={day}>{day.replaceAll('-','/')} · </time>}{slot}</b><b>{total}</b></div>
   {summary&&<>
     <div className="heat-stats">
       <span>{summary.activeLabel} <b>{summary.coverage}</b></span>
       <span>{summary.peakLabel} <b>{summary.peakCalls}</b></span>
     </div>
     <div className="heat-rank"><b>{summary.ranking}</b><span><kbd>Shift</kbd> {ui.t('allProjects')}</span></div>
   </>}
   {grouped&&dates.length>0&&<div className="heat-dates" style={{gridTemplateRows:'repeat('+Math.ceil(dates.length/columns)+',auto)'}}>
     {dates.map(({day,count})=><div key={day} data-empty={!count}>
       <time dateTime={day}>{day.replaceAll('-','/')}</time>
       <i><i style={{width:(peak?count/peak*100:0)+'%'}}/></i>
       <b>{ui.number(count)}</b>
     </div>)}
   </div>}
 </div>
}

function useHeatFocus(){
 const [expanded,expand]=useState(false)
 const [chosen,choose]=useState<number>()
 const [detail,show]=useState<number>()
 React.useEffect(()=>{
   function key(e:KeyboardEvent){
     if(e.key==='Escape')show(undefined)
     if(e.key==='Shift')expand(e.type==='keydown')
   }
   function reset(){expand(false);show(undefined)}
   window.addEventListener('keydown',key)
   window.addEventListener('keyup',key)
   window.addEventListener('blur',reset)
   return ()=>{
     window.removeEventListener('keydown',key)
     window.removeEventListener('keyup',key)
     window.removeEventListener('blur',reset)
   }
 },[])
 function events(i:number){
   return {
     'data-active':detail===i,
     onMouseEnter:()=>show(i),onMouseLeave:()=>show(undefined),
     onFocus:()=>{choose(i);show(i)},onBlur:()=>show(undefined)
   }
 }
 return {chosen,detail,expanded,events}
}

function HourHeatmap({result,provider,ui,inspect}:{result:Analysis,provider:string,ui:Display,inspect:Inspect}){
 const cells=useMemo(()=>heatCells(result,provider,ui),[result,provider,ui])
 const {chosen,detail,expanded,events}=useHeatFocus()
 const peak=Math.max(...cells.map(c=>c.count))
 const active=chosen??cells.findIndex(c=>c.count===peak)
 const hour=(n:number)=>String(n).padStart(2,'0')
 const grouped=result.days.length>7
 function move(e:React.KeyboardEvent<HTMLButtonElement>,i:number){
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[e.key]
   if(delta===undefined)return
   e.preventDefault()
   const next=Math.min(167,Math.max(0,i+delta))
   e.currentTarget.parentElement?.querySelectorAll('button')[next].focus()
 }
 return <div className="heat-grid" role="group" aria-label={ui.t('activityHelp')}>
     <span/>{cells.slice(0,24).map((_,h)=><small key={h} data-active={detail!==undefined&&detail%24===h}>{hour(h)}</small>)}
     {cells.map(({count,dates,slot,total,description,label,summary},i)=><React.Fragment key={i}>
       {i%24===0&&<small className="heat-label" data-active={detail!==undefined&&Math.floor(detail/24)===i/24}>
         {label}<span data-grouped={grouped} title={grouped?undefined:dates[0]?.day.replaceAll('-','/')}>
           {grouped?'×'+dates.length:dates[0]?.day.slice(5).replace('-','/')??'—'}
         </span>
       </small>}
       <button tabIndex={active===i?0:-1} aria-label={slot+' · '+total} aria-description={summary&&!expanded?summary.description:description||undefined}
         aria-disabled={!count} data-outside={!dates.length} {...events(i)}
         style={count?{background:'color-mix(in srgb,var(--accent) '+count*100/peak+'%,var(--track))'}:undefined}
         onClick={()=>{if(count)inspect({slot:i})}} onKeyDown={e=>move(e,i)}/>
     </React.Fragment>)}
     {detail!==undefined&&<HeatDetail cell={cells[detail]} index={detail} ui={ui} expanded={expanded} grouped={grouped}/>}
   </div>
}

function DateHeatmap({daily,ui,inspect}:{daily:Daily,ui:Display,inspect:Inspect}){
 const {chosen,detail,events}=useHeatFocus()
 const {t}=ui
 const labels=weekdayLabels(ui)
 const strip=daily.length<=7
 const offset=strip?0:weekdayIndex(daily[0].day)
 const columns=strip?daily.length:Math.ceil((offset+daily.length)/7)
 const dense=columns>16
 const peak=Math.max(...daily.map(row=>row.calls))
 const active=chosen??daily.findIndex(row=>row.calls===peak)
 const weekday=(i:number)=>strip?weekdayIndex(daily[i].day):(offset+i)%7
 const column=(i:number)=>strip?i:Math.floor((offset+i)/7)
 const rows=strip?1:7
 const selected=detail===undefined?undefined:daily[detail]
 const describe=(n:number)=>ui.number(n)+' '+t(n===1?'call':'calls')
 const date=(i:number)=>daily[i].day.replaceAll('-','/')+' · '+labels[weekday(i)]
 const position=detail===undefined?'0%':column(detail)/(columns-1)*100+'%'
 function move(e:React.KeyboardEvent<HTMLButtonElement>,i:number){
   const step=strip?1:7
   const delta={ArrowLeft:-step,ArrowRight:step,ArrowUp:-1,ArrowDown:1}[e.key]
   if(delta===undefined)return
   e.preventDefault()
   const next=Math.min(daily.length-1,Math.max(0,i+delta))
   e.currentTarget.parentElement?.querySelectorAll('button')[next].focus()
 }
 // The month starts in the week containing its first day. Reserve space for the last label.
 const months=useMemo(()=>{
   if(!dense)return []
   const format=new Intl.DateTimeFormat(ui.lang,{timeZone:'UTC',month:'short'})
   const ticks:{week:number,text:string}[]=[]
   daily.forEach(({day},i)=>{
     if(i&&day.slice(-2)!=='01')return
     const week=Math.floor((offset+i)/7)
     if(week>columns-2)return
     if(week-(ticks.at(-1)?.week??-3)<3)ticks.pop()
     ticks.push({week,text:format.format(new Date(day))})
   })
   return ticks
 },[daily,columns,offset,dense,ui.lang])
 return <div className="date-heat" data-strip={strip} data-dense={dense} role="group" aria-label={t('activityGrid')+' · '+t('usageDate')}>
   <div className="calendar-grid" style={{gridTemplateColumns:(strip?'':'32px ')+'repeat('+columns+',minmax(0,1fr))',
     gridTemplateRows:(dense?'16px ':'')+'repeat('+rows+',minmax(0,1fr))'}}>
     {months.map(({week,text})=><small className="calendar-month" key={week} style={{gridColumn:(week+2)+' / span 2',gridRow:1}}>{text}</small>)}
     {!strip&&labels.map((label,i)=><small key={i} style={{gridColumn:1,gridRow:i+(dense?2:1)}}
       data-active={detail!==undefined&&weekday(detail)===i}>{label}</small>)}
     {Array.from({length:columns*rows},(_,slot)=>{
       const i=slot-offset,row=daily[i]
       const style={gridColumn:Math.floor(slot/rows)+(strip?1:2),gridRow:slot%rows+(dense?2:1)}
       if(!row)return <span className="calendar-outside" key={slot} style={style} aria-hidden="true"/>
       const level=row.calls?Math.ceil(row.calls*5/peak):0
       return <button key={row.day} style={style} data-date={row.day} data-level={level}
         tabIndex={i===active?0:-1} aria-disabled={!row.calls} aria-label={date(i)+' · '+describe(row.calls)}
         {...events(i)} onKeyDown={e=>move(e,i)} onClick={()=>{if(row.calls)inspect({day:row.day})}}>
         {strip&&<span>{labels[weekday(i)]}</span>}
         {!dense&&<time dateTime={row.day}>{row.day.slice(5).replace('-','/')}</time>}
         {columns<=7&&<b>{compactCount(row.calls)}</b>}
       </button>
     })}
   </div>
   <small className="calendar-key">
     <span>{t('usageTotal')} {describe(daily.reduce((sum,row)=>sum+row.calls,0))}</span>
     {t('usageCalls')}　0
     {[0,1,2,3,4,5].map(level=><i key={level} data-level={level}/>)}
     {ui.number(peak)}
   </small>
   {detail!==undefined&&selected&&<div className="heat-detail" aria-hidden="true" style={{left:position,transform:'translateX(-'+position+')'}}>
     <div><b>{date(detail)}</b><b>{describe(selected.calls)}</b></div>
   </div>}
 </div>
}

export function Analytics(props:Props){
 const {api,ui,busy,catalogAt,selection,showTrends,setTrends,back,filters,heat,setHeat,inspect}=props
 const {t}=ui
 const {provider}=filters
 const {result:current,previous}=useTrend(api,dayCount(filters.dates),busy,catalogAt,ui.clock,filters.dates)
 // Keep the visible grid, caption and totals on the same snapshot until the new range resolves.
 const pending=!!(heat&&!showTrends&&previous?.result&&previous.dates)
 const dates=pending?previous.dates:filters.dates
 const result=pending?previous.result:current
 const range=dayCount(dates)
 const byHour=range===1||heat==='hour'
 const [dialog,open]=useState<'projects'|'periods'>()
 const [mode,setMode]=usePreference<ChartMode>('costChartMode',raw=>raw==='line'||raw==='both'?raw:'bar',value=>value)
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,JSON.stringify([showTrends,heat,dates,provider,dialog]))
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
 return <div className="analytics-page" ref={root} aria-busy={pending}>
   <output ref={hint} className="number-hint" hidden/>
   <div className="usage-toolbar">
     <div className="analysis-heading">
       {back&&<button className="analytics-back" onClick={back} title={t('quota')}>‹ {t('back')}</button>}
       <div className="usage-tabs" role="group" aria-label={t('view')}>
         <button aria-pressed={!showTrends} onClick={()=>setTrends(false)}>{t('usageOverview')}</button>
         <button aria-pressed={showTrends} onClick={()=>setTrends(true)}>{t('trends')}</button>
       </div>
       <button title={t('projectHelp')} aria-haspopup="dialog" inert={pending} disabled={!total?.calls} onClick={()=>open('projects')}>{t('projects')}</button>
       {showTrends&&<button className="compare-periods" onClick={()=>open('periods')}>{t('periods')}</button>}
     </div>
     <UsageFilters ui={ui} filters={filters} providers={providers}/>
   </div>
   <HistoryWarning result={result} ui={ui}/>
   {!summary||!result||!total?<article className="empty" role="status">{result===null?t('unavailableSources').replace('{sources}',t('history')):t('loading')}</article>:
   !total.calls?<article className="empty">{t('noUsage')}</article>:<>
     <div className="token-summary" inert={pending}>{cards.map(([key,n])=><article key={key}>
       <span>{key}</span><b>{typeof n==='number'?<UsageNumber ui={ui} amount={n}/>:n}</b>
     </article>)}</div>
     <div className="usage-split" inert={pending} key={JSON.stringify([metric,provider,dates])}>
       <Ranking rows={summary.rows} {...{ui,metric,inspect}}/>
       <Ranking rows={summary.rows} {...{ui,metric,inspect}} providers/>
     </div>
     <article className="chart-panel" inert={pending}>
       <div className="detail-bar">
         {showTrends?<h3>{t(range===1?'hourlyCost':'dailyCost')} · USD</h3>:<div className="usage-tabs">
           <button aria-pressed={!heat} onClick={()=>setHeat(false)}>{t(range===1?'hourlyTokens':'dailyUsage')}</button>
           <button aria-pressed={!!heat} onClick={()=>setHeat(heat||'date')}>{t('activityGrid')}</button>
         </div>}
         {showTrends?<small title={t('pricedCalls')+' '+ui.number(total.recorded+total.catalogPrice)+' / '+ui.number(total.calls)+' · '+t('estimateHelp')+' '+t('sharedHelp')}>
           {t('pricedCalls')} {compactCount(total.recorded+total.catalogPrice)} / {compactCount(total.calls)}
         </small>:<small title={heat?t('activityHelp'):undefined}>
           {heat||range===1?ui.clock.zone:t('usageTokens')}
         </small>}
         {heat&&!showTrends&&<small className="heat-range">
           {byHour&&range>7?t('periodTotal'):t('analyticsRange')} · {dates.from.replaceAll('-','/')}
           {range>1&&' – '+dates.to.replaceAll('-','/')}
         </small>}
         <div className="chart-actions">
           {heat&&!showTrends&&range>1&&<div className="usage-tabs heat-modes" role="group" aria-label={t('activityGrid')}>
             <button aria-pressed={!byHour} onClick={()=>setHeat('date')}>{t('usageDate')}</button>
             <button aria-pressed={byHour} onClick={()=>setHeat('hour')}>{t('hours')}</button>
           </div>}
           {(showTrends||!heat)&&<div className="usage-tabs chart-modes" role="group" aria-label={t('chartMode')}>{(['bar','line','both'] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{t(m==='bar'?'chartBar':m==='line'?'chartLine':'chartBoth')}</button>)}</div>}
           <ExportMenu ui={ui} dates={dates} disabled={!!result.error||!!result.historyErrors?.length} contents={()=>dailyRows(summary.daily,ui)}/>
         </div>
       </div>
       {heat&&!showTrends?byHour?<HourHeatmap key={JSON.stringify([provider,dates,ui.clock.zone])} {...{result,provider,ui,inspect}}/>:
         <DateHeatmap key={JSON.stringify([provider,dates,ui.clock.zone])} daily={summary.daily} {...{ui,inspect}}/>:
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
