import { expect, it } from 'vitest'
import { visualSize } from './visual'

it('размерът пази формата и е допустим за модела', () => {
  expect(visualSize(1200, 1600)).toEqual({ width: 1152, height: 1536 })
  expect(visualSize(1600, 1200)).toEqual({ width: 1536, height: 1152 })
  for (const [w, h] of [[1, 9], [9, 1], [1600, 899], [720, 1600], [1000, 1000]]) {
    const s = visualSize(w, h)
    expect([s.width % 16, s.height % 16]).toEqual([0, 0])
    expect(Math.max(s.width, s.height) / Math.min(s.width, s.height)).toBeLessThanOrEqual(3)
    expect(s.width * s.height).toBeGreaterThanOrEqual(655_360)
  }
})
