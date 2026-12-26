// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useRef, useState} from 'react'
import {AccountIcon} from '../AccountIcon'
import {useLabels} from '../language'
import {guide} from './copy'
import {downloadFor, repo} from './downloads'
import './guide.css'

const workflows = repo + '/actions/workflows/'
const admin = repo + '/blob/main/supabase/mobile-read.md#'
const external = {target:'_blank', rel:'noopener noreferrer'}

function DownloadActions({platform,href,direct}:{platform:string,href:string,direct:boolean}) {
  const {language} = useLabels()
  const label = guide[language]
  const action = direct ? (platform === 'Mac' ? label.macDownload : label.winDownload) : label.builds
  const address = useRef<HTMLInputElement>(null)
  const [state,setState] = useState<'idle'|'writing'|'copied'|'manual'>('idle')
  useEffect(()=>{
    if (state !== 'copied') return
    const timer = setTimeout(()=>setState('idle'),3000)
    return ()=>clearTimeout(timer)
  },[state])

  async function copyLink() {
    if (state === 'writing') return
    setState('writing')
    try {
      await navigator.clipboard.writeText(href)
      setState('copied')
    } catch {
      setState('manual')
      address.current?.select()
    }
  }

  return <div className="dg-actions">
    <div className="dg-link-row">
      <input ref={address} type="text" readOnly dir="ltr" value={href}
        aria-label={platform+' · '+(direct ? label.link : label.pageLink)}
        onFocus={e=>e.currentTarget.select()} onClick={e=>e.currentTarget.select()}/>
      <button type="button" className="dg-copy" aria-busy={state === 'writing'} onClick={copyLink}>
        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
          {state === 'copied' ? <path d="m4 12 5 5L20 6"/> : <>
            <rect x="8" y="8" width="13" height="13" rx="3"/>
            <path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/>
          </>}
        </svg>
        <span aria-live="polite">{state === 'copied' ? label.copied : label.copy}</span>
      </button>
    </div>
    <div role="status">
      {state === 'manual' && <p>{label.manualCopy}</p>}
    </div>
    <a className="dg-download" {...external} href={href}>
      {action}
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d={direct ? 'M12 4v12m-5-5 5 5 5-5M5 17v3h14v-3' : 'M6 18 18 6M7 6h11v11'}/>
      </svg>
    </a>
    {!direct && <small className="dg-requires">{label.github}</small>}
  </div>
}

export type SelfEnrollment = {Mac?:boolean, Windows?:boolean}

export function DeviceGuide({hasDevices,selfEnrollment}:{hasDevices:boolean,selfEnrollment?:SelfEnrollment}) {
  const {language} = useLabels()
  const label = guide[language]
  const [adding, setAdding] = useState(false)
  const [mac, setMac] = useState(true)
  const expanded = !hasDevices || adding
  // Only an explicit release capability can replace the manual setup steps.
  const platform = mac ? 'Mac' : 'Windows'
  const automatic = selfEnrollment?.[platform] === true
  const {href,direct} = downloadFor(platform)

  return <div className="device-guide">
    {hasDevices && <button type="button" className="dg-toggle" aria-expanded={expanded}
      onClick={()=>setAdding(!adding)}>
      {expanded ? label.hide : label.add}
      <AccountIcon name={expanded ? 'up' : 'down'}/>
    </button>}
    {expanded && <>
      <div role="group" aria-label={label.platform} className="dg-platform">
        <button type="button" aria-pressed={mac} onClick={()=>setMac(true)}>Mac <small>arm64</small></button>
        <button type="button" aria-pressed={!mac} onClick={()=>setMac(false)}>Windows <small>x64</small></button>
      </div>
      <DownloadActions key={href} platform={platform} href={href} direct={direct}/>
    </>}
    <details>
      <summary>{expanded ? label.setupHelp : label.help}<AccountIcon name="down"/></summary>
      {expanded && <>
        <ol className="dg-steps">
          <li>
            <strong>{label.install}</strong>
            <p>{label.transfer}</p>
            {!direct && <p>{label.download} <code>{mac ? 'ArgusLens-macos-arm64' : 'ArgusLens-windows'}</code></p>}
            <p>{mac ? label.macInstall : label.winInstall}</p>
          </li>
          {automatic ? <li>
            <strong>{label.signIn}</strong>
            <p>{label.signInDetails}</p>
            <p>{label.localOnly}</p>
          </li> : <>
            <li>
              <strong>{mac ? label.verifyMac : label.approveWindows}</strong>
              <p>{mac ? label.macDetails : label.winDetails}</p>
              <a {...external} href={admin + (mac ? 'mac-device-setup' : 'windows-approval')}>
                {mac ? label.setup : label.grant}
              </a>
            </li>
            <li>
              <strong>{label.enable}</strong>
              <p>{label.consent} {mac ? label.macLimit : label.winLimit}</p>
            </li>
          </>}
          <li>
            <strong>{label.confirm}</strong>
            <p>{label.confirmDetails}</p>
          </li>
        </ol>
        <strong className="dg-trouble">{label.help}</strong>
      </>}
      <p>{label.retry} {label.phone}</p>
      {expanded && !direct && <>
        <p>{label.expired}</p>
        {mac && <a {...external} href={workflows + 'macos-fallback.yml'}>{label.recovery}</a>}
      </>}
    </details>
  </div>
}
