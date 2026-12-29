import { describe, expect, it } from 'vitest'
import { byUrgency, filled, mergeDay, planCode, readPlan, readRequest, requestCode, requestRows, toLines, type DayLink, type PlanLink } from './jobs'

const day: DayLink = {
  worker: 'Иван Пример', phone: '+34600000000', date: '2027-01-04', at: 100,
  places: [{ siteId: 's1', address: 'C/ Ejemplo 1, 2º', tasks: ['Плочки в банята – 12,5 м²', 'Фугиране'] }, { siteId: 's2', address: '', tasks: [] }],
}

const gips = { text: '2 торби гипс', urgent: true, by: '2027-01-05' }

describe('линкове за работници', () => {
  const plan: PlanLink = {
    worker: day.worker, phone: day.phone, at: 100, from: '2027-01-04', to: '2027-01-17',
    days: [{ date: '2027-01-04', places: day.places }, { date: '2027-01-05', places: [{ ...day.places[0], part: 'am' }, { ...day.places[1], part: 'pm' }] }, { date: '2027-01-08', places: [day.places[0]] }],
  }
  it('няколко дни се четат обратно, без повторения и без знаци, които чупят линка', () => {
    const code = planCode(plan)
    expect(code).toMatch(/^[A-Za-z0-9.-]+Z$/)
    expect(readPlan(code)).toEqual(plan)
    expect(planCode({ ...plan, days: plan.days.slice(0, 2) }).length).toBeGreaterThan(code.length - 50)
  })
  it('чете вече пратените линкове за един ден', () => {
    const old = 'WyJkMSIsIncwIiwiIiwiMjAyNy0wMS0wNCIsMTAwLFtbInMxIiwiQy8gRWplbXBsbyIsWyJ4Il1dXV0Z'
    expect(readPlan(old)).toEqual({ worker: 'w0', phone: '', at: 100, from: '2027-01-04', to: '2027-01-04',
      days: [{ date: '2027-01-04', places: [{ siteId: 's1', address: 'C/ Ejemplo', tasks: ['x'] }] }] })
  })
  it('отказва отрязан или чужд линк', () => {
    const code = planCode(plan)
    for (const bad of ['', 'Z', code.slice(0, -1), `${code.slice(0, -9)}Z`, planCode({ ...plan, from: 'утре' }), planCode({ ...plan, days: [] }), planCode({ ...plan, to: '2027-01-05' })])
      expect(readPlan(bad)).toBeNull()
    expect(readRequest(code)).toBeNull()
  })
  it('редовете се почистват', () => {
    expect(toLines(' - гипс \n\n• тръба\nгипс')).toEqual(['гипс', 'тръба'])
  })
  it('нов линк пази отметките, а стар не връща старите задачи', () => {
    const [first] = mergeDay(day, [], () => 'n')!
    const stored = { ...first, need: [gips], tasks: first.tasks.map((t, i) => ({ ...t, done: i === 1 })) }
    const next = mergeDay({ ...day, at: 200, places: [{ siteId: 's1', address: 'x', tasks: ['Фугиране', 'Чистене'] }] }, [stored], () => 'z')!
    expect(next[0]).toMatchObject({ need: [gips], needId: 'n', address: 'x', tasks: [{ text: 'Фугиране', done: true }, { text: 'Чистене', done: false }] })
    expect(mergeDay(day, next, () => 'z')).toBeNull()
  })
  it('заявка: повторното отваряне дава същите id', () => {
    const r = { id: 'n', siteId: 's1', place: 'x', worker: 'Иван', items: [gips] }
    expect(readRequest(requestCode(r))).toEqual(r)
    expect(requestRows(r, 's1', 'a')[0].id).toBe(requestRows(r, 's1', 'b')[0].id)
    expect(readRequest(requestCode({ ...r, items: [] }))).toBeNull()
    expect(readRequest(requestCode({ ...r, items: [{ ...gips, by: 'утре' }] }))).toBeNull()
  })
  it('празните и повторените материали отпадат, спешното е първо', () => {
    const a = { text: 'тръба', urgent: false, by: '' }
    const b = { text: 'боя', urgent: false, by: '2027-01-07' }
    expect(filled([a, { ...a, text: ' ' }, { ...a, text: 'Тръба ' }])).toEqual([a])
    expect([a, b, gips].toSorted(byUrgency)).toEqual([gips, b, a])
  })
})
