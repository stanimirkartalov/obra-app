import { useContext, type ReactNode } from 'react'
import { addDays, formatDate, monthGrid, shiftMonth, weekOf } from '../domain/quote'
import { LangContext, useT } from '../i18n'
import { useToday } from './common'

/** Дни за докосване: месец (month е първият му ден) или две седмици (month е понеделник). */
export function Calendar({ month, onMonth, onPick, isOn, mark, markLabel, extra, className = '', fortnight = false, children }: {
  month: string; onMonth: (month: string) => void; onPick: (date: string) => void; isOn: (date: string) => boolean
  mark?: (date: string) => number; markLabel?: string; extra?: (date: string) => ReactNode; className?: string; fortnight?: boolean; children?: ReactNode
}) {
  const t = useT()
  const lang = useContext(LangContext)
  const today = useToday()
  const grid = fortnight ? [...weekOf(month), ...weekOf(addDays(month, 7))] : monthGrid(month)
  const step = (by: number) => onMonth(fortnight ? addDays(month, 14 * by) : shiftMonth(month, by))
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  const name = (iso: string, weekday: 'short' | 'long') => format(iso, { weekday })
  return (
    <div className={`calendar ${className}`}>
      <div className="title-row week-nav">
        <button aria-label={t(fortnight ? 'prevWeeks' : 'prevMonth')} onClick={() => step(-1)}>‹</button>
        <strong className="day-title">{fortnight ? `${format(month, { day: 'numeric', month: 'short' })} – ${format(grid[13], { day: 'numeric', month: 'short' })}` : format(month, { month: 'long', year: 'numeric' })}</strong>
        <button aria-label={t(fortnight ? 'nextWeeks' : 'nextMonth')} onClick={() => step(1)}>›</button>
      </div>
      <div className="days">
        {grid.slice(0, 7).map((d) => <span key={d} aria-hidden="true">{name(d, 'short')}</span>)}
        {grid.map((d) => {
          const count = mark?.(d) ?? 0
          return (
            <button key={d} aria-pressed={isOn(d)} className={`${d === today ? 'today' : ''} ${fortnight || d.slice(0, 7) === month.slice(0, 7) ? '' : 'other'}`}
              onClick={() => onPick(d)} aria-label={`${name(d, 'long')} ${formatDate(d)}${count ? `, ${markLabel}: ${count}` : ''}`}>
              {Number(d.slice(8))}{extra && <span className="day-extra">{extra(d)}</span>}
            </button>
          )
        })}
      </div>
      {children}
    </div>
  )
}
