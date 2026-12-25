import {AccountIcon} from './AccountIcon'
import {useState, useEffect, useRef} from 'react'
import {useRelease} from './release'
import {createRoot} from 'react-dom/client'
import {Monitor} from './Monitor'
import {useReader} from './reader'
import {Profile} from './Profile'
import {LanguageProvider,LanguageSwitch,useLabels} from './language'
import {useMobileAuth} from './auth'
import {AuthOrbit} from './AuthOrbit'
import './shell.css'

const pages = [
  {id: 'usage', title: 'Usage', path: 'M4 20V10m8 10V4m8 16v-7'},
  {id: 'quota', title: 'Quotas', path: 'M20 13a8 8 0 1 1-9-9v9z M15 3v6h6a8 8 0 0 0-6-6Z'},
  {id: 'intelligence', title: 'Intelligence', path: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 2v6m-3-3h6'}
]
function current() {
  return pages.find(page => '#' + page.id === location.hash) ?? pages[1]
}

function Shell() {
  const {session,refresh,form,logout,ready,busy}=useMobileAuth()
  const [profile,openProfile]=useState(false)
  const restoreFocus = useRef(false)
  const update=useRelease(ready && !busy && !!session && !location.search, profile)
  const reader=useReader({session,refresh})
  const {t}=useLabels()
  const [{id}, setPage] = useState(current)
  useEffect(() => {
    const change = () => {
      setPage(current())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if(!session)return <div className="al-shell auth-shell">
    <header><span className="auth-brand" lang="en"><img width="36" height="36" src="./192.png" alt=""/>ArgusLens</span>
      <LanguageSwitch segmented/></header>
    <AuthOrbit/>{form}
  </div>
  const devices=(reader.data?.devices??[]).map(({platform,device,received})=>({
    platform,device:device.slice(0,8),received,
    status:!reader.message&&reader.now-received<180000?'Online' as const:'Offline' as const
  }))
  if(profile)return <div className="al-shell auth-shell">
    <header>
      <button className="account-close" autoFocus aria-label={t('Close')} onClick={()=>{
        restoreFocus.current = true
        openProfile(false)
      }}><AccountIcon name="close"/></button>
    </header>
    <Profile update={update} owner={session.owner} email={session.email} devices={devices} logout={()=>{openProfile(false);logout()}}/>
  </div>
  return <div className="al-shell">
    <header><img width="33" height="33" src="./192.png" alt=""/>ArgusLens
      <LanguageSwitch segmented/>
      <button className="account-open" aria-label={t('Account')} onClick={()=>openProfile(true)}
        ref={button=>{
          if (button && restoreFocus.current) {
            restoreFocus.current = false
            button.focus()
          }
        }}><AccountIcon name="account"/></button>
    </header>
    {update}
    <Monitor key={session.owner} page={id} reader={reader}/>
    <nav aria-label={t('Mobile pages')}>{pages.map(page =>
      <a key={page.id} href={'#' + page.id} aria-current={page.id === id ? 'page' : undefined}>
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={page.path}/></svg>
        {t(page.title)}
      </a>)}</nav>
  </div>
}

createRoot(document.getElementById('root')!).render(<LanguageProvider><Shell/></LanguageProvider>)
