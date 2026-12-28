import { expect, it } from 'vitest'
import { materialFromDictation, type DictatedMaterial } from './materialDictation'
import type { MaterialTemplate } from './materials'

const known: MaterialTemplate[] = [
  { nameBg: 'Ламиниран паркет', nameEs: 'Parqué laminado', nameCa: 'Parquet laminat', unit: 'pack', price: 3000, size: 222, sizeUnit: 'm2' },
]
const make = (p: Partial<DictatedMaterial>) => materialFromDictation(
  { known: null, nameBg: ' х ', nameEs: 'x', nameCa: 'x', unit: 'pack', quantity: null, price: null, total: null, size: null, sizeUnit: null, ...p }, known)

it('взима изреченото и имената от познатия материал', () => {
  expect(make({ known: 0, quantity: 26, price: 35.5, size: 2, sizeUnit: 'm2' })).toEqual(
    { nameBg: 'Ламиниран паркет', nameEs: 'Parqué laminado', nameCa: 'Parquet laminat', unit: 'pack', qty: 2600, price: 3550, size: 200, sizeUnit: 'm2' })
})
it('помни последната цена и опаковка само за същия вид', () => {
  expect(make({ known: 0, quantity: 3 })).toMatchObject({ price: 3000, size: 222 })
  expect(make({ known: 0, unit: 'ud', quantity: 3 })).toMatchObject({ price: null, size: null, nameEs: 'Parqué laminado' })
})
it('обща цена се дели само ако излиза точно', () => {
  expect(make({ quantity: 2, total: 90 }).price).toBe(4500)
  expect(make({ quantity: 3, total: 100 }).price).toBeNull()
  expect(make({ known: 0, total: 90 }).price).toBeNull()
})
it('непознатото и невъзможното остават празни', () => {
  expect(make({ known: 9 })).toMatchObject({ nameBg: 'х', qty: null, price: null })
  for (const quantity of [0, -1, 1e9]) expect(make({ quantity }).qty).toBeNull()
  expect(make({ size: 5 }).size).toBeNull()
})
