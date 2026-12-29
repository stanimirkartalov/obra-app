import { materialsReady } from './materials'
import type { Client, Company, MessageLang, Quote, QuoteLine, VatRate } from './types'

export const MATERIAL_LIMIT_PERCENT = 40

/** Деление с цели числа и закръгляне на половинката нагоре (само за неотрицателни). */
export function divRound(numerator: number, denominator: number): number {
  const n = BigInt(numerator)
  const d = BigInt(denominator)
  return Number((2n * n + d) / (2n * d))
}

export interface LineTotals {
  unitPrice: number
  material: number
  labor: number
  total: number
}

export function lineTotals(line: QuoteLine): LineTotals | null {
  const { qty, material, labor } = line
  if (qty === null || material === null || labor === null) return null
  const unitPrice = material + labor
  // Клиентът вижда количество × единична цена, затова тази сума е водеща.
  const total = divRound(qty * unitPrice, 100)
  const materialTotal = Math.min(divRound(qty * material, 100), total)
  return { unitPrice, material: materialTotal, labor: total - materialTotal, total }
}

export interface QuoteTotals {
  material: number
  labor: number
  base: number
  vat: number
  total: number
  /** Процент на материалите в стотни: 4012 = 40,12%. Закръглен, само за показване. */
  materialShare: number
  /** Точно сравнение, без закръгляне. */
  overMaterialLimit: boolean
}

export function quoteTotals(lines: QuoteLine[], vatRate: VatRate): QuoteTotals {
  let material = 0
  let base = 0
  for (const line of lines) {
    const t = lineTotals(line)
    if (!t) continue
    material += t.material
    base += t.total
  }
  const vat = divRound(base * vatRate, 100)
  return {
    material,
    labor: base - material,
    base,
    vat,
    total: base + vat,
    materialShare: base ? divRound(material * 10000, base) : 0,
    overMaterialLimit: material * 100 > base * MATERIAL_LIMIT_PERCENT,
  }
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Седемте дни от понеделник до неделя, в които попада датата. */
export function weekOf(isoDate: string): string[] {
  const weekday = (new Date(`${isoDate}T00:00:00Z`).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => addDays(isoDate, i - weekday))
}

/** Дните в календара за месеца на датата: цели седмици, затова има и дни от съседните месеци. */
export function monthGrid(isoDate: string): string[] {
  const month = isoDate.slice(0, 7)
  const days: string[] = []
  for (let monday = weekOf(`${month}-01`)[0]; !days.length || monday.slice(0, 7) === month; monday = addDays(monday, 7)) days.push(...weekOf(monday))
  return days
}

/** Първият ден от месеца преди или след този на датата. */
export function shiftMonth(isoDate: string, months: number): string {
  const [year, month] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10)
}

export function formatDate(isoDate: string): string {
  return isoDate.split('-').reverse().join('/')
}

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

export const lineName = (line: Pick<QuoteLine, 'nameEs' | 'nameCa'>, lang: MessageLang) =>
  lang === 'ca' ? (line.nameCa ?? '') : line.nameEs

export const quoteDescription = (quote: Quote) =>
  quote.lang === 'ca' ? (quote.descriptionCa ?? '') : quote.description

export type MissingField =
  | 'companyName' | 'companyTaxId' | 'companyAddress' | 'signature'
  | 'clientName' | 'address' | 'description' | 'lines' | 'incompleteLines' | 'materials'
  | 'date' | 'validDays' | 'startDate' | 'durationDays'

/** Какво липсва, преди офертата да може да се одобри. */
export function missingFields(
  quote: Quote, company: Company, client: Client, address: string,
): MissingField[] {
  const missing: MissingField[] = []
  const need = (ok: unknown, field: MissingField) => { if (!ok) missing.push(field) }
  need(company.name.trim(), 'companyName')
  need(company.taxId.trim(), 'companyTaxId')
  need(company.address.trim(), 'companyAddress')
  need(company.signature, 'signature')
  need(client.name.trim(), 'clientName')
  need(address.trim(), 'address')
  need(quoteDescription(quote).trim(), 'description')
  need(quote.lines.length, 'lines')
  need(quote.lines.every((l) => lineName(l, quote.lang ?? 'es').trim() && l.qty && lineTotals(l)), 'incompleteLines')
  need(!quote.detailed || materialsReady(quote), 'materials')
  need(quote.date, 'date')
  need(quote.validDays, 'validDays')
  need(quote.startDate, 'startDate')
  need(quote.durationDays, 'durationDays')
  return missing
}
