import { removeItem } from './remove'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from '../db'
import { parsePriceCsv, toPriceCsv, type CsvError, type CsvRow } from '../domain/csv'
import { formatMoney } from '../domain/number'
import type { PriceItem } from '../domain/types'
import { useT } from '../i18n'
import { Decimal, downloadFile, FileButton, Text, UnitSelect, useUnit } from './common'

type Draft = Omit<PriceItem, 'material' | 'labor'> & { material: number | null; labor: number | null }

function Editor({ item, taken, onClose }: { item: Draft; taken: Set<string>; onClose: () => void }) {
  const t = useT()
  const [draft, setDraft] = useState(item)
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const { material, labor } = draft
  const code = draft.code.trim()
  const valid = code && !taken.has(code) && draft.nameEs.trim() && material !== null && labor !== null
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault()
      if (!valid) return
      await db.prices.put({
        ...draft, code, nameEs: draft.nameEs.trim(), nameBg: draft.nameBg.trim() || draft.nameEs.trim(), material, labor,
      })
      onClose()
    }}>
      <div className="grid">
        <Text label={t('code')} value={draft.code} onChange={(v) => set({ code: v })} />
        <Text label={t('category')} value={draft.category} onChange={(category) => set({ category })} />
        <Text label={t('nameBg')} value={draft.nameBg} onChange={(nameBg) => set({ nameBg })} />
        <Text label={t('nameEs')} value={draft.nameEs} onChange={(nameEs) => set({ nameEs })} />
        <Text label={t('nameCa')} value={draft.nameCa ?? ''} onChange={(nameCa) => set({ nameCa })} />
      </div>
      <div className="grid three">
        <UnitSelect value={draft.unit} onChange={(unit) => set({ unit })} />
        <Decimal label={t('material')} value={material} onChange={(v) => set({ material: v })} />
        <Decimal label={t('labor')} value={labor} onChange={(v) => set({ labor: v })} />
      </div>
      {!valid && <p className="muted">{t('itemInvalid')}</p>}
      <div className="actions">
        <button className="primary" disabled={!valid}>{t('save')}</button>
        <button type="button" onClick={onClose}>{t('cancel')}</button>
        {item.code && (
          <button type="button" className="danger" onClick={(e) => removeItem({
            question: t('confirmDelete'), name: item.nameBg || item.nameEs, from: e.currentTarget,
            remove: async () => { await db.prices.delete(item.id); onClose() },
          })}>{t('delete')}</button>
        )}
      </div>
    </form>
  )
}

const importRows = (rows: CsvRow[], replace: boolean) =>
  db.transaction('rw', db.prices, async () => {
    if (replace) await db.prices.clear()
    const ids = new Map((await db.prices.toArray()).map((p) => [p.code, p.id]))
    await db.prices.bulkPut(rows.map((r) => ({ ...r, id: ids.get(r.code) ?? newId() })))
  })

export function PricesScreen() {
  const t = useT()
  const unit = useUnit()
  const items = useLiveQuery(() => db.prices.orderBy('code').toArray())
  const [editing, setEditing] = useState<Draft | null>(null)
  const [pending, setPending] = useState<CsvRow[] | null>(null)
  const [errors, setErrors] = useState<(Omit<CsvError, 'code'> & { code: CsvError['code'] | 'encoding' })[]>([])
  if (!items) return null

  const read = async ([file]: File[]) => {
    setPending(null)
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      const result = parsePriceCsv(text)
      setErrors(result.errors)
      if (!result.errors.length) setPending(result.rows)
    } catch {
      setErrors([{ line: 1, code: 'encoding' }])
    }
  }
  const apply = async (replace: boolean) => { await importRows(pending!, replace); setPending(null) }
  const editor = editing && (
    <Editor key={editing.id} item={editing} onClose={() => setEditing(null)}
      taken={new Set(items.filter((i) => i.id !== editing.id).map((i) => i.code))} />
  )
  const isNew = editing && !items.some((i) => i.id === editing.id)

  return (
    <>
      <div className="title-row">
        <h1>{t('prices')}</h1>
        <button className="primary" onClick={() => setEditing({
          id: newId(), code: '', category: '', nameBg: '', nameEs: '', unit: 'm2', material: null, labor: null,
        })}>{t('addItem')}</button>
      </div>
      <p className="note">{t('pricesSample')}</p>
      <div className="actions">
        <FileButton label={t('importCsv')} accept=".csv,text/csv,text/plain" onFiles={read} />
        <button onClick={() => downloadFile(new File([toPriceCsv(items)], 'precios.csv', { type: 'text/csv' }))}>{t('exportCsv')}</button>
      </div>
      <p className="muted">{t('csvHelp')}</p>
      {errors.length > 0 && (
        <div className="note warn" role="alert">
          <strong>{t('csvErrors')}</strong>
          <ul>{errors.slice(0, 20).map((e, i) => <li key={i}>{t('row')} {e.line}: {t(`e_${e.code}`)}</li>)}</ul>
        </div>
      )}
      {pending && (
        <div className="note" role="status">
          <strong>{t('csvReady')} {pending.length}</strong>
          <div className="actions">
            <button className="primary" onClick={() => apply(true)}>{t('csvReplace')}</button>
            <button onClick={() => apply(false)}>{t('csvMerge')}</button>
            <button onClick={() => setPending(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}
      {isNew && editor}
      <ul className="list">
        {items.map((i) => (
          <li key={i.id}>
            {editing?.id === i.id ? editor : (
              <button onClick={() => setEditing(i)}>
                <strong>{i.nameBg}</strong>
                <span>{i.nameEs}</span>
                <small>{i.code} · {t('materials')} {formatMoney(i.material)} + {t('laborShort')} {formatMoney(i.labor)} / {unit(i.unit)}</small>
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
