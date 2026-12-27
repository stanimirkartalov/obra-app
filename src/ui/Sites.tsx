import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createQuote, createSite, db, deleteSite, newId } from '../db'
import { formatDate, quoteTotals, todayIso } from '../domain/quote'
import { formatMoney, formatQty } from '../domain/number'
import { ROOM_KINDS, type Photo, type Room, type RoomKind } from '../domain/types'
import { useT } from '../i18n'
import { shrinkPhoto } from '../images'
import { activeRecording, stopRecording } from '../recorder'
import { Recordings } from './Visit'
import { Decimal, Field, FileButton, Loading, Text, useRecord } from './common'

export function SiteList() {
  const t = useT()
  const rows = useLiveQuery(async () => {
    const sites = await db.sites.orderBy('createdAt').reverse().toArray()
    return Promise.all(sites.map(async (site) => ({
      site,
      photos: await db.photos.where('siteId').equals(site.id).count(),
      quotes: await db.quotes.where('siteId').equals(site.id).count(),
    })))
  })
  return (
    <>
      <div className="title-row">
        <h1>{t('sites')}</h1>
        <button className="primary" onClick={async () => { location.hash = `#/site/${await createSite()}` }}>
          {t('newSite')}
        </button>
      </div>
      {rows?.length === 0 && <p className="empty">{t('noSites')}</p>}
      <ul className="list">
        {rows?.map(({ site, photos, quotes }) => (
          <li key={site.id}>
            <a href={`#/site/${site.id}`}>
              <strong>{site.client.name || t('unnamed')}</strong>
              <span>{site.address || t('noAddress')}</span>
              <small>
                {formatDate(todayIso(new Date(site.createdAt)))} · {site.rooms.length} {t('roomsN')} · {photos} {t('photosN')} · {quotes} {t('quotesN')}
              </small>
            </a>
          </li>
        ))}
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
  const quotes = useLiveQuery(() => db.quotes.where('siteId').equals(id).sortBy('createdAt'), [id])
  if (!site) return <Loading value={site} />

  const setClient = (patch: Partial<typeof site.client>) => update({ client: { ...site.client, ...patch } })
  const setRoom = (roomId: string, patch: Partial<Room>) =>
    update({ rooms: site.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) })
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
        <h2>{t('rooms')}{area > 0 && <span className="muted"> · {t('totalArea')} {formatQty(area)} m²</span>}</h2>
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
          rooms: [...site.rooms, { id: newId(), kind: 'kitchen', name: '', area: null, notes: '' }],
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
