import type { DayPart, Job, Need, NeedRequest } from './types'

/**
 * Линковете между майстора и работника. Данните са в самия линк, след „#“, затова не стигат до никой сървър,
 * а само до този, на когото е пратен линкът. Телефон, имейл и бележки за клиента не се слагат.
 */
export interface DayLink {
  worker: string
  /** Телефонът на фирмата, за да се върне заявката за материали. */
  phone: string
  date: string
  /** Кога е направен; по-стар линк не връща старите задачи. */
  at: number
  places: { siteId: string; address: string; tasks: string[]; part?: DayPart }[]
}

export interface RequestLink { id: string; siteId: string; place: string; worker: string; items: Need[] }

const MAX_LINES = 40
const MAX_CHARS = 200

/** Всяка задача или материал е на нов ред. */
export const toLines = (text: string): string[] =>
  [...new Set(text.split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim().slice(0, MAX_CHARS)).filter(Boolean))].slice(0, MAX_LINES)

/** Попълнените материали, всеки по веднъж. */
export const filled = (need: Need[]): Need[] => {
  const seen = new Set<string>()
  return need.map((n) => ({ ...n, text: n.text.trim().slice(0, MAX_CHARS) }))
    .filter(({ text }) => text && !seen.has(text.toLowerCase()) && seen.add(text.toLowerCase())).slice(0, MAX_LINES)
}

/** Спешното е първо, после според датата; без дата е накрая. */
export const byUrgency = (a: Need, b: Need) =>
  Number(b.urgent) - Number(a.urgent) || (a.by || '9').localeCompare(b.by || '9')

/** Без „_“ и „-“ накрая: WhatsApp може да отреже последния знак. Крайното „Z“ показва, че линкът е цял. */
function encode(value: unknown): string {
  let s = ''
  for (const b of new TextEncoder().encode(JSON.stringify(value))) s += String.fromCharCode(b)
  return `${btoa(s).replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '.')}Z`
}

function decode(code: string): unknown {
  if (!code.endsWith('Z')) return null
  try {
    const s = atob(code.slice(0, -1).replaceAll('-', '+').replaceAll('.', '/'))
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))))
  } catch {
    return null
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length <= 300
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isLines = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_LINES && v.every((x) => isText(x) && x !== '')

/** Дните от from до to включително; ден без обект вътре значи, че работникът е свободен. */
export interface PlanLink { worker: string; phone: string; at: number; from: string; to: string; days: { date: string; places: DayLink['places'] }[] }

/** Еднаквите адреси и задачи се пишат веднъж, за да не стане линкът дълъг при няколко дни. */
export function planCode(p: PlanLink): string {
  const places: [string, string][] = []
  const tasks: string[][] = []
  const index = <T>(list: T[], item: T) => {
    const found = list.findIndex((x) => JSON.stringify(x) === JSON.stringify(item))
    return found >= 0 ? found : list.push(item) - 1
  }
  const days = p.days.map((d) => [d.date, d.places.map((x) => [index(places, [x.siteId, x.address]), index(tasks, x.tasks), ...(x.part ? [x.part] : [])])])
  return encode(['d2', p.worker, p.phone, p.at, p.from, p.to, places, tasks, days])
}

const isPlace = (p: unknown): p is [string, string] => Array.isArray(p) && isText(p[0]) && p[0] !== '' && isText(p[1])
const isList = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length > 0 && v.length <= max

export function readPlan(code: string): PlanLink | null {
  const raw = decode(code)
  if (!Array.isArray(raw)) return null
  // Линковете отпреди няколкото дни са само за един.
  if (raw[0] === 'd1') {
    const [, worker, phone, date, at, places] = raw as unknown[]
    if (!isText(worker) || !isText(phone) || !isDay(date) || !Number.isSafeInteger(at) || !isList(places, 20)
      || !places.every((p) => isPlace(p) && isLines((p as unknown[])[2]))) return null
    return { worker, phone, at: at as number, from: date, to: date,
      days: [{ date, places: (places as [string, string, string[]][]).map(([siteId, address, tasks]) => ({ siteId, address, tasks })) }] }
  }
  const [kind, worker, phone, at, from, to, places, tasks, days] = raw as unknown[]
  if (kind !== 'd2' || !isText(worker) || !isText(phone) || !Number.isSafeInteger(at) || !isDay(from) || !isDay(to) || from > to
    || !isList(places, 60) || !places.every(isPlace) || !isList(tasks, 100) || !tasks.every(isLines) || !isList(days, 31)) return null
  const result: PlanLink['days'] = []
  for (const day of days) {
    if (!Array.isArray(day) || !isDay(day[0]) || day[0] < from || day[0] > to || !isList(day[1], 20)) return null
    const at: DayLink['places'] = []
    for (const pair of day[1]) {
      const [p, k, part] = Array.isArray(pair) ? pair as [number, number, DayPart?] : [-1, -1]
      if (!places[p] || !tasks[k] || !(part === undefined || part === 'am' || part === 'pm')) return null
      at.push({ siteId: (places[p] as string[])[0], address: (places[p] as string[])[1], tasks: tasks[k] as string[], ...(part && { part }) })
    }
    result.push({ date: day[0], places: at })
  }
  return { worker, phone, at: at as number, from, to, days: result }
}

export const requestCode = (r: RequestLink) => encode(['r1', r.id, r.siteId, r.place, r.worker, r.items.map((i) => [i.text, Number(i.urgent), i.by])])

export function readRequest(code: string): RequestLink | null {
  const raw = decode(code)
  if (!Array.isArray(raw)) return null
  const [kind, id, siteId, place, worker, items] = raw as unknown[]
  if (kind !== 'r1' || !isText(id) || !id || !isText(siteId) || !siteId || !isText(place) || !isText(worker) || !Array.isArray(items) || !items.length || items.length > MAX_LINES) return null
  if (!items.every((i) => Array.isArray(i) && isText(i[0]) && i[0] && (i[1] === 0 || i[1] === 1) && (i[2] === '' || isDay(i[2])))) return null
  return { id, siteId, place, worker, items: items.map(([text, urgent, by]) => ({ text, urgent: urgent === 1, by })) }
}

/**
 * Задачите на работника за деня. Повторен линк пази отметките и започнатата заявка;
 * null, ако на телефона вече има по-нови.
 */
export function mergeDay(link: DayLink, stored: Job[], newId: () => string): Job[] | null {
  if (stored.some((j) => j.at > link.at)) return null
  return link.places.map((p) => {
    const old = stored.find((j) => j.siteId === p.siteId)
    const done = new Set(old?.tasks.filter((x) => x.done).map((x) => x.text))
    return {
      id: `${link.date}_${p.siteId}`, siteId: p.siteId, date: link.date, at: link.at,
      worker: link.worker, phone: link.phone, address: p.address,
      tasks: p.tasks.map((text) => ({ text, done: done.has(text) })), ...(p.part && { part: p.part }),
      need: old?.need ?? [], needId: old?.needId ?? newId(), sent: old?.sent ?? false,
    }
  })
}

/** Същият ред от същата заявка има същото id, затова повторно отворен линк не добавя нищо два пъти. */
export const requestRows = (r: RequestLink, siteId: string, createdAt: string): NeedRequest[] =>
  r.items.map((item) => ({ ...item, id: `${r.id}:${item.text.toLowerCase()}`, siteId, worker: r.worker, createdAt, bought: false }))
