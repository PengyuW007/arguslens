import {subscriptions} from './aggregate'
import {useEffect, useState} from 'react'
import {ordered, readDemo, status, type Account, type WindowReading} from './mock'
import './quota.css'

const local = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
function countdown(ms: number) {
  const minutes = Math.ceil(ms / 60000)
  return [Math.floor(minutes / 1440) + 'd', Math.floor(minutes / 60) % 24 + 'h', minutes % 60 + 'm']
    .filter(part => !part.startsWith('0')).join(' ')
}

function Meter({account, reading, now}: {account: Account, reading: WindowReading, now: number}) {
  const state = status(account, reading, now)
  if (reading.balance) return <section>
    <strong>{reading.label}</strong>
    <div>{reading.amount}</div>
    <div>{state === 'Stale' ? 'Stale · ' : ''}Updated · {local.format(reading.at ?? account.synced)}</div>
  </section>
  const past = reading.reset <= now
  const outdated = past || state === 'Stale'
  return <section data-state={state}>
    <div className="aq-row"><strong>{reading.label}</strong>
      {state !== 'Current' && <small>{state}</small>}
      <b>{reading.remaining}% <span>{outdated ? 'last seen' : 'left'}</span></b>
    </div>
    <meter aria-label={reading.label + ' remaining'} min="0" max="100" value={reading.remaining}/>
    {reading.amount && <div>{reading.amount} remaining</div>}
    <div className="aq-row">Official reset · {local.format(reading.reset)}
      {!past && <time>in {countdown(reading.reset - now)}</time>}
    </div>
    <div>Updated · {local.format(reading.at ?? account.synced)}</div>
    {!outdated && reading.earlyHours && <aside>Forecast · Runs out {reading.earlyHours}h before reset</aside>}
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
  const visible = ordered(subscriptions(accounts ?? [], now), now)
  return <main className="aq">
    <h1>Subscriptions &amp; quotas</h1>
    {!accounts ? <p role="alert">Could not load quotas. {supplied === undefined && <a href="./#quota">Reload sample data</a>}</p>
      : accounts.length > 0 && !visible.length ? <p role="alert">No valid readings available.</p> : !accounts.length ? <p>No subscriptions synced yet.</p> : <>
      <div className="aq-row">
        <span>↑ Nearest reset · Local time</span>
      </div>
      <div className="aq-grid">{visible.map((account, index) =>
        <article data-provider={account.provider} key={index}>
          <header>
            <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
            <div><h2>{account.provider} <span>{account.name}</span></h2>{account.scope}</div>
          </header>
          {account.windows.map((reading, i) => <Meter key={i} {...{reading, account, now}}/>)}
        </article>)}</div>
    </>}
  </main>
}
