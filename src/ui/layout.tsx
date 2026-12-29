import { useEffect, useState, type ReactNode } from 'react'
import { COFFEE_ART } from './worker'

const ICONS = {
  sites: 'M3 11 12 4l9 7M6 9v11h12V9M10 20v-6h4v6',
  clients: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 7 0 0 1 16 0',
  team: 'M3 17h18M5 17v-2a7 7 0 0 1 14 0v2M10 8V5h4v3',
  prices: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  deadline: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  rooms: 'M4 4h16v16H4zM4 12h8M12 4v16',
  photos: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  visit: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3M6 12a6 6 0 0 0 12 0M12 18v3',
  quotes: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  money: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9v.01M18 15v.01',
  shopping: 'M3 4h3l3 11h9l3-8H7M10 20h.01M17 20h.01',
  phone: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  down: 'M6 9l6 6 6-6',
}
export type IconName = keyof typeof ICONS

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
)

/** Бобърът пие кафе, докато се чака. */
export const Working = ({ children }: { children: ReactNode }) => (
  <div className="working" role="status">
    <span className="coffee" dangerouslySetInnerHTML={{ __html: COFFEE_ART }} />
    <span>{children}</span>
  </div>
)

/** Лента най-горе: чий е обектът и какво е състоянието му. */
export function Hero({ eyebrow, title, subtitle, children }: {
  eyebrow: string; title: string; subtitle?: string; children?: ReactNode
}) {
  return (
    <header className="hero">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      {children && <div className="hero-row">{children}</div>}
    </header>
  )
}

/** Част от екрана, която се отваря и затваря. Обобщението се вижда и когато е затворена. */
export function Fold({ title, icon, summary, open: initial = true, force = false, small = false, children }: {
  title: ReactNode; icon?: IconName; summary?: ReactNode; open?: boolean; force?: boolean; small?: boolean; children: ReactNode
}) {
  const [open, setOpen] = useState(initial || force)
  useEffect(() => { if (force) setOpen(true) }, [force])
  const Heading = small ? 'h3' : 'h2'
  return (
    <section className={`fold card ${small ? 'small' : ''}`}>
      <Heading>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          {icon && <span className="fold-icon"><Icon name={icon} /></span>}
          <span className="fold-title">{title}{summary && <span className="fold-summary">{summary}</span>}</span>
          <Icon name="down" />
        </button>
      </Heading>
      <div className="fold-body" inert={!open}><div>{children}</div></div>
    </section>
  )
}
