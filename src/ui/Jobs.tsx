import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addRequests, db, newId, savePlan, shareTasks } from '../db'
import { byUrgency, filled, mergeDay, readPlan, readRequest, requestCode, requestRows, toLines, type RequestLink } from '../domain/jobs'
import { formatDate } from '../domain/quote'
import { byTime } from '../domain/shifts'
import { whatsappUrl } from '../domain/whatsapp'
import type { Job, Need, Shift } from '../domain/types'
import { LangContext, useT } from '../i18n'
import { Loading, Text, useRecord, useToday, useUnit } from './common'
import { Fold } from './layout'
import { formatQty } from '../domain/number'

export const linkTo = (route: 'job' | 'request', code: string) => `${location.origin}${location.pathname}#/${route}/${code}`

/** „Спешно“ и „за кога“ на един материал. */
export function NeedWhen({ need }: { need: Need }) {
  const t = useT()
  return <>{need.urgent && <strong className="urgent">{t('urgent')}</strong>}{need.by && <span>{t('neededBy')} {formatDate(need.by)}</span>}</>
}

const mapUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`

const none: Shift[] = []

/** Какво има да се върши на обекта в този ден; пише го майсторът в графика. */
export function ShiftTasks({ shift, name }: { shift: Shift; name: string }) {
  const t = useT()
  const unit = useUnit()
  const spanish = useContext(LangContext) === 'es'
  const [value, update] = useRecord(db.shifts, shift.id)
  const lines = useLiveQuery(async () => {
    const quotes = await db.quotes.where('siteId').equals(shift.siteId).toArray()
    const approved = quotes.filter((q) => q.approved)
    return (approved.length ? approved : quotes).flatMap((q) => q.lines).filter((l) => l.nameBg || l.nameEs)
  }, [shift.siteId]) ?? []
  const today = useToday()
  const same = useLiveQuery(async () => (await db.shifts.where('workerId').equals(shift.workerId)
    .filter((s) => s.siteId === shift.siteId && s.id !== shift.id).sortBy('date')), [shift.id]) ?? none
  const [together, setTogether] = useState(true)
  // Ден със същите задачи се свързва, когато се появи; после не се гледа текстът, защото той се пише в момента.
  const seen = useRef(new Set<string>())
  const [linked, setLinked] = useState<string[]>([])
  useEffect(() => {
    if (!value || same === none) return
    const fresh = same.filter((s) => !seen.current.has(s.id))
    fresh.forEach((s) => seen.current.add(s.id))
    const equal = fresh.filter((s) => s.date >= today && (s.tasks ?? '') === (value.tasks ?? '')).map((s) => s.id)
    if (equal.length) setLinked((ids) => [...ids, ...equal])
  }, [value, same])
  const prices = useLiveQuery(() => db.prices.orderBy('code').toArray()) ?? []
  if (!value) return null
  const text = value.tasks ?? ''
  const nameOf = (x: { nameBg: string; nameEs: string }) => (spanish ? x.nameEs || x.nameBg : x.nameBg || x.nameEs)
  const chosen = toLines(text)
  const quoted = [...new Set(lines.map((l) => [nameOf(l), l.qty && l.unit !== 'pa' && `${formatQty(l.qty)} ${unit(l.unit)}`].filter(Boolean).join(' – ')))]
  const names = new Set(lines.map(nameOf))
  const others = [...new Set(prices.map(nameOf))].filter((n) => !names.has(n) && !chosen.includes(n))
  // Дните със същите задачи се редактират заедно, докато майсторът не махне отметката.
  const sharing = same.filter((s) => linked.includes(s.id))
  const save = (change: (tasks: string) => string) => update((s) => {
    const tasks = change(s.tasks ?? '')
    if (together && sharing.length) void shareTasks(sharing.map((x) => x.id), tasks)
    return { tasks }
  })
  const shortDays = (list: Shift[]) => list.map((s) => formatDate(s.date).slice(0, 5)).join(', ')
  const add = (task: string) => save((old) => [old.trimEnd(), task].filter(Boolean).join('\n'))
  const remove = (task: string) => save((old) => toLines(old).filter((l) => l !== task).join('\n'))
  return (
    <>
      {quoted.length > 0 && (
        <div className="chips" role="group" aria-label={`${t('taskFromQuote')}: ${name}`}>
          {quoted.map((o) => {
            const on = chosen.includes(o)
            return <button key={o} aria-pressed={on} onClick={() => (on ? remove(o) : add(o))}>{on && '✓ '}{o}</button>
          })}
        </div>
      )}
      {others.length > 0 && (
        <select value="" aria-label={`${t('taskFromPrices')}: ${name}`} onChange={(e) => add(e.target.value)}>
          <option value="" disabled>{t('taskFromPrices')}</option>
          {others.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
      <Text label={t('taskText')} value={text} onChange={(tasks) => save(() => tasks)} multiline />
      {sharing.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} />
          <span>{t('sameTasks')} {shortDays(sharing)}</span>
        </label>
      )}
    </>
  )
}

function JobCard({ job, onChange }: { job: Job; onChange: (patch: Partial<Job>) => void }) {
  const t = useT()
  const items = filled(job.need)
  const setNeed = (need: Need[]) => onChange({ need, sent: false })
  const setRow = (i: number, patch: Partial<Need>) => setNeed(job.need.with(i, { ...job.need[i], ...patch }))
  const link = linkTo('request', requestCode({ id: job.needId, siteId: job.siteId, place: job.address, worker: job.worker, items }))
  const message = [t('needMessage').replace('{name}', job.worker).replace('{place}', job.address), ...items.toSorted(byUrgency).map((i) =>
    `- ${i.text}${i.urgent ? ` (${t('urgent')})` : ''}${i.by ? `, ${t('neededBy')} ${formatDate(i.by)}` : ''}`), '', `${t('needOpen')} ${link}`].join('\n')
  return (
    <section className="card">
      <h3>{job.part && `${t(job.part)}: `}{job.address || t('unnamed')}</h3>
      {job.address && <p><a className="button" href={mapUrl(job.address)} target="_blank" rel="noopener noreferrer">{t('openMap')}</a></p>}
      {job.tasks.length === 0 && <p className="muted">{t('noTasks')}</p>}
      {job.tasks.map((task, i) => (
        <label key={task.text} className={`check buy ${task.done ? 'bought' : ''}`}>
          <input type="checkbox" checked={task.done}
            onChange={(e) => onChange({ tasks: job.tasks.with(i, { ...task, done: e.target.checked }) })} />
          <span><strong>{task.text}</strong></span>
        </label>
      ))}
      <h3>{t('needLabel')}</h3>
      {job.need.map((n, i) => (
        <div className="need" key={i}>
          <Text label={`${t('needWhat')} ${i + 1}`} value={n.text} onChange={(text) => setRow(i, { text })} />
          <Text label={t('needWhen')} type="date" value={n.by} onChange={(by) => setRow(i, { by })} />
          <label className="check"><input type="checkbox" checked={n.urgent} onChange={(e) => setRow(i, { urgent: e.target.checked })} /><span>{t('urgent')}</span></label>
          <button aria-label={`${t('delete')}: ${n.text || i + 1}`} onClick={() => setNeed(job.need.toSpliced(i, 1))}>✕</button>
        </div>
      ))}
      <div className="actions">
        {!job.sent && <button onClick={() => setNeed([...job.need, { text: '', urgent: false, by: '' }])}>{t('needRow')}</button>}
        {items.length > 0 && !job.sent && (
          <a className="button primary" href={whatsappUrl(job.phone, message)} target="_blank" rel="noopener noreferrer"
            onClick={() => onChange({ sent: true })}>{t('needSend')}</a>
        )}
        {job.sent && <button onClick={() => onChange({ sent: false })}>{t('needAgain')}</button>}
        {job.sent && <button onClick={() => onChange({ need: [], needId: newId(), sent: false })}>{t('needNew')}</button>}
      </div>
    </section>
  )
}

function SavedJob({ id }: { id: string }) {
  const [job, update] = useRecord(db.jobs, id)
  return job ? <JobCard job={job} onChange={update} /> : null
}

function useDayTitle() {
  const lang = useContext(LangContext)
  return (iso: string) =>
    `${new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))}, ${formatDate(iso)}`
}

/** На телефон без свои обекти това е началният екран. */
export function JobsScreen({ home = false }: { home?: boolean }) {
  const t = useT()
  const title = useDayTitle()
  const today = useToday()
  const jobs = useLiveQuery(() => db.jobs.orderBy('date').toArray())
  if (!jobs) return <Loading value={undefined} />
  const dates = [...new Set(jobs.map((j) => j.date))]
  const next = dates.filter((d) => d >= today)
  const past = dates.filter((d) => d < today).toReversed()
  const cards = (date: string) => jobs.filter((j) => j.date === date).sort(byTime).map((j) => <SavedJob key={`${j.id} ${j.at}`} id={j.id} />)
  return (
    <>
      {!home && <a className="back" href="#/">‹ {t('sites')}</a>}
      <h1>{t('myJobs')}</h1>
      {next.length === 0 && <p className="empty">{t('noJobs')}</p>}
      {next.slice(0, 1).map((d) => <div key={d}><h2 className="day-title">{title(d)}{d === today && ` · ${t('today')}`}</h2>{cards(d)}</div>)}
      {next.slice(1).map((d) => (
        <Fold key={d} icon="deadline" title={title(d)} open={false} summary={jobs.filter((j) => j.date === d).map((j) => j.address).join(', ')}>{cards(d)}</Fold>
      ))}
      {past.length > 0 && <h2 className="group">{t('pastJobs')}</h2>}
      {past.map((d) => <Fold key={d} title={title(d)} open={false}>{cards(d)}</Fold>)}
      {home && <p className="muted"><a href="#/new">{t('ownSites')}</a></p>}
    </>
  )
}

/** Отворен линк със задачи. На телефона на майстора само показва какво ще види работникът. */
export function JobLink({ code }: { code: string }) {
  const t = useT()
  const title = useDayTitle()
  const link = useMemo(() => readPlan(code), [code])
  const [preview, setPreview] = useState<Job[] | null>(null)
  useEffect(() => {
    if (!link) return
    void (async () => {
      const own = (await db.sites.bulkGet(link.days.flatMap((d) => d.places).map((p) => p.siteId))).some(Boolean)
      if (own) return setPreview(link.days.flatMap((d) => mergeDay({ ...link, ...d }, [], newId)!))
      await savePlan(link)
      location.replace('#/jobs')
    })()
  }, [link])
  if (!link) return <p className="note warn" role="alert">{t('badLink')}</p>
  if (!preview) return <Loading value={undefined} />
  return (
    <>
      <p className="note">{t('jobPreview')}</p>
      <h1>{t('myJobs')}</h1>
      {preview.map((job, i) => (
        <div key={job.id}>
          {job.date !== preview[i - 1]?.date && <h2 className="day-title">{title(job.date)}</h2>}
          <JobCard job={job} onChange={(patch) => setPreview((all) => all!.with(i, { ...all![i], ...patch }))} />
        </div>
      ))}
    </>
  )
}

/** Заявка от работник: влиза в списъка за пазаруване само след натискане. */
export function RequestScreen({ code }: { code: string }) {
  const t = useT()
  const link = useMemo(() => readRequest(code), [code])
  return link ? <Request link={link} /> : <p className="note warn" role="alert">{t('badLink')}</p>
}

function Request({ link }: { link: RequestLink }) {
  const t = useT()
  const sites = useLiveQuery(async () => (await db.sites.orderBy('createdAt').reverse().toArray()).filter((s) => !s.done))
  const added = useLiveQuery(async () => {
    const rows = requestRows(link, link.siteId, '')
    const known = await db.requests.bulkGet(rows.map((r) => r.id))
    return rows.every((r, i) => known[i]?.urgent === r.urgent && known[i]?.by === r.by)
  }, [link])
  const [chosen, setChosen] = useState('')
  if (!sites || added === undefined) return <Loading value={undefined} />
  const site = sites.find((s) => s.id === (chosen || link.siteId))
  return (
    <>
      <h1>{t('needTitle')}</h1>
      <p>{link.worker && <><strong>{link.worker}</strong> · </>}{site ? site.client.name || site.address || t('unnamed') : link.place}</p>
      <section className="card"><ul>{link.items.toSorted(byUrgency).map((i) => <li key={i.text} className="need-line">{i.text} <NeedWhen need={i} /></li>)}</ul></section>
      {!sites.some((s) => s.id === link.siteId) && (sites.length === 0 ? <p className="note warn">{t('needNoSite')}</p> : (
        <select value={chosen} aria-label={t('needPick')} onChange={(e) => setChosen(e.target.value)}>
          <option value="" disabled>{t('needPick')}</option>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.client.name || s.address || t('unnamed')}</option>)}
        </select>
      ))}
      {added ? <p className="note ok" role="status">{t('needAdded')} <a href="#/shopping">{t('shopping')}</a></p> : (
        <button className="primary" disabled={!site} onClick={() => void addRequests(link, site!.id).then(() => { location.hash = '#/shopping' })}>{t('needAdd')}</button>
      )}
    </>
  )
}
