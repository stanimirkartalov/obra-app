import { expect, it } from 'vitest'
import { lineFromDictation, type DictatedItem } from './dictation'
import type { PriceItem, Room } from './types'

const prices: PriceItem[] = [
  { id: 'a', code: 'A', category: '', nameBg: 'Шпакловка на стени', nameEs: 'Alisado de paredes', unit: 'm2', material: 300, labor: 1100 },
  { id: 'b', code: 'B', category: '', nameBg: 'Контакт', nameEs: 'Enchufe', nameCa: 'Endoll', unit: 'ud', material: 1500, labor: 3000 },
]
const rooms: Room[] = [
  { id: 'hall', kind: 'hall', name: '', area: 700, notes: '', perimeter: 1600, height: 250 },
  { id: 'bed', kind: 'bedroom', name: '', area: 1600, notes: '' },
  { id: 'bath', kind: 'bathroom', name: '', area: null, notes: '' },
]
const item = (p: Partial<DictatedItem>): DictatedItem =>
  ({ price: null, nameBg: 'х', nameEs: 'x', nameCa: 'x', unit: 'm2', quantity: null, rooms: [], surface: null, ...p })
const make = (p: Partial<DictatedItem>) => lineFromDictation(item(p), prices, rooms)

it('взима имена, мярка и цена от листата', () => {
  expect(make({ price: 1, unit: 'ud', quantity: 6 })).toEqual(
    { nameBg: 'Контакт', nameEs: 'Enchufe', nameCa: 'Endoll', unit: 'ud', qty: 600, material: 1500, labor: 3000 })
})
it('смята стените и тавана на изречените помещения', () => {
  expect(make({ price: 0, rooms: [0, 1] })).toMatchObject({ qty: 4700 + 5600, roomIds: ['hall', 'bed'], surface: 'wallsCeiling' })
  expect(make({ price: 0, rooms: [0], surface: 'walls' }).qty).toBe(4000)
})
it('изреченото число е с предимство пред помещенията', () => {
  expect(make({ price: 0, quantity: 12.5, rooms: [0] })).toMatchObject({ qty: 1250, roomIds: ['hall'] })
})
it('дейност извън листата остава без цена', () => {
  expect(make({ nameBg: ' Камина ', unit: 'ud', quantity: 1 })).toMatchObject({ nameBg: 'Камина', qty: 100, material: null, labor: null })
  expect(make({ price: 99 }).material).toBeNull()
})
it('несигурното количество остава празно', () => {
  expect(make({ price: 0 }).qty).toBeNull()
  expect(make({ price: 0, unit: 'ml', quantity: 20 }).qty).toBeNull()
  expect(make({ price: 0, unit: 'ml', quantity: 20, rooms: [0] }).qty).toBeNull()
  expect(make({ price: 0, rooms: [0, 2] })).toMatchObject({ qty: null, roomIds: ['hall'] })
  for (const quantity of [0, -3, 1e9]) expect(make({ price: 0, quantity }).qty).toBeNull()
  expect(make({ price: 0, rooms: [9] }).qty).toBeNull()
})
