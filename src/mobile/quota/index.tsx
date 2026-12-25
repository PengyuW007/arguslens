import {subscriptions} from './aggregate'
import {useLabels} from '../language'
import {useEffect, useState} from 'react'
import {ordered, readDemo, sorts, status, type Account, type WindowReading} from './mock'
import './quota.css'

function countdown(ms: number, t: ReturnType<typeof useLabels>['t']) {
  const minutes = Math.ceil(ms / 60000)
  return [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60]
    .map((n, i) => n ? t(['{n}d', '{n}h', '{n}m'][i], {n}) : '').filter(Boolean).join(' ')
}

const statusLabels = {
  Current: 'Up to date',
  Low: 'Low quota',
  Stale: 'Outdated',
  'Awaiting confirmation': 'Awaiting update'
}

function Meter({account, reading, now}: {account: Account, reading: WindowReading, now: number}) {
  const {t, local, number, language} = useLabels()
  const state = status(account, reading, now)
  const past = !reading.balance && reading.reset <= now
  const outdated = past || state === 'Stale'
  const caption = <span>{t(outdated ? 'last seen' : 'left')}</span>
  return <section data-state={state}>
    <div className="aq-row">
      <div className="aq-label">
        <strong>{t(reading.label)}</strong>
        <small>{t(statusLabels[state])}</small>
      </div>
      <b>{reading.balance ? reading.amount : <>{language === 'zh' && caption} {number(reading.remaining)}% {language === 'en' && caption}</>}</b>
    </div>
    {!reading.balance && <>
      <meter aria-label={t('{value} remaining', {value:t(reading.label)})} min="0" max="100" value={reading.remaining}/>
      {reading.amount && <div>{t(outdated ? '{value} last seen' : '{value} remaining', {value:t(reading.amount)})}</div>}
      <div className="aq-row">{t(past ? 'Reset passed' : 'Reset')} · {local.format(reading.reset)}
        {!past && <time>{t('in {time}', {time:countdown(reading.reset - now, t)})}</time>}
      </div>
    </>}
    <div className="aq-updated">{t('Updated')} · {local.format(reading.at ?? account.synced)}</div>
    {!reading.balance && !outdated && !!reading.earlyHours && <aside>{t('Forecast · Runs out {n}h before reset', {n:number(reading.earlyHours)})}</aside>}
  </section>
}

const capturedAt = Date.now()
function snapshot() {
  try {
    return readDemo(capturedAt, new URLSearchParams(location.search).get('demo') ?? '')
  } catch {
    return null
  }
}
export default function Quotas({accounts: supplied, now: clock}: {accounts?: Account[] | null, now?: number}) {
  const {t} = useLabels()
  const [demo] = useState(() => supplied === undefined ? snapshot() : null)
  const accounts = supplied === undefined ? demo : supplied
  const [localNow, setNow] = useState(Date.now)
  useEffect(() => {
    if (clock !== undefined) return
    const timer = setInterval(() => setNow(Date.now()), 10000)
    return () => clearInterval(timer)
  }, [clock !== undefined])
  const now = clock ?? localNow
  const [sort, setSort] = useState<typeof sorts[number]>(sorts[0])
  const visible = ordered(subscriptions(accounts ?? [], now), now, sort)
  return <main className="aq">
    <div className="aq-toolbar">
      <h1>{t('Quotas')}</h1>
      {visible.length > 0 && <label className="aq-sort">
        <span>{t('Sort by')}</span>
        {t(sort)}
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m2 4 4 4 4-4"/>
        </svg>
        <select aria-label={t('Sort quotas by')} value={sort} onChange={e => setSort(sorts[e.target.selectedIndex])}>
          {sorts.map(option => <option key={option} value={option}>{t(option)}</option>)}
        </select>
      </label>}
    </div>
    {!visible.length ? <article role={accounts?.length === 0 ? 'status' : 'alert'}>
      {t(!accounts ? 'Could not load quotas.' : accounts.length ? 'No valid readings available.' : 'No subscriptions synced yet.')}
      {supplied === undefined && <a href="./#quota">{t('Reload sample data')}</a>}
    </article> : (
      <div className="aq-grid">{visible.map((account, index) =>
        <article data-provider={account.provider} key={index}>
          <header>
            <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
            <div><h2>{account.provider} <span>{account.name}</span></h2>{t(account.scope)}</div>
          </header>
          {account.windows.map((reading, i) => <Meter key={i} {...{reading, account, now}}/>)}
        </article>)}</div>
    )}
  </main>
}
