import { expect, it } from 'vitest'
import { deadline } from './deadline'

const at = (today: string) => deadline('2027-01-01', '2027-01-21', today) // 20 дни

it.each([
  ['2026-12-20', 32, 'ok'], ['2027-01-01', 20, 'ok'], ['2027-01-10', 11, 'ok'],
  ['2027-01-11', 10, 'half'], ['2027-01-14', 7, 'half'],
  ['2027-01-15', 6, 'late'], ['2027-01-21', 0, 'late'], ['2027-01-24', -3, 'late'],
])('на %s остават %i дни: %s', (today, daysLeft, level) =>
  expect(at(today)).toEqual({ daysLeft, level }))
it('еднодневен обект', () => {
  expect(deadline('2027-01-05', '2027-01-05', '2027-01-04')?.level).toBe('ok')
  expect(deadline('2027-01-05', '2027-01-05', '2027-01-05')?.level).toBe('late')
})
it('смяната на часовото време не губи ден', () =>
  expect(deadline('2027-03-01', '2027-04-01', '2027-03-27')?.daysLeft).toBe(5))
it('без валидни дати няма срок', () => {
  expect(deadline('2027-01-05', '2027-01-04', '2027-01-01')).toBeNull()
  expect(deadline('2027-01-05', '', '2027-01-01')).toBeNull()
})
