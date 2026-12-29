/** Чертеж на мебели по една права стена. Всички мерки са цели милиметри, x е от лявата стена, y от пода. */
export const MODULES = ['base', 'drawers', 'sink', 'hob', 'oven', 'dishwasher', 'washer', 'upper', 'hood', 'fridge', 'tall', 'wardrobe', 'shelves', 'other'] as const
export type ModuleKind = (typeof MODULES)[number]

/** Вградено в плота на долен шкаф. */
export const TOPS = ['sink', 'hob'] as const
export type TopKind = (typeof TOPS)[number]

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
}

export interface Drawing {
  id: string
  siteId: string
  createdAt: string
  name: string
  /** Дължина на стената; null, докато не е измерена. */
  wall: number | null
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
}
export const KIND_NAMES: Record<'bg' | 'es' | 'ca', Record<ModuleKind, string>> = {
  bg: { base: 'Долен шкаф', drawers: 'Шкаф с чекмеджета', sink: 'Шкаф с мивка', hob: 'Шкаф с плот за готвене', oven: 'Фурна', dishwasher: 'Съдомиялна', washer: 'Пералня', upper: 'Горен шкаф', hood: 'Аспиратор', fridge: 'Хладилник', tall: 'Висок шкаф', wardrobe: 'Гардероб', shelves: 'Етажерка', other: 'Друго' },
  es: { base: 'Mueble bajo', drawers: 'Cajonera', sink: 'Mueble fregadero', hob: 'Mueble placa', oven: 'Horno', dishwasher: 'Lavavajillas', washer: 'Lavadora', upper: 'Mueble alto', hood: 'Campana', fridge: 'Frigorífico', tall: 'Columna', wardrobe: 'Armario', shelves: 'Estantería', other: 'Otro' },
  ca: { base: 'Moble baix', drawers: 'Calaixera', sink: 'Moble aigüera', hob: 'Moble placa', oven: 'Forn', dishwasher: 'Rentaplats', washer: 'Rentadora', upper: 'Moble alt', hood: 'Campana', fridge: 'Nevera', tall: 'Columna', wardrobe: 'Armari', shelves: 'Prestatgeria', other: 'Altre' },
}

/** Видовете sink и hob са обикновен шкаф с нещо в плота; тук двете се делят и пак се събират. */
export const bodyOf = (m: Pick<Module, 'kind'>): ModuleKind => (m.kind === 'sink' || m.kind === 'hob' ? 'base' : m.kind)
export const topOf = (m: Pick<Module, 'kind' | 'top'>): TopKind | undefined => (m.kind === 'sink' || m.kind === 'hob' ? m.kind : m.top)
export const canHaveTop = (kind: ModuleKind) => DEFAULTS[kind].y === 0 && DEFAULTS[kind].h < 1000
export const withTop = (body: ModuleKind, top?: TopKind): Pick<Module, 'kind' | 'top'> =>
  !top || !canHaveTop(body) ? { kind: body, top: undefined } : body === 'base' ? { kind: top, top: undefined } : { kind: body, top }
const TOP_NAMES = { bg: { sink: 'мивка', hob: 'котлони' }, es: { sink: 'fregadero', hob: 'placa' }, ca: { sink: 'aigüera', hob: 'placa' } }
export const moduleName = (m: Pick<Module, 'kind' | 'top'>, lang: keyof typeof KIND_NAMES) =>
  KIND_NAMES[lang][m.kind] + (m.top ? ` + ${TOP_NAMES[lang][m.top]}` : '')

export const hasDoors = (kind: ModuleKind) => ['base', 'sink', 'hob', 'upper', 'tall', 'wardrobe'].includes(kind)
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

/** Дължината, която се чертае: стената или заетото, ако е повече. */
export const span = (d: Drawing) => Math.max(d.wall ?? 0, ...d.items.map(right), 600)

export interface Check { used: number; left: number | null; overlaps: [Module, Module][]; tooTall: Module[] }
export function check(d: Drawing): Check {
  const used = Math.max(0, ...d.items.map(right))
  // Свободното е стената без заетото по пода, където и да са празнините.
  const floor = d.items.filter(onFloor).sort(byX)
  let covered = 0
  let to = 0
  for (const m of floor) { covered += Math.max(0, right(m) - Math.max(to, m.x)); to = Math.max(to, right(m)) }
  const overlaps: [Module, Module][] = []
  d.items.forEach((a, i) => d.items.slice(i + 1).forEach((b) => { if (crossX(a, b) && crossY(a, b)) overlaps.push([a, b]) }))
  return {
    used, overlaps, tooTall: d.items.filter((m) => m.y + m.h > d.ceiling),
    left: d.wall === null ? null : used > d.wall ? d.wall - used : d.wall - covered,
  }
}

/**
 * Местене с пръст. Прескочените съседи се отместват на мястото на преместения, затова редът остава плътен;
 * между съседи елементът може да стои с празнина, а близо до ръб се залепва.
 */
export function move(d: Drawing, id: string, x: number): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const row = d.items.filter((m) => m.id !== id && crossY(m, me)).sort(byX)
  const middle = (m: Module, at = m.x) => at + m.w / 2
  const target = Math.max(0, Math.round(x / 10) * 10)
  const wasLeft = row.filter((m) => middle(m) <= middle(me))
  const isLeft = target > me.x ? row.filter((m) => middle(m) < target + me.w) : row.filter((m) => middle(m) <= target)
  const shift = new Map<string, number>()
  for (const m of isLeft) if (!wasLeft.includes(m)) shift.set(m.id, m.x - me.w)
  for (const m of wasLeft) if (!isLeft.includes(m)) shift.set(m.id, m.x + me.w)
  const at = (m: Module) => shift.get(m.id) ?? m.x
  const from = Math.max(0, ...isLeft.map((m) => at(m) + m.w))
  const others = row.filter((m) => !isLeft.includes(m)).map(at)
  const until = others.length ? Math.min(...others) : d.wall !== null && d.wall - me.w >= from ? d.wall : Infinity
  let place = Math.min(Math.max(target, from), Math.max(from, until - me.w))
  // Залепване до съсед, стена или до ръба на елемент от другия ред.
  const edges = [from, until - me.w, ...d.items.filter((m) => m.id !== id && !row.includes(m)).flatMap((m) => [m.x, right(m) - me.w, right(m), m.x - me.w])]
  const near = edges.filter((e) => e >= from && e <= until - me.w && Math.abs(e - place) <= 50).sort((a, b) => Math.abs(a - place) - Math.abs(b - place))[0]
  if (near !== undefined) place = near
  return d.items.map((m) => (m.id === id ? { ...m, x: place } : shift.has(m.id) ? { ...m, x: Math.max(0, shift.get(m.id)!) } : m))
}

/** С бутон: разменя мястото със съседа, а без съсед отива до стената. */
export function step(d: Drawing, id: string, by: -1 | 1): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const row = d.items.filter((m) => m.id !== id && crossY(m, me)).sort(byX)
  const next = by > 0 ? row.find((m) => m.x >= right(me)) : row.findLast((m) => right(m) <= me.x)
  if (!next) return move(d, id, by > 0 ? Math.max(me.x, (d.wall ?? right(me)) - me.w) : 0)
  return d.items.map((m) => by > 0
    ? m.id === id ? { ...m, x: next.x + next.w - me.w } : m.id === next.id ? { ...m, x: me.x } : m
    : m.id === id ? { ...m, x: next.x } : m.id === next.id ? { ...m, x: right(me) - next.w } : m)
}

/** Смяна на мярка: при друга ширина всичко вдясно в същия ред се отмества с разликата. */
export function resize(d: Drawing, id: string, patch: Partial<Module>): Module[] {
  const me = d.items.find((m) => m.id === id)
  if (!me) return d.items
  const grow = (patch.w ?? me.w) - me.w
  const next = { ...me, ...patch, ...(patch.w !== undefined && { guess: undefined }) }
  return d.items.map((m) => (m.id === id ? next : grow && crossY(m, me) && m.x >= right(me) ? { ...m, x: m.x + grow } : m))
}

/** Нов елемент: горният е над първия долен без шкаф отгоре, другите са след последния. */
export function place(d: Drawing, kind: ModuleKind, id: string): Module {
  const m: Module = { id, kind, x: 0, ...DEFAULTS[kind] }
  if (!onFloor(m)) {
    const free = d.items.filter((f) => onFloor(f) && f.h <= m.y).sort(byX)
      .find((f) => !d.items.some((o) => crossY(o, m) && crossX(o, { ...m, x: f.x, w: f.w })))
    if (free) return { ...m, x: free.x, w: free.w }
  }
  return { ...m, x: Math.max(0, ...d.items.filter((o) => crossY(o, m)).map(right)) }
}

/** Горните застават по ред над долните и взимат ширините им; излишните остават след последния. */
export function alignUpper(d: Drawing): Module[] {
  const upper = d.items.filter((m) => !onFloor(m)).sort(byX)
  if (!upper.length) return d.items
  const floor = d.items.filter((m) => onFloor(m) && m.h <= Math.min(...upper.map((u) => u.y))).sort(byX)
  let end = Math.max(0, ...floor.map(right))
  const next = new Map(upper.map((m, i) => {
    if (floor[i]) return [m.id, { ...m, x: floor[i].x, w: floor[i].w, guess: undefined }]
    end += m.w
    return [m.id, { ...m, x: end - m.w }]
  }))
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
}
export interface DictatedDrawing { wall: number | null; ceiling: number | null; items: DictatedModule[]; missed?: string }

const mm = (v: number | null, min: number, max: number) => {
  const n = v === null ? NaN : Math.round(v * 10)
  return n >= min && n <= max ? n : null
}

/** Подрежда казаното отляво надясно. Познатите пазят мерките и празнините си, освен ако не е казано друго. */
export function applyDictation(d: Drawing, said: DictatedDrawing, newId: () => string): Drawing {
  const old = [...d.items].sort(byX)
  const gapBefore = (m: Module) => m.x - Math.max(0, ...old.filter((o) => o.id !== m.id && crossY(o, m) && o.x < m.x).map(right))
  const used = new Set<string>()
  const rows = said.items.slice(0, 60).map((s) => {
    const known = s.n === null ? undefined : d.items[s.n]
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
    const same = before && bodyOf(before) === kind ? before : undefined
    if (hasDoors(kind) && (s.doors ?? same?.doors) === 'horizontal') m.doors = 'horizontal'
    const leaves = s.leaves ?? (s.doors && s.doors !== (same?.doors ?? 'vertical') ? undefined : same?.leaves)
    if (leaves && leaves >= 1 && leaves <= MAX_LEAVES && (hasDoors(kind) || kind === 'drawers')) m.leaves = Math.round(leaves)
    if (width === null && (!before || (base as Module).guess)) m.guess = true
    return { s, before, m, width }
  })
  const done: Module[] = []
  const put = (m: Module, gap: number) => {
    m.x = Math.max(0, ...done.filter((o) => crossY(o, m)).map(right)) + gap
    done.push(m)
  }
  for (const { s, before, m } of rows) if (onFloor(m)) put(m, mm(s.gap, 0, 10000) ?? (before ? Math.max(0, gapBefore(before)) : 0))
  for (const { s, before, m, width } of rows) {
    if (onFloor(m)) continue
    // Горен, който вече е стоял точно над долен, остава над него и след преместване.
    const under = s.above !== null ? rows[s.above]?.m
      : before && rows.find((r) => r.before && onFloor(r.before) && r.before.x === before.x)?.m
    if (under && onFloor(under) && s.gap === null) {
      if (width === null && (s.above !== null || before?.w === rows.find((r) => r.m === under)?.before?.w)) {
        m.w = under.w
        if (under.guess) m.guess = true
        else delete m.guess
      }
      m.x = under.x
      if (!done.some((o) => crossX(o, m) && crossY(o, m))) { done.push(m); continue }
    }
    put(m, mm(s.gap, 0, 10000) ?? (before ? Math.max(0, gapBefore(before)) : 0))
  }
  return { ...d, wall: mm(said.wall, 300, 30000) ?? d.wall, ceiling: mm(said.ceiling, 1500, 6000) ?? d.ceiling, items: done }
}

/** Плотът върху долните шкафове, които са един до друг. */
export interface Top { x: number; y: number; w: number; h: number; d: number; items: Module[] }
export function countertops(items: Module[]): Top[] {
  const tops: Top[] = []
  for (const m of items.filter((i) => onFloor(i) && i.h >= 700 && i.h <= 1000).sort(byX)) {
    const last = tops.at(-1)
    if (last && right(last) === m.x) {
      last.w += m.w; last.y = Math.max(last.y, m.h); last.d = Math.max(last.d, m.d); last.items.push(m)
    } else tops.push({ x: m.x, y: m.h, w: m.w, h: COUNTER, d: m.d, items: [m] })
  }
  return tops
}
