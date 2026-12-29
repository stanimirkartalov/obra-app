import { build } from './build'
import { removeItem } from './remove'
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from '../db'
import { parsePriceCsv, toPriceCsv, type CsvError, type CsvRow } from '../domain/csv'
import { formatMoney } from '../domain/number'
import { isReady, nextCode, type PriceChange, type PriceDraft as Draft } from '../domain/priceDictation'
import { useT } from '../i18n'
import { PriceDictation } from './Dictation'
import { Fold, Folds, More } from './layout'
import { Decimal, downloadFile, FileButton, Text, UnitSelect, useUnit } from './common'

function Editor({ item, isNew, last, taken, onClose, onSaved }: { onSaved: (category: string) => void; item: Draft; isNew: boolean; last: boolean; taken: Set<string>; onClose: () => void }) {
  const t = useT()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { form.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const [draft, setDraft] = useState(item)
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const { material, labor } = draft
  const code = draft.code.trim()
  const valid = code && !taken.has(code) && draft.nameEs.trim() && material !== null && labor !== null
  return (
    <form ref={form} className="card" onSubmit={async (e) => {
      e.preventDefault()
      if (!valid) return
      const save = async () => {
        await db.prices.put({
          ...draft, code, nameEs: draft.nameEs.trim(), nameBg: draft.nameBg.trim() || draft.nameEs.trim(), material, labor,
        })
        onSaved(draft.category)
        onClose()
      }
      await (isNew && last ? build('.list li', save) : save())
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
        {!isNew && (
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

/** Пълните записва веднага и връща непълните, за да се довършат на ръка. */
const saveDictated = (changes: PriceChange[], waiting: Draft[]) =>
  db.transaction('rw', db.prices, async () => {
    const items: Draft[] = [...await db.prices.toArray(), ...waiting]
    const unfinished: Draft[] = []
    for (const change of changes) {
      const item = { ...change.item, code: change.item.code || nextCode(change.item.category, items) }
      items.push(item)
      if (isReady(change)) await db.prices.put({ ...item, material: item.material!, labor: item.labor! })
      else unfinished.push(item)
    }
    return unfinished
  })

export function PricesScreen() {
  const t = useT()
  const unit = useUnit()
  const items = useLiveQuery(() => db.prices.orderBy('code').toArray())
  // Непълните от диктовка чакат ред след отворената дейност.
  const [queue, setQueue] = useState<Draft[]>([])
  const editing = queue[0]
  const edit = (item: Draft) => setQueue((q) => [item, ...q.filter((x) => x.id !== item.id)])
  const [pending, setPending] = useState<CsvRow[] | null>(null)
  const [errors, setErrors] = useState<(Omit<CsvError, 'code'> & { code: CsvError['code'] | 'encoding' })[]>([])
  // Групата на току-що записаното се отваря, за да се вижда къде е отишло.
  const [shown, setShown] = useState<string | null>(null)
  if (!items) return null
  const groups = [...new Set(items.map((i) => i.category))]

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
  const isNew = !!editing && !items.some((i) => i.id === editing.id)
  const editor = editing && (
    <Editor key={editing.id} item={editing} isNew={isNew} last={queue.length === 1} onSaved={setShown} onClose={() => setQueue((q) => q.filter((x) => x.id !== editing.id))}
      taken={new Set(items.filter((i) => i.id !== editing.id).map((i) => i.code))} />
  )

  return (
    <>
      <div className="title-row">
        <h1>{t('prices')}</h1>
        <button className="primary" onClick={() => edit({
          id: newId(), code: '', category: '', nameBg: '', nameEs: '', unit: 'm2', material: null, labor: null,
        })}>{t('addItem')}</button>
      </div>
      <p className="note">{t('pricesSample')}</p>
      <PriceDictation onAdd={(changes) => {
        const save = async () => {
          const unfinished = await saveDictated(changes, queue)
          setQueue((q) => [...q, ...unfinished])
          setShown(changes.findLast(isReady)?.item.category ?? null)
        }
        // Непълните се отварят веднага и екранът отива при тях.
        return changes.every(isReady) && !editing ? build('.list li', save) : save()
      }} />
      <More title={t('csvTitle')}>
      <div className="actions">
        <FileButton label={t('importCsv')} accept=".csv,text/csv,text/plain" onFiles={read} />
        <button onClick={() => downloadFile(new File([toPriceCsv(items)], 'precios.csv', { type: 'text/csv' }))}>{t('exportCsv')}</button>
      </div>
      <p className="muted">{t('csvHelp')}</p>
      </More>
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
      <Folds>
      {groups.map((group) => {
        const own = items.filter((i) => i.category === group)
        return (
      <Fold key={group} id={`g ${group}`} icon="prices" title={group || t('other')} open={false} force={shown === group} summary={own.length}>
      <ul className="list">
        {own.map((i) => (
          <li key={i.id}>
            {editing?.id === i.id ? editor : (
              <button onClick={() => edit(i)}>
                <strong>{i.nameBg}</strong>
                <span>{i.nameEs}</span>
                <small>{i.code} · {t('materials')} {formatMoney(i.material)} + {t('laborShort')} {formatMoney(i.labor)} / {unit(i.unit)}</small>
              </button>
            )}
          </li>
        ))}
      </ul>
      </Fold>
        )
      })}
      </Folds>
    </>
  )
}
