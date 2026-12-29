import { describe, expect, it } from 'vitest'
import { byUrgency, dayCode, filled, mergeDay, readDay, readRequest, requestCode, requestRows, toLines, type DayLink } from './jobs'

const day: DayLink = {
  worker: 'Иван Пример', phone: '+34600000000', date: '2027-01-04', at: 100,
  places: [{ siteId: 's1', address: 'C/ Ejemplo 1, 2º', tasks: ['Плочки в банята – 12,5 м²', 'Фугиране'] }, { siteId: 's2', address: '', tasks: [] }],
}

const gips = { text: '2 торби гипс', urgent: true, by: '2027-01-05' }

describe('линкове за работници', () => {
  it('денят се чете обратно, без знаци, които чупят линка', () => {
    const code = dayCode(day)
    expect(code).toMatch(/^[A-Za-z0-9.-]+Z$/)
    expect(readDay(code)).toEqual(day)
  })
  it('отказва отрязан или чужд линк', () => {
    const code = dayCode(day)
    for (const bad of ['', 'Z', code.slice(0, -1), `${code.slice(0, -9)}Z`, dayCode({ ...day, date: 'утре' }), dayCode({ ...day, places: [] })])
      expect(readDay(bad)).toBeNull()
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
