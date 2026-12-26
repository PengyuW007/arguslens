// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountIcon} from './AccountIcon'
import {useLabels} from './language'
import {useRef} from 'react'

type Device = {
  device: string
  platform: string
  received?: number | null
  status?: 'Online' | 'Offline'
}

type AccountProps = {devices: Device[]} & (
  | {demo: true}
  | {demo?: false, session: {email?: string, owner: string}, logout: () => void}
)

export function AccountPanel(props: AccountProps) {
  const {t, fullStamp, zone} = useLabels()
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button className="account-open" onClick={() => dialog.current?.showModal()}
      aria-label={t(props.demo ? 'Demo · Account' : 'Account')}>
      <AccountIcon name="account"/>
    </button>
    <dialog className="account-panel" ref={dialog} aria-labelledby="account-heading">
      <form method="dialog"><button className="account-close" aria-label={t('Close')}><AccountIcon name="close"/></button></form>
      <h2 id="account-heading">{t('Account')}</h2>
      <p>{props.demo ? t('Demo only · No signed-in account') : props.session.email || props.session.owner}</p>
      <h3>{t(props.demo ? 'Sample devices' : 'Connected devices')}</h3>
      {!props.devices.length && <p>{t('No devices to show.')}</p>}
      {props.devices.map(({device, platform, received, status}) =>
        <section key={device}>
          <strong>{platform}</strong> · {t(status ?? 'Unknown')}
          {device !== platform && <small>{device}</small>}
          <small>{t('Last sync')} · {received && received > 0 && Number.isFinite(new Date(received).getTime())
            ? fullStamp(received) + ' · ' + zone : t('Unknown')}</small>
        </section>)}
      {!props.demo && <button onClick={props.logout}><AccountIcon name="exit"/>{t('Sign out')}</button>}
    </dialog>
  </>
}
