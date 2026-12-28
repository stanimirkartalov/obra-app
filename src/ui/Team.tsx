import { build } from './build'
import { removeItem } from './remove'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteWorker, newId, setAssigned, restoreAssigned } from '../db'
import type { Worker } from '../domain/types'
import { useT } from '../i18n'
import { TeamTabs, Text } from './common'

function Editor({ worker, isNew, onClose }: { worker: Worker; isNew: boolean; onClose: () => void }) {
  const t = useT()
  const [draft, setDraft] = useState(worker)
  const set = (p: Partial<Worker>) => setDraft((d) => ({ ...d, ...p }))
  const name = draft.name.trim()
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault()
      if (!name) return
      const save = async () => { await db.workers.put({ ...draft, name }); onClose() }
      await (isNew ? build('.worker', save) : save())
    }}>
      <div className="grid">
        <Text label={t('name')} value={draft.name} onChange={(v) => set({ name: v })} />
        <Text label={t('trade')} value={draft.trade} onChange={(trade) => set({ trade })} />
        <Text label={t('phone')} type="tel" value={draft.phone} onChange={(phone) => set({ phone })} />
      </div>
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
  const [editing, setEditing] = useState<Worker | null>(null)
  if (!workers || !sites) return null
  const isNew = !!editing && !workers.some((w) => w.id === editing.id)
  const editor = editing && <Editor key={editing.id} worker={editing} isNew={isNew} onClose={() => setEditing(null)} />
  return (
    <>
      <div className="title-row">
        <h1>{t('team')}</h1>
        <button className="primary" onClick={() => setEditing({ id: newId(), name: '', trade: '', phone: '' })}>{t('addWorker')}</button>
      </div>
      <TeamTabs active="team" />
      {isNew && editor}
      {workers.length === 0 && !editing && <p className="empty">{t('noWorkers')}</p>}
      {workers.map((w) => {
        if (editing?.id === w.id) return <div key={w.id}>{editor}</div>
        const assigned = sites.filter((s) => s.workerIds?.includes(w.id))
        return (
          <div className="card worker" key={w.id}>
            <div className="title-row">
              <h2>{w.name}{w.trade && <span className="muted"> · {w.trade}</span>}</h2>
              <button className="link" onClick={() => setEditing(w)}>{t('edit')}</button>
            </div>
            {w.phone && <p><a href={`tel:${w.phone.replace(/[^\d+]/g, '')}`}>{w.phone}</a></p>}
            {assigned.length === 0 ? <p className="muted">{t('notAssigned')}</p> : (
              <ul className="plain">
                {assigned.map((s) => <li key={s.id}><a href={`#/site/${s.id}`}>{s.client.name || t('unnamed')}{s.address && `, ${s.address}`}</a></li>)}
              </ul>
            )}
            {sites.length > 0 && (
              <details>
                <summary>{t('assignSites')}</summary>
                {sites.map((s) => (
                  <label className="check" key={s.id}>
                    <input type="checkbox" checked={!!s.workerIds?.includes(w.id)}
                      onChange={(e) => setAssigned(s.id, w.id, e.target.checked)} />
                    <span>{s.client.name || t('unnamed')}{s.address && `, ${s.address}`}</span>
                  </label>
                ))}
              </details>
            )}
          </div>
        )
      })}
    </>
  )
}
