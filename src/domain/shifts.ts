import type { DayPart, Shift } from './types'

type Slot = Pick<Shift, 'date' | 'part'>

export const overlaps = (a: DayPart | undefined, b: DayPart | undefined) => !a || !b || a === b
export const otherHalf = (p: DayPart): DayPart => (p === 'am' ? 'pm' : 'am')

/** Свободното в деня: null е целият ден, 'none' е нищо. */
export function freeIn(date: string, taken: Slot[]): DayPart | null | 'none' {
  const parts = taken.filter((s) => s.date === date).map((s) => s.part)
  if (parts.length === 0) return null
  if (parts.some((p) => !p) || new Set(parts).size > 1) return 'none'
  return otherHalf(parts[0]!)
}

/** Кога може да се сложи обектът във всеки от дните; заетите дни се връщат отделно и не се пипат. */
export function fitDays(dates: string[], part: DayPart | undefined, taken: Slot[]): { add: Slot[]; busy: string[] } {
  const add: Slot[] = []
  const busy: string[] = []
  for (const date of dates) {
    const free = freeIn(date, taken)
    if (free === 'none') busy.push(date)
    else if (free === null) add.push(part ? { date, part } : { date })
    else add.push({ date, part: free })
  }
  return { add, busy }
}

/** Дните, в които два обекта на един работник се застъпват. */
export function clashes(shifts: Slot[]): string[] {
  const bad = new Set<string>()
  shifts.forEach((a, i) => shifts.slice(i + 1).forEach((b) => { if (a.date === b.date && overlaps(a.part, b.part)) bad.add(a.date) }))
  return [...bad].sort()
}

/** По дата, а в деня първо сутринта. */
export const byTime = (a: Slot, b: Slot) =>
  a.date.localeCompare(b.date) || Number(a.part === 'pm') - Number(b.part === 'pm')

export const WORKER_COLORS = 10

/** Цветът на всеки работник: записаният, а без записан първият най-малко използван. */
export function workerColors(workers: { id: string; color?: number }[]): Map<string, number> {
  const result = new Map<string, number>()
  const used = Array<number>(WORKER_COLORS).fill(0)
  const give = (id: string, color: number) => { result.set(id, color); used[color]++ }
  for (const w of workers) if (w.color !== undefined && used[w.color] !== undefined) give(w.id, w.color)
  for (const w of [...workers].sort((a, b) => a.id.localeCompare(b.id)))
    if (!result.has(w.id)) give(w.id, used.indexOf(Math.min(...used)))
  return result
}
