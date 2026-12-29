import { formatMoney } from './number'
import { divRound, formatDate, quoteTotals } from './quote'
import type { MessageLang, Payment, Quote } from './types'

export interface SiteMoney {
  /** Общо с ДДС по одобрените оферти. */
  agreed: number
  paid: number
  /** Отрицателно означава, че клиентът е платил повече. */
  remaining: number
}

const total = (q: Quote) => quoteTotals(q.lines, q.vatRate).total

export function siteMoney(quotes: Quote[], payments: Payment[]): SiteMoney {
  const agreed = quotes.filter((q) => q.approved).reduce((sum, q) => sum + total(q), 0)
  const paid = payments.reduce((sum, p) => sum + p.amount, 0)
  return { agreed, paid, remaining: agreed - paid }
}

export const percentOf = (amount: number, percent: number) => divRound(amount * percent, 100)

export const byDate = (payments: Payment[]) =>
  payments.toSorted((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))

const TEXT = {
  es: {
    hello: 'Hola', intro: 'Le envío el resumen de pagos de la obra', at: 'en', quote: 'Presupuesto', vat: 'IVA incluido', total: 'Total',
    received: 'Pagos recibidos', none: 'ninguno', deposit: 'anticipo', paid: 'Total pagado', left: 'Pendiente', all: 'Todo pagado.',
    over: 'A su favor', bye: 'Gracias',
  },
  ca: {
    hello: 'Hola', intro: "Li envio el resum de pagaments de l'obra", at: 'a', quote: 'Pressupost', vat: 'IVA inclòs', total: 'Total',
    received: 'Pagaments rebuts', none: 'cap', deposit: 'bestreta', paid: 'Total pagat', left: 'Pendent', all: 'Tot pagat.',
    over: 'Al seu favor', bye: 'Gràcies',
  },
}

/** Справка за клиента. Сумите ги слага кодът; майсторът я преглежда и я изпраща сам. Бележките остават само за него. */
export function paymentsMessage({ lang, client, address, company, quotes, payments }: {
  lang: MessageLang; client: string; address: string; company: string; quotes: Quote[]; payments: Payment[]
}): string {
  const t = TEXT[lang]
  const approved = quotes.filter((q) => q.approved)
  const { agreed, paid, remaining } = siteMoney(quotes, payments)
  return [
    `${t.hello}${client.trim() && ` ${client.trim()}`}:`,
    `${t.intro}${address.trim() && ` ${t.at} ${address.trim()}`}.`,
    '',
    ...approved.map((q) => `${t.quote} ${q.number} (${t.vat}): ${formatMoney(total(q))}`),
    ...(approved.length > 1 ? [`${t.total}: ${formatMoney(agreed)}`] : []),
    '',
    `${t.received}:${payments.length ? '' : ` ${t.none}`}`,
    ...byDate(payments).map((p) => `- ${formatDate(p.date)}: ${formatMoney(p.amount)}${p.kind === 'deposit' ? ` (${t.deposit})` : ''}`),
    ...(payments.length > 1 ? [`${t.paid}: ${formatMoney(paid)}`] : []),
    '',
    remaining > 0 ? `${t.left}: ${formatMoney(remaining)}` : remaining < 0 ? `${t.over}: ${formatMoney(-remaining)}` : t.all,
    '',
    `${t.bye}${company.trim() && `,\n${company.trim()}`}`,
  ].join('\n')
}
