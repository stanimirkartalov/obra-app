import { describe, expect, it } from 'vitest'
import { copyName, expired, isDue } from './autoBackup'

describe('автоматично копие', () => {
  it('името носи дата и час', () => {
    expect(copyName(new Date(2027, 0, 5, 9, 7, 3), 'ab12')).toBe('obra-app-2027-01-05_09-07-03-ab12.obra.json')
  })
  it('пази последното от всеки от последните пет дни', () => {
    const at = (d: number, h: number) => copyName(new Date(2027, 0, d, h), 'x')
    const names = [at(9, 8), at(1, 8), at(2, 8), at(2, 12), at(3, 8), at(5, 8), at(8, 8), at(9, 18)]
    expect(expired(names).sort()).toEqual([at(1, 8), at(2, 8), at(9, 8)])
    expect(expired([at(1, 8)])).toEqual([])
  })
  it('решава кога', () => {
    const min = 60_000
    const base = { now: 100 * min, changed: 90 * min, last: 60 * min, leaving: false, daily: false }
    expect(isDue(base)).toBe(true)
    expect(isDue({ ...base, changed: 50 * min })).toBe(false)
    expect(isDue({ ...base, changed: 99.5 * min })).toBe(false)
    expect(isDue({ ...base, last: 80 * min })).toBe(false)
    expect(isDue({ ...base, last: 80 * min, changed: 99.9 * min, leaving: true })).toBe(true)
    expect(isDue({ ...base, last: 97 * min, changed: 99 * min, leaving: true })).toBe(false)
    expect(isDue({ ...base, daily: true })).toBe(false)
    expect(isDue({ ...base, daily: true, now: 1300 * min })).toBe(true)
  })
})
