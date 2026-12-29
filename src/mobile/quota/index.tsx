// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {durationValue,formatNumber} from '../../shared/count'
import {Count,Money,Percent} from '../../shared/NumberDetail'
import {subscriptions} from './aggregate'
import {useLabels} from '../language'
import {useLayoutEffect, useRef, useState} from 'react'
import {translate} from '../../shared/i18n'
import {expandedQuota} from '../../renderer/quota-view'
import {identity} from '../identity'
import {expired, ordered, sorts, status, type Account, type WindowReading} from './mock'
import {QuotaSort} from './QuotaSort'
import {useResetClock} from '../intelligence/ResetNotice'
import {withResets, type PublicReset} from './resets'
import {QuotaResets, ResetTime} from './ResetTime'
import './quota.css'

function countdown(ms: number, t: ReturnType<typeof useLabels>['t']) {
  const minutes = Math.ceil(ms / 60000)
  return [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60]
    .map((n, i) => n ? t(['{n}d', '{n}h', '{n}m'][i], {n:durationValue(n)}) : '').filter(Boolean).join(' ')
}

const statusLabels = {
  Low: 'Low quota',
  Stale: 'Outdated',
  'Awaiting confirmation': 'Awaiting update'
}

function windowLabel(label:string, labels:ReturnType<typeof useLabels>) {
  if (label === 'Balance') return translate(labels.language,'shortBalance')
  if (label === 'Credit balance') return translate(labels.language,'accountCredit')
  if (label === 'Key limit') return translate(labels.language,'keyLimit')
  if (label === 'weekly') return labels.t('Weekly')
  const hours = label.match(/^(\d+(?:\.\d+)?) hours$/)
  return hours ? durationValue(hours[1]) + ' ' + translate(labels.language,Number(hours[1])===1?'hour':'hours') : labels.t(label)
}

function scopeLabel(scope:string, {language,t}:ReturnType<typeof useLabels>) {
  if (language === 'zh') {
    if (scope === 'Account funds') return translate(language,'balance')
    const plan = translate(language,'subscription') + ' · ' + t('Models') + ' ' + t('Unknown')
    if (scope === 'Shared plan windows · Model list unavailable') return t('Shared') + plan
    if (scope === 'Subscription · Model scope unavailable') return plan
  }
  return t(scope)
}

function Meter({account, reading, now, grouped, showTime, expanded, children}: {
  account: Account, reading: WindowReading, now: number, grouped: boolean,
  showTime: boolean, expanded: boolean, children?: React.ReactNode
}) {
  const labels = useLabels()
  const {t, local, language} = labels
  const label = windowLabel(reading.label, labels)
  const state = status(account, reading, now)
  const past = !reading.balance && reading.reset <= now
  const outdated = past || state === 'Stale'
  const reviews = reading.amount?.match(/^(\d+) of (\d+) reviews$/)
  const annotate = (value:string) => t(outdated ? '{value} last seen' : '{value} remaining', {value})
  const {balance,remaining} = reading
  const spent = balance && remaining == null
  const value = balance ? <Money inline currency={balance.currency} value={remaining ?? balance.spent}/> : <Percent inline value={remaining}/>
  const showCaption = outdated || !spent
  const captionKey = outdated ? 'last seen' : reading.balance && language === 'en' ? 'remaining' : 'left'
  const caption = showCaption && <span>{t(captionKey)}</span>
  const walletCaption = balance && language === 'en'
  return <section className="aq-meter" data-state={state}>
    <div>
      <div className="aq-row aq-reading">
        <div className="aq-label">
          <strong>{label}</strong>
          {(state !== 'Current' && !(state === 'Stale' && grouped)) && <small>{t(statusLabels[state])}</small>}
          {walletCaption && caption}
        </div>
        <b>{language === 'zh' && caption} {spent && translate(language,'amountSpent').replace('{amount}','')}{value} {language === 'en' && !balance && caption}</b>
      </div>
      {spent && <div>{translate(language,'keyLimit')} · {t('Unknown')}</div>}
      {!balance && <meter aria-valuetext={formatNumber(remaining,'percent','detail')} aria-label={annotate(label)} min="0" max="100" value={remaining}/>}
      {!balance && (reviews ? <div>{annotate(t('{remaining} of {limit} reviews')).split(/(\{remaining\}|\{limit\})/).map(part =>
        part === '{remaining}' ? <Count key={part} value={reviews[1]}/> :
        part === '{limit}' ? <Count key={part} value={reviews[2]}/> : part
      )}</div> : reading.amount && <div>{annotate(t(reading.amount))}</div>)}
    </div>
    <div className="aq-status">
      {!balance && <>
        {reading.unknownReset && <div>{language === 'zh' ? t('Official reset') + ' · ' + t('Unknown') : t('Official reset unavailable')}</div>}
        {!reading.unknownReset && reading.detail?.state !== 'active' && <div className="aq-row aq-deadline">
          <span>{t(past ? 'Reset passed' : 'Reset')} · {local.format(reading.reset)}</span>
          {!past && <time>{t('in {time}', {time:countdown(reading.reset - now, t)})}</time>}
        </div>}
        <ResetTime reading={reading} now={now} expanded={expanded}/>
      </>}
      {(balance || showTime) && <div className="aq-updated">{t(outdated ? 'Last successful reading' : 'Updated')} · {local.format(reading.at ?? account.synced)}</div>}
      {!balance && !outdated && !!reading.earlyHours && <aside>{t('Forecast · Runs out {n}h before reset', {n:durationValue(reading.earlyHours)})}</aside>}
      {children}
    </div>
  </section>
}

function cardKey(account: Account) {
  return identity(account.provider, account.accountId, account.poolId)
    ?? JSON.stringify([account.provider, account.name, account.device, account.scope])
}

export default function Quotas({accounts,now: snapshot,notices=[],children}: {
  accounts: Account[] | null, now: number, notices?: PublicReset[], children?: React.ReactNode
}) {
  const pools = subscriptions(accounts ?? [], snapshot)
  const deadline = Math.max(0, ...notices.map(n => n.story.plan?.at ?? 0),
    ...pools.flatMap(a => a.windows.map(w => w.forecast?.estimate ?? 0)))
  const now = useResetClock(snapshot, deadline)
  const labels = useLabels()
  const {t,local,language} = labels
  const [sort, setSort] = useState<typeof sorts[number]>(sorts[0])
  const visible = ordered(pools.map(a => withResets(a, notices, now, labels.dayInZone)), now, sort)
  const [preferences, setPreferences] = useState<Record<string,boolean>>({})
  const isOpen = (account:Account) => expandedQuota(preferences, cardKey(account), visible.length)
  function expand(list:Account[], open:boolean) {
    setPreferences(previous => ({...previous, ...Object.fromEntries(list.map(a => [cardKey(a), open]))}))
  }
  const [destination, setDestination] = useState<string>()
  const heading = useRef<HTMLButtonElement>(null)
  function showAccount(account: Account) {
    expand([account], true)
    setDestination(cardKey(account))
  }
  // Wait for the expanded layout and resolve by card identity across reordering.
  useLayoutEffect(() => {
    if (!destination) return
    heading.current?.focus({preventScroll:true})
    heading.current?.closest('article')?.scrollIntoView({block:'start'})
    setDestination(undefined)
  }, [destination])
  const allOpen = visible.every(isOpen)
  const allExpired = (a:Account) => a.windows.every(w => expired(a,w,now))
  const historical = visible.every(allExpired)
  function timesFor(list:Account[]) {
    const times = list.flatMap(a => a.windows.map(w => w.at ?? a.synced))
    const first = local.format(Math.min(...times))
    const last = local.format(Math.max(...times))
    return {distinct:first !== last, text:t(list.every(allExpired) ? 'Last successful reading' : 'Updated') + ' · ' + (first === last ? last : first + ' – ' + last)}
  }
  const history = historical && visible.length ? timesFor(visible) : null
  return <main className="aq">
    <div className="monitor-toolbar">
      <h1>{t('Quotas')}</h1>
      {visible.length > 0 && <div className="monitor-tools">
        <QuotaSort sort={sort} onChange={setSort}/>
        <button className="aq-bulk" aria-controls="quota-accounts" onClick={()=>expand(visible,!allOpen)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={allOpen ? 'm7 4 5 5 5-5m-10 16 5-5 5 5' : 'm7 9 5-5 5 5m-10 6 5 5 5-5'}/>
          </svg>
          <span className="aq-bulk-label">
            <span aria-hidden={allOpen}>{translate(language,'expandAll')}</span>
            <span aria-hidden={!allOpen}>{translate(language,'collapseAll')}</span>
          </span>
        </button>
      </div>}
    </div>
    <div className="aq-source">{t('Latest successful quota readings synced from your computers.')}</div>
    {children}
    <QuotaResets notices={notices} accounts={visible} now={now} onShowAccount={showAccount}/>
    {!visible.length ? <article role={accounts?.length === 0 ? 'status' : 'alert'}>
      {t(!accounts ? 'Could not load quotas.' : accounts.length ? 'No valid readings available.' : 'No desktop quota readings available.')}

    </article> : (
      <>
        {history && <div className="aq-history" role="status">
          <strong>{t('Historical snapshot')} · </strong>{history.text}
        </div>}
        <div className="aq-list">
          <div className="aq-columns" aria-hidden="true">
            <span>{t('Account')}</span>
            <span>{t(historical ? 'last seen' : 'Quota reading')}</span>
            <span>{t('Reset')} · {t('Status')}</span>
          </div>
          <div className="aq-grid" id="quota-accounts">{visible.map(account => {
            const key = cardKey(account)
            const open = isOpen(account)
            const grouped = allExpired(account)
            const [first, ...others] = account.windows
            const stamp = timesFor([account])
            const meterProps = {account, now, grouped, expanded:open}
            const name = account.name === 'Device account' ? t('Device') + ' · ' + t('Account') : account.name
            return <article data-provider={account.provider} key={key}>
              <div className="aq-summary">
                <div>
                  <h2><button aria-expanded={open} ref={key === destination ? heading : undefined} onClick={()=>expand([account],!open)}>
                    <i aria-hidden="true">{account.provider === "OpenAI" ? "AI" : account.provider === "OpenRouter" ? "OR" : account.provider.slice(0,2).toUpperCase()}</i>
                    <span>{account.provider} <span className="aq-identity">{name}{account.device && ' · ' + account.device}</span></span>
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m3 6 6 6 6-6"/>
                    </svg>
                  </button></h2>
                  {grouped && !historical && <div className="aq-history">{t('Outdated')} · {stamp.text}</div>}
                </div>
                <Meter {...meterProps} reading={first} key={first.windowId ?? 0}
                  showTime={stamp.distinct || history?.distinct || (!open && !grouped && expired(account,first,now))}>
                  {!open && others.map((w,i) => {
                    const state = status(account,w,now)
                    const risk = state !== 'Current' && !(state === 'Stale' && grouped)
                    if (!risk && !w.detail) return null
                    const period = windowLabel(w.label,labels)
                    return <div key={w.windowId ?? i}>
                      {risk && <div className="aq-risk">{period} · {t(statusLabels[state])}
                          {state === 'Low' && <> · <Percent value={w.remaining}/></>}</div>}
                      {w.detail && <ResetTime reading={w} now={now} period={period} expanded={false}/>}
                    </div>
                  })}
                </Meter>
              </div>
              {open && <div className="aq-details">
                <div className="aq-meta">
                  <div>{scopeLabel(account.scope,labels)}</div>
                  {!stamp.distinct && !grouped && !first.balance && <div>{stamp.text}</div>}
                </div>
                {others.map((reading,i) => <Meter {...meterProps} key={reading.windowId ?? i} reading={reading} showTime={stamp.distinct}/>)}
              </div>}
            </article>
          })}</div>
        </div>
      </>
    )}
  </main>
}
