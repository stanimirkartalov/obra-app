import { describe, expect, it } from 'vitest'
import { makeCorner, alignUpper, applyDictation, check, blind, countertops, doorGrid, stuckInCorner, toWall, moduleName, move, place, resize, step, type DictatedModule, type Drawing } from './drawing'

let n = 0
const newId = () => `m${n++}`
const empty: Drawing = { id: 'd', siteId: 's', createdAt: '', name: '', wall: null, ceiling: 2500, items: [] }
const say = (kind: DictatedModule['kind'], width: number | null, o: Partial<DictatedModule> = {}): DictatedModule =>
  ({ n: null, kind, width, height: null, depth: null, bottom: null, gap: null, above: null, top: null, doors: null, leaves: null, side: null, ...o })
const xs = (items: Drawing['items']) => items.map((m) => `${m.kind} ${m.x}-${m.x + m.w}`)

// „Долни 60, 45 за съдомиялна, 60 с мивка и 60 за пералня, горните да съответстват.“
const kitchen = applyDictation(empty, { wall: 300, ceiling: null, items: [
  say('base', 60), say('dishwasher', 45), say('sink', 60), say('washer', 60),
  say('upper', null, { above: 0 }), say('upper', null, { above: 1 }), say('upper', null, { above: 2 }),
] }, newId)

describe('чертеж', () => {
  it('подрежда казаното и горните стоят над долните', () => {
    expect(xs(kitchen.items)).toEqual(['base 0-600', 'dishwasher 600-1050', 'sink 1050-1650', 'washer 1650-2250', 'upper 0-600', 'upper 600-1050', 'upper 1050-1650'])
    expect(check(kitchen)).toEqual({ walls: [{ side: 'back', used: 2250, left: 750 }], overlaps: [], tooTall: [], tooDeep: [] })
    expect(kitchen.items.some((m) => m.guess)).toBe(false)
  })
  it('казва с колко не се побира', () => expect(check({ ...kitchen, wall: 2000 }).walls[0].left).toBe(-250))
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

  // Г-образна: ъглов 100, 60 и 60 на главната стена; 60 с мивка и 45 на лявата, с горни.
  const corner = applyDictation(empty, { wall: 300, sideWall: 240, ceiling: null, items: [
    say('corner', 100), say('base', 60), say('drawers', 60, { top: 'hob' }),
    say('base', 60, { side: 'left', top: 'sink' }), say('dishwasher', 45, { side: 'left' }),
    say('upper', null, { above: 0 }), say('upper', null, { above: 3 }),
  ] }, newId)
  it('ъглова кухня: лявата стена започва след дълбочината на главната', () => {
    expect(corner.items.map((m) => [m.kind, m.side, m.x])).toEqual([
      ['corner', undefined, 0], ['base', undefined, 1000], ['drawers', undefined, 1600], ['upper', undefined, 0],
      ['sink', 'left', 600], ['dishwasher', 'left', 1200], ['upper', 'left', 600]])
    expect(check(corner)).toMatchObject({ overlaps: [], walls: [{ side: 'back', used: 2200, left: 800 }, { side: 'left', used: 1650, left: 750 }] })
    expect(blind(corner, corner.items[0])).toEqual([600, 0])
    expect(stuckInCorner(corner)).toEqual([])
    expect(stuckInCorner({ ...corner, items: resize(corner, corner.items[0].id, { w: 600 }) }).length).toBe(1)
    const small = applyDictation(empty, { wall: 300, ceiling: null, items: [say('base', 60), say('base', 60), say('upper', null, { above: 1 })] }, newId)
    expect(makeCorner(small, small.items[0].id).map((m) => [m.kind, m.x])).toEqual([['corner', 0], ['base', 1000], ['upper', 1000]])
    expect(countertops(corner.items).map((t) => [t.side, t.x, t.w])).toEqual([['back', 0, 2200], ['left', 600, 1050]])
  })
  it('ъглова кухня: местенето не влиза в ъгъла и не пипа другата стена', () => {
    for (const m of corner.items) for (let x = -300; x < 3500; x += 70) {
      const items = move(corner, m.id, x)
      expect(check({ ...corner, items }).overlaps).toEqual([])
      expect(items.filter((i) => i.side !== m.side)).toEqual(corner.items.filter((i) => i.side !== m.side))
    }
  })
  it('дясна стена: ъгълът е в края на главната', () => {
    const d = applyDictation(empty, { wall: 220, ceiling: null, items: [say('base', 120), say('corner', 100), say('washer', 60, { side: 'right' })] }, newId)
    expect(d.items[2].x).toBe(600)
    expect(blind(d, d.items[1])).toEqual([0, 600])
    expect(check(d).overlaps).toEqual([])
    const wide = { ...d, wall: 4000 }
    expect(move(wide, d.items[2].id, 0)[2].x).toBe(0)
    expect(check({ ...wide, items: toWall(wide, d.items[2].id, 'left') }).overlaps).toEqual([])
  })
  it('поправка пази стените', () => {
    const again = applyDictation(corner, { wall: null, ceiling: null, items: corner.items.map((m, n) => say(m.kind, null, { n })) }, newId)
    expect(again.items.map((m) => [m.id, m.side, m.x, m.w])).toEqual(corner.items.map((m) => [m.id, m.side, m.x, m.w]))
    expect(again.sideWall).toBe(2400)
  })
  it('спалня: леглото е по средата, гардеробът не застъпва', () => {
    const d = applyDictation(empty, { wall: 360, sideWall: 300, ceiling: null, items: [
      say('nightstand', null), say('bed', 160), say('nightstand', null), say('wardrobe', 200, { side: 'right' }), say('window', 120, { side: 'left' })] }, newId)
    expect(xs(d.items).slice(0, 3)).toEqual(['nightstand 550-1000', 'bed 1000-2600', 'nightstand 2600-3050'])
    expect(check(d).overlaps.length).toBe(0)
    expect(check({ ...d, sideWall: 1900 }).tooDeep.map((m) => m.kind)).toEqual(['bed'])
  })
})
