// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount,UsageNumber} from './UsageNumber'
import React,{useMemo,useState} from 'react'
import {matchesModel,type ListedModel} from '../../shared/connections'
import type {Message} from '../../shared/i18n'

const pageSize=40

export function ModelList({models,initial,t,number,access}:{
  models:Map<string,ListedModel>,initial:string,t:(key:Message)=>string,number:(value:number)=>string,
  access?:{models:string[],partial:boolean}
}){
  const [search,setSearch]=useState(initial)
  const [visibleOnly,setVisibleOnly]=useState(false)
  const [limit,setLimit]=useState(pageSize)
  const query=search.trim().toLowerCase()
  const filter=!!access&&visibleOnly
  const results:ListedModel[]=useMemo(()=>Array.from(models.values()).filter(model=>
    (!filter||model.visible)&&matchesModel(model,query)),[models,query,filter])
  if(!models.size&&!access)return <p>{t('noModels')}</p>
  const value=(x?:number)=>x===undefined?'—':number(x)
  const limitValue=(x?:number)=>x===undefined?'—':<UsageNumber ui={{t,number}} amount={x}/>
  const support=(x?:boolean)=>x===undefined?'—':t(x?'supported':'unsupported')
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
      {t('listedModels')} ({compactCount(access.models.length)}) {access.partial&&t('partialList')}
    </label>}
    <small>{!access&&t('unverifiedModels')+' · '}{t('modelUnits')}</small>
    {!results.length&&<p>{t('noModelMatches')}</p>}
    {results.slice(0,limit).map(({id,info,sources,visible})=>{
      const {input,output}=info?.modalities||{}
      const modes=new Set([...(input||[]),...(output||[])])
      const multi=modes.size>1?true:input&&output?false:undefined
      return <article key={id}>
        <div className="model-summary">
          <div><b>{info?.name||id}</b>{info?.name&&<small>{id}</small>}</div>
          <small>{visible&&<span className="connected">{t('keyVisible')}</span>}
            {[...Array.from(sources,t),...(info?['Models.dev']:[])].join(' · ')}</small>
        </div>
        <div className="model-stats">
          <span>{t('contextWindow')} <b>{limitValue(info?.limit.context)}</b></span>
          <span>{t('maxOutput')} <b>{limitValue(info?.limit.output)}</b></span>
          <span>{t('inputPrice')} <b>{value(info?.cost.input)}</b></span>
          <span>{t('outputPrice')} <b>{value(info?.cost.output)}</b></span>
        </div>
        <div className="model-features">
          <span>{t('canReason')} · {support(info?.reasoning)}</span>
          <span>{t('canUseTools')} · {support(info?.tool_call)}</span>
          <span>{t('multimodal')} · {support(multi)}</span>
        </div>
      </article>
    })}
    {results.length>limit&&<button onClick={()=>setLimit(limit+pageSize)}>{t('showMoreModels')}</button>}
  </section>
}
