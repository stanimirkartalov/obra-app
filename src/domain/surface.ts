import { divRound } from './quote'
import type { QuoteLine, Room, Surface } from './types'

export const DEFAULT_HEIGHT = 250

/** Без измерена обиколка стаята се приема за квадратна: 4 × √площ. За дълги стаи това е по-малко от истинското. */
export const isEstimated = (room: Room, surface: Surface) => surface !== 'floor' && !room.perimeter

/** Площ в стотни от m² или null, ако няма от какво да се сметне. Врати и прозорци не се вадят. */
export function roomSurface(room: Room, surface: Surface): number | null {
  if (surface === 'floor') return room.area || null
  const perimeter = room.perimeter || (room.area ? Math.round(40 * Math.sqrt(room.area)) : 0)
  if (!perimeter) return null
  const walls = divRound(perimeter * (room.height || DEFAULT_HEIGHT), 100)
  if (surface === 'walls') return walls
  return room.area ? walls + room.area : null
}

export const sumSurface = (rooms: Room[], ids: string[], surface: Surface): number =>
  rooms.reduce((sum, r) => sum + (ids.includes(r.id) ? (roomSurface(r, surface) ?? 0) : 0), 0)

/** Предложение според името; майсторът може да го смени. */
export function guessSurface(line: Pick<QuoteLine, 'nameBg' | 'nameEs'>): Surface {
  const name = `${line.nameBg} ${line.nameEs}`.toLowerCase()
  if (/шпакл|боядис|мазилка|alisado|pintura|enlucido/.test(name)) return 'wallsCeiling'
  if (/стенни|фаянс|alicatado/.test(name)) return 'walls'
  return 'floor'
}
