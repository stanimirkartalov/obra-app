import { StrictMode, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import { registerSW } from 'virtual:pwa-register'
import { db } from './db'
import { LangContext, useT, type Key } from './i18n'
import { DrawingScreen } from './ui/DrawingScreen'
import { ClientList, ClientScreen, NewSite } from './ui/Clients'
import { Icon, type IconName } from './ui/layout'
import { autoState, startAutoBackup } from './autoBackup'
import { AutoBackupNote } from './ui/AutoBackup'
import { startHealth } from './health'
import { StuckNote } from './ui/Health'
import { lastDeleted, revision, UNDO_MS } from './ui/remove'
import { useStore } from './store'
import { MoneyScreen } from './ui/Money'
import { JobLink, JobsScreen, RequestScreen } from './ui/Jobs'
import { ShoppingScreen } from './ui/Shopping'
import { PricesScreen } from './ui/Prices'
import { QuoteScreen } from './ui/QuoteScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { ProtocolScreen, RecordingBar } from './ui/Visit'
import { WeekScreen } from './ui/Week'
import { TeamScreen } from './ui/Team'
import { SiteList, SiteScreen } from './ui/Sites'
import './style.css'

const BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000

function useHash() {
  return useSyncExternalStore(
    (cb) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb) },
    () => location.hash,
  )
}

function Screen({ route, id, worker }: { route: string; id: string; worker: boolean }) {
  if (route === 'site') return <SiteScreen key={id} id={id} />
  if (route === 'new') return <NewSite />
  if (route === 'clients') return <ClientList />
  if (route === 'client') return <ClientScreen key={id} id={id} />
  if (route === 'quote') return <QuoteScreen key={id} id={id} />
  if (route === 'drawing') return <DrawingScreen key={id} id={id} />
  if (route === 'protocol') return <ProtocolScreen key={id} id={id} />
  if (route === 'team') return <TeamScreen />
  if (route === 'week') return <WeekScreen />
  if (route === 'prices') return <PricesScreen />
  if (route === 'money') return <MoneyScreen />
  if (route === 'shopping') return <ShoppingScreen />
  if (route === 'job') return <JobLink key={id} code={id} />
  if (route === 'jobs') return <JobsScreen />
  if (route === 'request') return <RequestScreen key={id} code={id} />
  if (route === 'settings') return <SettingsScreen key={id} part={id} />
  return worker ? <JobsScreen home /> : <SiteList />
}

function UndoBar() {
  const t = useT()
  const last = useStore(lastDeleted)
  useEffect(() => {
    if (!last) return
    const timer = setTimeout(() => lastDeleted.set(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [last])
  if (!last) return null
  return (
    <div className="undo" role="status">
      <span>{t('deleted')}: <strong>{last.name}</strong></span>
      <button className="primary" onClick={() => void last.restore()}>{t('undo')}</button>
    </div>
  )
}

function Shell() {
  const t = useT()
  const hash = useHash()
  const version = useStore(revision)
  const [, route = '', id = ''] = hash.split('/')
  const [failed, setFailed] = useState(false)
  const [applyUpdate, setApplyUpdate] = useState<null | (() => void)>(null)
  // Телефон на работник: има получени задачи, но няма свои обекти и клиенти.
  const worker = useLiveQuery(async () => !!(await db.jobs.count()) && !(await db.sites.count() + await db.clients.count())) ?? false
  const auto = useStore(autoState)
  const backupDue = useLiveQuery(async () => {
    const [oldest, settings] = [await db.sites.orderBy('createdAt').first(), await db.settings.get('main')]
    if (!oldest) return false
    const last = Math.max(auto.last, Date.parse(settings?.lastBackupAt || oldest.createdAt))
    return auto.mode === 'off' && Date.now() - last > BACKUP_EVERY_MS
  }, [hash, auto])

  useEffect(() => { scrollTo(0, 0) }, [hash])
  useEffect(() => {
    const onFail = () => setFailed(true)
    addEventListener('unhandledrejection', onFail)
    const reload = registerSW({
      onNeedRefresh: () => setApplyUpdate(() => () => void reload(true)),
      // Инсталираното приложение често само се връща на екран, без да се зарежда; тогава пита за нова версия.
      onRegisteredSW: (_url, sw) => document.addEventListener('visibilitychange', () => {
        if (!document.hidden) void sw?.update().catch(() => {})
      }),
    })
    void navigator.storage?.persist?.()
    return () => removeEventListener('unhandledrejection', onFail)
  }, [])

  const nav: [string, Key & IconName, boolean][] = worker ? [
    ['#/', 'sites', route !== 'settings'],
    ['#/settings', 'settings', route === 'settings'],
  ] : [
    ['#/', 'sites', !['clients', 'client', 'team', 'week', 'prices', 'settings'].includes(route)],
    ['#/clients', 'clients', ['clients', 'client'].includes(route)],
    ['#/team', 'team', ['team', 'week'].includes(route)],
    ['#/prices', 'prices', route === 'prices'],
    ['#/settings', 'settings', route === 'settings'],
  ]
  return (
    <>
      <nav>
        {nav.map(([href, key, active]) => (
          <a key={key} href={href} aria-current={active ? 'page' : undefined}><Icon name={key} />{t(worker && key === 'sites' ? 'myJobs' : key)}</a>
        ))}
      </nav>
      <RecordingBar />
      <main>
        <StuckNote />
        {applyUpdate && <p className="note">{t('update')} <button onClick={applyUpdate}>{t('reload')}</button></p>}
        {failed && <p className="note warn" role="alert">{t('error')} <button onClick={() => setFailed(false)}>{t('close')}</button></p>}
        <AutoBackupNote />
        {backupDue && route !== 'settings' && <p className="note warn"><a href="#/settings/backup">{t('backupDue')}</a></p>}
        <div className="screen" key={`${hash} ${version}`}><Screen route={route} id={id} worker={worker} /></div>
      </main>
      <UndoBar />
    </>
  )
}

function App() {
  const lang = useLiveQuery(async () => (await db.settings.get('main'))?.lang ?? 'bg')
  useEffect(() => { if (lang) document.documentElement.lang = lang }, [lang])
  if (!lang) return <LangContext value={navigator.language.startsWith('es') ? 'es' : 'bg'}><main><StuckNote /></main></LangContext>
  return <LangContext value={lang}><Shell /></LangContext>
}

startHealth()
startAutoBackup()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
