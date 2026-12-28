import Dexie, { type EntityTable } from 'dexie'
import type { BackupData } from './domain/backup'
import { samplePrices } from './domain/samplePrices'
import { addDays, todayIso } from './domain/quote'
import { emptyCompany, type AudioChunk, type Photo, type PriceItem, type Protocol, type Quote, type Recording, type Settings, type Shift, type Site, type Worker } from './domain/types'

export const db = new Dexie('obra-app') as Dexie & {
  sites: EntityTable<Site, 'id'>
  photos: EntityTable<Photo, 'id'>
  prices: EntityTable<PriceItem, 'id'>
  quotes: EntityTable<Quote, 'id'>
  settings: EntityTable<Settings, 'key'>
  recordings: EntityTable<Recording, 'id'>
  audioChunks: EntityTable<AudioChunk, 'id'>
  protocols: EntityTable<Protocol, 'id'>
  workers: EntityTable<Worker, 'id'>
  shifts: EntityTable<Shift, 'id'>
}

db.version(1).stores({
  sites: 'id, createdAt',
  photos: 'id, siteId',
  prices: 'id, code',
  quotes: 'id, siteId',
  settings: 'key',
})

db.version(2).stores({
  recordings: 'id, siteId',
  audioChunks: '++id, recordingId',
  protocols: 'id, siteId',
})

db.version(3).stores({ workers: 'id, name' })

db.version(4).stores({ shifts: 'id, date, workerId, siteId' })

export const newId = () => crypto.randomUUID()

db.on('populate', () => {
  db.settings.add({
    key: 'main',
    lang: navigator.language.startsWith('es') ? 'es' : 'bg',
    company: emptyCompany(),
    quoteCounter: 0,
    lastBackupAt: '',
  })
  db.prices.bulkAdd(samplePrices.map((p) => ({ ...p, id: newId() })))
})

export async function createSite(): Promise<string> {
  const id = newId()
  await db.sites.add({
    id, client: { name: '', taxId: '', phone: '', email: '' },
    address: '', notes: '', rooms: [], createdAt: new Date().toISOString(),
  })
  return id
}

export const deleteRecording = (id: string) =>
  db.transaction('rw', db.recordings, db.audioChunks, async () => {
    await db.audioChunks.where('recordingId').equals(id).delete()
    await db.recordings.delete(id)
  })

export const setAssigned = (siteId: string, workerId: string, assigned: boolean) =>
  db.sites.where('id').equals(siteId).modify((site) => {
    const others = (site.workerIds ?? []).filter((w) => w !== workerId)
    site.workerIds = assigned ? [...others, workerId] : others
  })

const shift = (date: string, workerId: string, siteId: string): Shift =>
  ({ id: `${date}_${workerId}_${siteId}`, date, workerId, siteId })

/** Който е в графика за обекта, влиза и в екипа му. */
export const addShift = (date: string, workerId: string, siteId: string) =>
  db.transaction('rw', db.shifts, db.sites, async () => {
    await db.shifts.put(shift(date, workerId, siteId))
    await setAssigned(siteId, workerId, true)
  })

/** Повтаря последния ден с график преди тази дата, без вече завършените обекти. */
export const copyLastDay = (date: string) =>
  db.transaction('rw', db.shifts, db.sites, async () => {
    const last = await db.shifts.where('date').below(date).last()
    if (!last) return
    const finished = new Set((await db.sites.filter((s) => !!s.done).toArray()).map((s) => s.id))
    const source = await db.shifts.where('date').equals(last.date).toArray()
    await db.shifts.bulkPut(source.filter((s) => !finished.has(s.siteId)).map((s) => shift(date, s.workerId, s.siteId)))
  })

export const deleteWorker = (id: string) =>
  db.transaction('rw', db.workers, db.sites, db.shifts, async () => {
    await db.shifts.where('workerId').equals(id).delete()
    await db.sites.filter((s) => !!s.workerIds?.includes(id))
      .modify((s) => { s.workerIds = s.workerIds!.filter((w) => w !== id) })
    await db.workers.delete(id)
  })

export const deleteSite = (id: string) =>
  db.transaction('rw', db.tables, async () => {
    for (const recording of await db.recordings.where('siteId').equals(id).toArray())
      await deleteRecording(recording.id)
    await db.protocols.where('siteId').equals(id).delete()
    await db.shifts.where('siteId').equals(id).delete()
    await db.photos.where('siteId').equals(id).delete()
    await db.quotes.where('siteId').equals(id).delete()
    await db.sites.delete(id)
  })

/** Броячът се пази отделно, за да не се повтори номер след изтрита оферта. */
export const createQuote = (siteId: string) =>
  db.transaction('rw', db.quotes, db.settings, async () => {
    const settings = (await db.settings.get('main'))!
    const n = settings.quoteCounter + 1
    await db.settings.update('main', { quoteCounter: n })
    const date = todayIso()
    const id = newId()
    await db.quotes.add({
      id, siteId, number: `P-${date.slice(0, 4)}-${String(n).padStart(3, '0')}`,
      date, validDays: 30, startDate: addDays(date, 30), durationDays: null,
      description: '', vatRate: 21, lines: [], createdAt: new Date().toISOString(), approved: null,
    })
    return id
  })

/** Без аудиото: то е временно и се изтрива след протокола. */
export const readAll = (): Promise<BackupData> =>
  db.transaction('r', db.tables, async () => ({
    sites: await db.sites.toArray(),
    photos: await db.photos.toArray(),
    prices: await db.prices.toArray(),
    quotes: await db.quotes.toArray(),
    protocols: await db.protocols.toArray(),
    workers: await db.workers.toArray(),
    shifts: await db.shifts.toArray(),
    settings: await db.settings.toArray(),
  }))

/** Замества всичко наведнъж; при грешка старите данни остават. */
export const replaceAll = (data: BackupData) =>
  db.transaction('rw', db.tables, async () => {
    const current = await db.settings.toArray()
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.sites.bulkAdd(data.sites)
    await db.photos.bulkAdd(data.photos)
    await db.prices.bulkAdd(data.prices)
    await db.quotes.bulkAdd(data.quotes)
    await db.protocols.bulkAdd(data.protocols)
    await db.workers.bulkAdd(data.workers)
    await db.shifts.bulkAdd(data.shifts)
    await db.settings.bulkAdd(data.settings.length ? data.settings : current)
  })
