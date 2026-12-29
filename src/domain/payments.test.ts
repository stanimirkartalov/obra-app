import { describe, expect, it } from 'vitest'
import { emptyCompany, type Payment, type Quote } from './types'
import { paymentsMessage, percentOf, siteMoney } from './payments'

const approved = { at: '2027-01-01T10:00:00Z', company: emptyCompany(), client: { name: '', taxId: '', phone: '', email: '' }, address: '' }
const quote = (number: string, price: number, ok = true): Quote => ({
  id: number, siteId: 's', number, date: '2027-01-01', validDays: 30, startDate: '2027-02-01', durationDays: 5, description: '',
  vatRate: 21, lines: [{ id: 'l', nameBg: '', nameEs: 'X', unit: 'ud', qty: 100, material: 0, labor: price }], createdAt: '', approved: ok ? approved : null,
})
const pay = (date: string, amount: number, kind: Payment['kind'] = 'payment'): Payment =>
  ({ id: date, siteId: 's', date, amount, kind, note: 'тайна бележка', createdAt: date })
const clean = (s: string) => s.replace(/\u00a0/g, ' ')

describe('плащания', () => {
  it('смята остатъка само по одобрените оферти, с ДДС', () => {
    const quotes = [quote('P-1', 100000), quote('P-2', 50000, false)]
    expect(siteMoney(quotes, [pay('2027-01-02', 36300), pay('2027-01-09', 1)])).toEqual({ agreed: 121000, paid: 36301, remaining: 84699 })
    expect(siteMoney(quotes, [pay('2027-01-02', 121100)]).remaining).toBe(-100)
    expect(siteMoney([], [])).toEqual({ agreed: 0, paid: 0, remaining: 0 })
  })
  it('процентът се закръгля до цент', () => {
    expect(percentOf(379374, 30)).toBe(113812)
    expect(percentOf(121000, 50)).toBe(60500)
  })
  const base = { client: 'Cliente Ejemplo', address: 'Calle Ficticia 2', company: 'Reformas Ejemplo' }
  it('справката е по дати, със суми от кода и без бележките', () => {
    const text = clean(paymentsMessage({ ...base, lang: 'es', quotes: [quote('P-1', 100000), quote('P-2', 5, false)],
      payments: [pay('2027-01-09', 20000), pay('2027-01-02', 36300, 'deposit')] }))
    expect(text).toBe(`Hola Cliente Ejemplo:
Le envío el resumen de pagos de la obra en Calle Ficticia 2.

Presupuesto P-1 (IVA incluido): 1.210,00 €

Pagos recibidos:
- 02/01/2027: 363,00 € (anticipo)
- 09/01/2027: 200,00 €
Total pagado: 563,00 €

Pendiente: 647,00 €

Gracias,
Reformas Ejemplo`)
  })
  it('на каталонски, без плащания, платено и надплатено', () => {
    const message = (payments: Payment[]) => clean(paymentsMessage({ ...base, lang: 'ca', quotes: [quote('P-1', 100000), quote('P-3', 100000)], payments }))
    expect(message([])).toContain('Total: 2.420,00 €\n\nPagaments rebuts: cap\n\nPendent: 2.420,00 €')
    expect(message([pay('2027-01-02', 242000)])).toContain('Tot pagat.')
    expect(message([pay('2027-01-02', 242500)])).toContain('Al seu favor: 5,00 €')
  })
})
