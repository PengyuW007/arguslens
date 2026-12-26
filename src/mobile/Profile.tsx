// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountIcon} from './AccountIcon'
import {running} from './release'
import {useRef} from 'react'
import {AuthText} from './auth'
import {useLabels} from './language'
import './profile.css'

type ProfileProps = {update?:React.ReactNode, owner:string, devices:{platform:string,device:string,status:string,received:number}[], email?:string, logout:()=>void}

function DeviceIllustration() {
  return <svg className="profile-devices" viewBox="0 0 180 96" aria-hidden="true">
    <g stroke="#477f90" strokeWidth="1">
      <ellipse cx="90" cy="49" rx="86" ry="25" transform="rotate(-16 90 49)" strokeDasharray="2 5"/>
      <ellipse cx="90" cy="49" rx="72" ry="40" opacity=".32"/>
    </g>
    <path d="M20 29h8m-4-4v8m122 23h6m-3-3v6"/>
    <circle cx="155" cy="25" r="2" fill="currentColor"/>
    <rect x="47" y="20" width="79" height="49" rx="6" fill="#112e3a"/>
    <rect x="53" y="26" width="67" height="37" rx="2" fill="#0e1c2b" stroke="#417480"/>
    <path d="M38 69h97q0 7-8 7H46q-8 0-8-7Z" fill="#15434a"/>
    <path d="M73 45h7l4-9 5 17 4-8h7"/>
    <rect x="111" y="39" width="26" height="44" rx="5" fill="#102733"/>
    <path d="M121 44h6m-5 34h4"/>
  </svg>
}

export function Profile({update, owner, email, devices, logout}:ProfileProps) {
  const {t,local,zone} = useLabels()
  const confirm = useRef<HTMLDialogElement>(null)
  return <main className="mobile-auth profile">
    <h1><AuthText label="Profile"/></h1>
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
    <section className="profile-card profile-connection">
      <h2><AuthText label="Desktop devices"/></h2>
      {!devices.length && <><DeviceIllustration/><p>{t('No devices to show.')}</p></>}
      {devices.map(d=><p key={d.device}>{d.platform} · {d.device} · {t(d.status)}<br/>
        {t('Last sync')} · {local.format(d.received)} · {zone}</p>)}
    </section>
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
