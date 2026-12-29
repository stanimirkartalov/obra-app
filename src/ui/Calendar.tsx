import { useContext, type ReactNode } from 'react'
import { formatDate, monthGrid, shiftMonth } from '../domain/quote'
import { LangContext, useT } from '../i18n'
import { useToday } from './common'

/** Месец с дни за докосване. month е първият му ден. */
export function Calendar({ month, onMonth, onPick, isOn, mark, markLabel, extra, className = '', children }: {
  month: string; onMonth: (month: string) => void; onPick: (date: string) => void; isOn: (date: string) => boolean
  mark?: (date: string) => number; markLabel?: string; extra?: (date: string) => ReactNode; className?: string; children?: ReactNode
}) {
  const t = useT()
  const lang = useContext(LangContext)
  const today = useToday()
  const grid = monthGrid(month)
  const name = (iso: string, weekday: 'short' | 'long') =>
    new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  return (
    <div className={`calendar ${className}`}>
      <div className="title-row week-nav">
        <button aria-label={t('prevMonth')} onClick={() => onMonth(shiftMonth(month, -1))}>‹</button>
        <strong className="day-title">{new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}T00:00:00Z`))}</strong>
        <button aria-label={t('nextMonth')} onClick={() => onMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="days">
        {grid.slice(0, 7).map((d) => <span key={d} aria-hidden="true">{name(d, 'short')}</span>)}
        {grid.map((d) => {
          const count = mark?.(d) ?? 0
          return (
            <button key={d} aria-pressed={isOn(d)} className={`${d === today ? 'today' : ''} ${d.slice(0, 7) === month.slice(0, 7) ? '' : 'other'}`}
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
