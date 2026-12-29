import { describe, expect, it } from 'vitest'
import { shoppingList } from './shopping'
import { emptyCompany, type Material, type Quote, type QuoteLine } from './types'

const material = (id: string, nameBg: string, qty: number | null, p: Partial<Material> = {}): Material =>
  ({ id, nameBg, nameEs: '', unit: 'bucket', qty, price: 4500, size: 1500, sizeUnit: 'l', ...p })
const line = (id: string, materials?: Material[], price: number | null = 500): QuoteLine =>
  ({ id, nameBg: id, nameEs: '', unit: 'm2', qty: 1000, material: price, labor: 0, materials })
const quote = (lines: QuoteLine[], ok = true): Quote => ({
  id: 'q', siteId: 's', number: 'P-1', date: '', validDays: 30, startDate: '', durationDays: 5, description: '', vatRate: 21, lines, createdAt: '',
  approved: ok ? { at: '', company: emptyCompany(), client: { name: '', taxId: '', phone: '', email: '' }, address: '' } : null,
})

describe('списък за пазаруване', () => {
  it('събира еднаквите материали, но не и различните опаковки', () => {
    const { items } = shoppingList([quote([
      line('Стени', [material('a', 'Боя', 200), material('b', 'Боя', 100, { size: 400 })]), line('Таван', [material('c', ' боя ', 100)]),
    ])], [])
    expect(items.map((i) => [i.need, i.left, i.cost, i.parts.length])).toEqual([[300, 300, 13500, 2], [100, 100, 4500, 1]])
  })
  it('след промяна на офертата остава само разликата', () => {
    const now = (qty: number) => shoppingList([quote([line('Стени', [material('a', 'Боя', qty)])])], [{ id: 'a', siteId: 's', qty: 200 }]).items[0].left
    expect([now(100), now(200), now(350)]).toEqual([0, 0, 150])
  })
  it('чернови не влизат, а дейност без списък се назовава', () => {
    expect(shoppingList([quote([line('Стени', [material('a', 'Боя', 100)])], false)], [])).toEqual({ items: [], unlisted: [] })
    const { items, unlisted } = shoppingList([quote([line('Паркет'), line('Къртене', [], 0), line('Плочки', [material('x', 'Лепило', null)])])], [])
    expect(items).toEqual([])
    expect(unlisted.map((l) => l.nameBg)).toEqual(['Паркет', 'Плочки'])
  })
  it('без цена не измисля сума', () => {
    expect(shoppingList([quote([line('А', [material('a', 'Боя', 100), material('b', 'Боя', 100, { price: null })])])], []).items[0].cost).toBeNull()
  })
})
