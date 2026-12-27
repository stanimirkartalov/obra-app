const MAX = 1_000_000_000 // 10 000 000,00

/**
 * Чете число с най-много два знака след запетаята и връща стотни.
 * Приема „12,5", „12.5", „1.234,56" и „1,234.56". Двусмисленото „1.234" се отказва.
 */
export function parseHundredths(input: string): number | null {
  const s = input.replace(/[\s\u00a0€]/g, '')
  const m =
    /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s) ??
    /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))$/.exec(s) ??
    /^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))$/.exec(s)
  if (!m) return null
  const value = Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return value <= MAX ? value : null
}

/** Стойност за поле за въвеждане: 1250 → „12,5". */
export function toInput(value: number | null): string {
  if (value === null) return ''
  const frac = String(value % 100).padStart(2, '0').replace(/0+$/, '')
  return Math.floor(value / 100) + (frac ? ',' + frac : '')
}

const money = new Intl.NumberFormat('es-ES', {
  style: 'currency', currency: 'EUR', useGrouping: 'always' as never,
})
const decimal = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 2, useGrouping: 'always' as never,
})

export const formatMoney = (cents: number) => money.format(cents / 100)
export const formatQty = (hundredths: number) => decimal.format(hundredths / 100)
