// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {startTheme} from '../shared/theme'
import {useDirectAvailability} from './direct/availability'
import {Direct} from './direct'
import {useProviderReads} from './direct/readings'
import type {Session} from './auth-client'
import {BrandMenu} from './BrandMenu'
import {AccountIcon} from './AccountIcon'
import {useState, useEffect, useRef} from 'react'
import {useRelease} from './release'
import {createRoot} from 'react-dom/client'
import {Monitor, RefreshButton, SyncStatus} from './Monitor'
import {useReader} from './reader'
import {Profile} from './Profile'
import {LanguageProvider,useLabels} from './language'
import {useMobileAuth} from './auth'
import {providers} from './direct/client'
import './shell.css'

const pages = [
  {id: 'usage', title: 'Usage', path: 'M4 20V10m8 10V4m8 16v-7'},
  {id: 'quota', title: 'Quotas', path: 'M20 13a8 8 0 1 1-9-9v9z M15 3v6h6a8 8 0 0 0-6-6Z'},
  {id: 'intelligence', title: 'Intelligence', path: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 2v6m-3-3h6'}
]
function current() {
  return pages.find(page => '#' + page.id === location.hash)?.id ?? 'quota'
}

function Shell() {
  const {session,refresh,form,signIn,logout,ready,busy}=useMobileAuth()
  const [profile,openProfile]=useState(false)
  const update=useRelease(ready && !busy && !!session && !location.search, profile)
  if(!session)return <div className="al-shell auth-shell">
    <BrandMenu key="login" enter={signIn}/>
    <img className="auth-logo" src="./512.png" alt=""/>
    {form}
  </div>
  return <SignedIn key={session.owner} session={session} refresh={refresh} logout={logout}
    profile={profile} openProfile={openProfile} update={update}/>
}

function Accounts({session,offline,reads,back}:{
  session:Session,offline:boolean,reads:ReturnType<typeof useProviderReads>,back:()=>void
}) {
  const {t}=useLabels()
  const availability=useDirectAvailability(session,offline)
  const expired=session.expires<=Date.now()
  const count=reads.connected.length
  function refresh() {
    reads.refreshAll()
    if (!availability.checking) availability.recheck()
  }
  return <div className="al-shell">
    <header>
      <button className="account-back" autoFocus onClick={back}>
        <AccountIcon name="right"/>{t('Account & devices')}
      </button>
      <div className="reader-bar">
        <RefreshButton offline={offline} onRefresh={refresh} busy={count ? !!reads.pending : availability.checking}
          disabled={expired || (count ? reads.pending===count : availability.checking)}/>
      </div>
    </header>
    {expired ? <p className="reader-notice" role="status">{t('Session expired. Sign in again.')}</p> :
      <Direct session={session} offline={offline} availability={availability} reads={reads}/>}

  </div>
}

function SignedIn({session,refresh,logout,profile,openProfile,update}:{
  session:Session,refresh:()=>Promise<void>,logout:()=>void,
  profile:boolean,openProfile:(open:boolean)=>void,update:React.ReactNode
}) {
  const restoreFocus = useRef(false)
  const [showSetup,setShowSetup]=useState(false)
  const reader=useReader({session,refresh})
  const {t}=useLabels()
  const [id, setPage] = useState(current)
  const [managing,setManaging]=useState(false)
  const reads = useProviderReads(session,profile && managing)
  useEffect(() => {
    const change = () => {
      setPage(current())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const devices=(reader.data?.devices??[]).map(({platform,device,received})=>({
    platform,device:device.slice(0,8),received,
    status:reader.now-received>180000?'Historical snapshot':'Recent sync'
  }))
  if (profile && managing) return <Accounts session={session} offline={reader.offline} reads={reads}
    back={()=>setManaging(false)}/>
  if(profile)return <div className="al-shell auth-shell">
    <header>
      <button className="account-close" autoFocus aria-label={t('Close')} onClick={()=>{
        restoreFocus.current = true
        openProfile(false)
      }}><AccountIcon name="close"/></button>
    </header>
    <Profile showSetup={showSetup} manageAccounts={()=>setManaging(true)}
      connections={reads.connected.map(id=>providers[id])} desktopMessage={reader.message}
      update={update} owner={session.owner} email={session.email} devices={devices} logout={()=>{openProfile(false);logout()}}/>
  </div>
  function onOpenProfile(setup=false) {
    setShowSetup(setup)
    restoreFocus.current = false
    openProfile(true)
  }
  return <div className="al-shell">
    <BrandMenu notice={reader.message} pinSession={session} restore={restoreFocus.current} enter={()=>onOpenProfile()}>
      <SyncStatus reader={reader} usage={id==='usage'}/>
    </BrandMenu>
    {update}
    <Monitor key={session.owner} page={id} reader={reader}
      onOpenProfile={()=>onOpenProfile(true)}/>
    <nav aria-label={t('Mobile pages')}>{pages.map(page =>
      <a key={page.id} href={'#' + page.id} aria-current={page.id === id ? 'page' : undefined}>
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={page.path}/></svg>
        {t(page.title)}
      </a>)}</nav>
  </div>
}

startTheme()
document.addEventListener('DOMContentLoaded', () => {
  createRoot(document.getElementById('root')!).render(<LanguageProvider><Shell/></LanguageProvider>)
})
