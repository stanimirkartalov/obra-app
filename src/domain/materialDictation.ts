import type { MaterialTemplate } from './materials'
import type { Material } from './types'

/** Какво е чул изкуственият интелект. Числата са само изречените, в евро и в мярката на опаковката. */
export interface DictatedMaterial {
  /** Номер в списъка с познати материали или null. */
  known: number | null
  nameBg: string
  nameEs: string
  nameCa: string
  unit: Material['unit']
  quantity: number | null
  /** Цена за една бройка. */
  price: number | null
  /** Обща цена за цялото количество, ако е казана тя. */
  total: number | null
  size: number | null
  sizeUnit: Material['sizeUnit'] | null
}

const MAX = 100_000
const hundredths = (v: number | null) => (v !== null && v > 0 && v <= MAX ? Math.round(v * 100) || null : null)

/** Изреченото е с предимство; липсващата цена и опаковка се взимат от последния път, ако видът е същият. */
export function materialFromDictation(item: DictatedMaterial, known: MaterialTemplate[]): Omit<Material, 'id'> {
  const found = item.known === null ? undefined : known[item.known]
  const last = found?.unit === item.unit ? found : undefined
  const qty = hundredths(item.quantity)
  const total = hundredths(item.total)
  // „Две кофи за 90 евро общо“: само ако се дели точно, иначе сборът няма да е изреченият.
  const each = total && qty && (total * 100) % qty === 0 ? (total * 100) / qty : null
  const price = hundredths(item.price) ?? (total ? each : (last?.price ?? null))
  const size = hundredths(item.size)
  return {
    nameBg: found?.nameBg ?? item.nameBg.trim(), nameEs: found?.nameEs ?? item.nameEs.trim(), nameCa: found?.nameCa || item.nameCa.trim(),
    unit: item.unit, qty, price,
    size: size && item.sizeUnit ? size : (last?.size ?? null),
    sizeUnit: (size && item.sizeUnit) || found?.sizeUnit || 'm2',
  }
}
