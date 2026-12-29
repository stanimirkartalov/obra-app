import Dexie, { type EntityTable } from 'dexie'
import { db, readAll } from './db'
import { copyName, expired, isDue } from './domain/autoBackup'
import { backupParts } from './domain/backup'
import { activeRecording } from './recorder'
import { createStore } from './store'
import { downloadFile } from './ui/common'

/**
 * Само прави резервно копие: в папка, избрана веднъж от майстора, или като изтеглен файл веднъж на ден.
 * Нищо не се праща по интернет. Папката е отделна от основната база, за да не влиза в копието и да не се трие с нея.
 */
const local = new Dexie('obra-local') as Dexie & {
  handles: EntityTable<{ key: string; handle: FileSystemDirectoryHandle }, 'key'>
}
local.version(1).stores({ handles: 'key' })

interface State {
  mode: 'off' | 'folder' | 'download'
  folder: string
  /** Кога е започнало последното успешно копие. */
  last: number
  /** Готовите копия, направени от това приложение; само те се трият. */
  done: string[]
  /** Започнат запис; ако приложението е било затворено по средата, файлът е негоден. */
  pending: string
  device: string
}

const KEY = 'obra-auto'
const CHANGED_KEY = 'obra-changed'
const empty: State = { mode: 'off', folder: '', last: 0, done: [], pending: '', device: '' }

function load(): State {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State> } } catch { return empty }
}
export const autoState = createStore<State>(load())
const save = (patch: Partial<State>) => {
  const next = { ...load(), ...patch }
  localStorage.setItem(KEY, JSON.stringify(next))
  autoState.set(next)
}

/** ask: телефонът иска разрешение отново; failed: папката я няма или няма място. */
export const autoStatus = createStore<'ok' | 'busy' | 'ask' | 'failed'>('ok')
/** На Android Chrome забравя разрешението за папката при всяко отваряне, затова там копието само се сваля. */
export const canPickFolder = 'showDirectoryPicker' in window && !/Android/.test(navigator.userAgent)

const changedAt = () => Number(localStorage.getItem(CHANGED_KEY) ?? 0)
const folderHandle = async () => (await local.handles.get('folder'))?.handle

async function writeToFolder(folder: FileSystemDirectoryHandle, now: Date) {
  const { pending, device, done } = load()
  if (pending) await folder.removeEntry(pending).catch(() => {})
  const name = copyName(now, device)
  save({ pending: name })
  const file = await folder.getFileHandle(name, { create: true })
  const out = await file.createWritable()
  let size = 0
  try {
    // На части, за да не се държат всички снимки в паметта наведнъж.
    for await (const part of backupParts(await readAll())) {
      const bytes = new Blob([part])
      size += bytes.size
      await out.write(bytes)
    }
    await out.close()
  } catch (e) {
    await out.abort().catch(() => {})
    throw e
  }
  const written = await file.getFile()
  if (written.size !== size || !(await written.slice(-2).text()).endsWith(']}')) throw new Error('incomplete copy')
  // Старите се махат чак след като новото е проверено.
  const all = [...done, name]
  const old = expired(all)
  for (const x of old) await folder.removeEntry(x).catch(() => {})
  save({ pending: '', done: all.filter((x) => !old.includes(x)) })
}

async function run() {
  const { mode } = load()
  // Празно приложение не прави копия, за да не измести добрите.
  if (mode === 'off' || !(await db.sites.count() + await db.clients.count())) return
  const now = new Date()
  if (mode === 'folder') {
    const folder = await folderHandle()
    if (!folder) return autoStatus.set('failed')
    if (await folder.queryPermission({ mode: 'readwrite' }) !== 'granted') return autoStatus.set('ask')
    autoStatus.set('busy')
    await writeToFolder(folder, now)
  } else {
    autoStatus.set('busy')
    const parts: string[] = []
    for await (const part of backupParts(await readAll())) parts.push(part)
    downloadFile(new File(parts, copyName(now, load().device), { type: 'application/json' }))
  }
  save({ last: now.getTime() })
  autoStatus.set('ok')
}

let failedAt = 0

/** Два отворени прозореца не правят копие едновременно. */
export async function backupNow() {
  if (autoStatus.get() === 'busy') return
  try {
    if (navigator.locks) await navigator.locks.request('obra-auto-backup', { ifAvailable: true }, async (lock) => { if (lock) await run() })
    else await run()
  } catch {
    failedAt = Date.now()
    autoStatus.set('failed')
  }
}

const newDevice = () => load().device || crypto.randomUUID().slice(0, 4)

/** false, ако телефонът не позволи тази папка. Отказът на майстора не е грешка. */
export async function chooseFolder(): Promise<boolean> {
  let folder
  try {
    folder = await window.showDirectoryPicker!({ id: 'obra-app', mode: 'readwrite', startIn: 'documents' })
    if (await folder.queryPermission({ mode: 'readwrite' }) !== 'granted' &&
      await folder.requestPermission({ mode: 'readwrite' }) !== 'granted') return true
    await local.handles.put({ key: 'folder', handle: folder })
  } catch (e) {
    return (e as Error).name === 'AbortError'
  }
  save({ mode: 'folder', folder: folder.name, done: [], pending: '', device: newDevice() })
  await backupNow()
  return true
}

export async function useDownloads() {
  // Копията в папката остават; оттук нататък тя не се пипа.
  save({ mode: 'download', folder: '', done: [], pending: '', device: newDevice() })
  autoStatus.set('ok')
  await local.handles.clear()
  await backupNow()
}

export async function allowAgain() {
  const folder = await folderHandle()
  if (folder && await folder.requestPermission({ mode: 'readwrite' }) === 'granted') await backupNow()
}

/** Вече направените копия остават в папката. */
export async function turnOff() {
  save({ mode: 'off', folder: '', done: [], pending: '' })
  autoStatus.set('ok')
  await local.handles.clear()
}

export function startAutoBackup() {
  // Който вече е избрал папка на Android, минава на сваляне сам; първото копие е при първото докосване.
  if (load().mode === 'folder' && !canPickFolder) {
    save({ mode: 'download', folder: '', done: [], pending: '', last: 0 })
    void local.handles.clear()
  }
  const skipped = ['recordings', 'audioChunks'].map((t) => `idb://${db.name}/${t}/`)
  Dexie.on('storagemutated', (parts) => {
    if (Object.keys(parts).some((k) => k.startsWith(`idb://${db.name}/`) && !skipped.some((s) => k.startsWith(s))))
      localStorage.setItem(CHANGED_KEY, String(Date.now()))
  })
  addEventListener('storage', (e) => { if (e.key === KEY) autoState.set(load()) })
  const check = (leaving = false, tapped = false) => {
    const { mode, last } = load()
    // Изтегляне без докосване може да бъде спряно от браузъра.
    if (mode === 'download' && !tapped) return
    // Записът на разговор е по-важен; копието изчаква.
    if (mode === 'off' || activeRecording.get() || autoStatus.get() === 'busy') return
    if (Date.now() - failedAt < 30 * 60_000) return
    if (isDue({ now: Date.now(), changed: changedAt(), last, leaving, daily: mode === 'download' })) void backupNow()
  }
  // Разрешението може да е изтекло; по-добре да се види веднага, а не чак при следващата промяна.
  void (async () => {
    if (load().mode !== 'folder') return
    const folder = await folderHandle()
    if (!folder) autoStatus.set('failed')
    else if (await folder.queryPermission({ mode: 'readwrite' }) !== 'granted') autoStatus.set('ask')
  })()
  addEventListener('click', () => check(false, true))
  setInterval(() => { if (!document.hidden) check() }, 60_000)
  setTimeout(check, 15_000)
  document.addEventListener('visibilitychange', () => { if (document.hidden) check(true) })
}
