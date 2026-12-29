import { build } from './build'
import { removeItem } from './remove'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteWorker, newId, setAssigned, restoreAssigned, saveWorker } from '../db'
import { byTime, clashes, WORKER_COLORS, workerColors } from '../domain/shifts'
import { whatsappUrl } from '../domain/whatsapp'
import type { Site, Worker } from '../domain/types'
import { useT } from '../i18n'
import { CallButton, initials } from './Clients'
import { Fold, Folds, More } from './layout'
import { TeamTabs, Text, useToday } from './common'

function Editor({ worker, workers, isNew, onClose }: { worker: Worker; workers: Worker[]; isNew: boolean; onClose: () => void }) {
  const t = useT()
  const [draft, setDraft] = useState(worker)
  const set = (p: Partial<Worker>) => setDraft((d) => ({ ...d, ...p }))
  const name = draft.name.trim()
  const colors = workerColors(isNew ? [...workers, worker] : workers)
  const color = draft.color ?? colors.get(worker.id)!
  const sameColor = workers.filter((w) => w.id !== worker.id && colors.get(w.id) === color)
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault()
      if (!name) return
      const save = async () => { await saveWorker({ ...draft, name, color }); onClose() }
      await (isNew ? build('.worker', save) : save())
    }}>
      <div className="grid">
        <Text label={t('name')} value={draft.name} onChange={(v) => set({ name: v })} />
        <Text label={t('tradeLabel')} value={draft.trade} onChange={(trade) => set({ trade })} />
        <Text label={t('phone')} type="tel" value={draft.phone} onChange={(phone) => set({ phone })} />
      </div>
      <fieldset className="swatches">
        <legend>{t('color')}</legend>
        {Array.from({ length: WORKER_COLORS }, (_, i) => {
          const taken = workers.filter((w) => w.id !== worker.id && colors.get(w.id) === i)
          return (
            <button key={i} type="button" data-person={i} aria-pressed={color === i} onClick={() => set({ color: i })}
              aria-label={`${t('color')} ${i + 1}${taken.length ? `, ${t('colorTaken')}: ${taken.map((w) => w.name).join(', ')}` : ''}`}>
              {color === i ? '✓' : taken.length > 0 && initials(taken[0].name)}
            </button>
          )
        })}
        {sameColor.length > 0
          ? <small role="status">{t('thisColor')} {t('colorTaken')}: {sameColor.map((w) => w.name).join(', ')}</small>
          : workers.some((w) => w.id !== worker.id) && <small className="muted">{t('colorHint')}</small>}
      </fieldset>
      <div className="actions">
        <button className="primary" disabled={!name}>{t('save')}</button>
        <button type="button" onClick={onClose}>{t('cancel')}</button>
        {!isNew && (
          <button type="button" className="danger" onClick={(e) => {
            let siteIds: string[] = []
            removeItem({
              question: t('confirmDeleteWorker'), name: worker.name, from: e.currentTarget,
              remove: async () => {
                siteIds = (await db.sites.filter((s) => !!s.workerIds?.includes(worker.id)).toArray()).map((s) => s.id)
                await deleteWorker(worker.id)
                onClose()
              },
              restore: () => restoreAssigned(worker.id, siteIds),
            })
          }}>{t('delete')}</button>
        )}
      </div>
    </form>
  )
}

export function TeamScreen() {
  const t = useT()
  const workers = useLiveQuery(() => db.workers.orderBy('name').toArray())
  const sites = useLiveQuery(async () =>
    (await db.sites.orderBy('createdAt').reverse().toArray()).filter((s) => !s.done))
  const day = useToday()
  const today = useLiveQuery(() => db.shifts.where('date').equals(day).toArray(), [day]) ?? []
  const colors = workerColors(workers ?? [])
  const siteName = (s?: Site) => s && [s.client.name || t('unnamed'), s.address].filter(Boolean).join(', ')
  const [editing, setEditing] = useState<Worker | null>(null)
  if (!workers || !sites) return null
  const isNew = !!editing && !workers.some((w) => w.id === editing.id)
  const editor = editing && <Editor key={editing.id} worker={editing} workers={workers} isNew={isNew} onClose={() => setEditing(null)} />
  return (
    <>
      <div className="title-row">
        <h1>{t('team')}</h1>
        <button className="primary" onClick={() => setEditing({ id: newId(), name: '', trade: '', phone: '' })}>{t('addWorker')}</button>
      </div>
      <TeamTabs active="team" />
      {isNew && editor}
      {workers.length === 0 && !editing && <p className="empty">{t('noWorkers')}</p>}
      <Folds>
      {workers.map((w) => {
        if (editing?.id === w.id) return <div key={w.id}>{editor}</div>
        const assigned = sites.filter((s) => s.workerIds?.includes(w.id))
        const now = today.filter((x) => x.workerId === w.id).sort(byTime)
        return (
          <div className="worker" key={w.id}>
            <Fold id={w.id} open={false} title={w.name} mark={<span className="avatar" data-person={colors.get(w.id)} aria-hidden="true">{initials(w.name)}</span>}
              summary={<><strong className={w.trade ? 'trade' : ''}>{w.trade || t('noTrade')}</strong>{w.phone && <span>{w.phone}</span>}</>}>
              <div className="actions">
                <CallButton phone={w.phone} />
                {w.phone.trim() && <a className="button" href={whatsappUrl(w.phone, '')} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                <button onClick={() => setEditing(w)}>{t('edit')}</button>
              </div>
              <h3>{t('whereToday')}</h3>
              {now.length === 0 ? <p>{t('nothingToday')}</p> : clashes(now).length > 0 ? (
                <p className="clash">{t('clash')}: {now.map((x) => siteName(sites.find((s) => s.id === x.siteId))).join(' + ')}. {t('clashFix')}</p>
              ) : now.map((x) => <p key={x.id}>{x.part && `${t(x.part)}: `}<a href={`#/site/${x.siteId}`}>{siteName(sites.find((s) => s.id === x.siteId)) || t('unnamed')}</a></p>)}
              <p><a className="button" href="#/week">{t('openSchedule')}</a></p>
              {sites.length > 0 && (
                <More title={`${t('workerSites')} ${assigned.length || t('none')}`}>
                  <p className="muted">{t('workerSitesHint')}</p>
                  {sites.map((s) => (
                    <label className="check" key={s.id}>
                      <input type="checkbox" checked={!!s.workerIds?.includes(w.id)}
                        onChange={(e) => setAssigned(s.id, w.id, e.target.checked)} />
                      <span>{siteName(s)}</span>
                    </label>
                  ))}
                </More>
              )}
            </Fold>
          </div>
        )
      })}
      </Folds>
    </>
  )
}
