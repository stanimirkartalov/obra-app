import { check, cm, countertops, doorGrid, onFloor, span, topOf, type Drawing, type Module, type Top } from './drawing'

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

const rect = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const ring = (x: number, y: number, r: number): P[] =>
  Array.from({ length: 28 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 14), y + r * Math.sin((i * Math.PI) / 14)])

/** Лицето на елемента: x от лявата му страна, y от долния му край нагоре. */
function face(m: Module): { p: P[]; open?: boolean; fill?: string; thick?: boolean }[] {
  const { w, h, kind } = m
  const plinth = onFloor(m) && !['washer', 'fridge', 'shelves', 'other'].includes(kind) ? 100 : 0
  const g = 12
  const doors = (from: number, to: number, handleTop: boolean) => {
    const { columns, rows } = doorGrid(m, w, to - from)
    const [dw, dh] = [w / columns, (to - from) / rows]
    return Array.from({ length: columns * rows }, (_, i) => {
      const [x, y] = [(i % columns) * dw, from + Math.floor(i / columns) * dh]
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

/** Номерата вървят отляво надясно: първо по пода, после горните. */
export const numbered = (items: Module[]) =>
  [...items].sort((a, b) => Number(!onFloor(a)) - Number(!onFloor(b)) || a.x - b.x || a.y - b.y)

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
  for (const m of [...items].sort((a, b) => a.x - b.x)) {
    if (m.x > x) stops.push({ from: x, to: m.x, gap: true })
    stops.push({ from: m.x, to: m.x + m.w })
    x = Math.max(x, m.x + m.w)
  }
  if (items.length && end > x) stops.push({ from: x, to: end, gap: true })
  return stops
}
const unitOf = (d: Drawing) => Math.max(80, Math.min(150, span(d) / 26))

export function frontView(d: Drawing, selected = ''): Picture {
  const [W, H, s] = [span(d), Math.max(d.ceiling, ...d.items.map((m) => m.y + m.h)), unitOf(d)]
  const Y = (y: number) => H - y
  const bad = new Set(check(d).overlaps.flat().map((m) => m.id))
  const floor = d.items.filter(onFloor)
  const high = d.items.filter((m) => !onFloor(m))
  const tops = countertops(d.items)
  const numbers = numbered(d.items)
  const levels = [...new Set([0, ...tops.map((t) => t.y + t.h).slice(0, 1), ...(tops.length ? [] : floor.map((m) => m.h).slice(0, 1)),
    ...(high.length ? [Math.min(...high.map((m) => m.y)), Math.max(...high.map((m) => m.y + m.h))] : []), H])].sort((a, b) => a - b)
  return {
    box: [-s * 3, -s * (high.length ? 2.2 : 0.6), W + s * 4, H + s * (high.length ? 6.4 : 4.8)],
    back: [
      { p: rect(0, 0, W, H), fill: '#fbfcfd', stroke: LINE, w: 8 },
      ...(d.wall !== null && W > d.wall ? [{ p: rect(d.wall, 0, W - d.wall, H), fill: '#fdecea' }, line([[d.wall, 0], [d.wall, H]], BAD, 14)] : []),
      ...tops.flatMap((t) => t.items.filter((m) => topOf(m) === 'sink').map((m) => line([[m.x + m.w / 2, Y(t.y + t.h)], [m.x + m.w / 2, Y(t.y + t.h + 260)], [m.x + m.w / 2 + 110, Y(t.y + t.h + 260)], [m.x + m.w / 2 + 110, Y(t.y + t.h + 200)]], DARK, 18))),
    ],
    items: numbers.map((m, i) => ({
      id: m.id,
      shapes: [
        { p: rect(m.x, Y(m.y + m.h), m.w, m.h), fill: '#e9e2d4', stroke: bad.has(m.id) ? BAD : m.id === selected ? '#e67e22' : INK, w: m.id === selected || bad.has(m.id) ? 26 : 8 },
        ...face(m).map((f): Shape => ({ p: f.p.map(([x, y]): P => [m.x + x, Y(m.y + y)]), open: f.open, fill: f.fill, stroke: f.thick ? DARK : LINE, w: f.thick ? 16 : 5 })),
        { p: ring(m.x + m.w / 2, Y(m.y + m.h / 2), s * 0.62), fill: m.id === selected ? '#e67e22' : INK },
        { t: String(i + 1), x: m.x + m.w / 2, y: Y(m.y + m.h / 2) + s * 0.3, s: s * 0.85, bold: true, fill: '#fff' },
      ],
    })),
    front: [
      ...tops.map((t): Shape => ({ p: rect(t.x, Y(t.y + t.h), t.w, t.h), fill: DARK })),
      ...tops.flatMap((t) => t.items.filter((m) => topOf(m) === 'hob').map((m): Shape => ({ p: rect(m.x + m.w * 0.05, Y(t.y + t.h + 14), m.w * 0.9, 14), fill: '#000' }))),
      ...chain(widths(floor, W), H + s * 1.9, s),
      ...chain([{ from: 0, to: W }], H + s * 3.7, s),
      ...chain(widths(high, W), -s * 0.8, s),
      ...chain(levels.slice(1).map((v, i) => ({ from: Y(levels[i]), to: Y(v) })).map((q) => ({ from: q.to, to: q.from })), -s * 0.9, s, true),
    ],
  }
}

export function topView(d: Drawing, selected = ''): Picture {
  const [W, s] = [span(d), unitOf(d)]
  const D = Math.max(300, ...d.items.map((m) => m.d))
  const numbers = numbered(d.items)
  const text = (m: Module, i: number): Shape[] => {
    const y = onFloor(m) ? m.d - s * 0.5 : s * 0.95
    return [{ t: String(i + 1), x: m.x + m.w / 2, y, s: s * 0.85, bold: true, fill: onFloor(m) ? INK : '#8a5a1f' }]
  }
  const depths = [...new Set(d.items.map((m) => m.d))].sort((a, b) => a - b)
  return {
    box: [-s * (1.4 + depths.length * 1.6), -s * 1.4, W + s * (2.4 + depths.length * 1.6), D + s * 5.6],
    back: [{ p: rect(-60, -140, W + 120, 140), fill: '#c9d0d6', stroke: LINE, w: 6 }],
    items: numbers.map((m, i) => ({
      id: m.id,
      shapes: [
        { p: rect(m.x, 0, m.w, m.d), fill: onFloor(m) ? '#efe8da' : '#e67e2222', stroke: m.id === selected ? '#e67e22' : INK, w: m.id === selected ? 22 : 8, dash: onFloor(m) ? undefined : '50 30' },
        ...(topOf(m) === 'sink' ? [{ p: rect(m.x + m.w * 0.15, m.d * 0.22, m.w * 0.7, m.d * 0.42), fill: '#fff', stroke: LINE, w: 6 }] : []),
        ...(topOf(m) === 'hob' ? [[0.3, 0.3], [0.7, 0.3], [0.3, 0.62], [0.7, 0.62]].map(([a, b]): Shape => ({ p: ring(m.x + m.w * a, m.d * b, Math.min(m.w, m.d) * 0.12), stroke: LINE, w: 6 })) : []),
        ...text(m, i),
      ],
    })),
    front: [
      ...chain(widths(d.items.filter(onFloor), W), D + s * 2.2, s),
      ...chain([{ from: 0, to: W }], D + s * 3.9, s),
      ...depths.flatMap((v, i) => chain([{ from: 0, to: v }], -s * (0.7 + i * 1.6), s, true)),
    ],
  }
}

const shade = (hex: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`

/** Точен модел в аксонометрия: turn завърта наляво и надясно, tilt е погледът отгоре, в радиани. */
export function solidView(d: Drawing, turn: number, tilt: number): Picture {
  const [W, H] = [span(d), Math.max(d.ceiling, ...d.items.map((m) => m.y + m.h))]
  const depth = Math.max(1000, ...d.items.map((m) => m.d + 400))
  const [sa, ca, sb, cb] = [Math.sin(turn), Math.cos(turn), Math.sin(tilt), Math.cos(tilt)]
  const at = (x: number, y: number, z: number): P => {
    const [cx, cz] = [x - W / 2, z]
    return [cx * ca + cz * sa, -(y * cb) + (cz * ca - cx * sa) * sb]
  }
  /** Накъде е окото: елементът от тази страна закрива другия. */
  const eye = { x: -sa * cb, y: sb }
  type Box = { x: number; y: number; w: number; h: number; d: number; module?: Module; slab?: Top }
  const boxes: Box[] = [...d.items.map((m) => ({ ...m, module: m })), ...countertops(d.items).map((t) => ({ ...t, slab: t }))]
  const covers = (a: Box, b: Box) =>
    !(a.x + a.w <= b.x && eye.x >= 0) && !(b.x + b.w <= a.x && eye.x <= 0) && !(a.y + a.h <= b.y && eye.y >= 0) && !(b.y + b.h <= a.y && eye.y <= 0)
  const order: Box[] = []
  while (boxes.length) {
    const i = boxes.findIndex((a) => boxes.every((b) => a === b || !covers(a, b)))
    order.push(...boxes.splice(Math.max(0, i), 1))
  }
  const quad = (pts: [number, number, number][], fill: string, stroke = '#7a746a'): Shape => ({ p: pts.map((q) => at(...q)), fill, stroke, w: 5 })
  const draw = (b: Box): Shape[] => {
    const [x, y, X, Y, D] = [b.x, b.y, b.x + b.w, b.y + b.h, b.d]
    const color = b.slab ? '#4a545e' : b.module && ['washer', 'fridge', 'oven', 'dishwasher', 'hood'].includes(b.module.kind) ? '#d5dadf' : '#eee5d3'
    const side = eye.x > 0 ? X : x
    return [
      quad([[side, y, 0], [side, y, D], [side, Y, D], [side, Y, 0]], shade(color, 0.8)),
      ...(eye.y > 0 ? [quad([[x, Y, 0], [X, Y, 0], [X, Y, D], [x, Y, D]], shade(color, b.slab ? 1.35 : 0.95))] : []),
      quad([[x, y, D], [X, y, D], [X, Y, D], [x, Y, D]], color),
      ...(b.module ? face(b.module).map((f): Shape => ({ p: f.p.map(([u, v]) => at(x + u, y + v, D)), open: f.open, fill: f.fill, stroke: f.thick ? DARK : '#8b857a', w: f.thick ? 16 : 5 })) : []),
      ...(b.slab?.items ?? []).flatMap((m): Shape[] => {
        const flat = (p: P[]): P[] => p.map(([u, v]) => at(m.x + u, Y + 2, v))
        if (topOf(m) === 'sink') return [
          { p: flat(rect(m.w * 0.15, D * 0.3, m.w * 0.7, D * 0.45)), fill: '#aeb8c0', stroke: DARK, w: 5 },
          { p: [at(m.x + m.w / 2, Y, D * 0.16), at(m.x + m.w / 2, Y + 270, D * 0.16), at(m.x + m.w / 2, Y + 270, D * 0.42), at(m.x + m.w / 2, Y + 215, D * 0.42)], open: true, stroke: '#1f272e', w: 22 },
        ]
        if (topOf(m) === 'hob') return [
          { p: flat(rect(m.w * 0.05, D * 0.15, m.w * 0.9, D * 0.7)), fill: '#111', stroke: '#000', w: 5 },
          ...[[0.3, 0.34], [0.7, 0.34], [0.3, 0.66], [0.7, 0.66]].map(([a, c]): Shape => ({ p: flat(ring(m.w * a, D * c, D * 0.11)), stroke: '#8b949c', w: 7 })),
        ]
        return []
      }),
    ]
  }
  const back = [
    quad([[0, 0, 0], [W, 0, 0], [W, 0, depth], [0, 0, depth]], '#d9cdb9', '#b9ad98'),
    quad([[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0]], '#eef2f5', '#b8c2ca'),
  ]
  // Рамката е за всяко завъртане, за да не подскача моделът.
  const half = Math.hypot(W / 2, depth) + 60
  const tall = H * cb + depth * sb + (W / 2) * sb
  return { box: [-half, -H * cb - (W / 2) * Math.abs(sa) * sb - 60, 2 * half, tall + 120], back, items: order.map((b, i) => ({ id: b.module?.id ?? `top${i}`, shapes: draw(b) })), front: [] }
}

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)
const n = (v: number) => Math.round(v * 10) / 10
/** За PDF. */
export function svgText({ box, back, items, front }: Picture): string {
  const one = (q: Shape) => 'p' in q
    ? `<path d="M${q.p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${q.open ? '' : 'Z'}" fill="${q.open ? 'none' : q.fill?.slice(0, 7) ?? 'none'}"${(q.fill?.length ?? 0) > 7 ? ' fill-opacity="0.13"' : ''} stroke="${q.stroke ?? 'none'}" stroke-width="${q.w ?? 0}"${q.dash ? ` stroke-dasharray="${q.dash}"` : ''}/>`
    : `<text x="${n(q.x)}" y="${n(q.y)}" font-size="${n(q.s)}" font-family="Roboto" text-anchor="middle" fill="${q.fill ?? INK}"${q.bold ? ' font-weight="bold"' : ''}${q.turn ? ` transform="rotate(-90 ${n(q.x)} ${n(q.y)})"` : ''}>${esc(q.t)}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}">${[...back, ...items.flatMap((i) => i.shapes), ...front].map(one).join('')}</svg>`
}
