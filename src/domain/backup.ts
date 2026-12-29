import { MAX_LEAVES, MODULES, TOPS, type Drawing } from './drawing'
import { linkClients } from './clients'
import {
  MATERIAL_UNITS, MESSAGE_LANGS, PAYMENT_KINDS, ROOM_KINDS, SIZE_UNITS, SURFACES, UNITS, VAT_RATES,
  type Bought, type Job, type NeedRequest, type ClientRecord, type Payment, type Photo, type PriceItem, type Protocol, type Quote, type Settings, type Shift, type Site, type Worker,
} from './types'

export interface BackupData {
  clients: ClientRecord[]
  sites: Site[]
  photos: Photo[]
  prices: PriceItem[]
  quotes: Quote[]
  protocols: Protocol[]
  workers: Worker[]
  shifts: Shift[]
  payments: Payment[]
  bought: Bought[]
  jobs: Job[]
  requests: NeedRequest[]
  drawings: Drawing[]
  settings: Settings[]
}

const FORMAT = 'obra-app-backup'
const VERSION = 8 // 7: преди чертежите, 1: преди протоколите, 2: преди работниците, 3: преди графика, 4: преди клиентите, 5: преди плащанията

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const fromBase64 = (data: string, type: string) =>
  new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })

/** Копието на части, за да не се държи един огромен текст в паметта заради снимките. */
export async function* backupParts(data: BackupData): AsyncGenerator<string> {
  const { photos, ...rest } = data
  const head = JSON.stringify({ format: FORMAT, version: VERSION, ...rest })
  yield `${head.slice(0, -1)},"photos":[`
  for (const [i, { blob, ...meta }] of photos.entries())
    yield (i ? ',' : '') + JSON.stringify({ ...meta, type: blob.type, data: await toBase64(blob) })
  yield ']}'
}

export async function createBackup(data: BackupData): Promise<Blob> {
  const parts: string[] = []
  for await (const part of backupParts(data)) parts.push(part)
  return new Blob(parts, { type: 'application/json' })
}

type Check = (v: unknown) => boolean
const str: Check = (v) => typeof v === 'string'
const id: Check = (v) => typeof v === 'string' && v !== ''
const int: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0
const intOrNull: Check = (v) => v === null || int(v)
const oneOf = (list: readonly unknown[]): Check => (v) => list.includes(v)
const list = (item: Check): Check => (v) => Array.isArray(v) && v.every(item)
const obj = (shape: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null &&
  Object.entries(shape).every(([k, check]) => check((v as Record<string, unknown>)[k]))
const date: Check = (v) => v === '' || (str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v as string))

const optional = (check: Check): Check => (v) => v === undefined || check(v)

const client = obj({ name: str, taxId: str, phone: str, email: str })
const png: Check = (v) => v === '' || (str(v) && (v as string).startsWith('data:image/png;base64,'))
const company = obj({
  name: str, taxId: str, address: str, phone: str, email: str,
  signature: png,
  logo: optional(png),
})
const settings = obj({ key: oneOf(['main']), lang: oneOf(['bg', 'es']), company, quoteCounter: int, lastBackupAt: str })
const backup = obj({
  clients: list(obj({ id, name: str, taxId: str, phone: str, email: str, createdAt: str })),
  sites: list(obj({
    id, clientId: optional(id), client, address: str, notes: str, createdAt: str,
    startDate: optional(date), endDate: optional(date), doneDate: optional(date), done: optional(oneOf([true, false])),
    priority: optional(oneOf([true, false])), workerIds: optional(list(id)),
    rooms: list(obj({ id, kind: oneOf(ROOM_KINDS), name: str, area: intOrNull, notes: str,
      perimeter: optional(intOrNull), height: optional(intOrNull) })),
  })),
  prices: list(obj({
    id, code: str, category: str, nameBg: str, nameEs: str, nameCa: optional(str),
    unit: oneOf(UNITS), material: int, labor: int,
  })),
  quotes: list(obj({
    id, siteId: id, number: str, date, validDays: intOrNull, startDate: date,
    durationDays: intOrNull, description: str, descriptionCa: optional(str),
    lang: optional(oneOf(MESSAGE_LANGS)), detailed: optional(oneOf([true, false])), vatRate: oneOf(VAT_RATES), createdAt: str,
    lines: list(obj({
      id, nameBg: str, nameEs: str, nameCa: optional(str), unit: oneOf(UNITS),
      qty: intOrNull, material: intOrNull, labor: intOrNull,
      roomIds: optional(list(id)), surface: optional(oneOf(SURFACES)),
      materials: optional(list(obj({
        id, nameBg: str, nameEs: str, nameCa: optional(str), unit: oneOf(MATERIAL_UNITS),
        qty: intOrNull, price: intOrNull, size: intOrNull, sizeUnit: oneOf(SIZE_UNITS),
      }))),
    })),
    approved: (v) => v === null || obj({ at: str, company, client, address: str })(v),
  })),
  protocols: list(obj({
    id, siteId: id, createdAt: str, consentAt: str, wants: str, agreed: str, message: str,
    transcript: str, messageLang: oneOf(MESSAGE_LANGS),
    questions: list(obj({ id, text: str, done: oneOf([true, false]) })),
  })),
  workers: list(obj({ id, name: str, trade: str, phone: str, color: optional(int) })),
  shifts: list(obj({ id, date: (v) => v !== '' && date(v), workerId: id, siteId: id, tasks: optional(str), part: optional(oneOf(['am', 'pm'])) })),
  payments: list(obj({
    id, siteId: id, date: (v) => v !== '' && date(v), amount: (v) => int(v) && v !== 0, kind: oneOf(PAYMENT_KINDS), note: str, createdAt: str,
  })),
  bought: list(obj({ id, siteId: id, qty: int })),
  jobs: list(obj({
    id, siteId: id, date: (v) => v !== '' && date(v), at: int, worker: str, phone: str, address: str, needId: id,
    need: list(obj({ text: str, urgent: oneOf([true, false]), by: date })),
    sent: oneOf([true, false]), tasks: list(obj({ text: str, done: oneOf([true, false]) })), part: optional(oneOf(['am', 'pm'])),
  })),
  requests: list(obj({ id, siteId: id, worker: str, text: str, urgent: oneOf([true, false]), by: date, createdAt: str, bought: oneOf([true, false]) })),
  drawings: list(obj({
    id, siteId: id, createdAt: str, name: str, wall: intOrNull, sideWall: optional(intOrNull), ceiling: int,
    items: list(obj({ id, kind: oneOf(MODULES), x: int, y: int, w: int, h: int, d: int, guess: optional(oneOf([true, false])), side: optional(oneOf(['left', 'right'])), top: optional(oneOf(TOPS)), doors: optional(oneOf(['horizontal'])), leaves: optional((v) => int(v) && (v as number) >= 1 && (v as number) <= MAX_LEAVES) })),
  })),
  settings: list(settings),
  photos: list(obj({
    id, siteId: id, createdAt: str, data: str, type: oneOf(['image/jpeg', 'image/png', 'image/webp']), beforeId: optional(id), prompt: optional(str),
  })),
})

export class BackupError extends Error {}

/** Проверява целия файл, преди да се пипне каквото и да е на устройството. */
export function readBackup(text: string): BackupData {
  try {
    const raw = JSON.parse(text)
    if (raw?.format !== FORMAT || ![1, 2, 3, 4, 5, 6, 7, VERSION].includes(raw.version)) throw new BackupError()
    if (raw.version < 2) raw.protocols = []
    if (raw.version < 3) raw.workers = []
    if (raw.version < 4) raw.shifts = []
    if (raw.version < 5) raw.clients = []
    if (raw.version < 6) Object.assign(raw, { payments: [], bought: [] })
    if (raw.version < 7) Object.assign(raw, { jobs: [], requests: [] })
    if (raw.version < 8) raw.drawings = []
    if (!backup(raw)) throw new BackupError()
    const photos = raw.photos.map(
      ({ data, type, ...meta }: { data: string; type: string }) =>
        ({ ...meta, blob: fromBase64(data, type) }) as Photo,
    )
    const { prices, quotes, protocols, workers, shifts, payments, bought, jobs, requests, drawings, settings } = raw
    const { sites, clients } = linkClients(raw.sites, raw.clients, () => crypto.randomUUID())
    return { clients, sites, prices, quotes, protocols, workers, shifts, payments, bought, jobs, requests, drawings, settings, photos }
  } catch {
    throw new BackupError('invalid backup')
  }
}

const SETTINGS_FORMAT = 'obra-app-settings'

/** Само настройките: данни на фирмата, лого, подпис и език. За пренасяне на друго устройство. */
export const createSettingsFile = (settings: Settings): string =>
  JSON.stringify({ format: SETTINGS_FORMAT, version: 1, settings })

/** Новите настройки за това устройство. Номерата на офертите не се връщат назад, за да не се повторят. */
export function readSettingsFile(text: string, current: Settings): Settings {
  try {
    const raw = JSON.parse(text)
    if (raw?.format !== SETTINGS_FORMAT || raw.version !== 1 || !settings(raw.settings)) throw new BackupError()
    const { lang, company: c, quoteCounter } = raw.settings as Settings
    return {
      ...current, lang, quoteCounter: Math.max(quoteCounter, current.quoteCounter),
      company: { name: c.name, taxId: c.taxId, address: c.address, phone: c.phone, email: c.email, signature: c.signature, logo: c.logo ?? '' },
    }
  } catch {
    throw new BackupError('invalid settings')
  }
}
