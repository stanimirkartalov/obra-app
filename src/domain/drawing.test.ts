import { describe, expect, it } from 'vitest'
import { alignUpper, applyDictation, check, countertops, doorGrid, moduleName, move, place, resize, step, type DictatedModule, type Drawing } from './drawing'

let n = 0
const newId = () => `m${n++}`
const empty: Drawing = { id: 'd', siteId: 's', createdAt: '', name: '', wall: null, ceiling: 2500, items: [] }
const say = (kind: DictatedModule['kind'], width: number | null, o: Partial<DictatedModule> = {}): DictatedModule =>
  ({ n: null, kind, width, height: null, depth: null, bottom: null, gap: null, above: null, top: null, doors: null, leaves: null, ...o })
const xs = (items: Drawing['items']) => items.map((m) => `${m.kind} ${m.x}-${m.x + m.w}`)

// „Долни 60, 45 за съдомиялна, 60 с мивка и 60 за пералня, горните да съответстват.“
const kitchen = applyDictation(empty, { wall: 300, ceiling: null, items: [
  say('base', 60), say('dishwasher', 45), say('sink', 60), say('washer', 60),
  say('upper', null, { above: 0 }), say('upper', null, { above: 1 }), say('upper', null, { above: 2 }),
] }, newId)

describe('чертеж', () => {
  it('подрежда казаното и горните стоят над долните', () => {
    expect(xs(kitchen.items)).toEqual(['base 0-600', 'dishwasher 600-1050', 'sink 1050-1650', 'washer 1650-2250', 'upper 0-600', 'upper 600-1050', 'upper 1050-1650'])
    expect(check(kitchen)).toEqual({ used: 2250, left: 750, overlaps: [], tooTall: [] })
    expect(kitchen.items.some((m) => m.guess)).toBe(false)
  })
  it('казва с колко не се побира', () => expect(check({ ...kitchen, wall: 2000 }).left).toBe(-250))
  it('неказаната ширина се отбелязва', () => {
    const d = applyDictation(empty, { wall: null, ceiling: null, items: [say('base', null), say('upper', null, { above: 0 }), say('base', 9999)] }, newId)
    expect(d.items.map((m) => [m.w, m.guess])).toEqual([[600, true], [600, true], [600, true]])
  })
  it('поправка с глас пази останалото и горните се местят с долните', () => {
    const d = applyDictation(kitchen, { wall: null, ceiling: null, items: kitchen.items.map((m, i) => say(m.kind, m.kind === 'dishwasher' ? 60 : null, { n: i })) }, newId)
    expect(d.items.map((m) => m.id).sort()).toEqual(kitchen.items.map((m) => m.id).sort())
    expect(xs(d.items)).toEqual(['base 0-600', 'dishwasher 600-1200', 'sink 1200-1800', 'washer 1800-2400', 'upper 0-600', 'upper 600-1200', 'upper 1200-1800'])
    expect(d.wall).toBe(3000)
  })
  it('котлони върху шкафа с чекмеджета не добавят нов мебел', () => {
    const d = applyDictation(empty, { wall: null, ceiling: null, items: [say('base', 60, { top: 'sink' }), say('drawers', 80), say('base', 60)] }, newId)
    expect(d.items.map((m) => m.kind)).toEqual(['sink', 'drawers', 'base'])
    const same = (top: DictatedModule['top'], kind: DictatedModule['kind'] = 'drawers') =>
      ({ wall: null, ceiling: null, items: [say('base', null, { n: 0 }), say(kind, null, { n: 1, top }), say('base', null, { n: 2 })] })
    const hob = applyDictation(d, same('hob'), newId)
    expect(hob.items.map((m) => [m.id, m.x, m.w])).toEqual(d.items.map((m) => [m.id, m.x, m.w]))
    expect(hob.items.map((m) => moduleName(m, 'bg'))).toEqual(['Шкаф с мивка', 'Шкаф с чекмеджета + котлони', 'Долен шкаф'])
    // Фурна под същите котлони, после без котлони.
    const oven = applyDictation(hob, same(null, 'oven'), newId)
    expect(oven.items[1]).toMatchObject({ kind: 'oven', top: 'hob', w: 800 })
    expect(applyDictation(oven, same('none', 'oven'), newId).items[1].top).toBeUndefined()
  })
  it('горен шкаф 160 с хоризонтални вратички', () => {
    const d = applyDictation(empty, { wall: null, ceiling: null, items: [say('upper', 160)] }, newId)
    const grid = (x: Drawing) => doorGrid(x.items[0], x.items[0].w, x.items[0].h)
    const again = (o: Partial<DictatedModule>, from = d) => applyDictation(from, { wall: null, ceiling: null, items: [say('upper', null, { n: 0, ...o })] }, newId)
    expect(grid(d)).toEqual({ columns: 3, rows: 1 })
    const flat = again({ doors: 'horizontal' })
    expect([flat.items.length, flat.items[0].id, flat.items[0].w]).toEqual([1, d.items[0].id, 1600])
    expect(grid(flat)).toEqual({ columns: 2, rows: 2 })
    expect(grid(again({ doors: 'horizontal', leaves: 2 }))).toEqual({ columns: 1, rows: 2 })
    expect(grid(again({ leaves: 4 }, flat))).toEqual({ columns: 2, rows: 2 })
    expect(grid(again({}, flat))).toEqual({ columns: 2, rows: 2 })
    expect(grid(again({ doors: 'vertical', leaves: 2 }, flat))).toEqual({ columns: 2, rows: 1 })
  })
  it('местене: прескоченият съсед заема мястото, без застъпване', () => {
    const [a, b] = kitchen.items
    const right = move(kitchen, a.id, 500)
    expect(xs(right).slice(0, 4)).toEqual(['base 450-1050', 'dishwasher 0-450', 'sink 1050-1650', 'washer 1650-2250'])
    expect(xs(move({ ...kitchen, items: right }, b.id, 460)).slice(0, 2)).toEqual(['base 0-600', 'dishwasher 600-1050'])
    for (const m of kitchen.items) for (let x = -300; x < 4000; x += 70) {
      const items = move(kitchen, m.id, x)
      expect(check({ ...kitchen, items }).overlaps).toEqual([])
      expect(items.every((i) => i.x >= 0 && i.x + i.w <= 3000)).toBe(true)
    }
  })
  it('последният може да се отдели и залепва за стената', () => {
    const w = kitchen.items[3]
    expect(move(kitchen, w.id, 2000)[3].x).toBe(2000)
    expect(move(kitchen, w.id, 2370)[3].x).toBe(2400)
    expect(move(kitchen, w.id, 1680)[3].x).toBe(1650)
  })
  it('бутоните разменят съседите и там, и обратно', () => {
    const [a] = kitchen.items
    const items = step(kitchen, a.id, 1)
    expect(xs(items).slice(0, 2)).toEqual(['base 450-1050', 'dishwasher 0-450'])
    expect(xs(step({ ...kitchen, items }, a.id, -1))).toEqual(xs(kitchen.items))
  })
  it('друга ширина отмества десните само в същия ред', () => {
    const items = resize(kitchen, kitchen.items[1].id, { w: 600 })
    expect(xs(items)).toEqual(['base 0-600', 'dishwasher 600-1200', 'sink 1200-1800', 'washer 1800-2400', 'upper 0-600', 'upper 600-1050', 'upper 1050-1650'])
  })
  it('нов горен отива над долния без шкаф', () => {
    expect(place(kitchen, 'upper', 'n')).toMatchObject({ x: 1650, w: 600, y: 1450 })
    expect(place(kitchen, 'base', 'n')).toMatchObject({ x: 2250, w: 600 })
  })
  it('горните се подравняват с долните', () => {
    const items = alignUpper({ ...kitchen, items: resize(kitchen, kitchen.items[1].id, { w: 600 }) })
    expect(xs(items).slice(4)).toEqual(['upper 0-600', 'upper 600-1200', 'upper 1200-1800'])
    expect(check({ ...kitchen, items }).overlaps).toEqual([])
  })
  it('плотът е общ за съседните', () => {
    expect(countertops(kitchen.items).map((t) => [t.x, t.w, t.y])).toEqual([[0, 2250, 860]])
    expect(countertops(resize(kitchen, kitchen.items[3].id, { x: 1700 })).length).toBe(2)
  })
})
