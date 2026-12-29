// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../shared/count'
import {AccountIcon} from './AccountIcon'
import {running} from './release'
import {useRef} from 'react'
import {AuthText} from './auth'
import {useLabels} from './language'
import {DeviceGuide} from './device-guide'
import {enrollmentForDownloads, type SelfEnrollment} from './device-guide/downloads'
import {guide} from './device-guide/copy'
import './profile.css'

type ProfileProps = {
  manageAccounts?:()=>void
  showSetup?:boolean
  connections?:string[]
  desktopMessage?:string
  update?:React.ReactNode
  owner:string
  devices:{platform:string,device:string,status:string,received:number}[]
  selfEnrollment?:SelfEnrollment
  email?:string
  logout:()=>void
}

function DeviceIllustration() {
  return <svg className="profile-devices" viewBox="0 0 180 96" aria-hidden="true">
    <g stroke="var(--accent-border)" strokeWidth="1">
      <ellipse cx="90" cy="49" rx="86" ry="25" transform="rotate(-16 90 49)" strokeDasharray="2 5"/>
      <ellipse cx="90" cy="49" rx="72" ry="40" opacity=".32"/>
    </g>
    <path d="M20 29h8m-4-4v8m122 23h6m-3-3v6"/>
    <circle cx="155" cy="25" r="2" fill="currentColor"/>
    <rect x="47" y="20" width="79" height="49" rx="6" fill="var(--accent-soft)"/>
    <rect x="53" y="26" width="67" height="37" rx="2" fill="var(--panel2)" stroke="var(--accent-border)"/>
    <path d="M38 69h97q0 7-8 7H46q-8 0-8-7Z" fill="var(--accent-dim)"/>
    <path d="M73 45h7l4-9 5 17 4-8h7"/>
    <rect x="111" y="39" width="26" height="44" rx="5" fill="var(--accent-soft)"/>
    <path d="M121 44h6m-5 34h4"/>
  </svg>
}

export function Profile({manageAccounts, showSetup=false, connections=[], desktopMessage, update, owner, email, devices, selfEnrollment = enrollmentForDownloads(), logout}:ProfileProps) {
  const {t,language,local,zone} = useLabels()
  const label = guide[language]
  const confirm = useRef<HTMLDialogElement>(null)
  const receipts = devices.filter(d => d.device && d.platform && Number.isSafeInteger(d.received) &&
    d.received > 0 && Number.isFinite(new Date(d.received).getTime()))
  const recent = (status:string) => status==='Recent sync' || status==='Online'
  return <main className="mobile-auth profile">
    <h1><AuthText label="Account & devices"/></h1>
    <p className="profile-status">{t('Signed in')}</p>
    <div className="profile-version">{t('Running version')} · {running}</div>
    {update}
    <section className="profile-card profile-identity">
      <AccountIcon name="account"/>
      <div>
        <h2><AuthText label={email ? 'Email' : 'Account ID'}/></h2>
        <bdi>{email || owner}</bdi>
      </div>
    </section>
    <section className="profile-card profile-providers">
      <h2>{t('AI accounts')}</h2>
      <p>{connections.length ? t('Connected in this tab')+' · '+connections.join(' · ') : t('Check quotas on your phone without linking a desktop.')}</p>
      {manageAccounts && <button onClick={manageAccounts}>{t('Manage AI accounts')}<AccountIcon name="right"/></button>}
    </section>
    <details className="profile-card profile-connection dg-card" open={showSetup || receipts.length>0}>
      <summary>{t('Desktop devices')}{receipts.length>0 && ' ('+compactCount(receipts.length)+')'}<AccountIcon name="down"/></summary>
      <p>{t('Desktop sync is optional. It shares local readings and task history.')}</p>
      {desktopMessage && <p role="status">{t(desktopMessage)}</p>}
      {!receipts.length && <div className="dg-heading">
        <h2>{label.connect}</h2>
        <DeviceIllustration/>
      </div>}
      <div aria-live="polite">
        {receipts.map(d=><div key={d.device} className="dg-device">
          <div><bdi>{d.platform} · {d.device}</bdi><span data-online={recent(d.status)}>{t(d.status)}</span></div>
          <p>{recent(d.status) ? label.received : t('Last sync')} · {local.format(d.received)} · {zone}</p>
        </div>)}
      </div>
      <DeviceGuide key={owner} hasDevices={receipts.length > 0} selfEnrollment={selfEnrollment}/>
    </details>
    <button className="profile-exit" onClick={() => confirm.current?.showModal()}>
      <AccountIcon name="exit"/>
      <AuthText label="Sign out"/>
    </button>
    <dialog ref={confirm} aria-labelledby="exit-heading">
      <div className="profile-confirm">
        <h2 id="exit-heading"><AuthText label="Sign out here?"/></h2>
        <p><AuthText label="Your other devices will stay signed in."/></p>
        <div className="profile-actions">
          <button autoFocus onClick={() => confirm.current?.close()}>{t('Cancel')}</button>
          <button onClick={logout}><AccountIcon name="exit"/>{t('Sign out')}</button>
        </div>
      </div>
    </dialog>
  </main>
}
