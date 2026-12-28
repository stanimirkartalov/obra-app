import { expect, it } from 'vitest'
import { samplePrices } from './samplePrices'
import { guessSurface, isEstimated, roomSurface, sumSurface } from './surface'
import type { Room } from './types'

const room = (id: string, area: number | null, more: Partial<Room> = {}): Room =>
  ({ id, kind: 'other', name: '', area, notes: '', ...more })

it('събира пода само на избраните стаи', () => {
  const rooms = [room('к', 1700), room('кор', 700), room('с', 1200), room('х', 2900)]
  expect(sumSurface(rooms, ['кор', 'с', 'х'], 'floor')).toBe(4800)
  expect(sumSurface(rooms, [], 'floor')).toBe(0)
  expect(sumSurface(rooms, ['изтрита'], 'floor')).toBe(0)
})
it('смята точно с обиколка и височина', () => {
  const r = room('а', 1200, { perimeter: 1400, height: 270 }) // 3 × 4 m
  expect(roomSurface(r, 'walls')).toBe(3780)
  expect(roomSurface(r, 'wallsCeiling')).toBe(4980)
  expect(isEstimated(r, 'walls')).toBe(false)
})
it('без обиколка приема квадратна стая с височина 2,50', () => {
  const r = room('а', 1600) // 4 × 4 m
  expect(roomSurface(r, 'walls')).toBe(4000)
  expect(roomSurface(r, 'wallsCeiling')).toBe(5600)
  expect(isEstimated(r, 'walls')).toBe(true)
  expect(isEstimated(r, 'floor')).toBe(false)
})
it('без данни няма площ', () => {
  expect(roomSurface(room('а', null), 'walls')).toBeNull()
  expect(roomSurface(room('а', null, { perimeter: 1000 }), 'walls')).toBe(2500)
  expect(roomSurface(room('а', null, { perimeter: 1000 }), 'wallsCeiling')).toBeNull()
})
it('познава вида площ по името', () => {
  const guess = (code: string) => guessSurface(samplePrices.find((p) => p.code === code)!)
  expect(['PIN-01', 'PIN-02', 'REV-01', 'DEM-01', 'REV-03', 'ALB-02'].map(guess)).toEqual(
    ['wallsCeiling', 'wallsCeiling', 'walls', 'walls', 'floor', 'floor'])
})
