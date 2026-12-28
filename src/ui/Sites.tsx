import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createQuote, createSite, db, deleteSite, newId } from '../db'
import { formatDate, quoteTotals, todayIso } from '../domain/quote'
import { formatMoney, formatQty } from '../domain/number'
import { deadline } from '../domain/deadline'
import { DEFAULT_HEIGHT } from '../domain/surface'
import { ROOM_KINDS, type Photo, type Room, type RoomKind, type Site } from '../domain/types'
import { useT } from '../i18n'
import { shrinkPhoto } from '../images'
import { activeRecording, stopRecording } from '../recorder'
import { applyRooms } from '../domain/roomDictation'
import { RoomDictation } from './Dictation'
import { Recordings } from './Visit'
import { Decimal, Field, FileButton, Loading, Text, useRecord, useToday, useUnit } from './common'

const siteStart = (site: Site) => site.startDate || todayIso(new Date(site.createdAt))

function useDeadline() {
  const t = useT()
  const today = useToday()
  return (site: Site) => {
    if (site.done) return { level: 'done', text: t('finished') }
    if (!site.endDate) return null
    const d = deadline(siteStart(site), site.endDate, today)
    if (!d) return null
    const n = Math.abs(d.daysLeft)
    const label = d.daysLeft === 0 ? t('dueToday')
      : d.daysLeft > 0 ? t(n === 1 ? 'dayLeft' : 'daysLeft')
      : t(n === 1 ? 'dayLate' : 'daysLate')
    return { level: d.level, text: `${label.replace('{n}', String(n))} · ${t('until')} ${formatDate(site.endDate)}` }
  }
}

const isPriority = (site: Site) => !!site.priority && !site.done

export function SiteList() {
  const t = useT()
  const statusOf = useDeadline()
  const today = useToday()
  const rows = useLiveQuery(async () => {
    const shifts = await db.shifts.where('date').equals(today).toArray()
    const workers = await db.workers.orderBy('name').toArray()
    const sites = await db.sites.orderBy('createdAt').reverse().toArray()
    // Приоритетните са най-отгоре; завършените вече не са спешни.
    sites.sort((a, b) => Number(isPriority(b)) - Number(isPriority(a)))
    return Promise.all(sites.map(async (site) => ({
      site,
      todayTeam: workers.filter((w) => shifts.some((x) => x.siteId === site.id && x.workerId === w.id)).map((w) => w.name).join(', '),
      team: workers.filter((w) => site.workerIds?.includes(w.id)).map((w) => w.name).join(', '),
      photos: await db.photos.where('siteId').equals(site.id).count(),
      quotes: await db.quotes.where('siteId').equals(site.id).count(),
    })))
  }, [today])
  return (
    <>
      <div className="title-row">
        <h1>{t('sites')}</h1>
        <button className="primary" onClick={async () => { location.hash = `#/site/${await createSite()}` }}>
          {t('newSite')}
        </button>
      </div>
      {rows?.length === 0 && <p className="empty">{t('noSites')}</p>}
      <ul className="list sites">
        {rows?.map(({ site, team, todayTeam, photos, quotes }) => {
          const status = statusOf(site)
          return (
          <li key={site.id} className={status ? `due-${status.level}` : ''}>
            <a href={`#/site/${site.id}`}>
              <strong>{site.client.name || t('unnamed')}</strong>
              {isPriority(site) && <small className="priority">{t('priority')}</small>}
              <span>{site.address || t('noAddress')}</span>
              {status && <span className="due">{status.text}</span>}
              {todayTeam && <strong>{t('todayTeam')}: {todayTeam}</strong>}
              {team && <span>{t('team')}: {team}</span>}
              <small>
                {formatDate(todayIso(new Date(site.createdAt)))} · {site.rooms.length} {t('roomsN')} · {photos} {t('photosN')} · {quotes} {t('quotesN')}
              </small>
            </a>
            {!site.done && (
              <button className="star" aria-pressed={!!site.priority} aria-label={`${t('priority')}: ${site.client.name || t('unnamed')}`}
                onClick={() => db.sites.update(site.id, { priority: !site.priority })}>{site.priority ? '★' : '☆'}</button>
            )}
          </li>
          )
        })}
      </ul>
    </>
  )
}

function PhotoImage({ photo, alt }: { photo: Photo; alt: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(photo.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo.blob])
  return url ? <img src={url} alt={alt} /> : null
}

function Photos({ siteId }: { siteId: string }) {
  const t = useT()
  const photos = useLiveQuery(() => db.photos.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])
  const [openId, setOpenId] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const open = photos?.find((p) => p.id === openId)

  const add = async (files: File[]) => {
    setBusy(true)
    setFailed(false)
    try {
      for (const file of files) {
        const blob = await shrinkPhoto(file).catch(() => null)
        if (blob) await db.photos.add({ id: newId(), siteId, blob, createdAt: new Date().toISOString() })
        else setFailed(true)
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h2>{t('photos')}</h2>
      <div className="photos">
        {photos?.map((p, i) => (
          <button key={p.id} onClick={() => setOpenId(p.id)}><PhotoImage photo={p} alt={`${t('photo')} ${i + 1}`} /></button>
        ))}
      </div>
      {failed && <p className="error" role="alert">{t('photoError')}</p>}
      {busy ? <p className="muted">{t('preparing')}</p>
        : <FileButton label={t('addPhotos')} accept="image/*" multiple onFiles={add} />}
      {open && (
        <div className="viewer" role="dialog" aria-modal="true" aria-label={t('photo')}
          onKeyDown={(e) => e.key === 'Escape' && setOpenId('')}>
          <PhotoImage photo={open} alt={t('photo')} />
          <div className="actions">
            <button autoFocus onClick={() => setOpenId('')}>{t('close')}</button>
            <button className="danger" onClick={() => confirm(t('confirmDelete')) && db.photos.delete(open.id)}>{t('delete')}</button>
          </div>
        </div>
      )}
    </section>
  )
}

export function SiteScreen({ id }: { id: string }) {
  const t = useT()
  const [site, update] = useRecord(db.sites, id)
  const statusOf = useDeadline()
  const unit = useUnit()
  const quotes = useLiveQuery(() => db.quotes.where('siteId').equals(id).sortBy('createdAt'), [id])
  const workers = useLiveQuery(() => db.workers.orderBy('name').toArray())
  if (!site) return <Loading value={site} />

  const setClient = (patch: Partial<typeof site.client>) => update({ client: { ...site.client, ...patch } })
  const setRoom = (roomId: string, patch: Partial<Room>) =>
    update({ rooms: site.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) })
  const status = statusOf(site)
  const badDeadline = !!site.endDate && site.endDate < siteStart(site)
  const area = site.rooms.reduce((sum, r) => sum + (r.area ?? 0), 0)

  return (
    <>
      <a className="back" href="#/">‹ {t('sites')}</a>
      <h1>{site.client.name || t('newSite')}</h1>
      <section>
        <h2>{t('client')}</h2>
        <div className="grid">
          <Text label={t('name')} value={site.client.name} onChange={(name) => setClient({ name })} />
          <Text label={t('siteAddress')} value={site.address} onChange={(address) => update({ address })} />
          <Text label={t('phone')} type="tel" value={site.client.phone} onChange={(phone) => setClient({ phone })} />
          <Text label={t('email')} type="email" value={site.client.email} onChange={(email) => setClient({ email })} />
          <Text label={t('taxId')} value={site.client.taxId} onChange={(taxId) => setClient({ taxId })} />
        </div>
        <Text label={t('notes')} multiline value={site.notes} onChange={(notes) => update({ notes })} />
      </section>
      <section>
        <h2>{t('deadline')}</h2>
        {status && <p className={`due-${status.level}`}><span className="due">{status.text}</span></p>}
        <div className="grid">
          <Text label={t('siteStart')} type="date" value={site.startDate ?? ''} onChange={(startDate) => update({ startDate })} />
          <Text label={t('siteEnd')} type="date" value={site.endDate ?? ''} onChange={(endDate) => update({ endDate })} />
        </div>
        {badDeadline && <p className="error" role="alert">{t('badDeadline')}</p>}
        <label className="check">
          <input type="checkbox" checked={!!site.priority} onChange={(e) => update({ priority: e.target.checked })} />
          <span>{t('priority')}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={!!site.done} onChange={(e) => update({ done: e.target.checked })} />
          <span>{t('siteDone')}</span>
        </label>
        <p className="muted">{t('deadlineHint')}</p>
      </section>
      <section>
        <h2>{t('team')}</h2>
        {workers?.length === 0 && <p><a href="#/team">{t('goTeam')}</a></p>}
        {workers?.map((w) => (
          <label className="check" key={w.id}>
            <input type="checkbox" checked={!!site.workerIds?.includes(w.id)} onChange={(e) => {
              const others = (site.workerIds ?? []).filter((x) => x !== w.id)
              update({ workerIds: e.target.checked ? [...others, w.id] : others })
            }} />
            <span>{w.name}{w.trade && <span className="muted"> · {w.trade}</span>}</span>
          </label>
        ))}
      </section>
      <section>
        <h2>{t('rooms')}{area > 0 && <span className="muted"> · {t('totalArea')} {formatQty(area)} {unit('m2')}</span>}</h2>
        <RoomDictation rooms={site.rooms} onAdd={(changes) => update((now) => ({ rooms: applyRooms(now.rooms, changes) }))} />
        {site.rooms.map((room) => (
          <div className="card" key={room.id}>
            <div className="grid">
              <Field label={t('roomKind')}>
                {(fid) => (
                  <select id={fid} value={room.kind} onChange={(e) => setRoom(room.id, { kind: e.target.value as RoomKind })}>
                    {ROOM_KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
                  </select>
                )}
              </Field>
              <Decimal label={t('area')} value={room.area} onChange={(v) => setRoom(room.id, { area: v })} />
              <Decimal label={t('perimeter')} value={room.perimeter ?? null} onChange={(v) => setRoom(room.id, { perimeter: v })} />
              <Decimal label={t('height')} value={room.height === undefined ? DEFAULT_HEIGHT : room.height} onChange={(v) => setRoom(room.id, { height: v })} />
              <Text label={t('roomName')} value={room.name} onChange={(name) => setRoom(room.id, { name })} />
              <Text label={t('notes')} value={room.notes} onChange={(notes) => setRoom(room.id, { notes })} />
            </div>
            <button className="link danger" onClick={() =>
              confirm(t('confirmDelete')) && update({ rooms: site.rooms.filter((r) => r.id !== room.id) })}>
              {t('delete')}
            </button>
          </div>
        ))}
        <button onClick={() => update({
          rooms: [...site.rooms, { id: newId(), kind: 'kitchen', name: '', area: null, notes: '', perimeter: null,
            height: site.rooms.at(-1)?.height ?? DEFAULT_HEIGHT }],
        })}>{t('addRoom')}</button>
      </section>
      <Photos siteId={id} />
      <Recordings siteId={id} />
      <section>
        <h2>{t('quotes')}</h2>
        <ul className="list">
          {quotes?.map((q) => (
            <li key={q.id}>
              <a href={`#/quote/${q.id}`}>
                <strong>{q.number}</strong>
                <span>{formatMoney(quoteTotals(q.lines, q.vatRate).total)}</span>
                <small>{q.approved ? t('approved') : t('draft')}</small>
              </a>
            </li>
          ))}
        </ul>
        <button className="primary" onClick={async () => { location.hash = `#/quote/${await createQuote(id)}` }}>{t('newQuote')}</button>
      </section>
      <button className="link danger" onClick={async () => {
        if (!confirm(t('confirmDeleteSite'))) return
        if (activeRecording.get()?.siteId === id) await stopRecording()
        await deleteSite(id)
        location.hash = '#/'
      }}>{t('deleteSite')}</button>
    </>
  )
}
