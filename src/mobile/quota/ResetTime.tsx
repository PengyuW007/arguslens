// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useId, useState} from 'react'
import {compactCount} from '../../shared/count'
import {countdown} from '../../shared/announcements'
import {translate} from '../../shared/i18n'
import {useResetClock, useResetDismissals} from '../intelligence/ResetNotice'
import {useLabels} from '../language'
import type {Account, WindowReading} from './mock'
import {resetSummary, type PublicReset, type ResetDetail} from './resets'

export function QuotaResets({notices, accounts = [], now, onShowAccount}: {
  notices: PublicReset[], accounts?: Account[], now: number, onShowAccount?: (account: Account) => void
}) {
  const {language, t, timeOfDay, forecastDay} = useLabels()
  // Quotas owns the shared clock when cards are present.
  const clock = useResetClock(now, accounts.length ? undefined : Math.max(0, ...notices.map(n => n.story.plan?.at ?? 0)))
  const {seen, dismiss} = useResetDismissals()
  const panel = useId()
  const [open, setOpen] = useState(false)
  const summary = resetSummary(accounts, notices, clock, seen)
  if (!summary) return null
  const {providers, keys, phase, changed, outdated} = summary
  const n = providers.length
  const title = changed ? t('Revised forecast') :
    t(n === 1 ? '1 provider has a reset forecast' : '{n} providers have reset forecasts', {n:compactCount(n)})
  return <div className="quota-resets" data-reminder={phase}>
    <button type="button" className="reset-toggle" aria-expanded={open} aria-controls={panel}
      onClick={() => setOpen(value => !value)}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2"/>
      </svg>
      <span>{title}{outdated && ' · ' + t('Outdated')}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 6 6 6 6-6"/>
      </svg>
    </button>
    <div id={panel} className="reset-providers" hidden={!open}>
      <ul>{providers.map(row => {
        const {provider, account} = row
        const target = account ?? accounts.find(a => a.provider === provider)
        const label = <>
          <span className="reset-name">{provider}</span>
          {'at' in row && <time dateTime={new Date(row.at).toISOString()}>
            <span className="reset-date">{forecastDay(row.at, clock)}</span>{language === 'zh' ? ' ' : ' · '}
            <span>{t(row.by ? 'By' : 'Est.')}</span>{' '}{timeOfDay(row.at)}
          </time>}
        </>
        return <li key={provider}>
          {target && onShowAccount ?
            <button type="button" onClick={() => {
              setOpen(false)
              onShowAccount(target)
            }}>
              {label}
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
                fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 3 5 5-5 5"/>
              </svg>
            </button> : <div className="reset-info">{label}</div>}
          {!accounts.length && 'at' in row && <div className="reset-clock">{countdown(row.at,clock)}</div>}
        </li>
      })}</ul>
      <button type="button" className="reset-dismiss" onClick={() => {
        setOpen(false)
        dismiss(keys)
      }}>{translate(language,'dismissAlert')}</button>
    </div>
  </div>
}

function Source({detail}: {detail: ResetDetail}) {
  const {language, t, stamp} = useLabels()
  const story = detail.notice?.story
  const cached = detail.notice?.cachedAt
  const source = detail.source === 'thsottiaux' ? 'Tibo (@thsottiaux)' : detail.source
  return <div className="aq-source">
    {story ? <><a href={story.url} target="_blank" rel="noopener noreferrer"
      aria-label={source + ' · ' + t('Open original')}>{source} ↗</a>
      {' · ' + (story.feed.mirror ? 'Bluesky' : 'X') + ' · ' + translate(language,'newsMirror')}</> : source}
    {cached && <div>{t('Outdated')} · {t('Last successful reading')} · {stamp(cached)}</div>}
  </div>
}

export function ResetTime({reading, now, expanded, period}: {
  reading: WindowReading, now: number, expanded: boolean, period?: string
}) {
  const {language, t, stamp, zone} = useLabels()
  const {detail, reset} = reading
  if (!detail) return null
  const label = detail.by ? translate(language,'resetDeadline') :
    detail.notice ? translate(language,'announcedReset') : t('Estimated reset')
  const active = detail.state === 'active'
  const message = detail.state === 'cancelled' ? t('Reset forecast') + ' · ' + t('Cancelled') :
    detail.state === 'reported' ? translate(language,'resetReported') :
    detail.state === 'unknown' ? translate(language,'resetUnknown') :
    detail.state === 'elapsed' ? t('Reset time passed. Recovery is unconfirmed.') :
    t('Recovery is unconfirmed.')
  return <div className="aq-reset" data-reset={detail.state}>
    {'at' in detail && <div className="aq-row">
      <span>{period && period + ' · '}{label}</span>
      <span>{stamp(detail.at)}</span>
      {active && <time className="reset-clock">{countdown(detail.at,now)}</time>}
    </div>}
    {expanded && <>
      {active && <div>{t('Official reset')} · {stamp(reset)} · <bdi>{zone}</bdi></div>}
      <Source detail={detail}/>
    </>}
    <div>{period && !('at' in detail) && period + ' · '}
      {!expanded && detail.notice?.cachedAt && t('Outdated') + ' · '}
      {!expanded && active && (detail.source === 'thsottiaux' ? 'Tibo' : detail.source) + ' · '}
      {message}</div>
  </div>
}
