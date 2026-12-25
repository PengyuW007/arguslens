import {compactCount} from '../../shared/count'
import {subscriptions} from './aggregate'
import {useLabels} from '../language'
import {useState} from 'react'
import {ordered, sorts, status, type Account, type WindowReading} from './mock'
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
  const reviews = reading.amount?.match(/^(\d+) of (\d+) reviews$/)
  const detail = reviews ? t('{remaining} of {limit} reviews', {
    remaining:compactCount(reviews[1]), limit:compactCount(reviews[2])
  }) : reading.amount && t(reading.amount)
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
      {detail && <div>{t(outdated ? '{value} last seen' : '{value} remaining', {value:detail})}</div>}
      {reading.unknownReset ? <div>{t('Official reset unavailable')}</div> : <div className="aq-row">{t(past ? 'Reset passed' : 'Reset')} · {local.format(reading.reset)}
        {!past && <time>{t('in {time}', {time:countdown(reading.reset - now, t)})}</time>}
      </div>}
    </>}
    <div className="aq-updated">{t('Updated')} · {local.format(reading.at ?? account.synced)}</div>
    {!reading.balance && !outdated && !!reading.earlyHours && <aside>{t('Forecast · Runs out {n}h before reset', {n:number(reading.earlyHours)})}</aside>}
  </section>
}

export default function Quotas({accounts,now}: {accounts: Account[] | null, now: number}) {
  const {t} = useLabels()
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

    </article> : (
      <div className="aq-grid">{visible.map((account, index) =>
        <article data-provider={account.provider} key={index}>
          <header>
            <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
            <div><h2>{account.provider} <span>{account.name}</span></h2>{t(account.scope)}</div>
          </header>
          {account.device && <small>{account.device}</small>}
          {account.windows.map((reading, i) => <Meter key={i} {...{reading, account, now}}/>)}
        </article>)}</div>
    )}
  </main>
}
