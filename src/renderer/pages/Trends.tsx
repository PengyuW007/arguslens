// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {detailCount,formatMoney,formatNumber} from '../../shared/count'
import {calendarIn,type Dates} from '../../shared/calendar'
import {compactCount,UsageNumber} from './UsageNumber'
import React,{useEffect,useState} from 'react'
import type {Lens} from '../../shared/ipc'
import {combine,intervals,sources,type Interval,type HistoryStatus,type Analysis,type Totals,type Trend} from '../../shared/usage'
import type {Display} from '../display'
import {alignMenu} from '../usage-menus'

export function HistoryWarning({result,ui:{t}}:{result?:HistoryStatus|null,ui:Display}){
  const {error,historyErrors=[]}=result??{}
  if(!error&&!historyErrors.length)return null
  const issues=[t('partialCoverage')]
  const sources=[...historyErrors]
  if(error==='dbError')issues.push(t(error))
  if(error==='historyFailed')sources.push(t('history'))
  if(error==='historySchema')sources.push('OpenCode V2 (SQLite schema)')
  if(error==='invalidHistory')sources.push('OpenCode V2 (JSON)')
  if(sources.length)issues.push(t('unavailableSources').replace('{sources}',sources.join(' / ')))
  return <div className="dashboard-error" role="alert">{issues.join(' · ')}</div>
}

export function useTrend<I extends Interval|number>(api:Lens,interval:I,busy:boolean,catalogAt:number,clock:Display['clock'],dates?:Dates){
  const [reading,setReading]=useState<{clock:typeof clock,dates?:Dates,interval:I,result:(I extends number?Analysis:Trend)|null}>()
  useEffect(()=>{
    if(busy)return
    let stopped=false
    let timer:ReturnType<typeof setTimeout>
    async function refresh(){
      let trend=null
      try{
        const zone=clock.zone
        const data=typeof interval==='number'
          ?dates&&await api.dashboard({...dates,interval,zone})
          :await api.dashboard({interval,zone})
        if(data?.interval===interval)trend=data
      }catch{}
      if(stopped)return
      setReading({clock,dates,interval,result:trend})
      timer=setTimeout(refresh,60000)
    }
    refresh()
    return ()=>{stopped=true;clearTimeout(timer)}
  },[api,interval,busy,catalogAt,clock,dates?.from,dates?.to])
  const local=reading?.clock===clock?reading:undefined
  const current=local?.interval===interval&&local.dates?.from===dates?.from&&local.dates?.to===dates?.to
  return {result:current?local.result:undefined,previous:current?undefined:local}
}

export function useTrendSelection(){
  const [interval,selectInterval]=useState<Interval>('daily')
  const [provider,filter]=useState('')
  const [selected,select]=useState<string>()
  return {interval,selectInterval,provider,filter,selected,select}
}

export function Trends({api,ui,busy,catalogAt,selection}:{api:Lens,ui:Display,busy:boolean,catalogAt:number,selection:ReturnType<typeof useTrendSelection>}){
  const {lang,t,time}=ui
  const {interval,selectInterval,provider,filter,selected,select}=selection
  const {result}=useTrend(api,interval,busy,catalogAt,ui.clock)
  const locale=lang==='zh'?'zh-CN':'en-US'
  const timeZone=ui.clock.zone
  const date=new Intl.DateTimeFormat(locale,{timeZone,month:'short',day:'numeric'})
  const fullDate=new Intl.DateTimeFormat(locale,{timeZone,year:'numeric',month:'long',
    day:interval==='monthly'?undefined:'numeric'})
  function estimate(sum:Totals){
    return sum.recorded+sum.catalogPrice ? sum.usd : null
  }
  function price(value:number|null,withUnit=false){
    return value===null?'—':<>{withUnit&&'USD '}<UsageNumber ui={ui} amount={value} money/></>
  }
  function breakdown(sum:Totals,format=compactCount){
    return (['recorded','catalogPrice','subscription','unpriced'] as const)
      .filter(key=>sum[key]).map(key=>t(key)+' '+format(sum[key])).join(' · ')
  }
  function chartDetail(sum:Totals){
    const usd=formatNumber(estimate(sum),'money','detail')
    return [
      t('estimateUSD')+'  '+usd,
      t('modelCalls')+'  '+detailCount(sum.calls),
      t('usageTokens')+'  '+detailCount(sum.tokens),
      breakdown(sum,detailCount)
    ].filter(Boolean).join('\n')
  }
  const providers=new Map(Array.from(sources,([id,source])=>[id,source.name]))
  for(const bucket of result?.buckets??[]){
    for(const group of bucket.groups){
      if(!providers.has(group.provider))providers.set(group.provider,group.provider)
    }
  }
  if(provider&&!providers.has(provider))providers.set(provider,provider)
  const day=calendarIn(timeZone)
  const buckets=(result?.buckets??[]).map(bucket=>{
    const groups=bucket.groups.filter(g=>!provider||g.provider===provider)
    return {start:bucket.start,day:day(bucket.start),groups,...combine(groups)}
  })
  const unavailable=(result?.error||result?.historyErrors?.length)&&!buckets.some(b=>b.calls)
  const focus=unavailable?undefined:buckets.find(b=>b.day===selected)??buckets.at(-1)
  const max=Math.max(0,...buckets.map(b=>b.usd))
  const mostCalls=Math.max(0,...buckets.map(b=>b.calls))
  const next=focus&&buckets[buckets.indexOf(focus)+1]
  const period=focus&&result&&new Date(focus.start).toLocaleDateString(locale,{timeZone})+
    (interval==='daily'?'':' – '+new Date(next?next.start-1:result.at).toLocaleDateString(locale,{timeZone}))
  const heading=<div className="usage-line">
    <span>{t('models')}</span><span>{t('modelCalls')}</span><span>{t('usageTokens')}</span><span>{t('estimateUSD')}</span>
  </div>
  return <article className="trends">
    <div className="trend-tools">
      <select ref={alignMenu} aria-label={t('providerDirectory')} title={providers.get(provider)} value={provider} onChange={e=>filter(e.target.value)}>
        <option value="">{t('monitoredProviders')}</option>
        {Array.from(providers,([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      <div className="languages" role="group" aria-label={t('usage')}>
        {intervals.map(key=><button key={key} aria-pressed={interval===key} onClick={()=>{selectInterval(key);select(undefined)}}>{t(key)}</button>)}
      </div>
    </div>
    <HistoryWarning result={result} ui={ui}/>
    {unavailable?null:result===null?<p className="empty">{t('unavailableSources').replace('{sources}',t('history'))}</p>:<>
      <div className="trend-caption"><span>{t('estimateUSD')}</span><span>{t('modelCalls')}</span><small>{t('periodHelp').replace('{zone}',timeZone)}</small></div>
      <div className="trend-chart" aria-busy={!focus}>
        {!focus&&Array.from({length:8},(_,i)=><button key={i} disabled aria-hidden="true"/>)}
        {buckets.map(b=><button key={b.start} aria-pressed={focus===b} onClick={()=>select(b.day)}
            aria-label={fullDate.format(b.start)} aria-description={chartDetail(b)}>
            <b>{formatMoney(estimate(b))}</b>
            <span className="trend-bars" aria-hidden="true">
              <i style={{height:(max?100*b.usd/max:0)+'%'}}/>
              <i style={{height:(mostCalls?100*b.calls/mostCalls:0)+'%'}}/>
            </span>
            <span>{compactCount(b.calls)}</span>
            <small>{interval==='monthly'?b.day.slice(0,7):date.format(b.start)}</small>
          </button>)}
      </div>
      {!focus&&<div className="trend-total" role="status"><b>{t('loading')}</b></div>}
    </>}
    {focus&&<>
      <div className="trend-total">
        <b>{period} · {t('periodTotal')}</b>
        <span><small>{t('modelCalls')}</small><UsageNumber ui={ui} amount={focus.calls}/></span>
        <span><small>{t('usageTokens')}</small><UsageNumber ui={ui} amount={focus.tokens}/></span>
        <b><small>{t('estimateUSD')}</small>{price(estimate(focus))}</b>
      </div>
      {focus.calls===0?<p className="trend-empty">{t('noUsage')}</p>:<small title={breakdown(focus,detailCount)}>{breakdown(focus)}</small>}
      {focus.groups.map(group=><details key={group.provider} className="usage-group">
        <summary>
          <b>{providers.get(group.provider)}</b>
          <span><UsageNumber ui={ui} amount={group.calls}/> {t(group.calls===1?'call':'calls')}</span>
          <span><UsageNumber ui={ui} amount={group.tokens}/> {t('usageTokens')}</span>
          <b>{price(estimate(group),true)}</b>
          <small title={breakdown(group,detailCount)}>{breakdown(group)}</small>
        </summary>
        {heading}
        {group.models.map(m=><div className="usage-line" key={m.model}>
          <span>{m.model||'—'}<small title={breakdown(m,detailCount)}>{breakdown(m)}</small></span>
          <span><UsageNumber ui={ui} amount={m.calls}/></span><span><UsageNumber ui={ui} amount={m.tokens}/></span><span>{price(estimate(m))}</span>
        </div>)}
        <details className="usage-calls">
          <summary>{t('lastCalls')}</summary>
          {group.recent.map((c,i)=><div className="usage-line" key={i}>
            <span>{c.model||'—'}<small>{time(c.at)}</small></span>
            <span>{t(c.source)}</span><span><UsageNumber ui={ui} amount={c.tokens}/> {t('usageTokens')}</span><span>{price(c.usd,true)}</span>
          </div>)}
        </details>
      </details>)}
    </>}
    <div className="trend-notes">
      <small>{t('estimateHelp')} {t('sharedHelp')}</small>
      {catalogAt>0&&<small>Models.dev · {t('catalogTime').replace('{time}',time(catalogAt))}</small>}
    </div>
  </article>
}
