import { expect, it } from 'vitest'
import { applyRooms, roomsFromDictation, type DictatedRoom } from './roomDictation'
import type { Room } from './types'

const said = (p: Partial<DictatedRoom>): DictatedRoom =>
  ({ kind: 'hall', name: '', area: null, length: null, width: null, perimeter: null, height: null, ...p })
const room = (p: Partial<Room> = {}): Room =>
  ({ id: 'old', kind: 'hall', name: '', area: null, notes: 'бел', perimeter: null, height: 250, ...p })
const make = (items: DictatedRoom[], rooms: Room[] = []) => roomsFromDictation(items, rooms, () => 'new')

it('добавя само изброени помещения без размери', () => {
  const out = make([said({}), said({ kind: 'living' }), said({ kind: 'kitchen' })])
  expect(out.map((c) => c.room.kind)).toEqual(['hall', 'living', 'kitchen'])
  expect(out[0]).toEqual({ fills: false, room: { id: 'new', kind: 'hall', name: '', area: null, notes: '', perimeter: null, height: 250 } })
})
it('смята площ и обиколка от дължина и ширина', () => {
  expect(make([said({ length: 3.2, width: 4.1, height: 2.7 })])[0].room).toMatchObject({ area: 1312, perimeter: 1460, height: 270 })
  expect(make([said({ area: 12, length: 3, width: 4 })])[0].room.area).toBe(1200)
  expect(make([said({ length: 3 })])[0].room).toMatchObject({ area: null, perimeter: null })
})
it('не приема невъзможни числа', () => {
  for (const area of [0, -5, 1e6, 0.001]) expect(make([said({ area })])[0].room.area).toBeNull()
})
it('новото помещение взима височината на последното', () => {
  expect(make([said({ kind: 'kitchen' })], [room({ height: 300 })])[0].room.height).toBe(300)
})
it('допълва празно помещение, но не сменя въведеното', () => {
  const [change] = make([said({ area: 7 })], [room()])
  expect(change).toMatchObject({ fills: true, room: { id: 'old', area: 700, notes: 'бел' } })
  expect(applyRooms([room()], [change])).toEqual([room({ area: 700 })])
  expect(applyRooms([room({ area: 900 })], [change])[0].area).toBe(900)
  expect(applyRooms([], [change])).toEqual([])
  expect(make([said({ area: 8 })], [room({ area: 700 })])[0].fills).toBe(false)
  expect(make([said({})], [room()])[0].fills).toBe(false)
})
it('при две еднакви помещения не гадае кое е', () => {
  expect(make([said({ area: 7 })], [room(), room({ id: 'b' })])[0].fills).toBe(false)
  expect(make([said({ area: 7 }), said({ area: 9 })], [room()]).map((c) => c.fills)).toEqual([false, false])
  expect(make([said({ name: 'Горен', area: 7 })], [room()])[0].fills).toBe(false)
})
