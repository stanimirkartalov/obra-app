import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useT } from '../i18n'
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
  drawing: 'M3 21V3l18 18zM7 17v-4l4 4zM3 8h2M3 12h2',
  visit: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3M6 12a6 6 0 0 0 12 0M12 18v3',
  quotes: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  money: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9v.01M18 15v.01',
  shopping: 'M3 4h3l3 11h9l3-8H7M10 20h.01M17 20h.01',
  phone: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  company: 'M4 21V6l8-3v18M12 9h8v12M2 21h20M8 9v.01M8 13v.01M8 17v.01M16 13v.01M16 17v.01',
  logo: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01',
  sign: 'M4 20h16M5 15l9-9 3 3-9 9H5z',
  ai: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 17v4M17 19h4',
  backup: 'M12 3v11M8 10l4 4 4-4M4 16v4h16v-4',
  transfer: 'M4 8h14l-4-4M20 16H6l4 4',
  diagnostics: 'M3 12h4l3-7 4 14 3-7h4',
  install: 'M7 3h10v18H7zM11 18h2',
  kind: 'M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4',
  check: 'M5 12l5 5 9-10',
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

/** Сгънатите части на един екран: отворена е най-много една. Помни се коя, докато приложението е отворено. */
const Group = createContext<{ open: string; choose: (id: string) => void; offer: (id: string) => void } | null>(null)
const remembered = new Map<string, string>()

export function Folds({ name = '', start = '', children }: { name?: string; start?: string; children: ReactNode }) {
  const [key] = useState(`${location.hash} ${name}`)
  const [open, setOpen] = useState(remembered.get(key) ?? start)
  const shown = useRef(false)
  useEffect(() => { shown.current = true }, [])
  const choose = (id: string) => { remembered.set(key, id); setOpen(id) }
  // Новодобавената част се отваря сама; при отваряне на екрана решава запомненото.
  const offer = (id: string) => {
    if (shown.current) choose(id)
    else if (!remembered.has(key) && !start) setOpen((now) => now || id)
  }
  return <Group value={{ open, choose, offer }}>{children}</Group>
}

/**
 * Част от екрана, която се отваря и затваря. Обобщението се вижда и когато е затворена.
 * Иконата дава и цвета, за да се познава темата от пръв поглед.
 */
export function Fold({ title, icon, mark, id = icon ?? '', summary, state, open: initial = true, force = false, small = false, children }: {
  title: ReactNode; icon?: IconName; mark?: ReactNode; id?: string; summary?: ReactNode; state?: 'done' | 'next' | undefined
  open?: boolean; force?: boolean; small?: boolean; children: ReactNode
}) {
  const t = useT()
  const group = useContext(Group)
  const [own, setOwn] = useState(initial || force)
  const open = group ? group.open === id : own
  const head = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (group && (initial || force)) group.offer(id) }, [])
  useEffect(() => { if (force) { if (group) group.choose(id); else setOwn(true) } }, [force])
  const toggle = () => {
    if (!group) return setOwn(!own)
    // Другата част се затваря веднага, а натиснатото заглавие остава под пръста.
    const before = head.current!.getBoundingClientRect().top
    flushSync(() => group.choose(open ? '' : id))
    scrollBy({ top: head.current!.getBoundingClientRect().top - before, behavior: 'instant' })
  }
  const Heading = small ? 'h3' : 'h2'
  return (
    <section className={`fold card ${small ? 'small' : ''} ${open ? 'open' : ''}`} data-tone={icon}>
      <Heading>
        <button ref={head} aria-expanded={open} onClick={toggle}>
          {icon && <span className="fold-icon"><Icon name={icon} /></span>}
          {mark}
          <span className="fold-title">{title}{summary != null && summary !== '' && <span className="fold-summary">{summary}</span>}</span>
          {state === 'done' && <span className="fold-done" role="img" aria-label={t('filled')}><Icon name="check" /></span>}
          {state === 'next' && !open && <span className="fold-next">{t('fillIn')}</span>}
          <Icon name="down" />
        </button>
      </Heading>
      <div className="fold-body" inert={!open}><div><Group value={null}>{children}</Group></div></div>
    </section>
  )
}

/** Рядко нужните полета стоят скрити, а заглавието казва кои са. */
export const More = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <details className="more"><summary>{title}<Icon name="down" /></summary><div>{children}</div></details>
)
