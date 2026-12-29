// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount,durationValue} from '../../shared/count'
import {Money,Percent} from '../../shared/NumberDetail'
import React,{useState} from 'react'
import type {Display} from '../display'
import type {useAlerts} from '../hooks/useAlerts'
import {defaults,type Alert} from '../alerts'

const paths={
bell:<><path d="M18 9a6 6 0 0 0-12 0c0 5-2.3 6.1-2.3 7.7 0 .8.6 1.3 1.4 1.3h13.8c.8 0 1.4-.5 1.4-1.3C20.3 15.1 18 14 18 9ZM10 21a3 3 0 0 0 4 0M12 2v1"/></>,
gear:<><path d="m9.4 3.4.5-1.4h4.2l.5 1.4.7 1.4 2.1 1.1 2.7-.2 2.1 3.6-1.7 2v2.1l1.5 1.7-2.1 3.5-2.5-.3-2 1.1-.9 2.6H9.6l-.9-2.6-2-1.1-2.6.3L2 15l1.6-1.8v-2.3L2 9.1l2.1-3.6 2.6.4 2-1.1Z"/><circle cx="12" cy="12" r="3.6"/></>,
wallet:<><path d="M20 9V7H5a2 2 0 0 1-.3-4H17v4M3 5v13a2 2 0 0 0 2 2h15v-4"/><path d="M22 11h-5a2.5 2.5 0 0 0 0 5h5Z"/><path d="M17.6 13.5h.1"/></>,
gauge:<><path d="M3.7 18a10 10 0 1 1 16.6 0Z"/><path d="m12 14-4-4"/><circle cx="12" cy="14" r="1"/></>,
clock:<><path d="M3 11a9 9 0 1 1 2.5 7.3M3 5.5V11h5.5M12 7v5l3 2"/></>,
x:<><path d="m6 6 12 12M18 6 6 18"/></>,
back:<><path d="M20 12H4m7 7-7-7 7-7"/></>,
ok:<><path d="m5 12 4 4L19 6"/></>,
refresh:<><path d="M3 11a9 9 0 0 1 15-6l3 3M21 3v5h-5M21 13a9 9 0 0 1-15 6l-3-3m0 5v-5h5"/></>,
}

export function icon(id:keyof typeof paths,size=18){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[id]}</svg>
}

import {NewsLabel,Schedule,type News} from './Intelligence'
export function Alerts({state,ui,meters,news,navigate}:{state:ReturnType<typeof useAlerts>,ui:Display,meters:any[],news:News,navigate:()=>void}){
  const {options,alerts,dismiss}=state
  const {t,time,number,lang}=ui
  const [settings,show]=useState(false)
  const latest=Math.max(0,...meters.filter(m=>!m.error&&Number.isSafeInteger(m.at)&&m.at<=Date.now()).map(m=>m.at))
  const money=(currency:string,value:number)=><Money currency={currency} value={value}/>
  function countdown(reset:number){
    const minutes=Math.max(1,Math.ceil((reset-Date.now())/60000))
    const format=(n:number,unit:'hour'|'minute')=>new Intl.NumberFormat(lang==='zh'?'zh-CN':'en-US',
      {style:'unit',unit,unitDisplay:'long'}).format(n)
    return [minutes>=60&&format(Math.floor(minutes/60),'hour'),minutes%60&&format(minutes%60,'minute')].filter(Boolean).join(' ')
  }
  function line(a:Alert){
    const remaining=<>{lang==='zh'&&t('remaining')+' '}<Percent value={a.value}/>{lang==='en'&&' '+t('remaining')}</>
    const balance=a.kind==='balance'
    const reset=a.kind==='reset'
    const symbol=balance?'wallet':reset?'clock':'gauge'
    return <div className={'alert-line entry '+symbol} key={a.key}>
      <div className="symbol">{icon(symbol,16)}</div>
      <div className="copy">
        <div className="row"><b>{a.name}{!balance&&' · '+(a.hours?durationValue(a.hours)+' '+t(a.hours===1?'hour':'hours'):t(a.period))}</b>
          <button onClick={()=>dismiss(a)}>{t('dismissAlert')}</button></div>
        <div className="metric">
          {balance?t('shortBalance'):reset?t('resetIn'):null}
          <em>{balance?money(a.currency,a.value):reset?countdown(a.reset!):remaining}</em>
          {!reset&&<span className="desc">{t('alertThreshold')} {balance?money(a.currency,options[a.currency]):<Percent value={options.percent}/>}</span>}
        </div>
        {!balance&&a.reset&&<div className="when">{t('reset')} {time(a.reset)}{reset&&<> · {remaining}</>}</div>}
      </div>
    </div>
  }
  const attention=alerts.filter(a=>a.kind!=='reset').sort((a,b)=>a.kind.localeCompare(b.kind))
  const resets=alerts.filter(a=>a.kind==='reset').sort((a,b)=>a.reset!-b.reset!)
  const count=alerts.length+news.alerts.filter(entry=>entry.unread).length
  return <>
    <button className="bell" popoverTarget="notifications" aria-label={t('alertCenter')+' '+number(count)}>
      {icon('bell',21)}{count>0&&<b>{compactCount(count)}</b>}
    </button>
    <aside id="notifications" className={settings?undefined:"compact"} popover="auto" aria-label={t('alertCenter')} onToggle={e=>{if(e.newState==='closed')show(false)}}>
      <div className="cap">
        {settings&&<button className="back" aria-label={t('back')} onClick={()=>show(false)}>{icon('back')}</button>}
        <h2>{t(settings?'alertSettings':'alertCenter')}</h2>
        {!settings&&<button className="textbtn" onClick={()=>show(true)}>{icon('gear',16)}{t('alertSettings')}</button>}
        <button className="x" popoverTarget="notifications" popoverTargetAction="hide" aria-label={t('close')}>{icon('x')}</button>
      </div>
      {settings?<AlertPreferences state={state} ui={ui}/>:<div className="inside">
        {attention.map(line)}
        {resets.map(line)}
        {news.alerts.map(({item,unread})=><button className="news-link" data-read={!unread} key={item.url} popoverTarget="notifications" popoverTargetAction="hide"
          onClick={()=>{news.open(item);navigate()}}>
          <small className="news-meta">
            <NewsLabel item={item} ui={ui}/>
            {item.kind==='incident'&&<time>{time(item.date)}</time>}
            {unread?<span className="news-unread" role="img" aria-label={t('unreadItem')} title={t('unreadItem')}>●</span>:<span>{t('readItem')}</span>}
          </small>
          {item.text.slice(0,105)}
          <small>{item.feed.author||new URL(item.feed.id).hostname}</small>
          <Schedule item={item} ui={ui}/>
        </button>)}
        {!alerts.length&&!news.alerts.length&&<div className="blank"><div className="silent">{icon('bell',32)}<b>{icon('ok',14)}</b></div>
          <h3>{t('emptyCenter')}</h3><p>{t('noAlerts')}</p></div>}
      </div>}
      {!settings&&
        <div className="foot">{icon('refresh',15)}{t('lastCheck')} {latest?time(latest):'—'}<i/><span className="alert-zone" title={ui.clock.zone}>{ui.clock.choice || t('localClock')}</span></div>}
    </aside>
  </>
}

export function AlertPreferences({state,ui}:{state:ReturnType<typeof useAlerts>,ui:Display}){
  const {options,configure,restore,hasMuted}=state
  const {t}=ui
  function field(key:'percent'|'USD'|'CNY'|'resetAmount'){
    const percent=key==='percent'
    const reset=key==='resetAmount'
    return <label key={key}>{reset?t('quotaResetLead'):percent?t('remaining')+' ≤':key}
      <input key={options[key]} name={key} type="number" min={reset?1:0} max={percent?99:undefined} step={percent||reset?1:'any'}
        disabled={reset?!options.reset:percent?!options.quota:!options.balance} defaultValue={options[key]}
        onBlur={e=>{
          const input=e.currentTarget
          if(input.validity.valid&&(reset?Number.isSafeInteger(input.valueAsNumber):Number.isFinite(input.valueAsNumber)))configure({...options,[key]:input.valueAsNumber})
          else input.value=String(options[key])
        }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>{percent&&'%'}
    </label>
  }
  return <>
    <div className="prefs alert-options">
        {(['balance','quota','reset'] as const).map(kind=>{
          const symbol=kind==='balance'?'wallet':kind==='quota'?'gauge':'clock'
          const suggested=kind==='reset'?options.resetAmount===defaults.resetAmount&&options.resetUnit===defaults.resetUnit:
            kind==='quota'?options.percent===defaults.percent:options.USD===defaults.USD&&options.CNY===defaults.CNY
          return <div key={kind} className={'pref '+symbol}>
            <label className="row">{icon(symbol,19)}<b>{t(kind==='balance'?'lowBalance':kind==='quota'?'quotaAlert':'resetAlert')}</b>
              <input type="checkbox" role="switch" checked={options[kind]} onChange={e=>configure({...options,[kind]:e.target.checked})}/>
            </label>
            <div className="help">{t(kind==='balance'?'balanceHelp':kind==='quota'?'quotaHelp':'resetHelp')}</div>
            <div className="fields">
              {kind==='reset'?<>
                {field('resetAmount')}
                <div className="reset-units" role="group" aria-label={t('resetUnit')}>
                  {(['minutes','hours'] as const).map(unit=><button key={unit} disabled={!options.reset}
                    aria-pressed={options.resetUnit===unit} onClick={()=>configure({...options,resetUnit:unit})}>
                    {t(unit==='minutes'?'minutes':'resetHours')}
                  </button>)}
                </div>
              </>:kind==='quota'?field('percent'):<>{field('USD')}{field('CNY')}</>}
              {suggested&&<small>{t('suggested')}</small>}
              {kind==='reset'&&!suggested&&<button className="restore-lead" disabled={!options.reset}
                onClick={()=>configure({...options,resetAmount:defaults.resetAmount,resetUnit:defaults.resetUnit})}>{t('restoreSuggested')}</button>}
            </div>
          </div>
        })}
      </div>
    <div className="foot save"><span>{icon('ok',16)}{t('savedLocally')}</span><i/>
        <button disabled={!hasMuted} onClick={restore}>{t('restoreAlerts')}</button></div>
  </>
}
