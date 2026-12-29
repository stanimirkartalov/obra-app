/** Всички суми са цели числа в центове; всички количества са в стотни (12,5 m² = 1250). */
export const UNITS = ['m2', 'ml', 'ud', 'h', 'pa'] as const
export type Unit = (typeof UNITS)[number]

export const VAT_RATES = [21, 10] as const
export type VatRate = (typeof VAT_RATES)[number]

export const ROOM_KINDS = [
  'kitchen', 'bathroom', 'living', 'bedroom', 'hall', 'terrace', 'whole', 'other',
] as const
export type RoomKind = (typeof ROOM_KINDS)[number]

export const SURFACES = ['floor', 'walls', 'wallsCeiling'] as const
export type Surface = (typeof SURFACES)[number]

export interface Room {
  id: string
  kind: RoomKind
  name: string
  area: number | null
  notes: string
  /** В стотни от метъра, по желание. */
  perimeter?: number | null
  height?: number | null
}

export interface Client {
  name: string
  taxId: string
  phone: string
  email: string
}

export interface ClientRecord extends Client {
  id: string
  createdAt: string
}

export interface Site {
  id: string
  clientId: string
  /** Копие на клиента, за да се чете обектът сам. Променя се само през updateClient. */
  client: Client
  address: string
  notes: string
  rooms: Room[]
  createdAt: string
  /** Липсват в записи отпреди появата на сроковете. */
  startDate?: string
  endDate?: string
  done?: boolean
  /** Кога е завършен и предаден; липсва при обекти, отбелязани преди да има дата. */
  doneDate?: string
  priority?: boolean
  workerIds?: string[]
}

export interface Worker {
  id: string
  name: string
  trade: string
  phone: string
  /** Номер на цвета в календара; дава се веднъж, после го сменя само майсторът. */
  color?: number
}

/** Работник на обект в даден ден. id се съставя от трите полета, за да няма повторения. */
/** Половин ден; без него е целият. */
export type DayPart = 'am' | 'pm'

export interface Shift {
  id: string
  date: string
  workerId: string
  siteId: string
  /** Какво да се свърши, всяка задача на нов ред. */
  tasks?: string
  part?: DayPart
}

/** Материал, който не стига. by е датата, за която трябва, или празно. */
export interface Need {
  text: string
  urgent: boolean
  by: string
}

/** Задачи, получени от работника с линк. Има ги само на неговия телефон. */
export interface Job {
  id: string
  siteId: string
  date: string
  at: number
  worker: string
  phone: string
  address: string
  tasks: { text: string; done: boolean }[]
  part?: DayPart
  need: Need[]
  needId: string
  sent: boolean
}

/** Материал, поискан от работник с линк; стои в списъка за пазаруване. */
export interface NeedRequest extends Need {
  id: string
  siteId: string
  worker: string
  createdAt: string
  bought: boolean
}

export interface Photo {
  id: string
  siteId: string
  blob: Blob
  createdAt: string
  /** Само при картинка „след“: снимката, от която е направена, и описанието. */
  beforeId?: string
  prompt?: string
}

/** Чака обработка. Изтрива се заедно с аудиото, щом протоколът е готов. */
export interface Recording {
  id: string
  siteId: string
  createdAt: string
  consentAt: string
  seconds: number
  /** Готов текст за всяка част. */
  texts: string[]
}

export interface AudioChunk {
  id: number
  recordingId: string
  part: number
  blob: Blob
}

export interface Question {
  id: string
  text: string
  done: boolean
}

export const MESSAGE_LANGS = ['es', 'ca'] as const
export type MessageLang = (typeof MESSAGE_LANGS)[number]

export interface Protocol {
  id: string
  siteId: string
  createdAt: string
  consentAt: string
  wants: string
  agreed: string
  questions: Question[]
  messageLang: MessageLang
  message: string
  transcript: string
}

export interface PriceItem {
  id: string
  code: string
  category: string
  nameBg: string
  nameEs: string
  nameCa?: string
  unit: Unit
  material: number
  labor: number
}

export const MATERIAL_UNITS = ['pack', 'bucket', 'sack', 'roll', 'ud', 'l', 'kg', 'm2', 'ml'] as const
/** Опаковки, за които има смисъл да се пише колко съдържат. */
export const PACKS: readonly string[] = ['pack', 'bucket', 'sack', 'roll']
export const SIZE_UNITS = ['m2', 'l', 'kg', 'ml', 'ud'] as const

/** Вложен материал. Само за подробната оферта; не променя сумите. */
export interface Material {
  id: string
  nameBg: string
  nameEs: string
  nameCa?: string
  unit: (typeof MATERIAL_UNITS)[number]
  qty: number | null
  price: number | null
  /** Съдържание на една опаковка, например 2,22 m². */
  size: number | null
  sizeUnit: (typeof SIZE_UNITS)[number]
}

/** null означава непопълнено или невалидно поле; такъв ред спира одобряването. */
export interface QuoteLine {
  id: string
  nameBg: string
  nameEs: string
  nameCa?: string
  unit: Unit
  qty: number | null
  material: number | null
  labor: number | null
  /** Избраните помещения, от които е сметнато количеството. */
  roomIds?: string[]
  surface?: Surface
  materials?: Material[]
}

export interface Company {
  name: string
  taxId: string
  address: string
  phone: string
  email: string
  /** PNG като data URL, или празно. */
  signature: string
  /** PNG като data URL. Липсва в записи отпреди появата на полето. */
  logo?: string
}

export interface Quote {
  id: string
  siteId: string
  number: string
  date: string
  validDays: number | null
  startDate: string
  durationDays: number | null
  description: string
  descriptionCa?: string
  /** Езикът на документа; липсва в стари оферти, които са на испански. */
  lang?: MessageLang
  /** PDF показва материали и труд за всяка дейност. Сумите са същите, затова може да се сменя и след одобряване. */
  detailed?: boolean
  vatRate: VatRate
  lines: QuoteLine[]
  createdAt: string
  /** Попълва се при одобрение, за да не се променя вече издадена оферта. */
  approved: null | { at: string; company: Company; client: Client; address: string }
}

export const PAYMENT_KINDS = ['deposit', 'payment'] as const

/** Получени пари по обект. Само за майстора; не е фактура. */
export interface Payment {
  id: string
  siteId: string
  date: string
  amount: number
  kind: (typeof PAYMENT_KINDS)[number]
  note: string
  createdAt: string
}

/** Колко е купено от даден материал в оферта; id е на материала. */
export interface Bought {
  id: string
  siteId: string
  qty: number
}

export interface Settings {
  key: 'main'
  lang: 'bg' | 'es'
  company: Company
  quoteCounter: number
  lastBackupAt: string
}

export const emptyCompany = (): Company => ({
  name: '', taxId: '', address: '', phone: '', email: '', signature: '',
})
