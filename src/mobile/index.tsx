// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {DirectAvailable,useDirectAvailability} from './direct/availability'
import {Direct} from './direct'
import {BrandMenu} from './BrandMenu'
import {AccountIcon} from './AccountIcon'
import {useState, useEffect, useRef} from 'react'
import {useRelease} from './release'
import {createRoot} from 'react-dom/client'
import {Monitor, SyncStatus} from './Monitor'
import {useReader} from './reader'
import {Profile} from './Profile'
import {LanguageProvider,useLabels} from './language'
import {useMobileAuth} from './auth'
import {compactCount} from '../shared/count'
import {landingPage} from './onboarding/landing'
import './shell.css'

const pages = [
  {id: 'usage', title: 'Usage', path: 'M4 20V10m8 10V4m8 16v-7'},
  {id: 'quota', title: 'Quotas', path: 'M20 13a8 8 0 1 1-9-9v9z M15 3v6h6a8 8 0 0 0-6-6Z'},
  {id: 'intelligence', title: 'Intelligence', path: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 2v6m-3-3h6'}
]
function current() {
  return pages.find(page => '#' + page.id === location.hash)?.id
}

function Shell() {
  const {session,refresh,form,signIn,logout,ready,busy}=useMobileAuth()
  const [profile,openProfile]=useState(false)
  const restoreFocus = useRef(false)
  const update=useRelease(ready && !busy && !!session && !location.search, profile)
  const reader=useReader({session,refresh})
  const {t}=useLabels()
  const [route, setPage] = useState(current)
  const [home, setHome] = useState<{owner:string, page:string}>()
  const owner = session?.owner
  const available = useDirectAvailability(session,reader.offline)
  const initial = landingPage(reader)
  // Keep the first successful choice for Back, including while Profile is open.
  useEffect(() => {
    if (!owner) setHome(undefined)
    else if (initial && home?.owner !== owner) setHome({owner, page:initial})
  }, [owner, initial, home])
  const id = route ?? (home && home.owner === owner ? home.page : initial)
  useEffect(() => {
    const change = () => {
      setPage(current())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if(!session)return <div className="al-shell auth-shell">
    <BrandMenu key="login" enter={signIn}/>
    <img className="auth-logo" src="./512.png" alt=""/>
    {form}
  </div>
  const devices=(reader.data?.devices??[]).map(({platform,device,received})=>({
    platform,device:device.slice(0,8),received,
    status:!reader.offline&&!reader.message&&reader.now-received<180000?'Online' as const:'Offline' as const
  }))
  const direct = available && <Direct key={'direct-'+session.owner} session={session} visible={!profile && id==='quota'}
    offline={reader.offline} desktop={devices.length>0}/>
  if(profile)return <div className="al-shell auth-shell">
    <header>
      <button className="account-close" autoFocus aria-label={t('Close')} onClick={()=>{
        restoreFocus.current = true
        openProfile(false)
      }}><AccountIcon name="close"/></button>
    </header>
    {direct}
    <Profile update={update} owner={session.owner} email={session.email} devices={devices} logout={()=>{openProfile(false);logout()}}/>
  </div>
  const online = devices.filter(device=>device.status==='Online').length
  const status = reader.offline ? 'Offline' : reader.message || (!reader.data ? 'Connecting…'
    : !devices.length ? 'Waiting for a desktop' : !online ? 'Stale'
    : online < devices.length ? 'Some devices offline' : 'Synced')
  const summary = t(status) + (reader.data ? ' · ' + t(online===1?'1 device online':'{count} devices online',{count:compactCount(online)}) : '')
  function onOpenProfile() {
    restoreFocus.current = false
    openProfile(true)
  }
  return <div className="al-shell">
    <BrandMenu summary={summary} pinSession={session} restore={restoreFocus.current} enter={onOpenProfile}><SyncStatus reader={reader}/></BrandMenu>
    {update}
    {direct}
    <DirectAvailable.Provider value={available}>
      <Monitor key={session.owner} page={id} reader={reader} onOpenProfile={onOpenProfile}/>
    </DirectAvailable.Provider>
    <nav aria-label={t('Mobile pages')}>{pages.map(page =>
      <a key={page.id} href={'#' + page.id} aria-current={page.id === id ? 'page' : undefined}>
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={page.path}/></svg>
        {t(page.title)}
      </a>)}</nav>
  </div>
}

createRoot(document.getElementById('root')!).render(<LanguageProvider><Shell/></LanguageProvider>)
