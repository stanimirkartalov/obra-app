import { expect, it } from 'vitest'
import { isReady, nextCode, priceFromDictation, type DictatedPrice } from './priceDictation'
import type { PriceItem } from './types'

const paint: PriceItem = { id: 'a', code: 'PIN-02', category: 'Боядисване', nameBg: 'Боя', nameEs: 'Pintura', unit: 'm2', material: 300, labor: 700 }
const make = (p: Partial<DictatedPrice>) => priceFromDictation(
  { known: null, nameBg: ' Врата ', nameEs: 'Puerta', nameCa: 'Porta', category: 'Врати', unit: 'ud', labor: null, material: null, total: null, ...p }, [paint], 'new')

it('нова дейност с изречените труд и материал', () => {
  const c = make({ labor: 80, material: 150.55 })
  expect(c).toEqual({ item: { id: 'new', code: '', category: 'Врати', nameBg: 'Врата', nameEs: 'Puerta', nameCa: 'Porta', unit: 'ud', material: 15055, labor: 8000 }, old: undefined, unitMissing: false })
  expect(isReady(c)).toBe(true)
  expect(isReady(make({ labor: 80, material: 0 }))).toBe(true)
})
it('неизреченото остава празно и не е готово', () => {
  for (const p of [{ labor: 80 }, { total: 90 }, { labor: 80, material: 5, unit: null }, { labor: 80, material: -1 }, { labor: 80, material: 5, nameEs: ' ' }])
    expect(isReady(make(p))).toBe(false)
})
it('от общата цена и едната част смята другата', () => {
  expect(make({ total: 30, labor: 20 }).item).toMatchObject({ material: 1000, labor: 2000 })
  expect(make({ total: 30, material: 10.1 }).item).toMatchObject({ material: 1010, labor: 1990 })
  expect(make({ total: 30, labor: 40 }).item.material).toBeNull()
})
it('позната дейност: сменя само изреченото', () => {
  expect(make({ known: 0, unit: null, labor: 9 })).toEqual({ item: { ...paint, labor: 900 }, old: paint, unitMissing: false })
  expect(make({ known: 0, unit: 'ud', labor: 9 }).item).toMatchObject({ unit: 'ud', material: null })
  expect(make({ known: 0, unit: null, total: 12 }).item).toMatchObject({ material: null, labor: null })
  expect(make({ known: 7 }).old).toBeUndefined()
})
it('дава свободен код в групата', () => {
  expect(nextCode('боядисване', [paint])).toBe('PIN-03')
  expect(nextCode('Врати', [paint])).toBe('ACT-01')
  expect(nextCode('', [paint, { code: 'ACT-09', category: '' }])).toBe('ACT-10')
  expect(nextCode('X', [{ code: 'боя', category: 'X' }])).toBe('ACT-01')
})
