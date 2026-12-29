// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountIcon} from '../AccountIcon'
import {useLabels} from '../language'
import './style.css'

const labels = {
  en: {
    link: 'Link a desktop',
    quota: 'No desktop quotas yet',
    quotaDetail: 'Link a computer and enable sync to see its latest quotas and balances.',
    offline: 'We’ll check for desktops when you reconnect.',
    usage: 'See how you use each model',
    usageDetail: 'Sync a desktop to compare model calls, token counts and cache hit rates.',
    accounts: 'No desktop quota readings yet',
    accountDetail: 'For desktop readings, check which accounts you monitor on that computer.'
  },
  zh: {
    link: '关联桌面端',
    quota: '暂无桌面额度快照',
    quotaDetail: '关联电脑并开启同步后，即可在这里查看订阅额度和余额。',
    offline: '网络恢复后会自动检查桌面设备。',
    usage: '了解各模型的使用情况',
    usageDetail: '关联桌面端并同步后，即可对比各模型的调用次数、Token 用量和缓存命中率。',
    accounts: '暂无桌面额度读数',
    accountDetail: '如需查看桌面读数，请在对应电脑上检查已监控的账户。'
  }
}

export function ReadStatus({notice}:{notice:string}) {
  const {t, language} = useLabels()
  const copy = labels[language]
  const offline = notice === 'Offline'
  return <div className="desktop-read reader-notice" role="status">
    <strong>{t(notice)}</strong>
    {offline && <p>{copy.offline}</p>}
  </div>
}

export function DesktopHint({onOpenProfile}:{onOpenProfile:()=>void}) {
  const copy = labels[useLabels().language]
  return <aside className="desktop-hint">
    <button type="button" onClick={onOpenProfile}>
      <strong>{copy.link}<AccountIcon name="right"/></strong>
    </button>
  </aside>
}

function DesktopGraphic() {
  return <svg className="desktop-graphic" viewBox="0 0 156 92" fill="none" aria-hidden="true"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="78" cy="46" rx="75" ry="27" transform="rotate(-14 78 46)" stroke="var(--scroll-thumb)" strokeDasharray="2 6"/>
    <path d="M16 32h8m-4-4v8m112 24h6m-3-3v6"/>
    <rect x="37" y="13" width="82" height="56" rx="7" fill="var(--accent-soft)"/>
    <path d="M68 70l-2 9h24l-2-9M59 79h38"/>
    <path d="M58 52V41m13 11V30m14 22V36m13 16V26" strokeWidth="6"/>
  </svg>
}

type EmptyProps = {kind:'usage'|'quota', onOpenProfile:()=>void} | {kind:'accounts', onOpenProfile?:never}

export function DesktopEmpty({kind, onOpenProfile}:EmptyProps) {
  const {t, language} = useLabels()
  const copy = labels[language]
  const usage = kind === 'usage'
  return <main className={usage ? 'al-usage' : 'aq'}>
    <div className="monitor-toolbar"><h1>{t(usage?'Task usage':'Quotas')}</h1></div>
    <article className="desktop-empty" role="status">
      {usage && <DesktopGraphic/>}
      <h2>{copy[kind]}</h2>
      <p>{kind==='quota' ? copy.quotaDetail : usage ? copy.usageDetail : copy.accountDetail}</p>
      {onOpenProfile && <button type="button" onClick={onOpenProfile}>{copy.link}<AccountIcon name="right"/></button>}
    </article>
  </main>
}
