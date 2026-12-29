import { materialCost } from './materials'
import type { Bought, Material, Quote } from './types'

export interface ShoppingItem {
  /** Еднаквите материали от различни дейности са един ред; затова може да са няколко. */
  parts: { id: string; qty: number }[]
  material: Material
  need: number
  /** Колко още трябва да се купи. */
  left: number
  /** Цена на цялото количество; null, ако за някой няма цена. */
  cost: number | null
}

export interface ShoppingList {
  items: ShoppingItem[]
  /** Дейности с пари за материал, но без списък: кодът не може да знае какво да се купи. */
  unlisted: { id: string; nameBg: string; nameEs: string }[]
}

const key = (m: Material) =>
  [(m.nameBg.trim() || m.nameEs.trim()).toLowerCase(), m.unit, m.size ?? '', m.size === null ? '' : m.sizeUnit].join('|')

/**
 * Какво да се купи по одобрените оферти. Купеното се помни като количество, затова
 * ако офертата се смени и трябва повече, редът се връща с разликата.
 */
export function shoppingList(quotes: Quote[], bought: Bought[]): ShoppingList {
  const have = new Map(bought.map((b) => [b.id, b.qty]))
  const items = new Map<string, ShoppingItem>()
  const unlisted: ShoppingList['unlisted'] = []
  for (const line of quotes.filter((q) => q.approved).flatMap((q) => q.lines)) {
    const materials = (line.materials ?? []).filter((m) => m.qty && (m.nameBg.trim() || m.nameEs.trim()))
    if (!materials.length && line.material) unlisted.push({ id: line.id, nameBg: line.nameBg, nameEs: line.nameEs })
    for (const m of materials) {
      const qty = m.qty!
      const cost = materialCost(m)
      const old = items.get(key(m)) ?? { parts: [], material: m, need: 0, left: 0, cost: 0 }
      items.set(key(m), {
        parts: [...old.parts, { id: m.id, qty }],
        material: old.material,
        need: old.need + qty,
        left: old.left + Math.max(0, qty - (have.get(m.id) ?? 0)),
        cost: old.cost === null || cost === null ? null : old.cost + cost,
      })
    }
  }
  return { items: [...items.values()], unlisted }
}
