import { blind, check, cm, countertops, doorGrid, neighbours, onFloor, onWall, roomDepth, SIDES, sideOf, span, topOf, usedSides, wallLength,
  type Drawing, type Module, type ModuleKind, type Side, } from './drawing'

/** Фигурите на чертежа са данни, за да са едни и същи на екрана и в PDF. Координатите са в милиметри, y сочи надолу. */
type P = [number, number]
export type Shape =
  | { p: P[]; open?: boolean; fill?: string; stroke?: string; w?: number; dash?: string }
  | { t: string; x: number; y: number; s: number; fill?: string; bold?: boolean; turn?: boolean }
export interface Picture { box: [number, number, number, number]; back: Shape[]; items: { id: string; shapes: Shape[] }[]; front: Shape[] }

const INK = '#2c3e50'
const LINE = '#5b6b7a'
const FRONT = '#f6f1e7'
const STEEL = '#dfe4e8'
const DARK = '#39434d'
const WOOD = '#c39a6b'
const BAD = '#b3261e'
const WHITE = '#ffffff'
const GLASS = '#a9cfe655'
const CLOTH = '#8fa6bd'
const APPLIANCES: ModuleKind[] = ['washer', 'fridge', 'oven', 'dishwasher', 'hood']
/** Нямат корпус; отпред се вижда само нарисуваното. */
const OPEN: ModuleKind[] = ['bed', 'desk', 'toilet', 'bidet', 'bathtub', 'shower', 'mirror', 'radiator', 'window', 'door']
const BOWL = 400
const TANK = 180
const mattress = (m: Module) => Math.min(500, m.h * 0.5)

const rect = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const ring = (x: number, y: number, r: number): P[] =>
  Array.from({ length: 28 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 14), y + r * Math.sin((i * Math.PI) / 14)])

/** Лицето на елемента: x от лявата му страна, y от долния му край нагоре. */
function face(m: Module, hidden: [number, number] = [0, 0]): { p: P[]; open?: boolean; fill?: string; thick?: boolean }[] {
  const { w, h, kind } = m
  const plinth = onFloor(m) && !['washer', 'fridge', 'shelves', 'other', 'nightstand'].includes(kind) && !OPEN.includes(kind) ? 100 : 0
  const g = 12
  const doors = (from: number, to: number, handleTop: boolean) => {
    // Ъгловият шкаф има врати само на свободната част.
    const [x0, x1] = kind === 'corner' ? [hidden[0], w - hidden[1]] : [0, w]
    const { columns, rows } = doorGrid(m, x1 - x0, to - from)
    const [dw, dh] = [(x1 - x0) / columns, (to - from) / rows]
    return Array.from({ length: columns * rows }, (_, i) => {
      const [x, y] = [x0 + (i % columns) * dw, from + Math.floor(i / columns) * dh]
      const panel = { p: rect(x + g, y + g, dw - 2 * g, dh - 2 * g), fill: FRONT }
      if (m.doors === 'horizontal') {
        const [middle, half, hy] = [x + dw / 2, Math.min(110, dw / 4), handleTop ? y + dh - 50 : y + 50]
        return [panel, { p: [[middle - half, hy], [middle + half, hy]] as P[], open: true, thick: true }]
      }
      const hx = columns > 1 && i % 2 ? x + 60 : x + dw - 60
      const hy = handleTop ? to - 60 : from + 60
      return [panel, { p: [[hx, hy], [hx, handleTop ? hy - 130 : hy + 130]] as P[], open: true, thick: true }]
    }).flat()
  }
  const bar = (y: number) => ({ p: [[w / 2 - Math.min(110, w / 4), y], [w / 2 + Math.min(110, w / 4), y]] as P[], open: true, thick: true })
  const base = plinth ? [{ p: rect(0, 0, w, plinth), fill: '#cfc8bb' }] : []
  switch (kind) {
    case 'bed': return [{ p: rect(0, 0, w, h), fill: WOOD }, { p: rect(0, 60, w, mattress(m) - 60), fill: CLOTH }, { p: rect(0, 0, w, 100), fill: WOOD }]
    case 'nightstand': return [0, 1].flatMap((i) => [{ p: rect(g, (i * h) / 2 + g, w - 2 * g, h / 2 - 2 * g), fill: FRONT }, bar(((i + 1) * h) / 2 - 60)])
    case 'desk': return [{ p: rect(0, h - 40, w, 40), fill: WOOD }, { p: rect(0, 0, 40, h - 40), fill: WOOD }, { p: rect(w - 40, 0, 40, h - 40), fill: WOOD }]
    case 'toilet': return [{ p: rect(0, BOWL, w, h - BOWL), fill: WHITE }, { p: [[w * 0.2, 0], [w * 0.8, 0], [w * 0.92, BOWL], [w * 0.08, BOWL]], fill: WHITE }, bar(h - 40)]
    case 'bidet': return [{ p: [[w * 0.2, 0], [w * 0.8, 0], [w, h], [0, h]], fill: WHITE }, { p: [[w / 2, h], [w / 2, h + 90]], open: true, thick: true }]
    case 'bathtub': return [{ p: rect(0, 0, w, h), fill: WHITE }, { p: [[0, h - 50], [w, h - 50]], open: true }, { p: [[w * 0.12, h], [w * 0.12, h + 130], [w * 0.12 + 90, h + 130]], open: true, thick: true }]
    case 'shower': return [{ p: rect(0, 0, w, h), fill: GLASS }, { p: rect(0, 0, w, 60), fill: WHITE }, { p: [[w / 2, h - 700], [w / 2, h - 60], [w / 2 + 130, h - 60]], open: true, thick: true }]
    case 'mirror': return [{ p: rect(0, 0, w, h), fill: '#cfe0ea' }, { p: [[w * 0.2, h * 0.55], [w * 0.5, h * 0.85]], open: true }, { p: [[w * 0.3, h * 0.45], [w * 0.7, h * 0.85]], open: true }]
    case 'radiator': {
      const k = Math.max(2, Math.round(h / 90))
      return Array.from({ length: k }, (_, i) => ({ p: rect(0, (i * h) / k + 8, w, h / k - 16), fill: WHITE }))
    }
    case 'window': return [{ p: rect(0, 0, w, h), fill: WHITE }, ...[0, 1].map((i) => ({ p: rect((i * w) / 2 + 45, 45, w / 2 - 90, h - 90), fill: '#cfe6f5' }))]
    case 'door': return [{ p: rect(0, 0, w, h), fill: '#e8dcc8' }, { p: rect(70, 70, w - 140, h - 140), fill: '#efe6d6' }, { p: [[w - 50, h / 2], [w - 160, h / 2]], open: true, thick: true }]
    case 'drawers': {
      const n = m.leaves ?? 3
      const step = (h - plinth) / n
      return [...base, ...Array.from({ length: n }, (_, i) => i).flatMap((i) => [{ p: rect(g, plinth + i * step + g, w - 2 * g, step - 2 * g), fill: FRONT }, bar(plinth + (i + 1) * step - 60)])]
    }
    case 'oven': return [...base, { p: rect(g, plinth + g, w - 2 * g, h - plinth - 2 * g), fill: STEEL }, { p: rect(w * 0.12, plinth + 110, w * 0.76, (h - plinth) * 0.5), fill: DARK }, bar(h - 190), { p: ring(w * 0.3, h - 80, 24), fill: DARK }, { p: ring(w * 0.7, h - 80, 24), fill: DARK }]
    case 'dishwasher': return [...base, { p: rect(g, plinth + g, w - 2 * g, h - plinth - 2 * g), fill: STEEL }, { p: [[g, h - 130], [w - g, h - 130]], open: true }, bar(h - 180), { p: ring(w - 80, h - 70, 16), fill: DARK }]
    case 'washer': return [{ p: rect(g, g, w - 2 * g, h - 2 * g), fill: '#fff' }, { p: [[g, h - 130], [w - g, h - 130]], open: true }, { p: ring(w / 2, h * 0.43, Math.min(w, h) * 0.32), fill: STEEL }, { p: ring(w / 2, h * 0.43, Math.min(w, h) * 0.23), fill: '#9db4c6' }, { p: ring(w - 90, h - 70, 24), fill: DARK }]
    case 'fridge': return [{ p: rect(g, g, w - 2 * g, h * 0.36 - g), fill: STEEL }, { p: rect(g, h * 0.36 + g, w - 2 * g, h * 0.64 - 2 * g), fill: STEEL }, { p: [[60, h * 0.36 - 60], [60, h * 0.36 - 300]], open: true, thick: true }, { p: [[60, h * 0.36 + 60], [60, h * 0.36 + 420]], open: true, thick: true }]
    case 'hood': return [{ p: [[0, 0], [w, 0], [w, h * 0.18], [w * 0.68, h * 0.45], [w * 0.68, h], [w * 0.32, h], [w * 0.32, h * 0.45], [0, h * 0.18]], fill: STEEL }]
    case 'shelves': {
      const n = Math.max(1, Math.round(h / 380))
      return [{ p: rect(25, 25, w - 50, h - 50), fill: '#efe6d8' }, ...Array.from({ length: n - 1 }, (_, i) => ({ p: rect(25, ((i + 1) * h) / n - 11, w - 50, 22), fill: WOOD }))]
    }
    case 'other': return [{ p: rect(g, g, w - 2 * g, h - 2 * g), fill: FRONT }, { p: [[g, g], [w - g, h - g]], open: true }, { p: [[w - g, g], [g, h - g]], open: true }]
    case 'tall': return m.doors || m.leaves ? [...base, ...doors(plinth, h, true)] : [...base, ...doors(plinth, h * 0.42, true), ...doors(h * 0.42, h, false)]
    case 'wardrobe': return [...base, ...doors(plinth, h, true).map((s) => ('thick' in s && s.thick && !m.doors ? { ...s, p: s.p.map(([x], i) => [x, h * 0.45 + i * 260] as P) } : s))]
    case 'upper': return doors(0, h, false)
    default: return [...base, ...doors(plinth, h, true)]
  }
}

/** Какво се вижда отгоре: u по стената, z навън от нея. */
function marks(m: Module): { p: P[]; fill?: string; stroke?: string; y: number }[] {
  const { w, d, h } = m
  const oval = (cz: number, rx: number, rz: number): P[] => ring(0, 0, 1).map(([a, b]) => [w / 2 + a * rx, cz + b * rz])
  const top = topOf(m)
  if (top === 'sink') return [{ p: rect(w * 0.15, d * 0.3, w * 0.7, d * 0.45), fill: '#aeb8c0', y: h }]
  if (top === 'hob') return [{ p: rect(w * 0.05, d * 0.15, w * 0.9, d * 0.7), fill: '#111111', y: h },
    ...[[0.3, 0.34], [0.7, 0.34], [0.3, 0.66], [0.7, 0.66]].map(([a, b]) => ({ p: ring(w * a, d * b, Math.min(w, d) * 0.11), stroke: '#8b949c', y: h }))]
  switch (m.kind) {
    case 'bed': {
      const n = w > 1200 ? 2 : 1
      return [{ p: rect(0, d * 0.35, w, d * 0.65), fill: CLOTH, y: mattress(m) },
        ...Array.from({ length: n }, (_, i) => ({ p: rect((i * w) / n + 80, 150, w / n - 160, 380), fill: WHITE, y: mattress(m) }))]
    }
    case 'toilet': return [{ p: oval((TANK + d) / 2, w * 0.36, (d - TANK) * 0.4), fill: '#dbe7ee', y: BOWL }]
    case 'bidet': return [{ p: oval(d * 0.55, w * 0.34, d * 0.32), fill: '#dbe7ee', y: h }]
    case 'bathtub': return [{ p: rect(90, 80, w - 180, d - 160), fill: '#d3e8f2', y: h }]
    case 'shower': return [{ p: ring(w / 2, d / 2, 60), fill: '#9aa5ae', y: 60 }]
    default: return []
  }
}

/** Номерата вървят отляво надясно: първо главната стена по пода, после горните, след нея страничните от ъгъла навън. */
export const numbered = (items: Module[]) =>
  [...items].sort((a, b) => SIDES.indexOf(sideOf(a)) - SIDES.indexOf(sideOf(b)) || Number(!onFloor(a)) - Number(!onFloor(b)) || a.x - b.x || a.y - b.y)

const line = (p: P[], stroke = LINE, w = 6): Shape => ({ p, open: true, stroke, w })
/** Размерна линия с числа; интервалите без елемент са в сиво. */
function chain(stops: { from: number; to: number; gap?: boolean }[], at: number, s: number, up = false): Shape[] {
  return stops.filter((q) => q.to - q.from > 5).flatMap((q) => {
    const k = s * 0.28
    const color = q.gap ? '#8a949d' : INK
    const text = { t: cm(q.to - q.from), s, bold: !q.gap, fill: color }
    const tick = (v: number): Shape => line(up ? [[at - k, v + k], [at + k, v - k]] : [[v - k, at + k], [v + k, at - k]], color, 8)
    return up
      ? [line([[at, q.from], [at, q.to]], color), tick(q.from), tick(q.to), { ...text, x: at - s * 0.45, y: (q.from + q.to) / 2, turn: true }]
      : [line([[q.from, at], [q.to, at]], color), tick(q.from), tick(q.to), { ...text, x: (q.from + q.to) / 2, y: at - s * 0.4 }]
  })
}
function widths(items: Module[], end: number) {
  const stops: { from: number; to: number; gap?: boolean }[] = []
  let x = 0
  for (const m of [...items].sort((a, b) => a.x - b.x || b.w - a.w)) {
    // Елемент над друг със същата ширина не се мери втори път.
    if (m.x + m.w <= x) continue
    if (m.x > x) stops.push({ from: x, to: m.x, gap: true })
    stops.push({ from: m.x, to: m.x + m.w })
    x = Math.max(x, m.x + m.w)
  }
  if (items.length && end > x) stops.push({ from: x, to: end, gap: true })
  return stops
}
const unitOf = (length: number) => Math.max(80, Math.min(150, length / 26))

/** Стената, гледана отпред. Лявата е огледална: ъгълът ѝ с главната е отдясно. */
export function frontView(d: Drawing, selected = '', side: Side = 'back'): Picture {
  const own = onWall(d.items, side)
  const wall = wallLength(d, side)
  const [W, H] = [span(d, side), Math.max(d.ceiling, ...d.items.map((m) => m.y + m.h))]
  const s = unitOf(W)
  const Y = (y: number) => H - y
  const flip = (shapes: Shape[]): Shape[] => side !== 'left' ? shapes
    : shapes.map((q) => ('p' in q ? { ...q, p: q.p.map(([x, y]): P => [W - x, y]) } : { ...q, x: W - q.x }))
  const { overlaps, tooDeep } = check(d)
  const bad = new Set([...overlaps.flat(), ...tooDeep].map((m) => m.id))
  const floor = own.filter(onFloor)
  const high = own.filter((m) => !onFloor(m))
  const tops = countertops(own)
  const numbers = numbered(d.items)
  const levels = [...new Set([0, ...tops.map((t) => t.y + t.h).slice(0, 1), ...(tops.length ? [] : floor.map((m) => m.h).slice(0, 1)),
    ...(high.length ? [Math.min(...high.map((m) => m.y)), Math.max(...high.map((m) => m.y + m.h))] : []), H])].sort((a, b) => a - b)
  // Страните на мебелите от съседните стени, които опират в тази.
  const beside = neighbours(d, side).filter((n) => n.far <= 650)
    .map((n): Shape => ({ p: rect(n.end === 'start' ? 0 : W - n.m.d, Y(n.m.y + n.m.h), n.m.d, n.m.h), fill: '#8a97a366', stroke: LINE, w: 5, dash: '40 25' }))
  return {
    box: [-s * 3, -s * (high.length ? 2.2 : 0.6), W + s * 4, H + s * (high.length ? 6.4 : 4.8)],
    back: flip([
      { p: rect(0, 0, W, H), fill: '#fbfcfd', stroke: LINE, w: 8 },
      ...(wall !== null && W > wall ? [{ p: rect(wall, 0, W - wall, H), fill: '#fdecea' }, line([[wall, 0], [wall, H]], BAD, 14)] : []),
      ...tops.flatMap((t) => t.items.filter((m) => topOf(m) === 'sink').map((m) => line([[m.x + m.w / 2, Y(t.y + t.h)], [m.x + m.w / 2, Y(t.y + t.h + 260)], [m.x + m.w / 2 + 110, Y(t.y + t.h + 260)], [m.x + m.w / 2 + 110, Y(t.y + t.h + 200)]], DARK, 18))),
    ]),
    items: numbers.flatMap((m, i) => sideOf(m) !== side ? [] : [{
      id: m.id,
      shapes: flip([
        { p: rect(m.x, Y(m.y + m.h), m.w, m.h), fill: OPEN.includes(m.kind) ? '#ffffff22' : '#e9e2d4', stroke: bad.has(m.id) ? BAD : m.id === selected ? '#e67e22' : OPEN.includes(m.kind) ? '#a9b3bc' : INK, w: m.id === selected || bad.has(m.id) ? 26 : 8 },
        ...face(m, blind(d, m)).map((f): Shape => ({ p: f.p.map(([x, y]): P => [m.x + x, Y(m.y + y)]), open: f.open, fill: f.fill, stroke: f.thick ? DARK : LINE, w: f.thick ? 16 : 5 })),
        { p: ring(m.x + m.w / 2, Y(m.y + m.h / 2), s * 0.62), fill: m.id === selected ? '#e67e22' : INK },
        { t: String(i + 1), x: m.x + m.w / 2, y: Y(m.y + m.h / 2) + s * 0.3, s: s * 0.85, bold: true, fill: '#fff' },
      ]),
    }]),
    front: [
      ...flip([
        ...tops.map((t): Shape => ({ p: rect(t.x, Y(t.y + t.h), t.w, t.h), fill: DARK })),
        ...tops.flatMap((t) => t.items.filter((m) => topOf(m) === 'hob').map((m): Shape => ({ p: rect(m.x + m.w * 0.05, Y(t.y + t.h + 14), m.w * 0.9, 14), fill: '#000' }))),
        ...beside,
        ...chain(widths(floor, W), H + s * 1.9, s),
        ...chain([{ from: 0, to: W }], H + s * 3.7, s),
        ...chain(widths(high, W), -s * 0.8, s),
      ]),
      ...chain(levels.slice(1).map((v, i) => ({ from: Y(v), to: Y(levels[i]) })), -s * 0.9, s, true),
    ],
  }
}

/** Отгоре: главната стена е горе, страничните са отляво и отдясно. */
export function topView(d: Drawing, selected = ''): Picture {
  const sides = usedSides(d)
  const room = sides.length > 1 || !!d.sideWall
  const W = span(d)
  const D = room ? Math.max(roomDepth(d), 300) : Math.max(300, ...d.items.map((m) => m.d))
  const s = unitOf(Math.max(W, room ? D : 0))
  const depths = room ? [] : [...new Set(d.items.map((m) => m.d))].sort((a, b) => a - b)
  const at = (m: Module) => ([u, z]: P): P => (m.side === 'left' ? [z, m.x + u] : m.side === 'right' ? [W - z, m.x + u] : [m.x + u, z])
  const has = (side: Side) => sides.includes(side)
  const floorOf = (side: Side) => onWall(d.items, side).filter(onFloor)
  return {
    box: room ? [-s * 5, -s * 3.2, W + s * 10, D + s * 6] : [-s * (1.4 + depths.length * 1.6), -s * 1.4, W + s * (2.4 + depths.length * 1.6), D + s * 5.6],
    back: [
      ...(room ? [{ p: rect(0, 0, W, D), fill: '#fbfcfd', stroke: '#c9d0d6', w: 8, dash: '60 40' }] : []),
      { p: rect(-100, -100, W + 200, 100), fill: '#c9d0d6', stroke: LINE, w: 6 },
      ...(has('left') ? [{ p: rect(-100, 0, 100, D), fill: '#c9d0d6', stroke: LINE, w: 6 }] : []),
      ...(has('right') ? [{ p: rect(W, 0, 100, D), fill: '#c9d0d6', stroke: LINE, w: 6 }] : []),
    ],
    items: numbered(d.items).map((m, i) => {
      const flat = ['window', 'door', 'mirror', 'radiator'].includes(m.kind)
      const [x, y] = at(m)([m.w / 2, flat ? s * 0.6 : onFloor(m) ? Math.max(m.d - s * 0.5, m.d / 2) : s * 0.65])
      return {
        id: m.id,
        shapes: [
          { p: rect(0, 0, m.w, m.d).map(at(m)), fill: onFloor(m) ? '#efe8da' : '#e67e2222', stroke: m.id === selected ? '#e67e22' : INK, w: m.id === selected ? 22 : 8, dash: onFloor(m) ? undefined : '50 30' },
          ...marks(m).map((k): Shape => ({ p: k.p.map(at(m)), fill: k.fill, stroke: k.stroke ?? LINE, w: 6 })),
          { p: ring(x, y, s * 0.55), fill: onFloor(m) ? INK : '#8a5a1f' },
          { t: String(i + 1), x, y: y + s * 0.28, s: s * 0.75, bold: true, fill: '#fff' },
        ],
      }
    }),
    front: room ? [
      ...chain(widths(floorOf('back'), W), -s * 1.4, s),
      ...chain([{ from: 0, to: W }], D + s * 1.9, s),
      ...(has('left') ? chain(widths(floorOf('left'), D), -s * 1.6, s, true) : []),
      ...(has('right') ? chain(widths(floorOf('right'), D), W + s * 2.6, s, true) : []),
      ...chain([{ from: 0, to: D }], -s * 3.4, s, true),
    ] : [
      ...chain(widths(floorOf('back'), W), D + s * 2.2, s),
      ...chain([{ from: 0, to: W }], D + s * 3.9, s),
      ...depths.flatMap((v, i) => chain([{ from: 0, to: v }], -s * (0.9 + i * 1.6), s, true)),
    ],
  }
}

const shade = (hex: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`

/** Началният ъгъл, при който се виждат лицата на всички стени, които могат. */
export const startAngle = (d: Drawing): [number, number] => {
  // При две странични стени в лице е тази с повече мебели; прозорец и врата не се броят.
  const size = (side: Side) => onWall(d.items, side).reduce((sum, m) => sum + m.w * m.h * m.d, 0)
  const [left, right] = [size('left'), size('right')]
  return left && right ? [left >= right ? -0.4 : 0.4, 0.75] : left ? [-0.6, 0.5] : right ? [0.6, 0.5] : [-0.5, 0.35]
}

/** Част от елемент по местните му оси: x по стената, y нагоре, z навън. */
interface Part { x: number; y: number; z: number; w: number; h: number; d: number; color: string; glass?: boolean; front?: boolean }
function parts(m: Module): Part[] {
  const { w, h, d } = m
  const all = (color: string): Part[] => [{ x: 0, y: 0, z: 0, w, h, d, color, front: true }]
  switch (m.kind) {
    case 'bed': return [{ x: 0, y: 0, z: 0, w, h, d: 60, color: WOOD }, { x: 0, y: 0, z: 60, w, h: 200, d: d - 60, color: WOOD }, { x: 0, y: 200, z: 60, w, h: Math.max(50, mattress(m) - 200), d: d - 60, color: '#f3f5f7' }]
    case 'desk': return [{ x: 0, y: 0, z: 0, w: 40, h: h - 40, d, color: WOOD }, { x: w - 40, y: 0, z: 0, w: 40, h: h - 40, d, color: WOOD }, { x: 0, y: h - 40, z: 0, w, h: 40, d, color: WOOD }]
    case 'toilet': return [{ x: 0, y: 0, z: 0, w, h, d: TANK, color: '#fafafa' }, { x: w * 0.08, y: 0, z: TANK, w: w * 0.84, h: Math.min(BOWL, h), d: Math.max(50, d - TANK), color: '#fafafa' }]
    case 'shower': return [{ x: 0, y: 0, z: 0, w, h: 60, d, color: '#fafafa' }, { x: 0, y: 60, z: 0, w, h: Math.max(50, h - 60), d, color: '#a9cfe6', glass: true }]
    case 'bidet': case 'bathtub': return all('#fafafa')
    default: return all(APPLIANCES.includes(m.kind) ? '#d5dadf' : ['window', 'radiator', 'mirror'].includes(m.kind) ? '#f4f6f8' : '#eee5d3')
  }
}

/** Точен модел в аксонометрия: turn завърта наляво и надясно, tilt е погледът отгоре, в радиани. */
export function solidView(d: Drawing, turn: number, tilt: number): Picture {
  const [W, H] = [span(d), Math.max(d.ceiling, ...d.items.map((m) => m.y + m.h))]
  const sides = usedSides(d)
  const D = Math.max(1000, sides.length > 1 || d.sideWall ? roomDepth(d) : 0, ...onWall(d.items, 'back').map((m) => m.d + 400))
  const [sa, ca, sb, cb] = [Math.sin(turn), Math.cos(turn), Math.sin(tilt), Math.cos(tilt)]
  const at = (x: number, y: number, z: number): P => {
    const [cx, cz] = [x - W / 2, z - D / 2]
    return [cx * ca + cz * sa, -(y * cb) + (cz * ca - cx * sa) * sb]
  }
  /** Накъде е окото: елементът от тази страна закрива другия. */
  const eye = { x: -sa * cb, y: sb, z: ca * cb }
  const facing = (side: Side) => side === 'back' || (side === 'left' ? eye.x > 0.01 : eye.x < -0.01)
  /** От осите на стената към помещението. */
  const world = (side: Side, u: number, y: number, z: number): [number, number, number] =>
    side === 'left' ? [z, y, u] : side === 'right' ? [W - z, y, u] : [u, y, z]
  type Box = { id: string; side: Side; a: [number, number, number]; b: [number, number, number]; color: string; glass?: boolean; extra: Shape[] }
  const box = (id: string, side: Side, x: number, y: number, z: number, p: Omit<Part, 'x' | 'y' | 'z' | 'front'>, extra: Shape[]): Box => {
    const [p0, p1] = [world(side, x, y, z), world(side, x + p.w, y + p.h, z + p.d)]
    return { id, side, color: p.color, glass: p.glass, extra, a: [Math.min(p0[0], p1[0]), p0[1], Math.min(p0[2], p1[2])], b: [Math.max(p0[0], p1[0]), p1[1], Math.max(p0[2], p1[2])] }
  }
  const boxes: Box[] = [
    // Прозорец, врата и огледало на стената откъм окото се виждат в гръб и само пречат.
    ...d.items.filter((m) => facing(sideOf(m)) || !['window', 'door', 'mirror', 'radiator'].includes(m.kind)).flatMap((m) => {
      const side = sideOf(m)
      const flat = topOf(m) ? [] : marks(m)
      return parts(m).map((q) => {
        const top = q.y + q.h
        const extra: Shape[] = [
          // Лявата стена се гледа огледално, затова лицето ѝ тръгва от далечния край.
          ...(q.front && facing(side) && !['bidet', 'bathtub'].includes(m.kind) ? face(m, side === 'left' ? blind(d, m).toReversed() as [number, number] : blind(d, m)).map((f): Shape => ({
            p: f.p.map(([u, v]) => at(...world(side, side === 'left' ? m.x + m.w - u : m.x + u, m.y + v, m.d))),
            open: f.open, fill: f.fill, stroke: f.thick ? DARK : '#8b857a', w: f.thick ? 16 : 5,
          })) : []),
          ...(eye.y > 0 ? flat.filter((k) => Math.abs(k.y - top) < 1 && !q.glass).map((k): Shape => ({ p: k.p.map(([u, z]) => at(...world(side, m.x + u, m.y + k.y, z))), fill: k.fill, stroke: k.stroke ?? LINE, w: 5 })) : []),
        ]
        return box(m.id, side, m.x + q.x, m.y + q.y, q.z, q, extra)
      })
    }),
    ...countertops(d.items).map((t, i) => box(`top${i}`, t.side, t.x, t.y, 0, { w: t.w, h: t.h, d: t.d, color: '#4a545e' }, t.items.flatMap((m): Shape[] => {
      const up = (u: number, y: number, z: number) => at(...world(t.side, m.x + u, t.y + t.h + y, z))
      return [
        ...(eye.y > 0 && topOf(m) ? marks(m).map((k): Shape => ({ p: k.p.map(([u, z]) => up(u, 0, z)), fill: k.fill, stroke: k.stroke ?? DARK, w: 6 })) : []),
        ...(topOf(m) === 'sink' ? [{ p: [up(m.w / 2, 0, t.d * 0.16), up(m.w / 2, 270, t.d * 0.16), up(m.w / 2, 270, t.d * 0.42), up(m.w / 2, 215, t.d * 0.42)], open: true, stroke: '#1f272e', w: 22 }] : []),
      ]
    }))),
  ]
  const look = [eye.x, eye.y, eye.z]
  const covers = (a: Box, b: Box) => [0, 1, 2].every((i) => !(a.b[i] <= b.a[i] + 0.5 && look[i] >= 0) && !(b.b[i] <= a.a[i] + 0.5 && look[i] <= 0))
  const order: Box[] = []
  while (boxes.length) {
    const i = boxes.findIndex((a) => boxes.every((b) => a === b || !covers(a, b)))
    order.push(...boxes.splice(Math.max(0, i), 1))
  }
  const quad = (pts: [number, number, number][], fill: string, stroke = '#7a746a'): Shape => ({ p: pts.map((q) => at(...q)), fill, stroke, w: 5 })
  const draw = ({ a: [x, y, z], b: [X, Y, Z], color, glass, extra, side }: Box): Shape[] => {
    const tone = (k: number) => (glass ? `${color}55` : shade(color, k))
    const flank = eye.x > 0 ? X : x
    return [
      ...(Math.abs(eye.x) > 0.01 ? [quad([[flank, y, z], [flank, y, Z], [flank, Y, Z], [flank, Y, z]], tone(side === 'back' ? 0.8 : 0.97))] : []),
      ...(eye.y > 0 && !glass ? [quad([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], tone(color === '#4a545e' ? 1.35 : 0.95))] : []),
      quad([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], tone(side === 'back' ? 1 : 0.8)),
      ...extra,
    ]
  }
  const back = [
    quad([[0, 0, 0], [W, 0, 0], [W, 0, D], [0, 0, D]], '#d9cdb9', '#b9ad98'),
    quad([[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0]], '#eef2f5', '#b8c2ca'),
    ...(['left', 'right'] as const).filter((side) => sides.includes(side) && facing(side)).map((side) =>
      quad([world(side, 0, 0, 0), world(side, D, 0, 0), world(side, D, H, 0), world(side, 0, H, 0)], '#e4eaef', '#b8c2ca')),
  ]
  // Рамката е за всяко завъртане, за да не подскача моделът.
  const R = Math.hypot(W, D) / 2
  return {
    box: [-R - 40, -H * cb - R * sb - 40, 2 * R + 80, H * cb + 2 * R * sb + 80], back,
    items: order.map((b) => ({ id: b.id, shapes: draw(b) })), front: [],
  }
}

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)
const n = (v: number) => Math.round(v * 10) / 10
/** За PDF. */
export function svgText({ box, back, items, front }: Picture): string {
  const one = (q: Shape) => 'p' in q
    ? `<path d="M${q.p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${q.open ? '' : 'Z'}" fill="${q.open ? 'none' : q.fill?.slice(0, 7) ?? 'none'}"${(q.fill?.length ?? 0) > 7 ? ` fill-opacity="${n(parseInt(q.fill!.slice(7), 16) / 25.5) / 10}"` : ''} stroke="${q.stroke ?? 'none'}" stroke-width="${q.w ?? 0}"${q.dash ? ` stroke-dasharray="${q.dash}"` : ''}/>`
    : `<text x="${n(q.x)}" y="${n(q.y)}" font-size="${n(q.s)}" font-family="Roboto" text-anchor="middle" fill="${q.fill ?? INK}"${q.bold ? ' font-weight="bold"' : ''}${q.turn ? ` transform="rotate(-90 ${n(q.x)} ${n(q.y)})"` : ''}>${esc(q.t)}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}">${[...back, ...items.flatMap((i) => i.shapes), ...front].map(one).join('')}</svg>`
}
