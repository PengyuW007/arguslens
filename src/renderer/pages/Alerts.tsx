import React from 'react'
import type {Display} from '../display'
import type {useAlerts} from '../hooks/useAlerts'

export function Alerts({state,ui}:{state:ReturnType<typeof useAlerts>,ui:Display}){
  const {options,configure,alerts,dismiss,restore,hasMuted}=state
  const {t,time,number}=ui
  return <div className="alerts">
    <div className="alert-options">
      <label><input type="checkbox" checked={options.balance} onChange={e=>configure({...options,balance:e.target.checked})}/>{t('lowBalance')} ≤</label>
      {(['USD','CNY'] as const).map(unit=><label key={unit}>{unit}
        <input type="number" min="0" step="any" disabled={!options.balance} defaultValue={options[unit]}
          onBlur={e=>{
            const value=e.target.valueAsNumber
            if(Number.isFinite(value)&&value>=0)configure({...options,[unit]:value})
            else e.target.value=String(options[unit])
          }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
      </label>)}
      <label><input type="checkbox" checked={options.reset} onChange={e=>configure({...options,reset:e.target.checked})}/>{t('resetSoon')}</label>
      {hasMuted&&<button onClick={restore}>{t('restoreAlerts')}</button>}
    </div>
    {alerts.map(alert=><div className="alert-line" key={alert.key}>
      <b>{alert.name}</b>
      {alert.kind==='balance'?<span>{t('lowBalance')} · {alert.currency} {number(alert.value)}</span>:
        <span>{alert.hours?number(alert.hours)+' '+t(alert.hours===1?'hour':'hours'):t(alert.period)} · {number(alert.value)}% {t('remaining')} · {t('reset')} {time(alert.reset)}</span>}
      <button onClick={()=>dismiss(alert)}>{t('dismissAlert')}</button>
    </div>)}
    {!alerts.length&&<small>{t('noAlerts')}</small>}
  </div>
}
