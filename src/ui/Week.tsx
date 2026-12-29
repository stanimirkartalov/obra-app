import { useContext, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addShift, copyLastDay, db } from '../db'
import { addDays, formatDate, weekOf } from '../domain/quote'
import { dayCode, toLines } from '../domain/jobs'
import { whatsappUrl } from '../domain/whatsapp'
import type { Site, Worker } from '../domain/types'
import { LangContext, useT } from '../i18n'
import { linkTo, ShiftTasks } from './Jobs'
import { TeamTabs, useToday } from './common'

export function WeekScreen() {
  const t = useT()
  const lang = useContext(LangContext)
  const today = useToday()
  const [day, setDay] = useState(today)
  const days = weekOf(day)
  const workers = useLiveQuery(() => db.workers.orderBy('name').toArray())
  const sites = useLiveQuery(() => db.sites.orderBy('createdAt').reverse().toArray())
  const shifts = useLiveQuery(() => db.shifts.where('date').between(days[0], days[6], true, true).toArray(), [days[0]])
  const phone = useLiveQuery(async () => (await db.settings.get('main'))?.company.phone) ?? ''
  if (!workers || !sites || !shifts) return null

  const dayName = (iso: string, weekday: 'short' | 'long') =>
    new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  const siteName = (s?: Site) => (s && (s.client.name || s.address)) || t('unnamed')
  const byId = new Map(sites.map((s) => [s.id, s]))
  const of = (date: string, workerId: string) => shifts.filter((s) => s.date === date && s.workerId === workerId)
  // Работникът получава адреса; името на клиента само ако няма адрес.
  const place = (s?: Site) => s?.address || siteName(s)
  const weekText = (w: Worker) => [
    t('weekGreeting').replace('{name}', w.name).replace('{week}', `${formatDate(days[0])} – ${formatDate(days[6])}`),
    ...days.filter((d) => of(d, w.id).length).map((d) =>
      `${dayName(d, 'long')} ${formatDate(d).slice(0, 5)}: ${of(d, w.id).map((s) => place(byId.get(s.siteId))).join(' + ')}`),
  ].join('\n')
  const dayText = (w: Worker) => {
    const places = of(day, w.id).map((s) => ({ siteId: s.siteId, address: place(byId.get(s.siteId)), tasks: toLines(s.tasks ?? '') }))
    const url = linkTo('job', dayCode({ worker: w.name, phone, date: day, at: Date.now(), places }))
    return [t('jobGreeting').replace('{name}', w.name).replace('{day}', `${dayName(day, 'long')} ${formatDate(day).slice(0, 5)}`),
      ...places.map((p) => p.address), '', `${t('jobOpen')} ${url}`].join('\n')
  }
  const dayIsEmpty = !shifts.some((s) => s.date === day)

  return (
    <>
      <h1>{t('team')}</h1>
      <TeamTabs active="week" />
      <div className="title-row week-nav">
        <button aria-label={t('prevWeek')} onClick={() => setDay(addDays(day, -7))}>‹</button>
        <strong>{formatDate(days[0])} – {formatDate(days[6])}</strong>
        <button aria-label={t('nextWeek')} onClick={() => setDay(addDays(day, 7))}>›</button>
      </div>
      <div className="days">
        {days.map((d) => (
          <button key={d} aria-pressed={d === day} className={d === today ? 'today' : ''} onClick={() => setDay(d)}
            aria-label={`${dayName(d, 'long')} ${formatDate(d)}`}>
            <span>{dayName(d, 'short')}</span>{Number(d.slice(8))}
          </button>
        ))}
      </div>
      {workers.length === 0 ? <p className="empty">{t('noWorkers')} <a href="#/team">{t('workers')}</a></p> : (
        <>
          <section>
            <h2 className="day-title">{dayName(day, 'long')}, {formatDate(day)}{day === today && ` · ${t('today')}`}</h2>
            {dayIsEmpty && <button className="copy-day" onClick={() => copyLastDay(day)}>{t('copyDay')}</button>}
            {workers.map((w) => {
              const mine = of(day, w.id)
              const free = sites.filter((s) => !s.done && !mine.some((x) => x.siteId === s.id))
              const inTeam = free.filter((s) => s.workerIds?.includes(w.id))
              const rest = free.filter((s) => !s.workerIds?.includes(w.id))
              return (
                <div className="card" key={w.id}>
                  <p className="line-name">{w.name}{w.trade && <span className="muted"> · {w.trade}</span>}</p>
                  {mine.length > 0 && (
                    <div className="chips">
                      {mine.map((s) => (
                        <button key={s.id} aria-label={`${t('delete')}: ${siteName(byId.get(s.siteId))}`} onClick={() => db.shifts.delete(s.id)}>
                          {siteName(byId.get(s.siteId))} ✕
                        </button>
                      ))}
                    </div>
                  )}
                  {mine.map((s) => <ShiftTasks key={s.id} shift={s} name={siteName(byId.get(s.siteId))} />)}
                  {mine.length > 0 && (
                    <p><a className="button primary" href={whatsappUrl(w.phone, dayText(w))} target="_blank" rel="noopener noreferrer"
                      aria-label={`${t('jobSend')}: ${w.name}`}>{t('jobSend')}</a></p>
                  )}
                  {free.length > 0 && (
                    <select value="" aria-label={`${t('addSite')}: ${w.name}`} onChange={(e) => addShift(day, w.id, e.target.value)}>
                      <option value="" disabled>{t('addSite')}</option>
                      {[...inTeam, ...rest].map((s) => <option key={s.id} value={s.id}>{siteName(s)}</option>)}
                    </select>
                  )}
                </div>
              )
            })}
            {sites.length === 0 && <p className="muted">{t('noSites')}</p>}
          </section>
          <section>
            <h2>{t('wholeWeek')}</h2>
            {workers.map((w) => (
              <div className="card" key={w.id}>
                <p className="line-name">{w.name}</p>
                <dl className="week-plan">
                  {days.filter((d) => of(d, w.id).length).map((d) => (
                    <div key={d}><dt>{dayName(d, 'short')}</dt><dd>{of(d, w.id).map((s) => siteName(byId.get(s.siteId))).join(', ')}</dd></div>
                  ))}
                </dl>
                {shifts.some((s) => s.workerId === w.id)
                  ? <a className="button" href={whatsappUrl(w.phone, weekText(w))} target="_blank" rel="noopener noreferrer"
                      aria-label={`${t('sendWhatsapp')}: ${w.name}`}>{t('sendWhatsapp')}</a>
                  : <p className="muted">{t('nothingPlanned')}</p>}
              </div>
            ))}
          </section>
        </>
      )}
    </>
  )
}
