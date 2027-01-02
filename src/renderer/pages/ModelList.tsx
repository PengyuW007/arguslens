// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {durationValue} from '../../shared/count'
import {Count,Price} from '../../shared/NumberDetail'
import {compactCount,UsageNumber} from './UsageNumber'
import React,{useMemo,useState} from 'react'
import {matchesModel,type ListedModel} from '../../shared/connections'
import type {Message} from '../../shared/i18n'

const check='M5 12l4 4L19 6'
const unknown='M8 8a4 4 0 1 1 6 3.5q-2 1-2 3M12 19h.01'
const statuses={
  connected:['good',check],keyVisible:['good',check],supported:['good',check],
  detectedOnly:['detected','M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M2 12h20'],
  canConnect:['available','M12 5v14M5 12h14'],
  pendingCheck:['waiting','M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0'],
  checkFailed:['failed','M12 3 2 21h20L12 3ZM12 10v4m0 3h.01'],
  monitorPaused:['waiting','M8 5v14M16 5v14'],
  monitorIgnored:['quiet','M3 3l18 18M9 5q8-2 13 7l-3 4M5 8l-3 4q5 9 14 6'],
  providerDirectory:['quiet','M4 5h6l2 2h8v12H4Z'],
  signInNeeded:['waiting','M10 16l4-4-4-4M3 12h11M14 4h6v16h-6'],
  noPlanReading:['quiet',unknown],noReadings:['quiet',unknown],apiKey:['quiet',unknown],
  modelUnverified:['quiet',unknown],unknownFeature:['quiet',unknown],
  unsupported:['quiet','M6 6l12 12M18 6 6 18']
} as const

export function StatusBadge({state,t}:{state:keyof typeof statuses,t:(key:Message)=>string}){
  const [tone,path]=statuses[state]
  return <span className={'source-status '+tone+(state==='keyVisible'?' connected':'')} data-state={state}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>
    {t(state)}
  </span>
}

const pageSize=40

type Rate={amount:number,period:number,unit:'requests'|'tokens'}
type Limits={account:Rate[],workspace:Rate[]}

function RateLimits({limits,t}:{limits:Limits,t:(key:Message)=>string}){
  const format=(rates:Rate[])=>rates.length?rates.map((rate,i)=><React.Fragment key={i}>
    {i>0&&' · '}<Count value={rate.amount}/> {t(rate.unit==='requests'?'rateRequests':'rateTokens')} / {durationValue(rate.period)} s
  </React.Fragment>):'—'
  return <div className="model-rates">
    <div>{t('accountLabel')} · {format(limits.account)}</div>
    <div>{t('workspaceLabel')} · {format(limits.workspace)}</div>
  </div>
}

export function ModelList({models,initial,t,number,access}:{
  models:Map<string,ListedModel>,initial:string,t:(key:Message)=>string,number:(value:number)=>string,
  access?:{models:string[],partial:boolean,limits?:Limits[]}
}){
  const [search,setSearch]=useState(initial)
  const [visibleOnly,setVisibleOnly]=useState(false)
  const [limit,setLimit]=useState(pageSize)
  const query=search.trim().toLowerCase()
  const filter=!!access&&visibleOnly
  const results:ListedModel[]=useMemo(()=>Array.from(models.values()).filter(model=>
    (!filter||model.visible)&&matchesModel(model,query)),[models,query,filter])
  if(!models.size&&!access)return <p>{t('emptyDirectory')}</p>
  const value=(x?:number)=><Price value={x}/>
  const limitValue=(x?:number)=>x===undefined?'—':<UsageNumber ui={{t}} amount={x}/>
  const support=(x?:boolean)=><StatusBadge state={x===undefined?'unknownFeature':x?'supported':'unsupported'} t={t}/>
  return <section className="model-list">
    <div className="connection-tools">
      <h3 title={number(results.length)}>{t('models')} ({compactCount(results.length)})</h3>
      <input type="search" aria-label={t('modelSearch')} placeholder={t('modelSearch')}
        value={search} onChange={e=>{
          setSearch(e.target.value)
          setLimit(pageSize)
          e.target.closest('section')?.scrollIntoView({block:'start'})
        }}/>
    </div>
    {access&&<label className="account-models" title={number(access.models.length)}>
      <input type="checkbox" checked={visibleOnly} onChange={e=>{setVisibleOnly(e.target.checked);setLimit(pageSize)}}/>
      {access.limits?t('reportedModels'):t('listedModels')} ({compactCount(access.models.length)}) {access.partial&&(access.limits?t('partialResults'):t('partialList'))}
    </label>}
    <small>{!access&&t('unverifiedModels')+' · '}{t('modelUnits')}</small>
    {access&&!access.models.length&&<p>{t('emptyListing')}</p>}
    {!results.length&&!!models.size&&(query||!filter||!!access?.models.length)&&<p>{t('noModelMatches')}</p>}
    {results.slice(0,limit).map(({id,info,sources,visible})=>{
      const limits=visible&&access?.limits?.[access.models.indexOf(id)]
      const {input,output}=info?.modalities||{}
      const modes=new Set([...(input||[]),...(output||[])])
      const multi=modes.size>1?true:input&&output?false:undefined
      return <article key={id}>
        <div className="model-summary">
          <div><b>{info?.name||id}</b>{info?.name&&<small>{id}</small>}</div>
          <small>{limits?t('rateLabel'):<StatusBadge state={visible?'keyVisible':'modelUnverified'} t={t}/>}
            {[...Array.from(sources,t),...(info?['Models.dev']:[])].join(' · ')}</small>
        </div>
        {limits&&<RateLimits limits={limits} t={t}/>}
        <div className="model-stats">
          <span>{t('contextWindow')} <b>{limitValue(info?.limit.context)}</b></span>
          <span>{t('maxOutput')} <b>{limitValue(info?.limit.output)}</b></span>
          <span>{t('inputPrice')} <b>{value(info?.cost.input)}</b></span>
          <span>{t('outputPrice')} <b>{value(info?.cost.output)}</b></span>
        </div>
        <div className="model-features">
          <span>{t('canReason')} {support(info?.reasoning)}</span>
          <span>{t('canUseTools')} {support(info?.tool_call)}</span>
          <span>{t('multimodal')} {support(multi)}</span>
        </div>
      </article>
    })}
    {results.length>limit&&<button onClick={()=>setLimit(limit+pageSize)}>{t('showMoreModels')}</button>}
  </section>
}
