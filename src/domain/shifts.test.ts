import { describe, expect, it } from 'vitest'
import { byTime, clashes, fitDays, freeIn, WORKER_COLORS, workerColors } from './shifts'

const d = '2027-01-04'
const e = '2027-01-05'
describe('график без застъпване', () => {
  it('свободна част от деня', () => {
    expect(freeIn(d, [])).toBeNull()
    expect(freeIn(d, [{ date: e }])).toBeNull()
    expect(freeIn(d, [{ date: d }])).toBe('none')
    expect(freeIn(d, [{ date: d, part: 'am' }])).toBe('pm')
    expect(freeIn(d, [{ date: d, part: 'am' }, { date: d, part: 'pm' }])).toBe('none')
  })
  it('новите дни никога не се застъпват със старите', () => {
    const taken = [{ date: d }, { date: e, part: 'pm' as const }]
    const { add, busy } = fitDays([d, e, '2027-01-06'], undefined, taken)
    expect(busy).toEqual([d])
    expect(add).toEqual([{ date: e, part: 'am' }, { date: '2027-01-06' }])
    expect(clashes([...taken, ...add])).toEqual([])
  })
  it('намира застъпване', () => {
    expect(clashes([{ date: d }, { date: d, part: 'pm' }, { date: e, part: 'am' }, { date: e, part: 'pm' }])).toEqual([d])
    expect(clashes([{ date: e, part: 'am' }, { date: e, part: 'am' }])).toEqual([e])
  })
  it('всеки работник има свой цвят, записаният не се сменя', () => {
    const c = workerColors([{ id: 'b' }, { id: 'a' }, { id: 'c', color: 0 }, { id: 'd', color: 99 }])
    expect([...'abcd'].map((x) => c.get(x))).toEqual([1, 2, 0, 3])
    expect(new Set(workerColors(Array.from({ length: WORKER_COLORS }, (_, i) => ({ id: `w${i}` }))).values()).size).toBe(WORKER_COLORS)
  })
  it('първо сутринта', () => {
    expect([{ date: e }, { date: d, part: 'pm' as const }, { date: d, part: 'am' as const }].sort(byTime).map((s) => s.part)).toEqual(['am', 'pm', undefined])
  })
})
