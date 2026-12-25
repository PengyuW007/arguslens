import {subscriptions} from './aggregate'
import {useEffect, useState} from 'react'
import {ordered, readDemo, sorts, status, type Account, type WindowReading} from './mock'
import './quota.css'

const local = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
function countdown(ms: number) {
  const minutes = Math.ceil(ms / 60000)
  return [Math.floor(minutes / 1440) + 'd', Math.floor(minutes / 60) % 24 + 'h', minutes % 60 + 'm']
    .filter(part => !part.startsWith('0')).join(' ')
}

const statusLabels = {
  Current: 'Up to date',
  Low: 'Low quota',
  Stale: 'Outdated',
  'Awaiting confirmation': 'Awaiting update'
}

function Meter({account, reading, now}: {account: Account, reading: WindowReading, now: number}) {
  const state = status(account, reading, now)
  const past = !reading.balance && reading.reset <= now
  const outdated = past || state === 'Stale'
  return <section data-state={state}>
    <div className="aq-row">
      <div className="aq-label">
        <strong>{reading.label}</strong>
        <small>{statusLabels[state]}</small>
      </div>
      <b>{reading.balance ? reading.amount : <>{reading.remaining}% <span>{outdated ? 'last seen' : 'left'}</span></>}</b>
    </div>
    {!reading.balance && <>
      <meter aria-label={reading.label + ' remaining'} min="0" max="100" value={reading.remaining}/>
      {reading.amount && <div>{reading.amount} {outdated ? 'last seen' : 'remaining'}</div>}
      <div className="aq-row">{past ? 'Reset passed' : 'Reset'} · {local.format(reading.reset)}
        {!past && <time>in {countdown(reading.reset - now)}</time>}
      </div>
    </>}
    <div className="aq-updated">Updated · {local.format(reading.at ?? account.synced)}</div>
    {!reading.balance && !outdated && !!reading.earlyHours && <aside>Forecast · Runs out {reading.earlyHours}h before reset</aside>}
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
      <h1>Quotas</h1>
      {visible.length > 0 && <label className="aq-sort">
        <span>Sort by</span>
        {sort}
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m2 4 4 4 4-4"/>
        </svg>
        <select aria-label="Sort quotas by" value={sort} onChange={e => setSort(sorts[e.target.selectedIndex])}>
          {sorts.map(option => <option key={option}>{option}</option>)}
        </select>
      </label>}
    </div>
    {!visible.length ? <article role={accounts?.length === 0 ? 'status' : 'alert'}>
      {!accounts ? 'Could not load quotas.' : accounts.length ? 'No valid readings available.' : 'No subscriptions synced yet.'}
      {supplied === undefined && <a href="./#quota">Reload sample data</a>}
    </article> : (
      <div className="aq-grid">{visible.map((account, index) =>
        <article data-provider={account.provider} key={index}>
          <header>
            <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
            <div><h2>{account.provider} <span>{account.name}</span></h2>{account.scope}</div>
          </header>
          {account.windows.map((reading, i) => <Meter key={i} {...{reading, account, now}}/>)}
        </article>)}</div>
    )}
  </main>
}
