export type DeadlineLevel = 'ok' | 'half' | 'late'
export interface Deadline {
  /** Дни до крайната дата: 0 е днес, отрицателно е просрочено. */
  daysLeft: number
  level: DeadlineLevel
}

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000

/** Жълто от половината време нататък, червено при 30% или по-малко остатък. */
export function deadline(start: string, end: string, today: string): Deadline | null {
  const total = dayNumber(end) - dayNumber(start)
  if (!(total >= 0)) return null
  const daysLeft = dayNumber(end) - dayNumber(today)
  const level =
    daysLeft > total ? 'ok'
    : daysLeft * 100 <= total * 30 ? 'late'
    : daysLeft * 100 <= total * 50 ? 'half'
    : 'ok'
  return { daysLeft, level }
}
