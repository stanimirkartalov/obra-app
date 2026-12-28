import { expect, it } from 'vitest'
import { COMMON_MATERIALS, knownMaterials, lineMaterials, materialsReady, packsFor, priceFromList } from './materials'
import { lineTotals } from './quote'
import type { Material, Quote, QuoteLine } from './types'

const mat = (p: Partial<Material> = {}): Material =>
  ({ id: 'm', nameBg: 'Боя латекс', nameEs: 'Pintura plástica', nameCa: 'Pintura plàstica', unit: 'bucket', qty: 200, price: 4500, size: 1500, sizeUnit: 'l', ...p })
const line = (p: Partial<QuoteLine> = {}): QuoteLine =>
  ({ id: 'l', nameBg: 'х', nameEs: 'x', nameCa: 'x', unit: 'm2', qty: 5713, material: 300, labor: 1100, materials: [mat()], ...p })
const quote = (lines: QuoteLine[], p: Partial<Quote> = {}) => ({ createdAt: '1', lines, ...p }) as Quote

it('списъкът не променя сумата, а показва остатъка', () => {
  expect(lineTotals(line())).toEqual(lineTotals(line({ materials: undefined })))
  expect(lineMaterials(line())).toEqual({ listed: 9000, rest: 17139 - 9000 })
  expect(lineMaterials(line({ materials: [mat({ price: null })] })).listed).toBe(0)
})
it('цената от списъка винаги го покрива, и то с най-малко', () => {
  for (const qty of [100, 333, 5713, 12000]) for (const price of [1, 999, 4501]) {
    const l = line({ qty, materials: [mat({ price }), mat({ qty: 300 })] })
    const p = priceFromList(l)!
    expect(lineMaterials({ ...l, material: p }).rest).toBeGreaterThanOrEqual(0)
    expect(p * qty).toBeLessThan(lineMaterials(l).listed * 100 + qty)
  }
  expect(priceFromList(line({ qty: null }))).toBeNull()
  expect(priceFromList(line({ materials: [] }))).toBeNull()
})
it('смята цели пакети', () => {
  expect(packsFor(5713, 222)).toBe(2600) // 25,7 пакета
  expect(packsFor(444, 222)).toBe(200)
})
it('непълен списък или списък над сумата не е готов', () => {
  expect(materialsReady(quote([line(), line({ materials: undefined })]))).toBe(true)
  for (const p of [{ qty: null }, { qty: 0 }, { price: null }, { nameEs: ' ' }, { price: 99999 }])
    expect(materialsReady(quote([line({ materials: [mat(p)] })]))).toBe(false)
  expect(materialsReady(quote([line({ materials: [mat({ nameCa: '' })] })], { lang: 'ca' }))).toBe(false)
})
it('помни последната цена и опаковка', () => {
  const old = quote([line({ materials: [mat({ price: 100 })] })], { createdAt: '1' })
  const last = quote([line({ materials: [mat({ price: 200 }), mat({ nameBg: 'Мой', price: 5 })] })], { createdAt: '2' })
  const all = knownMaterials([last, old])
  expect(all).toHaveLength(COMMON_MATERIALS.length + 1)
  expect(all.find((m) => m.nameBg === 'Боя латекс')).toMatchObject({ price: 200, size: 1500 })
  expect(all[0]).not.toHaveProperty('qty')
  expect(COMMON_MATERIALS.every((m) => m.price === null && m.nameEs && m.nameCa)).toBe(true)
})
