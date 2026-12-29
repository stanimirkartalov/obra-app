/** Име с час: ново копие никога не презаписва старо, защото прекъснат запис би повредил и двете. */
export function copyName(now: Date, device: string): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `obra-app-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}-${device}.obra.json`
}

const DAYS = 5
const day = (name: string) => name.slice('obra-app-'.length, 'obra-app-2027-01-01'.length)

/** Кои от готовите копия вече не трябват: пази се последното от всеки от последните пет дни с промени. */
export function expired(names: string[]): string[] {
  const newest = new Map<string, string>()
  for (const name of names.toSorted()) newest.set(day(name), name)
  const keep = new Set([...newest.values()].slice(-DAYS))
  return names.filter((n) => !keep.has(n))
}

const MINUTE = 60_000

/** Копие се прави само при нови промени, след като въвеждането е спряло за малко, и не прекалено често. */
export function isDue({ now, changed, last, leaving, daily }: {
  now: number; changed: number; last: number; leaving: boolean; daily: boolean
}): boolean {
  if (changed <= last) return false
  if (daily) return now - last >= 20 * 60 * MINUTE && now - changed >= MINUTE
  return leaving ? now - last >= 5 * MINUTE : now - last >= 30 * MINUTE && now - changed >= MINUTE
}
