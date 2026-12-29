import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { EntityTable, UpdateSpec } from 'dexie'
import { parseHundredths, toInput } from '../domain/number'
import { todayIso } from '../domain/quote'
import { UNITS, type Unit } from '../domain/types'
import { LangContext, useT, type Lang } from '../i18n'

const UNIT_LABEL: Record<Lang, Record<Unit, string>> = {
  bg: { m2: 'м²', ml: 'л.м', ud: 'бр.', h: 'час', pa: 'общо' },
  es: { m2: 'm²', ml: 'ml', ud: 'ud', h: 'h', pa: 'p.a.' },
}
/** Мерките в екраните следват езика; в PDF винаги са испански (src/pdf.ts). */
export function useUnit() {
  const lang = useContext(LangContext)
  return (unit: Unit) => UNIT_LABEL[lang][unit]
}

/**
 * Зарежда запис веднъж и записва всяка промяна веднага.
 * Ползва update, а не put, за да не презапише чужди полета и да не върне изтрит запис.
 */
export function useRecord<T extends object, K extends keyof T>(table: EntityTable<T, K>, id: string) {
  const [value, setValue] = useState<T | null>()
  const ref = useRef<T | null>(null)
  useEffect(() => {
    let live = true
    setValue(undefined)
    table.get(id as never).then((v) => {
      if (!live) return
      ref.current = v ?? null
      setValue(ref.current)
    })
    return () => { live = false }
  }, [table, id])
  /** Функция получава текущия запис; нужна е след изчакване, когато той може вече да е променен. */
  const update = (change: Partial<T> | ((current: T) => Partial<T>)) => {
    if (!ref.current) return
    const patch = typeof change === 'function' ? change(ref.current) : change
    ref.current = { ...ref.current, ...patch }
    setValue(ref.current)
    void table.update(id as never, patch as UpdateSpec<never>)
  }
  return [value, update] as const
}

/** Днешната дата; обновява се, когато приложението се отвори отново на другия ден. */
export function useToday() {
  const [today, setToday] = useState(todayIso())
  useEffect(() => {
    const refresh = () => setToday(todayIso())
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  return today
}

export function TeamTabs({ active }: { active: 'team' | 'week' }) {
  const t = useT()
  return (
    <div className="tabs">
      <a href="#/team" aria-current={active === 'team' ? 'page' : undefined}>{t('workers')}</a>
      <a href="#/week" aria-current={active === 'week' ? 'page' : undefined}>{t('schedule')}</a>
    </div>
  )
}

export function Field({ label, children, error, className = '' }: {
  label: string; children: (id: string) => ReactNode; error?: string; className?: string
}) {
  const id = useId()
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {error && <small className="error" role="alert">{error}</small>}
    </div>
  )
}

export function Text({ label, value, onChange, type = 'text', multiline, className }: {
  label: string; value: string; onChange: (v: string) => void
  type?: string; multiline?: boolean; className?: string
}) {
  return (
    <Field label={label} className={className}>
      {(id) => multiline
        ? <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

/** Число в стотни. Невалиден текст дава null, за да не остане тихо старата стойност. */
export function Decimal({ label, value, onChange }: {
  label: string; value: number | null; onChange: (v: number | null) => void
}) {
  const t = useT()
  const [text, setText] = useState(toInput(value))
  const sent = useRef(value)
  useEffect(() => {
    if (value !== sent.current) { sent.current = value; setText(toInput(value)) }
  }, [value])
  return (
    <Field label={label} error={text.trim() && value === null ? t('badNumber') : undefined}>
      {(id) => (
        <input id={id} inputMode="decimal" autoComplete="off" value={text}
          onChange={(e) => {
            setText(e.target.value)
            sent.current = parseHundredths(e.target.value)
            onChange(sent.current)
          }} />
      )}
    </Field>
  )
}

export function Days({ label, value, onChange }: {
  label: string; value: number | null; onChange: (v: number | null) => void
}) {
  return (
    <Text label={label} type="tel" value={value === null ? '' : String(value)}
      onChange={(v) => {
        const digits = v.replace(/\D/g, '').slice(0, 4)
        onChange(digits ? Number(digits) : null)
      }} />
  )
}

export function UnitSelect({ value, onChange }: { value: Unit; onChange: (u: Unit) => void }) {
  const t = useT()
  const unit = useUnit()
  return (
    <Field label={t('unit')}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as Unit)}>
          {UNITS.map((u) => <option key={u} value={u}>{unit(u)}</option>)}
        </select>
      )}
    </Field>
  )
}

export function FileButton({ label, accept, multiple, onFiles, className = 'button' }: {
  label: string; accept?: string; multiple?: boolean; onFiles: (f: File[]) => void; className?: string
}) {
  return (
    <label className={className}>
      {label}
      <input className="visually-hidden" type="file" accept={accept} multiple={multiple}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onFiles(files)
        }} />
    </label>
  )
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Файлът е готов предварително, защото телефонът позволява споделяне само веднага след натискане. */
export function FileActions({ file, label, onDone }: { file: File; label: string; onDone?: () => void }) {
  const t = useT()
  const canShare = !!navigator.canShare?.({ files: [file] })
  return (
    <div className="actions">
      <button className="primary" onClick={() => { downloadFile(file); onDone?.() }}>{label}</button>
      {canShare && (
        <button onClick={() => navigator.share({ files: [file] }).then(onDone, (e: Error) => {
          if (e.name !== 'AbortError') downloadFile(file)
        })}>{t('share')}</button>
      )}
    </div>
  )
}

export function Loading({ value, children }: { value: unknown; children?: ReactNode }) {
  const t = useT()
  if (value === undefined) return <div className="skeleton" role="status" aria-label={t('loading')}><i /><i /><i /></div>
  if (value === null) return <p>{t('notFound')} <a href="#/">{t('sites')}</a></p>
  return <>{children}</>
}
