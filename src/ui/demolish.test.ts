import { expect, it } from 'vitest'
import { leftover } from './demolish'

const xs = [0, 10, 20], ys = [0, 5, 10]
it('започва от цял правоъгълник и свършва с нищо', () => {
  expect(leftover(0, xs, ys)).toBe('M20 0L20 10L0 10L0 5L0 0Z')
  expect(leftover(4, xs, ys)).toBe('M0 0')
})
it('в първата колона слиза, а във втората се качва', () => {
  expect(leftover(1, xs, ys)).toBe('M20 0L20 10L0 10L0 5A6 6 0 0 0 10 5A3 3 0 0 0 10 0Z')
  expect(leftover(3, xs, ys)).toBe('M20 10L20 0L10 0A3 3 0 0 1 10 5A6 6 0 0 1 20 5A3 3 0 0 1 20 10Z')
})
