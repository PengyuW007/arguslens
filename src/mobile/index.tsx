import {AccountPanel} from './AccountPanel'
import {useLabels, LanguageProvider, LanguageSwitch} from './language'
import {useState, useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import Usage from 'mobile-usage'
import Intelligence from 'mobile-intelligence'
import Quotas from './quota'
import './shell.css'
import {AuthOrbit} from './AuthOrbit'
import {mobileAuthEnabled, useMobileAuth} from './auth'
import {Profile} from './Profile'

const pages = [
  {id: 'usage', title: 'Usage', Page: Usage, path: 'M4 20V10m8 10V4m8 16v-7'},
  {id: 'quota', title: 'Quotas', Page: Quotas, path: 'M20 13a8 8 0 1 1-9-9v9z M15 3v6h6a8 8 0 0 0-6-6Z'},
  {id: 'intelligence', title: 'Intelligence', Page: Intelligence, path: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 2v6m-3-3h6'}
]
function current() {
  return pages.find(page => '#' + page.id === location.hash) ?? pages[1]
}

const capturedAt = Date.now()
const demoDevices = [
  {device: 'MacBook Pro', platform: 'MacBook Pro', received: capturedAt - 20000},
  {device: 'Windows PC', platform: 'Windows PC', received: capturedAt - 30000}
]

function AuthShell() {
  const {session, form, logout} = useMobileAuth()
  return <div className="al-shell auth-shell">
    <header>
      <span className="auth-brand" lang="en"><img width="36" height="36" src="./192.png" alt=""/>ArgusLens</span>
      <LanguageSwitch segmented/>
    </header>
    <AuthOrbit/>
    {session ? <Profile owner={session.owner} email={session.email} logout={logout}/> : form}
  </div>
}

function Shell() {
  const {t} = useLabels()
  const [{Page, id, title}, setPage] = useState(current)
  useEffect(() => {
    const change = () => {
      setPage(current())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return <div className="al-shell">
    <header><img width="33" height="33" src="./192.png" alt=""/>ArgusLens
      <AccountPanel demo devices={demoDevices}/>
      <LanguageSwitch/>
    </header>
    <Page key={id} title={t(title)}/>
    <nav aria-label={t('Mobile pages')}>{pages.map(page =>
      <a key={page.id} href={'#' + page.id} aria-current={page.id === id ? 'page' : undefined}>
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={page.path}/></svg>
        {t(page.title)}
      </a>)}</nav>
  </div>
}
createRoot(document.getElementById('root')!).render(<LanguageProvider>{mobileAuthEnabled ? <AuthShell/> : <Shell/>}</LanguageProvider>)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
