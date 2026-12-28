import { parseHundredths, toInput } from './number'
import { UNITS, type PriceItem, type Unit } from './types'

export type CsvRow = Omit<PriceItem, 'id'>
export type CsvErrorCode =
  | 'empty' | 'columns' | 'quotes' | 'code' | 'duplicate' | 'name' | 'unit' | 'price'
export interface CsvError { line: number; code: CsvErrorCode }

const COLUMNS = ['code', 'category', 'name_bg', 'name_es', 'unit', 'material', 'labor'] as const
/** По желание, за да стават и по-стари файлове. */
const CATALAN = 'name_ca'

const UNIT_ALIASES: Record<string, Unit> = {
  'm²': 'm2', 'м2': 'm2', 'м²': 'm2', 'м': 'ml', 'л.м': 'ml', m: 'ml',
  u: 'ud', 'бр': 'ud', 'бр.': 'ud', 'ч': 'h', 'час': 'h', 'общо': 'pa', 'к-т': 'pa', 'p.a.': 'pa',
}

function split(text: string, sep: string): { cells: string[]; line: number }[] | null {
  const rows: { cells: string[]; line: number }[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  const endRow = () => {
    cells.push(cell)
    if (cells.some((c) => c.trim())) rows.push({ cells: cells.map((c) => c.trim()), line: start })
    cells = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\n') line++
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (ch === sep) { cells.push(cell); cell = '' }
    else if (ch === '\n') { endRow(); start = line }
    else if (ch !== '\r') cell += ch
  }
  endRow()
  return quoted ? null : rows
}

/** Връща или всички редове, или списък с грешки; никога частичен импорт. */
export function parsePriceCsv(input: string): { rows: CsvRow[]; errors: CsvError[] } {
  const text = input.replace(/^\uFEFF/, '')
  const head = text.trimStart().split('\n', 1)[0]
  const sep = [';', '\t', ','].find((s) => head.includes(s)) ?? ';'
  const table = split(text, sep)
  if (!table) return { rows: [], errors: [{ line: 1, code: 'quotes' }] }
  if (table.length < 2) return { rows: [], errors: [{ line: 1, code: 'empty' }] }

  const header = table[0].cells.map((c) => c.toLowerCase())
  const index = COLUMNS.map((c) => header.indexOf(c))
  if (index.includes(-1)) return { rows: [], errors: [{ line: table[0].line, code: 'columns' }] }

  const catalan = header.indexOf(CATALAN)
  const rows: CsvRow[] = []
  const errors: CsvError[] = []
  const seen = new Set<string>()
  for (const { cells, line } of table.slice(1)) {
    const fail = (code: CsvErrorCode) => errors.push({ line, code })
    if (cells.length !== header.length) { fail('columns'); continue }
    const [code, category, nameBg, nameEs, rawUnit, rawMaterial, rawLabor] =
      index.map((i) => cells[i])
    const lower = rawUnit.toLowerCase()
    const unit = UNITS.find((u) => u === lower) ?? UNIT_ALIASES[lower]
    const material = parseHundredths(rawMaterial)
    const labor = parseHundredths(rawLabor)
    if (!code) fail('code')
    else if (seen.has(code)) fail('duplicate')
    seen.add(code)
    if (!nameEs) fail('name')
    if (!unit) fail('unit')
    if (material === null || labor === null) fail('price')
    if (unit && material !== null && labor !== null)
      rows.push({ code, category, nameBg: nameBg || nameEs, nameEs, unit, material, labor,
        ...(catalan >= 0 && cells[catalan] ? { nameCa: cells[catalan] } : {}) })
  }
  return errors.length ? { rows: [], errors } : { rows, errors }
}

export function toPriceCsv(items: CsvRow[]): string {
  const q = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s)
  const lines = items.map((i) =>
    [i.code, i.category, i.nameBg, i.nameEs, i.unit, toInput(i.material), toInput(i.labor), i.nameCa ?? '']
      .map(q).join(';'))
  return '\uFEFF' + [[...COLUMNS, CATALAN].join(';'), ...lines].join('\r\n') + '\r\n'
}
