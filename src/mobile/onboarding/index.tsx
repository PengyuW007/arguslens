// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useContext} from 'react'
import {DirectAvailable} from '../direct/availability'
import {AccountIcon} from '../AccountIcon'
import {useLabels} from '../language'
import './style.css'

const labels = {
  en: {
    link: 'Link a desktop',
    direct: 'Connect on mobile',
    optional: 'Desktop sync is optional',
    optionalDetail: 'Link a computer to also see its monitored accounts here.',
    hint: 'Sync quotas and usage',
    failed: 'Couldn’t check for desktops',
    retry: 'Check your connection and tap Retry.',
    offline: 'We’ll check for desktops when you reconnect.',
    quota: 'Track your remaining quota',
    quotaDetail: 'Sync a desktop to see account balances, usage limits and reset times.',
    usage: 'See how you use each model',
    usageDetail: 'Sync a desktop to compare model calls, token counts and cache hit rates.',
    accounts: 'No quota readings yet',
    accountDetail: 'Your desktop has synced. Open ArgusLens there and check that monitoring is on for a supported account.'
  },
  zh: {
    link: '关联桌面端',
    direct: '手机直连',
    optional: '也可以同步桌面端',
    optionalDetail: '如需查看电脑上监测的其他账号，可关联桌面端。',
    hint: '同步额度和任务统计',
    failed: '无法获取桌面设备信息',
    retry: '请检查网络连接，然后轻点“重试”。',
    offline: '网络恢复后会自动检查桌面设备。',
    quota: '查看剩余额度',
    quotaDetail: '关联桌面端并同步后，即可查看账户余额、用量上限和重置时间。',
    usage: '了解各模型的使用情况',
    usageDetail: '关联桌面端并同步后，即可对比各模型的调用次数、Token 用量和缓存命中率。',
    accounts: '暂无额度数据',
    accountDetail: '桌面端已同步。请在桌面端打开 ArgusLens，检查是否已为支持的账户开启监控。'
  }
}

export function ReadStatus({notice}:{notice:string}) {
  const {t, language} = useLabels()
  const copy = labels[language]
  const offline = notice === 'Offline' || notice === 'Offline · stale'
  const failed = notice === 'Sync unavailable · stale'
  return <div className="desktop-read reader-notice" role="status">
    <strong>{offline ? t('Offline') : failed ? copy.failed : t(notice)}</strong>
    {offline && <p>{copy.offline}</p>}
    {failed && <p>{copy.retry}</p>}
  </div>
}

export function DesktopHint({onOpenProfile}:{onOpenProfile:()=>void}) {
  const copy = labels[useLabels().language]
  const available = useContext(DirectAvailable)
  return <aside className="desktop-hint">
    {available && <a href="#quota"><strong>{copy.direct}<AccountIcon name="right"/></strong></a>}
    <button type="button" onClick={onOpenProfile}>
      {!available && <span>{copy.hint}</span>}
      <strong>{copy.link}<AccountIcon name="right"/></strong>
    </button>
  </aside>
}

function DesktopGraphic({usage}:{usage:boolean}) {
  return <svg className="desktop-graphic" viewBox="0 0 156 92" fill="none" aria-hidden="true"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="78" cy="46" rx="75" ry="27" transform="rotate(-14 78 46)" stroke="#385867" strokeDasharray="2 6"/>
    <path d="M16 32h8m-4-4v8m112 24h6m-3-3v6"/>
    <rect x="37" y="13" width="82" height="56" rx="7" fill="#122f3a"/>
    <path d="M68 70l-2 9h24l-2-9M59 79h38"/>
    {usage ? <path d="M58 52V41m13 11V30m14 22V36m13 16V26" strokeWidth="6"/> :
      <g transform="translate(78 41) rotate(-90)" strokeWidth="6">
        <circle r="16" stroke="#355669"/>
        <circle r="16" strokeDasharray="68 101"/>
      </g>}
  </svg>
}

type EmptyProps = {kind:'usage'|'quota', onOpenProfile:()=>void} | {kind:'accounts', onOpenProfile?:never}

export function DesktopEmpty({kind, onOpenProfile}:EmptyProps) {
  const {t, language} = useLabels()
  const copy = labels[language]
  const optional = useContext(DirectAvailable) && kind==='quota'
  const usage = kind === 'usage'
  return <main className={usage ? 'al-usage' : 'aq'}>
    <div className="monitor-toolbar"><h1>{t(usage ? 'Task usage' : 'Quotas')}</h1></div>
    <article className="desktop-empty" role="status">
      {!optional && <DesktopGraphic usage={usage}/>}
      <h2>{optional ? copy.optional : copy[kind]}</h2>
      <p>{optional ? copy.optionalDetail : kind === 'accounts' ? copy.accountDetail : usage ? copy.usageDetail : copy.quotaDetail}</p>
      {onOpenProfile && <button type="button" onClick={onOpenProfile}>{copy.link}<AccountIcon name="right"/></button>}
    </article>
  </main>
}
