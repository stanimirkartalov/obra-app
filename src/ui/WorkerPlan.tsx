import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addShift, addShiftDays, db, setPart, solveDays } from '../db'
import { addDays, formatDate, shiftMonth, weekOf } from '../domain/quote'
import { byTime, clashes } from '../domain/shifts'
import type { DayPart, Shift, Site } from '../domain/types'
import { useT } from '../i18n'
import { Calendar } from './Calendar'
import { Text } from './common'
import { ShiftTasks } from './Jobs'
import { removeItem } from './remove'

const short = (date: string) => formatDate(date).slice(0, 5)
const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7

/** Обектите на един работник като табове; под таба са дните, частта от деня и задачите. */
export function WorkerPlan({ workerId, name, day, sites, siteName, tone }: {
  workerId: string; name: string; day: string; sites: Site[]; siteName: (id: string) => string; tone: (siteId: string) => number
}) {
  const t = useT()
  const all = useLiveQuery(() => db.shifts.where('workerId').equals(workerId).toArray(), [workerId])
  const [picked, setPicked] = useState('')
  if (!all) return null
  const upcoming = all.filter((s) => s.date >= day).sort(byTime)
  const tabs = [...new Set(upcoming.map((s) => s.siteId))]
  const active = tabs.includes(picked) ? picked : tabs[0]
  const free = sites.filter((s) => !s.done && !tabs.includes(s.id))
    .sort((a, b) => Number(!!b.workerIds?.includes(workerId)) - Number(!!a.workerIds?.includes(workerId)))
  // Дните с едни и същи застъпени обекти се оправят наведнъж.
  const groups: { key: string; dates: string[]; there: Shift[] }[] = []
  for (const date of clashes(upcoming)) {
    const there = upcoming.filter((s) => s.date === date)
    const key = there.map((s) => s.siteId).sort().join()
    const same = groups.find((g) => g.key === key)
    if (same) same.dates.push(date)
    else groups.push({ key, dates: [date], there })
  }
  const keep = async (dates: string[], siteId: string) => {
    const lost = upcoming.filter((s) => dates.includes(s.date) && s.siteId !== siteId && s.tasks?.trim())
    if (lost.length && !confirm(`${t('confirmKeep')}\n\n${lost.map((s) => `${short(s.date)}, ${siteName(s.siteId)}: ${s.tasks!.trim()}`).join('\n')}`)) return
    await solveDays(workerId, dates, siteId)
    setPicked(siteId)
  }
  const add = async (siteId: string) => {
    if (await place(day, siteId, () => addShift(day, workerId, siteId))) setPicked(siteId)
  }
  /** Слага обекта; ако денят е зает, предлага да се раздели на половин дни. */
  const place = async (date: string, siteId: string, put: () => Promise<string[]>) => {
    if (!(await put()).length) return true
    const there = all.filter((s) => s.date === date)
    const names = there.map((s) => siteName(s.siteId)).join(' + ')
    if (there.length > 1) { alert(`${short(date)}: ${t('dayFull')} ${names}.`); return false }
    if (!confirm(`${t('splitDay').replace('{day}', short(date)).replace('{site}', names)}\n\n${t('am')}: ${names}\n${t('pm')}: ${siteName(siteId)}`)) return false
    await setPart(there[0], 'am')
    await put()
    return true
  }
  return (
    <>
      {groups.map(({ dates, there }) => (
        <div className="clash" role="alert" key={dates[0]}>
          <strong>{dates.map(short).join(', ')}: {t('clash')}</strong>
          <p>{t('clashAsk')}</p>
          {there.map((s) => <button key={s.id} onClick={() => void keep(dates, s.siteId)}>{siteName(s.siteId)}</button>)}
          {there.length === 2 && <button onClick={() => void solveDays(workerId, dates)}>{t('splitAll')}</button>}
        </div>
      ))}
      {tabs.length > 0 && (
        <div className="site-tabs" role="tablist" aria-label={`${t('sites')}: ${name}`}>
          {tabs.map((id) => {
            const mine = upcoming.filter((s) => s.siteId === id)
            return (
              <button key={id} role="tab" aria-selected={id === active} data-site={tone(id)} onClick={() => setPicked(id)}>
                <strong>{siteName(id)}</strong>
                <small>{mine.length === 1 ? `${short(mine[0].date)}, ${t(mine[0].part ?? 'wholeDay')}` : `${short(mine[0].date)} – ${short(mine.at(-1)!.date)}`}</small>
              </button>
            )
          })}
        </div>
      )}
      {active && <SitePlan key={active} siteId={active} name={siteName(active)} all={all} day={day} place={place} siteName={siteName} tone={tone} />}
      {free.length > 0 && (
        <select value="" aria-label={`${t('addSite')}: ${name}`} onChange={(e) => void add(e.target.value)}>
          <option value="" disabled>{t(tabs.length ? 'addSite' : 'pickSite')}</option>
          {free.map((s) => <option key={s.id} value={s.id}>{siteName(s.id)}</option>)}
        </select>
      )}
    </>
  )
}

function SitePlan({ siteId, name, all, day, place, siteName, tone }: {
  siteId: string; name: string; all: Shift[]; day: string; siteName: (id: string) => string; tone: (siteId: string) => number
  place: (date: string, siteId: string, put: () => Promise<string[]>) => Promise<boolean>
}) {
  const t = useT()
  const mine = all.filter((s) => s.siteId === siteId).sort(byTime)
  const upcoming = mine.filter((s) => s.date >= day)
  const anchor = upcoming[0]
  const { workerId } = anchor
  const [month, setMonth] = useState(shiftMonth(anchor.date, 0))
  const [from, setFrom] = useState(anchor.date)
  // До петък; ако вече е петък или почивен ден, до следващия.
  const [to, setTo] = useState(() => weekOf(weekday(anchor.date) >= 4 ? addDays(anchor.date, 7) : anchor.date)[4])
  const [note, setNote] = useState('')
  const others = all.filter((s) => s.siteId !== siteId)
  const sameDay = others.filter((s) => s.date === anchor.date)

  const toggle = async (date: string) => {
    setNote('')
    const old = mine.find((s) => s.date === date)
    if (!old) return void place(date, siteId, () => addShiftDays(anchor, [date]))
    const tasks = (old.tasks ?? '').trim()
    if (tasks && !mine.some((s) => s !== old && (s.tasks ?? '').trim() === tasks) && !confirm(`${t('confirmDay')} ${short(date)}\n\n${tasks}`)) return
    await db.shifts.delete(old.id)
  }
  const fill = async () => {
    const dates: string[] = []
    for (let d = from; d <= to && dates.length < 60; d = addDays(d, 1)) if (weekday(d) < 5 && !mine.some((s) => s.date === d)) dates.push(d)
    const busy = await addShiftDays(anchor, dates)
    setNote(busy.length ? `${t('skippedDays')} ${busy.map((d) => `${short(d)} (${others.filter((s) => s.date === d).map((s) => siteName(s.siteId)).join(' + ')})`).join(', ')}` : '')
  }
  return (
    <div className="site-plan" role="tabpanel" data-site={tone(siteId)}>
      <h3>1. {t('whichDays')}</h3>
      <Calendar month={month} onMonth={setMonth} onPick={(d) => void toggle(d)} isOn={(d) => mine.some((s) => s.date === d)}
        extra={(d) => (
          <>
            {mine.some((s) => s.date === d && s.part) && <b>½</b>}
            {others.filter((s) => s.date === d).map((s) => <u key={s.id} data-site={tone(s.siteId)} title={siteName(s.siteId)} />)}
          </>
        )} />
      <div className="range">
        <Text label={t('fromDay')} type="date" value={from} onChange={setFrom} />
        <Text label={t('toDay')} type="date" value={to} onChange={setTo} />
        <button disabled={!from || !to || from > to} onClick={() => void fill()}>{t('fillDays')}</button>
      </div>
      {note && <p className="note" role="status">{note}</p>}
      <h3>2. {t('whichPart').replace('{day}', short(anchor.date))}</h3>
      <div className="parts" role="group" aria-label={t('whichPart').replace('{day}', short(anchor.date))}>
        {([undefined, 'am', 'pm'] as (DayPart | undefined)[]).map((p) => (
          <button key={p ?? 'all'} aria-pressed={anchor.part === p} disabled={!p && sameDay.length > 0}
            onClick={() => void setPart(anchor, p)}>{t(p ?? 'wholeDay')}</button>
        ))}
      </div>
      {sameDay.length > 0 && <p className="muted">{sameDay.map((s) => `${t(s.part ?? 'wholeDay')}: ${siteName(s.siteId)}`).join(', ')}</p>}
      <h3>3. {t('whatToDo')}</h3>
      <ShiftTasks key={anchor.id} shift={anchor} name={name} />
      <p><button className="danger" onClick={(e) => removeItem({
        question: t('confirmOffSite').replace('{day}', short(day)), name, from: e.currentTarget.closest('.site-plan'),
        remove: () => db.shifts.where('workerId').equals(workerId).filter((s) => s.siteId === siteId && s.date >= day).delete(),
      })}>{t('offSite')}</button></p>
    </div>
  )
}
