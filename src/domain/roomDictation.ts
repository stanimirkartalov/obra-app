import { divRound } from './quote'
import { DEFAULT_HEIGHT } from './surface'
import type { Room, RoomKind } from './types'

/** Какво е чул изкуственият интелект, в метри и квадратни метри. Площ от размери смята кодът. */
export interface DictatedRoom {
  kind: RoomKind
  name: string
  area: number | null
  length: number | null
  width: number | null
  perimeter: number | null
  height: number | null
}

export interface RoomChange {
  room: Room
  /** true, ако допълва вече въведено помещение, а не добавя ново. */
  fills: boolean
}

const MAX = 10_000
const hundredths = (v: number | null) => (v !== null && v > 0 && v <= MAX ? Math.round(v * 100) || null : null)
const key = (r: { kind: RoomKind; name: string }) => `${r.kind} ${r.name.trim().toLowerCase()}`

export function roomsFromDictation(items: DictatedRoom[], rooms: Room[], newId: () => string): RoomChange[] {
  const lastHeight = rooms.at(-1)?.height ?? DEFAULT_HEIGHT
  return items.map((item) => {
    const length = hundredths(item.length)
    const width = hundredths(item.width)
    const sides = length && width ? { area: divRound(length * width, 100), perimeter: 2 * (length + width) } : null
    const area = hundredths(item.area) ?? sides?.area ?? null
    const perimeter = hundredths(item.perimeter) ?? sides?.perimeter ?? null
    const height = hundredths(item.height)

    // „Коридорът е 7 квадрата“ допълва празния коридор. Въведена площ или обиколка никога не се сменя.
    const same = rooms.filter((r) => key(r) === key(item))
    const [old] = same
    if (same.length === 1 && items.filter((i) => key(i) === key(item)).length === 1) {
      const free = (now: number | null | undefined, said: number | null) => !said || !now || now === said
      const adds = (area && !old.area) || (perimeter && !old.perimeter)
      if (adds && free(old.area, area) && free(old.perimeter, perimeter)) {
        return { fills: true, room: { ...old, area: old.area || area, perimeter: old.perimeter || perimeter, height: height ?? old.height } }
      }
    }
    return { fills: false, room: { id: newId(), kind: item.kind, name: item.name.trim(), area, notes: '', perimeter, height: height ?? lastHeight } }
  })
}

/** Прилага избраното върху текущите помещения; каквото междувременно е въведено на ръка, остава. */
export function applyRooms(rooms: Room[], changes: RoomChange[]): Room[] {
  const fills = new Map(changes.filter((c) => c.fills).map((c) => [c.room.id, c.room]))
  return [
    ...rooms.map((r) => {
      const said = fills.get(r.id)
      return said ? { ...r, area: r.area || said.area, perimeter: r.perimeter || said.perimeter, height: said.height } : r
    }),
    ...changes.filter((c) => !c.fills).map((c) => c.room),
  ]
}
