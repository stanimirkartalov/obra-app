import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { assignClient, createQuote, createSite, db, deleteSite, deleteSites, emptySites, newId, restoreRoom, updateClient } from '../db'
import { formatDate, quoteTotals, todayIso } from '../domain/quote'
import { formatMoney, formatQty } from '../domain/number'
import { isBlank } from '../domain/clients'
import { deadline } from '../domain/deadline'
import { DEFAULT_HEIGHT } from '../domain/surface'
import { ROOM_KINDS, type Photo, type Room, type RoomKind, type Site } from '../domain/types'
import { useT } from '../i18n'
import { shrinkPhoto } from '../images'
import { activeRecording, stopRecording } from '../recorder'
import { applyRooms } from '../domain/roomDictation'
import { RoomDictation } from './Dictation'
import { CallButton, ClientFields, ClientPicker } from './Clients'
import { build, buildOnce } from './build'
import { removeItem } from './remove'
import { Fold, Folds, Hero, Icon, More } from './layout'
import { moneyBySite, Payments } from './Money'
import { leftToBuy, shoppingBySite, urgentLeft } from './Shopping'
import { Recordings } from './Visit'
import { Decimal, Field, FileButton, Loading, Text, useRecord, useToday, useUnit } from './common'

const siteStart = (site: Site) => site.startDate || todayIso(new Date(site.createdAt))

function useDeadline() {
  const t = useT()
  const today = useToday()
  return (site: Site) => {
    if (site.done) return { level: 'done', text: site.doneDate ? `${t('finishedOn')} ${formatDate(site.doneDate)}` : t('finished') }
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
    // Приоритетните са най-отгоре, а завършените най-отдолу.
    const rank = (s: Site) => (s.done ? 2 : isPriority(s) ? 0 : 1)
    sites.sort((a, b) => rank(a) - rank(b))
    return Promise.all(sites.map(async (site) => ({
      site,
      todayTeam: workers.filter((w) => shifts.some((x) => x.siteId === site.id && x.workerId === w.id)).map((w) => w.name).join(', '),
      team: workers.filter((w) => site.workerIds?.includes(w.id)).map((w) => w.name).join(', '),
      photos: await db.photos.where('siteId').equals(site.id).count(),
      quotes: await db.quotes.where('siteId').equals(site.id).count(),
    })))
  }, [today])
  const empty = useLiveQuery(emptySites) ?? []
  const money = useLiveQuery(moneyBySite) ?? []
  const owed = money.reduce((sum, m) => sum + Math.max(0, m.remaining), 0)
  const jobs = useLiveQuery(() => db.jobs.count()) ?? 0
  const toBuy = useLiveQuery(async () => { const all = await shoppingBySite(); return leftToBuy(all) && { left: leftToBuy(all), urgent: urgentLeft(all) } }) || null
  const known = useLiveQuery(() => db.clients.filter((c) => !isBlank(c)).count())
  return (
    <>
      <div className="title-row">
        <h1>{t('sites')}</h1>
        <button className="primary" onClick={() => {
          // Екранът се отваря веднага, без да чака базата.
          if (known !== 0) location.hash = '#/new'
          else void buildOnce('.hero', async () => { location.hash = `#/site/${await createSite()}` })
        }}>
          {t('newSite')}
        </button>
      </div>
      {(money.length > 0 || toBuy) && (
        <div className="shortcuts">
          <a href="#/money"><Icon name="money" /><span>{t('payments')}<small>{owed ? `${t('remaining')}: ${formatMoney(owed)}` : t('allPaid')}</small></span></a>
          <a href="#/shopping"><Icon name="shopping" /><span>{t('shopping')}<small>{toBuy ? `${t('leftToBuy')}: ${toBuy.left}${toBuy.urgent ? ` · ${t('urgent')}: ${toBuy.urgent}` : ''}` : t('nothingToBuy')}</small></span></a>
        </div>
      )}
      {jobs > 0 && <div className="shortcuts"><a href="#/jobs"><Icon name="team" /><span>{t('myJobs')}</span></a></div>}
      {rows?.length === 0 && <p className="empty">{t('noSites')}</p>}
      {empty.length > 1 && (
        <div className="note actions">
          <span>{t('emptySites')}: {empty.length}</span>
          <button className="danger" onClick={(e) => removeItem({
            question: t('confirmDelete'), name: `${t('emptySites')}: ${empty.length}`,
            from: e.currentTarget.parentElement, remove: async () => deleteSites(await emptySites()),
          })}>{t('deleteEmpty')}</button>
        </div>
      )}
      <ul className="list sites">
        {rows?.map(({ site, team, todayTeam, photos, quotes }) => {
          const status = statusOf(site)
          const debt = site.done ? money.find((m) => m.site.id === site.id)?.remaining ?? 0 : 0
          return (
          <li key={site.id} className={status ? `due-${status.level}` : ''}>
            <a href={`#/site/${site.id}`}>
              <strong>{site.client.name || t('unnamed')}</strong>
              {isPriority(site) && <small className="priority">{t('priority')}</small>}
              <span>{site.address || t('noAddress')}</span>
              {status && <span className="due">{status.text}</span>}
              {debt > 0 && <span className="debt">{t('owes')} {formatMoney(debt)}</span>}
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
    <Fold icon="photos" title={t('photos')} open={false} state={photos?.length ? 'done' : undefined} summary={photos?.length || ''}>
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
            <button className="danger" onClick={(e) => removeItem({
              question: t('confirmDelete'), name: `${t('photo')} ${photos!.indexOf(open) + 1}`,
              from: e.currentTarget.closest('.viewer')!.querySelector('img'), remove: () => db.photos.delete(open.id),
            })}>{t('delete')}</button>
          </div>
        </div>
      )}
    </Fold>
  )
}

export function SiteScreen({ id }: { id: string }) {
  const t = useT()
  const [site, update] = useRecord(db.sites, id)
  const statusOf = useDeadline()
  const unit = useUnit()
  const quotes = useLiveQuery(() => db.quotes.where('siteId').equals(id).sortBy('createdAt'), [id])
  const workers = useLiveQuery(() => db.workers.orderBy('name').toArray())
  const [linking, setLinking] = useState(false)
  if (!site) return <Loading value={site} />

  const { client } = site
  const setClient = (patch: Partial<typeof client>) => {
    update((now) => ({ client: { ...now.client, ...patch } }))
    void updateClient(site.clientId, patch)
  }
  const setRoom = (roomId: string, patch: Partial<Room>) =>
    update({ rooms: site.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) })
  const setDone = (done: boolean) => update({ done, doneDate: done ? todayIso() : '' })
  const status = statusOf(site)
  const badDeadline = !!site.endDate && site.endDate < siteStart(site)
  // Подсказва се само първата непопълнена част, за да е ясно какво следва.
  const filled = { clients: !!client.name.trim() && !!site.address.trim(), rooms: site.rooms.some((r) => r.area), quotes: !!quotes?.length }
  const next = quotes && !site.done && (Object.keys(filled) as (keyof typeof filled)[]).find((k) => !filled[k])
  const stateOf = (k: keyof typeof filled) => (filled[k] ? 'done' : k === next ? 'next' : undefined)
  const area = site.rooms.reduce((sum, r) => sum + (r.area ?? 0), 0)

  return (
    <>
      <a className="back" href="#/">‹ {t('sites')}</a>
      <Hero eyebrow={t('site')} title={client.name || t('newSite')} subtitle={site.address}>
        {status && <span className={`due-${status.level}`}><span className="due">{status.text}</span></span>}
        <CallButton phone={client.phone} />
        {!isBlank(client) && <a className="button" href={`#/client/${site.clientId}`}>{t('history')}</a>}
      </Hero>
      <Folds>
      <h2 className="step"><span>1</span>{t('stepVisit')}</h2>
      <Fold icon="clients" title={t('clientAndAddress')} open={!client.name.trim()} state={stateOf('clients')}
        summary={site.address || client.phone}>
        {linking ? (
          <>
            <ClientPicker except={site.clientId} onPick={async (c) => {
              await assignClient(id, c.id)
              const { name, taxId, phone, email } = c
              update({ clientId: c.id, client: { name, taxId, phone, email } })
              setLinking(false)
            }} />
            <button onClick={() => setLinking(false)}>{t('cancel')}</button>
          </>
        ) : (
          <>
            <ClientFields client={client} onChange={setClient}
              address={<Text label={t('siteAddress')} value={site.address} onChange={(address) => update({ address })} />}
              notes={<Text label={t('notes')} multiline value={site.notes} onChange={(notes) => update({ notes })} />} />
            <button className="link" onClick={() => setLinking(true)}>{t('linkClient')}</button>
          </>
        )}
      </Fold>
      <Fold icon="rooms" title={t('rooms')} open={false} state={stateOf('rooms')}
        summary={site.rooms.length ? `${site.rooms.length}${area > 0 ? ` · ${t('totalArea')} ${formatQty(area)} ${unit('m2')}` : ''}` : ''}>
        <RoomDictation rooms={site.rooms} onAdd={(changes) => build('.fold.small', () => update((now) => ({ rooms: applyRooms(now.rooms, changes) })))} />
        <Folds name="rooms">
        {site.rooms.map((room, i) => (
          <Fold small key={room.id} id={room.id} open={!room.area} title={`${t(room.kind)}${room.name && ` (${room.name})`}`}
            summary={room.area ? `${formatQty(room.area)} ${unit('m2')}` : t('noArea')}>
            <div className="grid four">
              <Field label={t('roomKind')}>
                {(fid) => (
                  <select id={fid} value={room.kind} onChange={(e) => setRoom(room.id, { kind: e.target.value as RoomKind })}>
                    {ROOM_KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
                  </select>
                )}
              </Field>
              <Decimal label={t('area')} value={room.area} onChange={(v) => setRoom(room.id, { area: v })} />
            </div>
            <More title={t('moreRoom')}>
            <div className="grid three">
              <Decimal label={t('perimeter')} value={room.perimeter ?? null} onChange={(v) => setRoom(room.id, { perimeter: v })} />
              <Decimal label={t('height')} value={room.height === undefined ? DEFAULT_HEIGHT : room.height} onChange={(v) => setRoom(room.id, { height: v })} />
            </div>
              <Text label={t('roomName')} value={room.name} onChange={(name) => setRoom(room.id, { name })} />
              <Text label={t('notes')} value={room.notes} onChange={(notes) => setRoom(room.id, { notes })} />
            </More>
            <button className="link danger" onClick={(e) => removeItem({
              question: t('confirmDelete'), from: e.currentTarget,
              name: `${t(room.kind)}${room.name && ` (${room.name})`}${room.area ? ` · ${formatQty(room.area)} ${unit('m2')}` : ''}`,
              remove: () => update((now) => ({ rooms: now.rooms.filter((r) => r.id !== room.id) })),
              restore: () => restoreRoom(id, room, i),
            })}>
              {t('delete')}
            </button>
          </Fold>
        ))}
        </Folds>
        <button onClick={() => buildOnce('.fold.small', () => update({
          rooms: [...site.rooms, { id: newId(), kind: 'kitchen', name: '', area: null, notes: '', perimeter: null,
            height: site.rooms.at(-1)?.height ?? DEFAULT_HEIGHT }],
        }))}>{t('addRoom')}</button>
      </Fold>
      <Photos siteId={id} />
      <Recordings siteId={id} />
      <h2 className="step"><span>2</span>{t('stepQuote')}</h2>
      <Fold icon="quotes" title={t('quotes')} open={false} state={stateOf('quotes')}
        summary={quotes?.length ? quotes.map((q) => `${q.number} · ${formatMoney(quoteTotals(q.lines, q.vatRate).total)}`).slice(-2).join(', ') : ''}>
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
        <button className="primary" onClick={() => buildOnce('.hero', async () => { location.hash = `#/quote/${await createQuote(id)}` })}>{t('newQuote')}</button>
      </Fold>
      <Payments site={site} />
      <h2 className="step"><span>3</span>{t('stepWork')}</h2>
      <Fold icon="deadline" title={t('deadline')} open={false} summary={status?.text ?? t('notSet')}>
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
          <input type="checkbox" checked={!!site.done} onChange={(e) => setDone(e.target.checked)} />
          <span>{t('siteDone')}</span>
        </label>
        {site.done && <Text label={t('doneDate')} type="date" value={site.doneDate ?? ''} onChange={(doneDate) => update({ doneDate })} />}
        <p className="muted">{t('deadlineHint')}</p>
      </Fold>
      <Fold icon="team" title={t('team')} open={false}
        summary={workers?.filter((w) => site.workerIds?.includes(w.id)).map((w) => w.name).join(', ') || t('nobody')}>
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
      </Fold>
      </Folds>
      <button className={site.done ? 'wide' : 'wide finish'} onClick={() => setDone(!site.done)}>{site.done ? t('reopenSite') : `✓ ${t('finishSite')}`}</button>
      <button className="link danger" onClick={() => removeItem({
        question: t('confirmDeleteSite'), name: [client.name || t('unnamed'), site.address].filter(Boolean).join(', '), from: null,
        remove: async () => {
          if (activeRecording.get()?.siteId === id) await stopRecording()
          await deleteSite(id)
          location.hash = '#/'
        },
      })}>{t('deleteSite')}</button>
    </>
  )
}
