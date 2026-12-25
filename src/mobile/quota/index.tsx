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
export default function Quotas() {
  const [accounts] = useState(snapshot)
  const [now, setNow] = useState(Date.now)
  const [device, setDevice] = useState('')
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000)
    return () => clearInterval(timer)
  }, [])
  const visible = ordered((accounts ?? []).filter(a => !device || a.device === device), now)
  return <main className="aq">
    <h1>Subscriptions &amp; quotas</h1>
    {!accounts ? <p role="alert">Could not load the demo. <a href="./#quota">Reload sample data</a></p>
      : !accounts.length ? <p>No subscriptions synced yet.</p> : <>
      <div className="aq-row">
        <select aria-label="Source device" value={device} onChange={event => setDevice(event.target.value)}>
          <option value="">All devices</option>
          {[...new Set(accounts.map(a => a.device))].map(name => <option key={name}>{name}</option>)}
        </select>
        <span>↑ Nearest reset · Local time</span>
      </div>
      <div className="aq-grid">{visible.map(account =>
        <article data-provider={account.provider} key={account.provider + account.name}>
          <header>
            <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
            <div><h2>{account.provider} <span>{account.name}</span></h2>{account.scope}</div>
          </header>
          {account.windows.map(reading => <Meter key={reading.label} {...{reading, account, now}}/>)}
          <footer>Synced from {account.device} · {local.format(account.synced)}</footer>
        </article>)}</div>
    </>}
  </main>
}
