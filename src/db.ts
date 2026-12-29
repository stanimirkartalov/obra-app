import Dexie, { type EntityTable } from 'dexie'
import { CEILING, type Drawing } from './domain/drawing'
import type { BackupData } from './domain/backup'
import { mergeDay, requestRows, type PlanLink, type RequestLink } from './domain/jobs'
import { isBlank, linkClients } from './domain/clients'
import { samplePrices } from './domain/samplePrices'
import { addDays, todayIso } from './domain/quote'
import { emptyCompany, type AudioChunk, type Bought, type Client, type ClientRecord, type Job, type Material, type NeedRequest, type Payment, type Photo, type PriceItem, type Protocol, type Quote, type QuoteLine, type Room, type Recording, type Settings, type DayPart, type Shift, type Site, type Worker } from './domain/types'
import { byTime, clashes, fitDays, otherHalf, workerColors } from './domain/shifts'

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
  clients: EntityTable<ClientRecord, 'id'>
  payments: EntityTable<Payment, 'id'>
  bought: EntityTable<Bought, 'id'>
  jobs: EntityTable<Job, 'id'>
  requests: EntityTable<NeedRequest, 'id'>
  drawings: EntityTable<Drawing, 'id'>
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

db.version(5).stores({ clients: 'id, name', sites: 'id, createdAt, clientId' }).upgrade(async (tx) => {
  const { sites, clients } = linkClients(await tx.table('sites').toArray(), [], newId)
  await tx.table('clients').bulkAdd(clients)
  await tx.table('sites').bulkPut(sites)
})

db.version(6).stores({ payments: 'id, siteId', bought: 'id, siteId' })

db.version(7).stores({ jobs: 'id, date', requests: 'id, siteId' })

db.version(8).stores({ drawings: 'id, siteId' })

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

const contact = ({ name, taxId, phone, email }: Client): Client => ({ name, taxId, phone, email })

/** Без клиент създава нов, празен. */
export const createSite = (clientId?: string) =>
  db.transaction('rw', db.sites, db.clients, async () => {
    const now = new Date().toISOString()
    let client = clientId ? await db.clients.get(clientId) : undefined
    if (!client) {
      client = { id: newId(), name: '', taxId: '', phone: '', email: '', createdAt: now }
      await db.clients.add(client)
    }
    const id = newId()
    await db.sites.add({ id, clientId: client.id, client: contact(client), address: '', notes: '', rooms: [], createdAt: now })
    return id
  })

/** Единственото място, което променя данни на клиент: във всичките му обекти наведнъж. */
export const updateClient = (id: string, patch: Partial<Client>) =>
  db.transaction('rw', db.clients, db.sites, async () => {
    await db.clients.update(id, patch)
    await db.sites.where('clientId').equals(id).modify((s) => { s.client = { ...s.client, ...patch } })
  })

/** Празен клиент без обекти не се пази. */
async function dropBlankClient(id: string) {
  const client = await db.clients.get(id)
  if (client && isBlank(client) && !(await db.sites.where('clientId').equals(id).count())) await db.clients.delete(id)
}

/** Премества обекта към съществуващ клиент. */
export const assignClient = (siteId: string, clientId: string) =>
  db.transaction('rw', db.clients, db.sites, async () => {
    const [site, client] = [await db.sites.get(siteId), await db.clients.get(clientId)]
    if (!site || !client) return
    await db.sites.update(siteId, { clientId, client: contact(client) })
    await dropBlankClient(site.clientId)
  })

/** Клиент с обекти не се трие, за да не изчезне историята му. */
export const deleteClient = (id: string) =>
  db.transaction('rw', db.clients, db.sites, async () => {
    if (!(await db.sites.where('clientId').equals(id).count())) await db.clients.delete(id)
  })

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
const putFree = async (workerId: string, siteId: string, dates: string[], part?: DayPart, tasks?: string) => {
  const taken = await db.shifts.where('workerId').equals(workerId).toArray()
  const { add, busy } = fitDays(dates.filter((d) => !taken.some((s) => s.date === d && s.siteId === siteId)), part, taken)
  await db.shifts.bulkAdd(add.map((slot) => ({ ...shift(slot.date, workerId, siteId), ...slot, ...(tasks && { tasks }) })))
  return busy
}

/** Работникът не може да е на два места едновременно: връща заетите дни, които не са пипнати. */
export const addShift = (date: string, workerId: string, siteId: string) =>
  db.transaction('rw', db.shifts, db.sites, async () => {
    const busy = await putFree(workerId, siteId, [date])
    if (!busy.length) await setAssigned(siteId, workerId, true)
    return busy
  })

/** Същият работник на същия обект и в други дни, със същите задачи и част от деня. */
export const addShiftDays = (from: Shift, dates: string[]) =>
  db.transaction('rw', db.shifts, async () => {
    const now = await db.shifts.get(from.id) ?? from
    return putFree(from.workerId, from.siteId, dates, now.part, now.tasks)
  })

/** Записва и цветовете, за да останат същите при нов или изтрит работник. */
export const saveWorker = (worker: Worker) =>
  db.transaction('rw', db.workers, async () => {
    // Цветовете на другите се смятат преди промяната, за да не ги размести новоизбраният.
    const colors = workerColors(await db.workers.toArray())
    await db.workers.toCollection().modify((w) => { w.color = colors.get(w.id) })
    await db.workers.put(worker)
  })

/** Другият обект в същия ден отива в другата половина. */
export const setPart = (at: Shift, part: DayPart | undefined) =>
  db.transaction('rw', db.shifts, async () => {
    const others = (await db.shifts.where('date').equals(at.date).toArray()).filter((s) => s.workerId === at.workerId && s.id !== at.id)
    if (!part && others.length) return
    await db.shifts.update(at.id, { part })
    if (part && others.length === 1) await db.shifts.update(others[0].id, { part: otherHalf(part) })
  })

/** Оправя застъпени дни: остава само избраният обект, а без избран двата обекта си делят деня. */
export const solveDays = (workerId: string, dates: string[], keep?: string) =>
  db.transaction('rw', db.shifts, async () => {
    for (const date of dates) {
      const there = (await db.shifts.where('date').equals(date).toArray()).filter((s) => s.workerId === workerId).sort(byTime)
      if (keep && there.some((s) => s.siteId === keep)) {
        await db.shifts.bulkDelete(there.filter((s) => s.siteId !== keep).map((s) => s.id))
      } else if (!keep && there.length === 2) {
        await db.shifts.update(there[0].id, { part: 'am' })
        await db.shifts.update(there[1].id, { part: 'pm' })
      }
    }
  })

export const shareTasks = (ids: string[], tasks: string) =>
  db.shifts.where('id').anyOf(ids).modify((s) => { s.tasks = tasks })

/** Повтаря последния ден с график преди тази дата, без вече завършените обекти. */
export const copyLastDay = (date: string) =>
  db.transaction('rw', db.shifts, db.sites, async () => {
    const last = await db.shifts.where('date').below(date).last()
    if (!last) return
    const finished = new Set((await db.sites.filter((s) => !!s.done).toArray()).map((s) => s.id))
    const source = await db.shifts.where('date').equals(last.date).toArray()
    // Старо застъпване не се пренася в новия ден.
    const clash = (workerId: string) => clashes(source.filter((s) => s.workerId === workerId)).length > 0
    await db.shifts.bulkPut(source.filter((s) => !finished.has(s.siteId) && !clash(s.workerId)).map((s) => ({ ...shift(date, s.workerId, s.siteId), ...(s.part && { part: s.part }) })))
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
    await db.payments.where('siteId').equals(id).delete()
    await db.bought.where('siteId').equals(id).delete()
    await db.requests.where('siteId').equals(id).delete()
    await db.drawings.where('siteId').equals(id).delete()
    const site = await db.sites.get(id)
    await db.sites.delete(id)
    if (site) await dropBlankClient(site.clientId)
  })

/** Обекти без нито едно въведено нещо, например от случайно натиснат бутон. */
export const emptySites = () =>
  db.transaction('r', db.tables, async () => {
    const blank = await db.sites.filter((s) => isBlank(s.client) && !s.address.trim() && !s.notes.trim() && !s.rooms.length
      && !s.startDate && !s.endDate && !s.done && !s.priority && !s.workerIds?.length).toArray()
    const used = new Set<string>()
    for (const table of [db.photos, db.quotes, db.recordings, db.protocols, db.shifts, db.payments, db.requests, db.drawings])
      for (const s of blank) if (await table.where('siteId').equals(s.id).count()) used.add(s.id)
    return blank.map((s) => s.id).filter((id) => !used.has(id))
  })

export const setBought = (siteId: string, parts: { id: string; qty: number }[], bought: boolean) =>
  bought ? db.bought.bulkPut(parts.map((p) => ({ ...p, siteId }))) : db.bought.bulkDelete(parts.map((p) => p.id))

/** Линкът описва всички дни от from до to. Адресите на клиентите не стоят на телефона на работника повече от месец. */
export const savePlan = (link: PlanLink) =>
  db.transaction('rw', db.jobs, async () => {
    const all = await db.jobs.where('date').between(link.from, link.to, true, true).toArray()
    const dates = new Set([...all.map((j) => j.date), ...link.days.map((d) => d.date)])
    for (const date of dates) {
      const places = link.days.find((d) => d.date === date)?.places ?? []
      const jobs = mergeDay({ ...link, date, places }, all.filter((j) => j.date === date), newId)
      if (!jobs) continue
      await db.jobs.where('date').equals(date).delete()
      await db.jobs.bulkAdd(jobs)
    }
    await db.jobs.where('date').below(addDays(todayIso(), -30)).delete()
  })

export const addRequests = (link: RequestLink, siteId: string) =>
  db.transaction('rw', db.requests, async () => {
    const rows = requestRows(link, siteId, new Date().toISOString())
    const known = await db.requests.bulkGet(rows.map((r) => r.id))
    // Повторен линк може да смени спешността и датата, но не и дали е купено.
    await db.requests.bulkPut(rows.map((r, i) => ({ ...r, ...(known[i] && { siteId: known[i].siteId, bought: known[i].bought, createdAt: known[i].createdAt }) })))
  })

export const deleteSites = (ids: string[]) =>
  db.transaction('rw', db.tables, async () => { for (const id of ids) await deleteSite(id) })

export async function createDrawing(siteId: string) {
  const id = newId()
  await db.drawings.add({ id, siteId, createdAt: new Date().toISOString(), name: '', wall: null, ceiling: CEILING, items: [] })
  return id
}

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

/** Изпълнява изтриване и връща функция, която възстановява всички изтрити редове. */
export async function collectDeleted(remove: () => unknown): Promise<() => Promise<void>> {
  const rows: [string, unknown][] = []
  const hooks = db.tables.map((table) => {
    const hook = (_key: unknown, row: unknown) => { rows.push([table.name, row]) }
    table.hook('deleting', hook)
    return () => table.hook('deleting').unsubscribe(hook)
  })
  try {
    await remove()
  } finally {
    hooks.forEach((off) => off())
  }
  return () => db.transaction('rw', db.tables, async () => {
    for (const [table, row] of rows) await db.table(table).put(row)
  })
}

const insert = <T extends { id: string }>(list: T[], item: T, index: number) =>
  list.some((x) => x.id === item.id) ? list : list.toSpliced(index, 0, item)

export const restoreRoom = (siteId: string, room: Room, index: number) =>
  db.sites.where('id').equals(siteId).modify((s) => { s.rooms = insert(s.rooms, room, index) })

export const restoreLine = (quoteId: string, line: QuoteLine, index: number) =>
  db.quotes.where('id').equals(quoteId).modify((q) => { if (!q.approved) q.lines = insert(q.lines, line, index) })

export const restoreMaterial = (lineId: string, material: Material, index: number) =>
  db.quotes.filter((q) => !q.approved && q.lines.some((l) => l.id === lineId)).modify((q) => {
    q.lines = q.lines.map((l) => (l.id === lineId ? { ...l, materials: insert(l.materials ?? [], material, index) } : l))
  })

export const restoreAssigned = (workerId: string, siteIds: string[]) =>
  db.transaction('rw', db.sites, async () => { for (const id of siteIds) await setAssigned(id, workerId, true) })

/** Без аудиото: то е временно и се изтрива след протокола. */
export const readAll = (): Promise<BackupData> =>
  db.transaction('r', db.tables, async () => ({
    clients: await db.clients.toArray(),
    sites: await db.sites.toArray(),
    photos: await db.photos.toArray(),
    prices: await db.prices.toArray(),
    quotes: await db.quotes.toArray(),
    protocols: await db.protocols.toArray(),
    workers: await db.workers.toArray(),
    shifts: await db.shifts.toArray(),
    payments: await db.payments.toArray(),
    bought: await db.bought.toArray(),
    jobs: await db.jobs.toArray(),
    requests: await db.requests.toArray(),
    drawings: await db.drawings.toArray(),
    settings: await db.settings.toArray(),
  }))

/** Замества всичко наведнъж; при грешка старите данни остават. */
export const replaceAll = (data: BackupData) =>
  db.transaction('rw', db.tables, async () => {
    const current = await db.settings.toArray()
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.clients.bulkAdd(data.clients)
    await db.sites.bulkAdd(data.sites)
    await db.photos.bulkAdd(data.photos)
    await db.prices.bulkAdd(data.prices)
    await db.quotes.bulkAdd(data.quotes)
    await db.protocols.bulkAdd(data.protocols)
    await db.workers.bulkAdd(data.workers)
    await db.shifts.bulkAdd(data.shifts)
    await db.payments.bulkAdd(data.payments)
    await db.bought.bulkAdd(data.bought)
    await db.jobs.bulkAdd(data.jobs)
    await db.requests.bulkAdd(data.requests)
    await db.drawings.bulkAdd(data.drawings)
    await db.settings.bulkAdd(data.settings.length ? data.settings : current)
  })
