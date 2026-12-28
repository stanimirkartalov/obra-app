import { divRound, lineTotals } from './quote'
import type { Material, MessageLang, Quote, QuoteLine } from './types'

export type MaterialTemplate = Omit<Material, 'id' | 'qty'>
const known = (nameBg: string, nameEs: string, nameCa: string, unit: Material['unit'], sizeUnit: Material['sizeUnit'] = 'm2'): MaterialTemplate =>
  ({ nameBg, nameEs, nameCa, unit, price: null, size: null, sizeUnit })

/** Чести материали с готов превод. Цени няма нарочно: репозиторито е публично. */
export const COMMON_MATERIALS: MaterialTemplate[] = [
  known('Боя латекс', 'Pintura plástica', 'Pintura plàstica', 'bucket', 'l'),
  known('Грунд', 'Imprimación', 'Imprimació', 'bucket', 'l'),
  known('Разредител', 'Disolvente', 'Dissolvent', 'l'),
  known('Четка за боя', 'Brocha', 'Brotxa', 'ud'),
  known('Валяк', 'Rodillo', 'Corró', 'ud'),
  known('Предпазен найлон', 'Plástico protector', 'Plàstic protector', 'roll'),
  known('Хартиено тиксо', 'Cinta de carrocero', 'Cinta de pintor', 'roll', 'ml'),
  known('Шкурка', 'Papel de lija', 'Paper de vidre', 'ud'),
  known('Шпакловъчна смес', 'Masilla para alisar', 'Massilla per allisar', 'sack', 'kg'),
  known('Ламиниран паркет', 'Parqué laminado', 'Parquet laminat', 'pack'),
  known('Подложка за паркет', 'Base aislante para parqué', 'Base aïllant per a parquet', 'roll'),
  known('Первази', 'Rodapié', 'Sòcol', 'ml'),
  known('Плочки', 'Baldosas', 'Rajoles', 'pack'),
  known('Лепило за плочки', 'Cemento cola', 'Ciment cola', 'sack', 'kg'),
  known('Фугираща смес', 'Mortero para juntas', 'Morter per a juntes', 'sack', 'kg'),
  known('Гипсокартон', 'Placa de yeso laminado', 'Placa de guix laminat', 'ud'),
  known('Силикон', 'Silicona', 'Silicona', 'ud'),
  known('Винтове', 'Tornillos', 'Cargols', 'pack', 'ud'),
]

const key = (m: { nameBg: string; nameEs: string }) => (m.nameBg.trim() || m.nameEs.trim()).toLowerCase()

/** Честите и вече ползваните материали, с последно въведената цена и опаковка. */
export function knownMaterials(quotes: Quote[]): MaterialTemplate[] {
  const all = new Map(COMMON_MATERIALS.map((m) => [key(m), m]))
  for (const quote of quotes.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)))
    for (const { id: _, qty: __, ...m } of quote.lines.flatMap((l) => l.materials ?? []))
      if (key(m)) all.set(key(m), m)
  return [...all.values()]
}

export const materialName = (m: Material, lang: MessageLang) => (lang === 'ca' ? (m.nameCa ?? '') : m.nameEs)

export const materialCost = (m: Material) =>
  m.qty === null || m.price === null ? null : divRound(m.qty * m.price, 100)

/** Списъкът обяснява сумата за материал на реда, но не я променя. rest е непосоченото в списъка. */
export function lineMaterials(line: QuoteLine): { listed: number; rest: number } {
  const listed = (line.materials ?? []).reduce((sum, m) => sum + (materialCost(m) ?? 0), 0)
  return { listed, rest: (lineTotals(line)?.material ?? 0) - listed }
}

/** Най-ниската цена на материала за единица, която покрива списъка. */
export function priceFromList(line: QuoteLine): number | null {
  if (!line.qty || !line.materials?.length) return null
  const { listed } = lineMaterials(line)
  return Math.ceil((listed * 100) / line.qty)
}

/** Цели опаковки, в стотни. Без фира. */
export const packsFor = (area: number, size: number) => Math.ceil(area / size) * 100

/** Списъците могат да се покажат на клиента: всичко е попълнено и не надхвърля сумата за материал. */
export const materialsReady = (quote: Quote) =>
  quote.lines.every((l) => !l.materials?.length || (lineMaterials(l).rest >= 0 &&
    l.materials.every((m) => materialName(m, quote.lang ?? 'es').trim() && m.qty && m.price !== null)))
