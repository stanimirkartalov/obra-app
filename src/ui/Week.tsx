import { useContext, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { copyLastDay, db } from '../db'
import { addDays, formatDate, monthGrid, shiftMonth } from '../domain/quote'
import { planCode, toLines } from '../domain/jobs'
import { whatsappUrl } from '../domain/whatsapp'
import { byTime, clashes, workerColors } from '../domain/shifts'
import type { Shift, Site, Worker } from '../domain/types'
import { LangContext, useT } from '../i18n'
import { initials } from './Clients'
import { Fold, Folds } from './layout'
import { Calendar } from './Calendar'
import { linkTo } from './Jobs'
import { WorkerPlan } from './WorkerPlan'
import { TeamTabs, useToday } from './common'

const PLAN_DAYS = 14

export function WeekScreen() {
  const t = useT()
  const lang = useContext(LangContext)
  const today = useToday()
  const [day, setDay] = useState(today)
  const [month, setMonth] = useState(shiftMonth(today, 0))
  const [only, setOnly] = useState('')
  const pick = (d: string) => { setDay(d); setMonth(shiftMonth(d, 0)) }
  const grid = monthGrid(month)
  // Избраният ден може да е в друг месец от показания; графикът му пак трябва.
  const [from, to] = [[grid[0], day].sort()[0], [grid.at(-1)!, day].sort()[1]]
  const workers = useLiveQuery(() => db.workers.orderBy('name').toArray())
  const sites = useLiveQuery(() => db.sites.orderBy('createdAt').reverse().toArray())
  const shifts = useLiveQuery(() => db.shifts.where('date').between(from, to, true, true).toArray(), [from, to])
  const plan = useLiveQuery(() => db.shifts.where('date').between(day, addDays(day, PLAN_DAYS - 1), true, true).toArray().then((all) => all.sort(byTime)), [day])
  const phone = useLiveQuery(async () => (await db.settings.get('main'))?.company.phone) ?? ''
  if (!workers || !sites || !shifts || !plan) return null

  const dayName = (iso: string, weekday: 'short' | 'long') =>
    new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  const siteName = (s?: Site) => (s && (s.client.name || s.address)) || t('unnamed')
  const byId = new Map(sites.map((s) => [s.id, s]))
  const of = (date: string, workerId: string) => shifts.filter((s) => s.date === date && s.workerId === workerId).sort(byTime)
  const nameById = (id: string) => siteName(byId.get(id))
  const tone = (id: string) => Math.max(0, sites.filter((s) => !s.done).findIndex((s) => s.id === id)) % 8
  // Работникът получава адреса; името на клиента само ако няма адрес.
  const place = (s?: Site) => s?.address || siteName(s)
  const where = (s: Shift) => `${s.part ? `${t(s.part).toLowerCase()} ` : ''}${place(byId.get(s.siteId))}`
  // Линкът носи избрания ден и следващите до две седмици, за да не се праща всяка сутрин.
  const until = addDays(day, PLAN_DAYS - 1)
  const planned = (w: Worker) => plan.filter((s) => s.workerId === w.id).map((s) => s.date).filter((d, i, all) => all.indexOf(d) === i)
  const planText = (w: Worker) => {
    const dates = planned(w)
    const link = planCode({
      worker: w.name, phone, at: Date.now(), from: day, to: until,
      days: dates.map((date) => ({ date, places: plan.filter((s) => s.date === date && s.workerId === w.id)
        .map((s) => ({ siteId: s.siteId, address: place(byId.get(s.siteId)), tasks: toLines(s.tasks ?? ''), part: s.part })) })),
    })
    return [t('jobGreeting').replace('{name}', w.name),
      ...dates.map((d) => `${dayName(d, 'long')} ${formatDate(d).slice(0, 5)}: ${plan.filter((s) => s.date === d && s.workerId === w.id).map(where).join(' + ')}`),
      '', `${t('jobOpen')} ${linkTo('job', link)}`].join('\n')
  }
  const colors = workerColors(workers)
  const inMonth = shifts.filter((s) => s.date.slice(0, 7) === month.slice(0, 7))
  // Обектите с хора през месеца; избраният остава и когато в другия месец няма никого.
  const busySites = sites.filter((s) => s.id === only || inMonth.some((x) => x.siteId === s.id))
  const chosen = busySites.some((s) => s.id === only) ? only : ''
  const shownOn = (date: string, w: Worker) => of(date, w.id).some((s) => !chosen || s.siteId === chosen)
  const people = workers.filter((w) => inMonth.some((s) => s.workerId === w.id && (!chosen || s.siteId === chosen)))
  const dayIsEmpty = !shifts.some((s) => s.date === day)

  return (
    <>
      <h1>{t('team')}</h1>
      <TeamTabs active="week" />
      {busySites.length > 0 && (
        <div className="chips" role="group" aria-label={t('filterSites')}>
          <button aria-pressed={!chosen} onClick={() => setOnly('')}>{t('anySite')}</button>
          {busySites.map((s) => <button key={s.id} aria-pressed={chosen === s.id} onClick={() => setOnly(s.id)}>{siteName(s)}</button>)}
        </div>
      )}
      <Calendar className="card big" month={month} onMonth={setMonth} onPick={pick} isOn={(d) => d === day}
        mark={(d) => workers.filter((w) => shownOn(d, w)).length} markLabel={t('busyWorkers')}
        extra={(d) => {
          const busy = workers.filter((w) => shownOn(d, w))
          const shown = busy.length > 4 ? busy.slice(0, 3) : busy
          return (
            <>
              {shown.map((w) => <b className="who" key={w.id} data-person={colors.get(w.id)}>{initials(w.name)}</b>)}
              {busy.length > shown.length && <small>+{busy.length - shown.length}</small>}
            </>
          )
        }}>
        <div className="title-row">
          <div className="legend">{people.length
            ? people.map((w) => <span key={w.id} data-person={colors.get(w.id)}>{w.name}</span>)
            : t(chosen ? 'nobodyHere' : 'calendarHint')}</div>
          {/* Стои на мястото си и когато не трябва, за да не подскача списъкът отдолу. */}
          <button className="link" style={{ visibility: day === today && month.slice(0, 7) === today.slice(0, 7) ? 'hidden' : undefined }} onClick={() => pick(today)}>{t('toToday')}</button>
        </div>
      </Calendar>
      {workers.length === 0 ? <p className="empty">{t('noWorkers')} <a href="#/team">{t('workers')}</a></p> : (
        <>
          <section>
            <h2 className="day-title">{dayName(day, 'long')}, {formatDate(day)}{day === today && ` · ${t('today')}`}</h2>
            {dayIsEmpty && <button className="copy-day" onClick={() => copyLastDay(day)}>{t('copyDay')}</button>}
            {sites.length === 0 ? <p className="muted">{t('noSites')}</p> : dayIsEmpty && <p className="muted">{t('dayHint')}</p>}
            <Folds key={day} name={day}>
              {workers.map((w) => {
                const mine = of(day, w.id)
                return (
                  <div className={`worker ${mine.length ? '' : 'free'}`} key={w.id}>
                    <Fold id={w.id} open={false} title={w.name} mark={<span className="avatar" data-person={colors.get(w.id)} aria-hidden="true">{initials(w.name)}</span>}
                      summary={mine.length ? <>{clashes(mine).length > 0 && <strong className="urgent">{t('clash')}</strong>}{mine.map((s) => <strong className="trade" key={s.id}>{s.part && `${t(s.part)}: `}{nameById(s.siteId)}</strong>)}</> : t('freeWorker')}>
                      <WorkerPlan workerId={w.id} name={w.name} day={day} sites={sites} siteName={nameById} tone={tone} />
                      {planned(w).length > 0 && (
                        <p><a className="button primary" href={whatsappUrl(w.phone, planText(w))} target="_blank" rel="noopener noreferrer"
                          aria-label={`${t('jobSend')}: ${w.name}`}>{t('jobSend')}</a>
                          <small className="muted link-days">{t('linkDays')} {planned(w).map((d) => formatDate(d).slice(0, 5)).join(', ')}</small></p>
                      )}
                    </Fold>
                  </div>
                )
              })}
            </Folds>
          </section>
        </>
      )}
    </>
  )
}
