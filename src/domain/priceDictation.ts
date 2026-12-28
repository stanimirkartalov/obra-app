import type { PriceItem, Unit } from './types'

/** Какво е чул изкуственият интелект. Числата са само изречените, в евро за единица. */
export interface DictatedPrice {
  /** Номер на същата дейност в ценоразписа или null за нова. */
  known: number | null
  nameBg: string
  nameEs: string
  nameCa: string
  category: string
  unit: Unit | null
  labor: number | null
  /** 0 само ако е казано, че няма материал. */
  material: number | null
  /** Обща цена за труд и материал. */
  total: number | null
}

export type PriceDraft = Omit<PriceItem, 'material' | 'labor'> & { material: number | null; labor: number | null }
export interface PriceChange {
  item: PriceDraft
  /** Записаната досега дейност, ако диктовката сменя нейните цени. */
  old?: PriceItem
  unitMissing: boolean
}

const MAX = 1_000_000
const cents = (v: number | null) => (v !== null && v >= 0 && v <= MAX ? Math.round(v * 100) : null)

/** Неизреченото при позната дейност остава както е, освен ако мярката е друга. При нова остава празно. */
export function priceFromDictation(said: DictatedPrice, prices: PriceItem[], id: string): PriceChange {
  const old = said.known === null ? undefined : prices[said.known]
  let material = cents(said.material)
  let labor = cents(said.labor)
  const total = cents(said.total)
  if (total !== null) {
    // „Общо 30, от тях 20 труд“. Само общата цена не стига, за да се раздели.
    if (material === null && labor !== null && labor <= total) material = total - labor
    else if (labor === null && material !== null && material <= total) labor = total - material
  } else if (old && (said.unit ?? old.unit) === old.unit) {
    material ??= old.material
    labor ??= old.labor
  }
  const unit = said.unit ?? old?.unit
  const nameEs = said.nameEs.trim()
  return {
    item: old ? { ...old, unit: unit!, material, labor } : {
      id, code: '', category: said.category.trim(), nameBg: said.nameBg.trim() || nameEs, nameEs, nameCa: said.nameCa.trim(),
      unit: unit ?? 'm2', material, labor,
    },
    old,
    unitMissing: !unit,
  }
}

export const isReady = ({ item, unitMissing }: PriceChange) =>
  !unitMissing && !!item.nameEs && item.material !== null && item.labor !== null

/** Следващият свободен код в групата, например PIN-03 след PIN-02. */
export function nextCode(category: string, items: { code: string; category: string }[]): string {
  const same = items.filter((i) => category && i.category.trim().toLowerCase() === category.trim().toLowerCase())
  const prefix = same.map((i) => /^(.*?)\d+$/.exec(i.code)?.[1]).find((p) => p !== undefined) ?? 'ACT-'
  const used = items.filter((i) => i.code.startsWith(prefix)).map((i) => i.code.slice(prefix.length)).filter((n) => /^\d{1,9}$/.test(n))
  return prefix + String(Math.max(0, ...used.map(Number)) + 1).padStart(Math.max(2, ...used.map((n) => n.length)), '0')
}
