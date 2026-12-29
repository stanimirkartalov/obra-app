/**
 * Чертеж на помещение по една, две или три стени. Всички мерки са цели милиметри, y е от пода.
 * x на главната стена е отляво; на лявата и дясната стена е от ъгъла с главната.
 */
export const MODULES = ['base', 'drawers', 'sink', 'hob', 'oven', 'dishwasher', 'washer', 'upper', 'hood', 'fridge', 'tall', 'wardrobe', 'shelves', 'other',
  'corner', 'bed', 'nightstand', 'desk', 'toilet', 'bidet', 'bathtub', 'shower', 'mirror', 'radiator', 'window', 'door'] as const
export type ModuleKind = (typeof MODULES)[number]

/** Вградено в плота на долен шкаф. */
export const TOPS = ['sink', 'hob'] as const
export type TopKind = (typeof TOPS)[number]

export const SIDES = ['back', 'left', 'right'] as const
export type Side = (typeof SIDES)[number]

export interface Module {
  id: string
  kind: ModuleKind
  x: number
  y: number
  w: number
  h: number
  d: number
  /** Ширината не е казана и е сложена обичайната. */
  guess?: boolean
  /** Мивка или котлони върху друг вид шкаф, например с чекмеджета. Обикновен шкаф с тях е от вид sink или hob. */
  top?: TopKind
  /** Вратички по-широки, отколкото високи; без него са вертикални. */
  doors?: 'horizontal'
  /** Брой врати или чекмеджета; без него е според размера. */
  leaves?: number
  /** Странична стена; без него е главната. */
  side?: 'left' | 'right'
}

export interface Drawing {
  id: string
  siteId: string
  createdAt: string
  name: string
  /** Дължина на стената; null, докато не е измерена. */
  wall: number | null
  /** Дължина на страничните стени, тоест дълбочина на помещението. */
  sideWall?: number | null
  ceiling: number
  items: Module[]
}

export const COUNTER = 40
export const CEILING = 2500
const size = (w: number, h: number, d: number, y = 0) => ({ w, h, d, y })
/** Обичайни мерки; майсторът ги сменя. */
export const DEFAULTS: Record<ModuleKind, { w: number; h: number; d: number; y: number }> = {
  base: size(600, 860, 600), drawers: size(600, 860, 600), sink: size(600, 860, 600), hob: size(600, 860, 600), oven: size(600, 860, 600),
  dishwasher: size(600, 860, 600), washer: size(600, 850, 600), upper: size(600, 700, 350, 1450), hood: size(600, 500, 350, 1600),
  fridge: size(600, 2000, 650), tall: size(600, 2150, 600), wardrobe: size(1000, 2400, 600), shelves: size(800, 2000, 300), other: size(600, 860, 600),
  corner: size(1000, 860, 600), bed: size(1600, 1000, 2000), nightstand: size(450, 500, 400), desk: size(1200, 750, 600),
  toilet: size(380, 800, 650), bidet: size(360, 400, 550), bathtub: size(1700, 560, 700), shower: size(900, 2000, 900),
  mirror: size(600, 800, 30, 1100), radiator: size(500, 1200, 80, 600), window: size(1200, 1200, 40, 1000), door: size(800, 2030, 40),
}
export const KIND_NAMES: Record<'bg' | 'es' | 'ca', Record<ModuleKind, string>> = {
  bg: { base: 'Долен шкаф', drawers: 'Шкаф с чекмеджета', sink: 'Шкаф с мивка', hob: 'Шкаф с плот за готвене', oven: 'Фурна', dishwasher: 'Съдомиялна', washer: 'Пералня', upper: 'Горен шкаф', hood: 'Аспиратор', fridge: 'Хладилник', tall: 'Висок шкаф', wardrobe: 'Гардероб', shelves: 'Етажерка', other: 'Друго', corner: 'Ъглов шкаф', bed: 'Легло', nightstand: 'Нощно шкафче', desk: 'Бюро', toilet: 'Тоалетна', bidet: 'Биде', bathtub: 'Вана', shower: 'Душ', mirror: 'Огледало', radiator: 'Радиатор', window: 'Прозорец', door: 'Врата' },
  es: { base: 'Mueble bajo', drawers: 'Cajonera', sink: 'Mueble fregadero', hob: 'Mueble placa', oven: 'Horno', dishwasher: 'Lavavajillas', washer: 'Lavadora', upper: 'Mueble alto', hood: 'Campana', fridge: 'Frigorífico', tall: 'Columna', wardrobe: 'Armario', shelves: 'Estantería', other: 'Otro', corner: 'Mueble rinconero', bed: 'Cama', nightstand: 'Mesita de noche', desk: 'Escritorio', toilet: 'Inodoro', bidet: 'Bidé', bathtub: 'Bañera', shower: 'Ducha', mirror: 'Espejo', radiator: 'Radiador', window: 'Ventana', door: 'Puerta' },
  ca: { base: 'Moble baix', drawers: 'Calaixera', sink: 'Moble aigüera', hob: 'Moble placa', oven: 'Forn', dishwasher: 'Rentaplats', washer: 'Rentadora', upper: 'Moble alt', hood: 'Campana', fridge: 'Nevera', tall: 'Columna', wardrobe: 'Armari', shelves: 'Prestatgeria', other: 'Altre', corner: 'Moble raconer', bed: 'Llit', nightstand: 'Tauleta de nit', desk: 'Escriptori', toilet: 'Vàter', bidet: 'Bidet', bathtub: 'Banyera', shower: 'Dutxa', mirror: 'Mirall', radiator: 'Radiador', window: 'Finestra', door: 'Porta' },
}

/** Видовете sink и hob са обикновен шкаф с нещо в плота; тук двете се делят и пак се събират. */
export const bodyOf = (m: Pick<Module, 'kind'>): ModuleKind => (m.kind === 'sink' || m.kind === 'hob' ? 'base' : m.kind)
export const topOf = (m: Pick<Module, 'kind' | 'top'>): TopKind | undefined => (m.kind === 'sink' || m.kind === 'hob' ? m.kind : m.top)
const UNDER_COUNTER: ModuleKind[] = ['base', 'drawers', 'sink', 'hob', 'oven', 'dishwasher', 'washer', 'corner', 'other']
export const canHaveTop = (kind: ModuleKind) => UNDER_COUNTER.includes(kind)
export const withTop = (body: ModuleKind, top?: TopKind): Pick<Module, 'kind' | 'top'> =>
  !top || !canHaveTop(body) ? { kind: body, top: undefined } : body === 'base' ? { kind: top, top: undefined } : { kind: body, top }
const TOP_NAMES = { bg: { sink: 'мивка', hob: 'котлони' }, es: { sink: 'fregadero', hob: 'placa' }, ca: { sink: 'aigüera', hob: 'placa' } }
export const moduleName = (m: Pick<Module, 'kind' | 'top'>, lang: keyof typeof KIND_NAMES) =>
  KIND_NAMES[lang][m.kind] + (m.top ? ` + ${TOP_NAMES[lang][m.top]}` : '')

export const hasDoors = (kind: ModuleKind) => ['base', 'sink', 'hob', 'upper', 'tall', 'wardrobe', 'corner'].includes(kind)
export const MAX_LEAVES = 12
/** Колони и редове на вратите върху поле w × h. */
export function doorGrid(m: Pick<Module, 'doors' | 'leaves'>, w: number, h: number): { columns: number; rows: number } {
  const n = m.leaves
  if (m.doors !== 'horizontal') return { columns: n ?? Math.max(1, Math.ceil(w / 600)), rows: 1 }
  if (!n) return { columns: Math.max(1, Math.ceil(w / 1000)), rows: Math.max(1, Math.round(h / 350)) }
  // При казан брой: подредба, при която всяка врата е ясно легнала, най-близо до обичайното 2,3 към 1.
  const ratio = (c: number) => w / c / (h / (n / c))
  const good = Array.from({ length: n }, (_, i) => i + 1).filter((c) => n % c === 0 && ratio(c) >= 1.3)
  const columns = good.sort((a, b) => Math.abs(Math.log(ratio(a) / 2.3)) - Math.abs(Math.log(ratio(b) / 2.3)))[0] ?? 1
  return { columns, rows: n / columns }
}

export const cm = (mm: number) => String(Math.round(mm) / 10).replace('.', ',')
const right = (m: { x: number; w: number }) => m.x + m.w
const crossX = (a: Module, b: Module) => a.x < right(b) && b.x < right(a)
const crossY = (a: Module, b: Module) => a.y < b.y + b.h && b.y < a.y + a.h
const byX = (a: Module, b: Module) => a.x - b.x || a.w - b.w
export const onFloor = (m: Module) => m.y === 0
export const sideOf = (m: Pick<Module, 'side'>): Side => m.side ?? 'back'
export const onWall = (items: Module[], side: Side) => items.filter((m) => sideOf(m) === side)
export const usedSides = (d: Drawing) => SIDES.filter((s) => s === 'back' || d.items.some((m) => m.side === s))
export const wallLength = (d: Drawing, side: Side) => (side === 'back' ? d.wall : d.sideWall ?? null)

const deepest = (items: Module[]) => Math.max(0, ...items.map((m) => m.d))
/** Дължината, която се чертае: стената или заетото, ако е повече. */
export function span(d: Drawing, side: Side = 'back'): number {
  const own = Math.max(wallLength(d, side) ?? 0, ...onWall(d.items, side).map(right), 600)
  return side === 'back' ? Math.max(own, deepest(onWall(d.items, 'left')) + deepest(onWall(d.items, 'right'))) : Math.max(own, deepest(onWall(d.items, 'back')))
}
/** Дълбочина на помещението за изглед отгоре и 3D. */
export const roomDepth = (d: Drawing) => Math.max(d.sideWall ?? 0, ...d.items.map((m) => (m.side ? right(m) : m.d)))

export interface Neighbour { m: Module; end: 'start' | 'end'; far: number }
/** Елементите на съседните стени и колко са далеч от общия ъгъл. */
export function neighbours(d: Drawing, side: Side): Neighbour[] {
  if (side === 'back') return d.items.flatMap((m): Neighbour[] => (m.side ? [{ m, end: m.side === 'left' ? 'start' : 'end', far: m.x }] : []))
  const W = span(d)
  return onWall(d.items, 'back').map((m) => ({ m, end: 'start', far: side === 'left' ? m.x : W - right(m) }))
}
/** Колко от стената в двата ѝ края е заето от съседната стена, за елемент с тази височина и дълбочина. */
export function corners(d: Drawing, side: Side, me: Pick<Module, 'y' | 'h' | 'd'>): [number, number] {
  const taken = (end: Neighbour['end']) =>
    Math.max(0, ...neighbours(d, side).filter((n) => n.end === end && n.far < me.d && me.y < n.m.y + n.m.h && n.m.y < me.y + me.h).map((n) => n.m.d))
  return [taken('start'), taken('end')]
}
/** Частта от лицето, която съседната стена закрива отпред. */
export function blind(d: Drawing, m: Module): [number, number] {
  const L = span(d, sideOf(m))
  const cut = (end: Neighbour['end'], from: number) =>
    Math.max(0, ...neighbours(d, sideOf(m)).filter((n) => n.end === end && n.far <= m.d + 50 && crossY(n.m, m)).map((n) => n.m.d - from))
  return [Math.min(m.w, cut('start', m.x)), Math.min(m.w, cut('end', L - right(m)))]
}
/** Долни шкафове в ъгъла, чиято врата не може да се отвори. */
export const stuckInCorner = (d: Drawing) =>
  d.items.filter((m) => onFloor(m) && (hasDoors(m.kind) || m.kind === 'drawers') && m.w - blind(d, m)[0] - blind(d, m)[1] < 250)

/** Мястото в помещението: X по главната стена, Z навътре. */
export function footprint(d: Drawing, m: Module): { x: number; z: number; w: number; d: number } {
  if (!m.side) return { x: m.x, z: 0, w: m.w, d: m.d }
  return { x: m.side === 'left' ? 0 : span(d) - m.d, z: m.x, w: m.d, d: m.w }
}

export interface Check { walls: { side: Side; used: number; left: number | null }[]; overlaps: [Module, Module][]; tooTall: Module[]; tooDeep: Module[] }
export function check(d: Drawing): Check {
  const walls = usedSides(d).map((side) => {
    const own = onWall(d.items, side)
    const used = Math.max(0, ...own.map(right))
    const wall = wallLength(d, side)
    // Свободното е стената без заетото по пода и ъглите, където и да са празнините.
    const [start, end] = corners(d, side, { y: 0, h: 860, d: 600 })
    const L = span(d, side)
    const parts = [...own.filter(onFloor).map((m) => [m.x, right(m)]), [0, start], [L - end, L]].sort((a, b) => a[0] - b[0])
    let covered = 0
    let to = 0
    for (const [a, b] of parts) { covered += Math.max(0, b - Math.max(to, a)); to = Math.max(to, b) }
    return { side, used, left: wall === null ? null : used > wall ? wall - used : wall - covered }
  })
  const overlaps: [Module, Module][] = []
  d.items.forEach((a, i) => d.items.slice(i + 1).forEach((b) => {
    const [p, q] = [footprint(d, a), footprint(d, b)]
    if (crossY(a, b) && crossX(a.side === b.side ? a : { ...a, ...p }, a.side === b.side ? b : { ...b, ...q }) && p.z < q.z + q.d && q.z < p.z + p.d) overlaps.push([a, b])
  }))
  return {
    walls, overlaps, tooTall: d.items.filter((m) => m.y + m.h > d.ceiling),
    tooDeep: d.items.filter((m) => (m.side ? d.wall !== null && m.d > d.wall : !!d.sideWall && m.d > d.sideWall)),
  }
}

/** Прилага сметка само върху елементите на една стена. */
const onOwnWall = (d: Drawing, me: Module, change: (own: Module[]) => Module[]) => {
  const next = new Map(change(onWall(d.items, sideOf(me))).map((m) => [m.id, m]))
  return d.items.map((m) => next.get(m.id) ?? m)
}

/**
 * Местене с пръст по същата стена. Прескочените съседи се отместват на мястото на преместения, затова редът остава плътен;
 * между съседи елементът може да стои с празнина, а близо до ръб се залепва.
 */
export function move(d: Drawing, id: string, x: number): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const wall = wallLength(d, sideOf(me))
  const [start, end] = corners(d, sideOf(me), me)
  return onOwnWall(d, me, (items) => {
    const row = items.filter((m) => m.id !== id && crossY(m, me)).sort(byX)
    const middle = (m: Module) => m.x + m.w / 2
    const target = Math.max(0, Math.round(x / 10) * 10)
    const wasLeft = row.filter((m) => middle(m) <= middle(me))
    const isLeft = target > me.x ? row.filter((m) => middle(m) < target + me.w) : row.filter((m) => middle(m) <= target)
    const shift = new Map<string, number>()
    for (const m of isLeft) if (!wasLeft.includes(m)) shift.set(m.id, m.x - me.w)
    for (const m of wasLeft) if (!isLeft.includes(m)) shift.set(m.id, m.x + me.w)
    const at = (m: Module) => shift.get(m.id) ?? m.x
    const from = Math.max(0, start, ...isLeft.map((m) => at(m) + m.w))
    const others = row.filter((m) => !isLeft.includes(m)).map(at)
    const limit = (wall ?? span(d, sideOf(me))) - end
    const until = others.length ? Math.min(...others) : (wall !== null || end > 0) && limit - me.w >= from ? limit : Infinity
    let place = Math.min(Math.max(target, from), Math.max(from, until - me.w))
    // Залепване до съсед, стена или до ръба на елемент от другия ред.
    const edges = [from, until - me.w, ...items.filter((m) => m.id !== id && !row.includes(m)).flatMap((m) => [m.x, right(m) - me.w, right(m), m.x - me.w])]
    const near = edges.filter((e) => e >= from && e <= until - me.w && Math.abs(e - place) <= 50).sort((a, b) => Math.abs(a - place) - Math.abs(b - place))[0]
    if (near !== undefined) place = near
    return items.map((m) => (m.id === id ? { ...m, x: place } : shift.has(m.id) ? { ...m, x: Math.max(0, shift.get(m.id)!) } : m))
  })
}

/** Промяната не добавя застъпване. */
const sound = (d: Drawing, items: Module[]) => check({ ...d, items }).overlaps.length <= check(d).overlaps.length

/**
 * Местене във всички посоки. На същата височина е обикновеното местене; иначе елементът отива на най-близкото
 * свободно място, залепва до ръбовете на другите и не ги мести. Малко отклонение по височина не се брои.
 */
export function moveTo(d: Drawing, id: string, x: number, y: number): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  if (Math.abs(y - me.y) < Math.max(60, Math.min(200, Math.abs(x - me.x) * 0.3))) {
    const items = move(d, id, x)
    // Горен, минал през хладилник, би го избутал върху долните; тогава търси свободно място.
    if (sound(d, items)) return items
  }
  const spot = freeSpot(d, me, x, y)
  return spot ? d.items.map((m) => (m.id === id ? { ...m, ...spot } : m)) : d.items
}

/** Най-близкото място, където елементът не застъпва друг; близо до ръб се залепва. */
function freeSpot(d: Drawing, me: Module, x: number, y: number): { x: number; y: number } | null {
  const { id } = me
  const side = sideOf(me)
  const others = onWall(d.items, side).filter((m) => m.id !== id)
  // Ако друг вече излиза от стената, и този може да стигне до него; екранът и без това предупреждава.
  const wall = wallLength(d, side) === null ? null : Math.max(wallLength(d, side)!, ...others.map(right))
  const top = Math.max(0, d.ceiling - me.h)
  const round = (v: number) => Math.max(0, Math.round(v / 10) * 10)
  const xs = others.flatMap((m) => [m.x, right(m), m.x - me.w, right(m) - me.w])
  const [start, end] = corners(d, side, { ...me, y: 0, h: d.ceiling })
  xs.push(0, start, ...(wall === null ? [] : [wall - me.w, wall - end - me.w]))
  const ys = [0, top, ...others.flatMap((m) => [m.y, m.y + m.h, m.y - me.h, m.y + m.h - me.h, ...(onFloor(m) && canHaveTop(m.kind) ? [m.h + COUNTER] : [])])]
  const fits = (px: number, py: number) => {
    const at = { ...me, x: px, y: py }
    const [from, to] = corners(d, side, at)
    return px >= from && py >= 0 && py <= top && px + me.w <= (wall ?? (to ? span(d, side) : Infinity)) - to && !others.some((m) => crossX(m, at) && crossY(m, at))
  }
  const snap = (v: number, edges: number[]) => {
    const near = edges.filter((e) => e >= 0 && Math.abs(e - v) <= 50).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]
    return near ?? v
  }
  const [tx, ty] = [snap(round(x), xs), snap(Math.min(top, round(y)), ys)]
  let best: { x: number; y: number; far: number } | null = null
  for (const px of [tx, ...xs]) for (const py of [ty, ...ys]) {
    const far = Math.abs(px - tx) + Math.abs(py - ty)
    if ((!best || far < best.far) && fits(px, py)) best = { x: px, y: py, far }
  }
  return best && { x: best.x, y: best.y }
}

/** С бутон: разменя мястото със съседа, а без съсед отива до стената. */
export function step(d: Drawing, id: string, by: -1 | 1): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const row = onWall(d.items, sideOf(me)).filter((m) => m.id !== id && crossY(m, me)).sort(byX)
  const next = by > 0 ? row.find((m) => m.x >= right(me)) : row.findLast((m) => right(m) <= me.x)
  if (!next) return move(d, id, by > 0 ? Math.max(me.x, (wallLength(d, sideOf(me)) ?? right(me)) - me.w) : 0)
  const swapped = d.items.map((m) => by > 0
    ? m.id === id ? { ...m, x: next.x + next.w - me.w } : m.id === next.id ? { ...m, x: me.x } : m
    : m.id === id ? { ...m, x: next.x } : m.id === next.id ? { ...m, x: right(me) - next.w } : m)
  return sound(d, swapped) ? swapped : moveTo(d, id, next.x, next.y + next.h)
}

/** Смяна на мярка: при друга ширина всичко вдясно в същия ред се отмества с разликата. */
export function resize(d: Drawing, id: string, patch: Partial<Module>): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const grow = (patch.w ?? me.w) - me.w
  const next = { ...me, ...patch, ...(patch.w !== undefined && { guess: undefined }) }
  return d.items.map((m) => (m.id === id ? next : grow && m.side === me.side && crossY(m, me) && m.x >= right(me) ? { ...m, x: m.x + grow } : m))
}

/** Превръща шкафа в ъглов; долните и горните след него се отместват заедно. */
export function makeCorner(d: Drawing, id: string): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const w = Math.max(me.w, DEFAULTS.corner.w)
  return resize(d, id, { ...withTop('corner', topOf(me)), w, leaves: undefined })
    .map((m) => (!onFloor(m) && m.side === me.side && m.x >= right(me) ? { ...m, x: m.x + w - me.w } : m))
}

/** Нов елемент: горният е над първия долен без шкаф отгоре, другите са след последния на същата стена. */
export function place(d: Drawing, kind: ModuleKind, id: string, side: Side = 'back'): Module {
  const m: Module = { id, kind, x: 0, ...DEFAULTS[kind], ...(side !== 'back' && { side }) }
  const own = onWall(d.items, side)
  if (kind === 'upper' || kind === 'hood') {
    const free = own.filter((f) => onFloor(f) && f.h <= m.y).sort(byX)
      .find((f) => !own.some((o) => crossY(o, m) && crossX(o, { ...m, x: f.x, w: f.w })))
    if (free) return { ...m, x: free.x, w: free.w }
  }
  return { ...m, x: Math.max(corners(d, side, m)[0], ...own.filter((o) => crossY(o, m)).map(right)) }
}

/** Премества елемента в края на друга стена. */
export function toWall(d: Drawing, id: string, side: Side): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me || sideOf(me) === side) return d.items
  const rest = d.items.filter((m) => m.id !== id)
  const moved: Module = { ...me, side: side === 'back' ? undefined : side }
  moved.x = Math.max(corners({ ...d, items: rest }, side, me)[0], ...onWall(rest, side).filter((o) => crossY(o, me)).map(right))
  return d.items.map((m) => (m.id === id ? moved : m))
}

/** Горните застават по ред над долните и взимат ширините им; излишните остават след последния. */
export function alignUpper(d: Drawing): Module[] {
  const next = new Map<string, Module>()
  for (const side of SIDES) {
    const own = onWall(d.items, side)
    const upper = own.filter((m) => (m.kind === 'upper' || m.kind === 'hood')
      // Шкафче върху хладилник или колона не е над плота и остава където е.
      && !own.some((o) => onFloor(o) && !canHaveTop(o.kind) && o.h <= m.y && crossX(o, m))).sort(byX)
    if (!upper.length) continue
    const floor = own.filter((m) => canHaveTop(m.kind) && onFloor(m) && m.h <= Math.min(...upper.map((u) => u.y))).sort(byX)
    if (!floor.length) continue
    let end = Math.max(0, ...floor.map(right))
    upper.forEach((m, i) => {
      if (floor[i]) return next.set(m.id, { ...m, x: floor[i].x, w: floor[i].w, guess: undefined })
      end += m.w
      next.set(m.id, { ...m, x: end - m.w })
    })
  }
  return d.items.map((m) => next.get(m.id) ?? m)
}

/** Както е изречено, в сантиметри; null е неказано. n е номерът на вече начертан елемент, above е редът на долния под горния. */
export interface DictatedModule {
  n: number | null; kind: ModuleKind; width: number | null; height: number | null; depth: number | null
  bottom: number | null; gap: number | null; above: number | null
  /** kind тук е без мивка и котлони; null е без промяна, none ги маха. */
  top: TopKind | 'none' | null
  doors: 'horizontal' | 'vertical' | null
  leaves: number | null
  /** null е без промяна, а за нов елемент главната стена. */
  side: Side | null
}
export interface DictatedDrawing { wall: number | null; sideWall?: number | null; ceiling: number | null; items: DictatedModule[]; missed?: string }

const mm = (v: number | null, min: number, max: number) => {
  const n = v === null ? NaN : Math.round(v * 10)
  return n >= min && n <= max ? n : null
}

/**
 * Нов чертеж се подрежда отляво надясно. В започнат се променя само казаното: останалите елементи не мърдат,
 * освен ако нов или по-широк съсед ги избута.
 */
export function applyDictation(d: Drawing, said: DictatedDrawing, newId: () => string): Drawing {
  const used = new Set<string>()
  const rows = said.items.slice(0, 60).map((spoken) => {
    const known = spoken.n === null ? undefined : d.items[spoken.n]
    // Повторено „над“ за елемент, който вече е там, не е местене.
    const over = spoken.above === null ? undefined : said.items[spoken.above]
    const overNow = over && over.n !== null ? d.items[over.n] : undefined
    const s = known && overNow && known.side === overNow.side && crossX(known, overNow) ? { ...spoken, above: null } : spoken
    const before = known && !used.has(known.id) ? known : undefined
    if (before) used.add(before.id)
    // Друг вид на познат елемент: височината и дълбочината са на новия вид.
    const kind = bodyOf(s)
    const top = s.top === 'none' ? undefined : s.top ?? topOf({ kind: s.kind }) ?? (before && topOf(before))
    const base = before && bodyOf(before) === kind ? before : { ...DEFAULTS[kind], ...(before && { w: before.w, guess: before.guess }) }
    const width = mm(s.width, 50, 6000)
    const y = mm(s.bottom, 0, 4000)
    const m: Module = {
      id: before?.id ?? newId(), ...withTop(kind, top), x: 0, y: y ?? base.y,
      w: width ?? base.w, h: mm(s.height, 50, 4000) ?? base.h, d: mm(s.depth, 20, 2000) ?? base.d,
    }
    const side = s.side ?? (before ? sideOf(before) : 'back')
    if (side !== 'back') m.side = side
    const same = before && bodyOf(before) === kind ? before : undefined
    if (hasDoors(kind) && (s.doors ?? same?.doors) === 'horizontal') m.doors = 'horizontal'
    const leaves = s.leaves ?? (s.doors && s.doors !== (same?.doors ?? 'vertical') ? undefined : same?.leaves)
    if (leaves && leaves >= 1 && leaves <= MAX_LEAVES && (hasDoors(kind) || kind === 'drawers')) m.leaves = Math.round(leaves)
    if (width === null && (!before || (base as Module).guess)) m.guess = true
    return { s, before, m, width }
  })
  // Горен, казан над долен, е на неговата стена.
  for (const { s, m } of rows) {
    const under = s.above !== null && !onFloor(m) ? rows[s.above]?.m : undefined
    if (under && onFloor(under) && s.side === null) m.side = under.side
    // Над хладилник или колона: долният край е върху тях, а неказаната височина се събира до тавана.
    if (under && onFloor(under) && s.bottom === null && under.h > m.y) {
      m.y = under.h
      const ceiling = mm(said.ceiling, 1500, 6000) ?? d.ceiling
      if (s.height === null && m.y + m.h > ceiling && ceiling - m.y >= 150) m.h = ceiling - m.y
    }
  }
  const next: Drawing = { ...d, wall: mm(said.wall, 300, 30000) ?? d.wall, ceiling: mm(said.ceiling, 1500, 6000) ?? d.ceiling, items: [] }
  const sideWall = mm(said.sideWall ?? null, 300, 30000) ?? d.sideWall
  if (sideWall) next.sideWall = sideWall
  if (d.items.length) return { ...next, items: amend({ ...next, items: d.items }, rows) }
  const done = next.items
  const put = (m: Module, gap: number) => {
    m.x = Math.max(corners(next, sideOf(m), m)[0], ...done.filter((o) => o.side === m.side && crossY(o, m)).map(right)) + gap
    done.push(m)
  }
  const gapOf = ({ s }: Row) => mm(s.gap, 0, 10000) ?? 0
  // Главната стена е първа, защото страничните започват след нейния ъгъл.
  for (const side of SIDES) {
    const own = rows.filter((r) => sideOf(r.m) === side)
    for (const r of own) if (onFloor(r.m)) put(r.m, gapOf(r))
    // Нова спалня: леглото с шкафчетата застава по средата на стената.
    if (side === 'back' && next.wall && done.some((m) => m.kind === 'bed') && own.every((r) => r.s.gap === null && r.m.kind !== 'door')) {
      const free = next.wall - Math.max(...done.map(right))
      if (free > 0) for (const m of done) m.x += Math.floor(free / 20) * 10
    }
    for (const r of own) {
      const { s, m, width } = r
      if (onFloor(m)) continue
      const under = s.above !== null ? rows[s.above]?.m : undefined
      if (under && onFloor(under) && under.side === m.side && s.gap === null) {
        if (width === null) matchWidth(m, under)
        m.x = under.x
        if (!done.some((o) => o.side === m.side && crossX(o, m) && crossY(o, m))) { done.push(m); continue }
      }
      put(m, gapOf(r))
    }
  }
  return next
}

interface Row { s: DictatedModule; before: Module | undefined; m: Module; width: number | null }
const isUpper = (m: Module) => m.kind === 'upper' || m.kind === 'hood'
function matchWidth(m: Module, under: Module) {
  if (!isUpper(m)) return
  m.w = under.w
  if (under.guess) m.guess = true
  else delete m.guess
}

/** Поправка на започнат чертеж. */
function amend(d: Drawing, rows: Row[]): Module[] {
  const said = new Map(rows.flatMap((r) => (r.before ? [[r.before.id, r] as const] : [])))
  let items = d.items.filter((m) => said.has(m.id))
  const now = () => ({ ...d, items })
  const get = (id: string) => items.find((m) => m.id === id)!
  const set = (id: string, patch: Partial<Module>) => { items = items.map((m) => (m.id === id ? { ...m, ...patch } : m)) }
  // Горните точно над долен вървят с него, ако той мръдне или се разшири.
  const pairs = items.filter(isUpper).flatMap((u) => {
    const under = items.find((f) => onFloor(f) && f.side === u.side && f.x === u.x && f.w === u.w)
    return under ? [{ id: u.id, under }] : []
  })
  const touched = new Set<string>()
  const layer = (m: Module) => items.filter((o) => o.side === m.side && onFloor(o) === onFloor(m) && o.id !== m.id)
  /** Освобождава място: само застъпените съседи отдясно в същия ред се отместват. */
  const push = (id: string) => {
    let end = right(get(id))
    for (const o of layer(get(id)).filter((o) => crossY(o, get(id)) && o.x + o.w / 2 >= get(id).x).sort(byX)) {
      if (o.x >= end) break
      set(o.id, { x: end })
      end += o.w
    }
  }

  for (const { before, m, s } of rows) {
    if (!before) continue
    const { x: _, side, w, ...rest } = m
    set(before.id, { top: undefined, doors: undefined, leaves: undefined, guess: undefined, ...rest })
    if (w !== before.w) {
      const grow = w - before.w
      const row = layer(before).filter((o) => crossY(o, before) && o.x >= right(before))
      set(before.id, { w })
      // Долният ред остава плътен; горен шкаф не мести нищо, което не му пречи.
      if (onFloor(before)) row.forEach((o) => set(o.id, { x: o.x + grow }))
      else push(before.id)
      touched.add(before.id)
    }
    if (side !== before.side && s.above === null) { items = toWall(now(), before.id, side ?? 'back'); touched.add(before.id) }
  }

  // Преместените спрямо другите: всички извън най-дългата поредица, запазила реда си.
  for (const side of SIDES) for (const floor of [true, false]) {
    const row = rows.filter((r) => r.before && r.before.side === r.m.side && sideOf(r.m) === side && onFloor(r.before) === floor && r.s.above === null)
    const at = (r: Row) => r.before!.x
    const chains: Row[][] = []
    row.forEach((r, i) => {
      const best = chains.slice(0, i).filter((c) => at(c.at(-1)!) <= at(r)).sort((a, b) => b.length - a.length)[0] ?? []
      chains.push([...best, r])
    })
    const still = [...chains].sort((a, b) => b.length - a.length)[0] ?? []
    row.forEach((r, i) => {
      if (still.includes(r)) return
      const id = r.before!.id
      const before = new Set(row.slice(0, i).map((o) => o.before!.id))
      const wrong = () => layer(get(id)).filter((o) => crossY(o, get(id)) && row.some((q) => q.before!.id === o.id))
      for (let k = 0; k < row.length; k++) {
        const x = get(id).x
        const by = wrong().some((o) => !before.has(o.id) && o.x < x) ? -1 : wrong().some((o) => before.has(o.id) && o.x > x) ? 1 : 0
        if (!by) break
        items = step(now(), id, by)
      }
      touched.add(id)
    })
  }

  // Нови елементи и такива, казани над друг.
  rows.forEach((r, i) => {
    const { s, before, width } = r
    if (before && s.above === null && s.gap === null) return
    const under = s.above !== null ? rows[s.above]?.m : undefined
    const base = under && get(under.id)
    const m: Module = before ? { ...get(before.id), side: base ? base.side : get(before.id).side, y: r.m.y, h: r.m.h } : { ...r.m }
    if (base && onFloor(base)) {
      if (width === null && !before) matchWidth(m, base)
      m.x = base.x
    } else {
      const previous = rows.slice(0, i).reverse().map((o) => get(o.m.id)).find((o) => o && o.side === m.side && onFloor(o) === onFloor(m) && crossY(o, m))
      // Горен без казано място отива след последния горен, а не в началото.
      m.x = (previous ? right(previous) : corners(now(), sideOf(m), m)[0]) + (mm(s.gap, 0, 10000) ?? 0)
    }
    items = [...items.filter((o) => o.id !== m.id), m]
    if (!base) push(m.id)
    if (check(now()).overlaps.some((pair) => pair.some((o) => o.id === m.id))) {
      const spot = freeSpot(now(), m, m.x, m.y)
      if (spot) set(m.id, spot)
    }
    touched.add(m.id)
  })

  const free = items
  for (const { id, under } of pairs) {
    const f = items.find((m) => m.id === under.id)
    if (f && f.side === under.side && !touched.has(id) && (f.x !== under.x || f.w !== under.w)) set(id, { x: f.x, w: f.w })
  }
  // Ако следването би застъпило нещо, горните остават където са били.
  if (check(now()).overlaps.length > check({ ...d, items: free }).overlaps.length) items = free
  return rows.flatMap((r) => items.filter((m) => m.id === r.m.id))
}

/** Плотът върху долните шкафове, които са един до друг. */
export interface Top { side: Side; x: number; y: number; w: number; h: number; d: number; items: Module[] }
export function countertops(items: Module[]): Top[] {
  return SIDES.flatMap((side) => {
    const tops: Top[] = []
    for (const m of onWall(items, side).filter((i) => onFloor(i) && canHaveTop(i.kind) && i.h >= 700 && i.h <= 1000).sort(byX)) {
      const last = tops.at(-1)
      if (last && right(last) === m.x) {
        last.w += m.w; last.y = Math.max(last.y, m.h); last.d = Math.max(last.d, m.d); last.items.push(m)
      } else tops.push({ side, x: m.x, y: m.h, w: m.w, h: COUNTER, d: m.d, items: [m] })
    }
    return tops
  })
}
