import { catalanName } from './samplePrices'
import { guessSurface, roomSurface, sumSurface } from './surface'
import type { PriceItem, QuoteLine, Room, Surface, Unit } from './types'

/** Какво е чул изкуственият интелект. Без цени и без сметки: тях ги прави lineFromDictation. */
export interface DictatedItem {
  /** Номер в ценовата листа или null, ако дейността я няма там. */
  price: number | null
  nameBg: string
  nameEs: string
  nameCa: string
  /** Изречената мярка, а ако не е казана, тази от листата. */
  unit: Unit
  /** Само изречено число. */
  quantity: number | null
  /** Номера на изречените помещения. */
  rooms: number[]
  surface: Surface | null
}

const MAX_QTY = 100_000

/** Цената и имената идват от листата. Каквото не е сигурно, остава празно и спира одобряването. */
export function lineFromDictation(item: DictatedItem, prices: PriceItem[], rooms: Room[]): Omit<QuoteLine, 'id'> {
  const price = item.price === null ? undefined : prices[item.price]
  const line: Omit<QuoteLine, 'id'> = price
    ? { nameBg: price.nameBg, nameEs: price.nameEs, nameCa: catalanName(price), unit: price.unit, qty: null, material: price.material, labor: price.labor }
    : { nameBg: item.nameBg.trim(), nameEs: item.nameEs.trim(), nameCa: item.nameCa.trim(), unit: item.unit, qty: null, material: null, labor: null }

  const { quantity } = item
  const spoken = quantity !== null && quantity > 0 && quantity <= MAX_QTY ? Math.round(quantity * 100) : null
  // „20 линейни метра“ за дейност на квадрат не е 20 m².
  if (spoken && item.unit === line.unit) line.qty = spoken

  const said = rooms.filter((_, i) => item.rooms.includes(i))
  if (line.unit === 'm2' && said.length) {
    const surface = item.surface ?? guessSurface(line)
    const known = said.filter((r) => roomSurface(r, surface) !== null)
    line.surface = surface
    line.roomIds = known.map((r) => r.id)
    // Ако за някое помещение няма площ, сборът би бил по-малък от истинския.
    if (quantity === null && known.length === said.length) line.qty = sumSurface(rooms, line.roomIds, surface)
  }
  return line
}
