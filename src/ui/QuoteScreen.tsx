import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId, restoreLine } from '../db'
import { materialsReady } from '../domain/materials'
import { formatMoney, formatQty } from '../domain/number'
import { formatDate, lineName, lineTotals, quoteDescription, missingFields, quoteTotals, type MissingField } from '../domain/quote'
import { guessSurface, isEstimated, roomSurface, sumSurface } from '../domain/surface'
import { MESSAGE_LANGS, SURFACES, VAT_RATES, type MessageLang, type PriceItem, type Quote, type QuoteLine, type Room, type Surface } from '../domain/types'
import { useT, type Key } from '../i18n'
import { AiError, getAi, type AiErrorCode } from '../ai'
import { catalanName } from '../domain/samplePrices'
import { LineDictation } from './Dictation'
import { build } from './build'
import { lastDeleted, removeItem } from './remove'
import { Fold, Folds, Hero, More, Working } from './layout'
import { Materials } from './Materials'
import { AiErrorNote } from './Visit'
import { quotePdf } from '../pdf'
import { Days, Decimal, FileActions, Loading, Text, UnitSelect, Field, useRecord, useUnit } from './common'

const MISSING_LABEL: Record<MissingField, Key> = {
  companyName: 'companyName', companyTaxId: 'companyTaxId', companyAddress: 'companyAddress',
  signature: 'signature', clientName: 'clientName', address: 'siteAddress', description: 'description',
  lines: 'linesMissing', incompleteLines: 'incompleteLines', materials: 'materialsMissing', date: 'date', validDays: 'validDays',
  startDate: 'startDate', durationDays: 'durationDays',
}

function Picker({ onPick, onClose }: { onPick: (p: PriceItem) => void; onClose: () => void }) {
  const t = useT()
  const unit = useUnit()
  const [query, setQuery] = useState('')
  const items = useLiveQuery(() => db.prices.orderBy('code').toArray())
  const q = query.trim().toLowerCase()
  const found = items?.filter((i) =>
    `${i.code} ${i.category} ${i.nameBg} ${i.nameEs}`.toLowerCase().includes(q))
  return (
    <div className="card">
      <Text label={t('search')} type="search" value={query} onChange={setQuery} />
      {found?.length === 0 && <p className="muted">{t('nothingFound')}</p>}
      <ul className="list picker">
        {found?.map((i) => (
          <li key={i.id}>
            <button onClick={() => onPick(i)}>
              <strong>{i.nameBg}</strong>
              <span>{i.nameEs}</span>
              <small>{formatMoney(i.material + i.labor)} / {unit(i.unit)}</small>
            </button>
          </li>
        ))}
      </ul>
      <button onClick={onClose}>{t('close')}</button>
    </div>
  )
}

/** Избор на помещения; количеството става сборът им. */
function RoomAreas({ line, rooms, onChange }: {
  line: QuoteLine; rooms: Room[]; onChange: (p: Partial<QuoteLine>) => void
}) {
  const t = useT()
  const unit = useUnit()
  const surface = line.surface ?? guessSurface(line)
  const usable = rooms.filter((r) => roomSurface(r, surface) !== null)
  const picked = usable.filter((r) => line.roomIds?.includes(r.id)).map((r) => r.id)
  if (!rooms.some((r) => r.area || r.perimeter)) return null
  const sum = sumSurface(rooms, picked, surface)
  const all = picked.length === usable.length
  const pick = (roomIds: string[], next: Surface = surface) =>
    onChange({ roomIds, surface: next, qty: roomIds.length ? sumSurface(rooms, roomIds, next) : null })
  const estimated = usable.some((r) => picked.includes(r.id) && isEstimated(r, surface))
  return (
    <div className="room-areas">
      <Field label={t('surface')}>
        {(id) => (
          <select id={id} value={surface} onChange={(e) => {
            const next = e.target.value as Surface
            if (picked.length) pick(picked, next)
            else onChange({ surface: next })
          }}>
            {SURFACES.map((s) => <option key={s} value={s}>{t(`surface_${s}`)}</option>)}
          </select>
        )}
      </Field>
      <div className="chips" role="group" aria-label={t('fromRooms')}>
        {usable.map((r) => {
          const on = picked.includes(r.id)
          return (
            <button key={r.id} aria-pressed={on} onClick={() => pick(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])}>
              {on && '✓ '}{r.name || t(r.kind)} {isEstimated(r, surface) && '≈ '}{formatQty(roomSurface(r, surface)!)} {unit('m2')}
            </button>
          )
        })}
        {usable.length > 1 && <button onClick={() => pick(all ? [] : usable.map((r) => r.id))}>{t(all ? 'pickNone' : 'pickAll')}</button>}
      </div>
      {picked.length > 0 && (
        <p className="room-sum">
          <strong>{t('roomSum')}: {estimated && '≈ '}{formatQty(sum)} {unit('m2')}</strong>
          {line.qty !== sum && <button onClick={() => onChange({ qty: sum })}>{t('useSum')}</button>}
        </p>
      )}
      {surface !== 'floor' && <p className="muted">{t(estimated ? 'wallsEstimated' : 'openings')}</p>}
    </div>
  )
}

function LineCard({ line, lang, detailed, rooms, onChange, onDelete }: {
  line: QuoteLine; lang: MessageLang; detailed: boolean; rooms: Room[]; onChange: (p: Partial<QuoteLine>) => void; onDelete: (from: Element) => void
}) {
  const t = useT()
  const totals = lineTotals(line)
  const value = (lang === 'ca' ? line.nameCa : line.nameEs) ?? ''
  // Готовото име не пречи; решава се при отваряне, за да не избяга полето по време на писане.
  const [named] = useState(!!value.trim())
  const name = <Text label={t(lang === 'ca' ? 'nameCa' : 'nameEs')} value={value} onChange={(v) => onChange(lang === 'ca' ? { nameCa: v } : { nameEs: v })} />
  return (
    <Fold small id={line.id} open={!totals} title={<span className="line-name">{line.nameBg || line.nameEs || t('customLine')}</span>}
      summary={totals ? formatMoney(totals.total) : t('incomplete')}>
      {!named && name}
      <div className="grid four">
        <Decimal label={t('qty')} value={line.qty} onChange={(qty) => onChange({ qty })} />
        <UnitSelect value={line.unit} onChange={(unit) => onChange({ unit })} />
      </div>
      {line.unit === 'm2' && <RoomAreas line={line} rooms={rooms} onChange={onChange} />}
      <div className="grid four prices">
        <Decimal label={t('material')} value={line.material} onChange={(material) => onChange({ material })} />
        <Decimal label={t('labor')} value={line.labor} onChange={(labor) => onChange({ labor })} />
      </div>
      {named && <More title={t(lang === 'ca' ? 'nameCa' : 'nameEs')}>{name}</More>}
      {detailed && <Materials line={line} lang={lang} onChange={onChange} />}
      <div className="title-row">
        <button className="link danger" onClick={(e) => onDelete(e.currentTarget)}>{t('delete')}</button>
        <strong>{t('lineTotal')}: {totals ? formatMoney(totals.total) : '—'}</strong>
      </div>
    </Fold>
  )
}

function LanguagePicker({ quote, update }: {
  quote: Quote; update: (p: Partial<Quote> | ((q: Quote) => Partial<Quote>)) => void
}) {
  const t = useT()
  const lang = quote.lang ?? 'es'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AiErrorCode | null>(null)
  // Превеждат се само празните каталонски полета; написаното от майстора не се пипа.
  const empty = (x: { nameEs: string; nameCa?: string }) => !!x.nameEs.trim() && !x.nameCa?.trim()
  const lines = [...quote.lines, ...(quote.detailed ? quote.lines.flatMap((l) => l.materials ?? []) : [])].filter(empty)
  const description = quote.description.trim() && !quote.descriptionCa?.trim() ? quote.description.trim() : ''
  // Ако междувременно офертата е затворена или одобрена, преводът се отказва.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => { open.current = false }
  }, [])
  const translate = async () => {
    setBusy(true)
    setError(null)
    try {
      const texts = [...lines.map((l) => l.nameEs.trim()), ...(description ? [description] : [])]
      const done = await getAi().toCatalan(texts)
      const names = new Map(lines.map((l, i) => [l.id, done[i]]))
      if (!open.current) return
      update((now) => ({
        lines: now.lines.map((l) => {
          const fill = <T extends { id: string; nameEs: string; nameCa?: string }>(x: T): T =>
            names.has(x.id) && empty(x) ? { ...x, nameCa: names.get(x.id) } : x
          return { ...fill(l), ...(l.materials ? { materials: l.materials.map(fill) } : {}) }
        }),
        ...(description && !now.descriptionCa?.trim() ? { descriptionCa: done.at(-1) } : {}),
      }))
    } catch (e) {
      setError(e instanceof AiError ? e.code : 'service')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <fieldset className="segmented" disabled={busy}>
        <legend>{t('quoteLang')}</legend>
        {MESSAGE_LANGS.map((l) => (
          <label key={l}>
            <input type="radio" name="quoteLang" checked={lang === l} onChange={() => update(l === 'es' ? { lang: l } : {
              lang: l, lines: quote.lines.map((x) => ({ ...x, nameCa: catalanName(x) })),
            })} />
            <span lang={l}>{l === 'es' ? 'Español' : 'Català'}</span>
          </label>
        ))}
      </fieldset>
      {lang === 'ca' && (lines.length > 0 || description) && (
        <>
          <button disabled={busy} onClick={translate}>{busy ? t('writing') : t('translate')}</button>
          <p className="muted hint">{t('translateHint')}</p>
        </>
      )}
      {error && <AiErrorNote code={error} />}
    </section>
  )
}

function Totals({ quote, onVat }: { quote: Quote; onVat?: (r: Quote['vatRate']) => void }) {
  const t = useT()
  const totals = quoteTotals(quote.lines, quote.vatRate)
  return (
    <section className="card" data-tone="money">
      <h2>{t('totals')}</h2>
      {onVat && (
        <fieldset className="segmented">
          <legend>{t('vat')}</legend>
          {VAT_RATES.map((r) => (
            <label key={r}>
              <input type="radio" name="vat" checked={quote.vatRate === r} onChange={() => onVat(r)} />
              <span>{r}%</span>
            </label>
          ))}
        </fieldset>
      )}
      {quote.vatRate === 10 && <p className="note">{t('vat10')}</p>}
      <dl className="totals">
        <dt>{t('materials')}</dt><dd>{formatMoney(totals.material)}</dd>
        <dt>{t('laborShort')}</dt><dd>{formatMoney(totals.labor)}</dd>
        <dt>{t('materialShare')}</dt><dd className={totals.overMaterialLimit ? 'error' : ''}>{formatQty(totals.materialShare)}%</dd>
        <dt>{t('base')}</dt><dd>{formatMoney(totals.base)}</dd>
        <dt>{t('vat')} {quote.vatRate}%</dt><dd>{formatMoney(totals.vat)}</dd>
        <dt className="grand">{t('total')}</dt><dd className="grand">{formatMoney(totals.total)}</dd>
      </dl>
      {totals.overMaterialLimit && <p className="note warn" role="status">{t('over40')}</p>}
      <p className="muted">{t(quote.detailed ? 'clientSees' : 'onlyYou')}</p>
    </section>
  )
}

function DetailedCheck({ quote, onChange }: { quote: Quote; onChange: (detailed: boolean) => void }) {
  const t = useT()
  // Одобрена оферта не може да мине в подробна с недовършен списък.
  const blocked = !!quote.approved && !quote.detailed && !materialsReady(quote)
  return (
    <label className="check">
      <input type="checkbox" disabled={blocked} checked={!!quote.detailed} onChange={(e) => onChange(e.target.checked)} />
      <span>{t('detailed')}<small className="muted">{t(blocked ? 'materialsMissing' : quote.approved ? 'detailedApproved' : 'detailedHint')}</small></span>
    </label>
  )
}

function ApprovedQuote({ quote, onReopen, onDetailed }: {
  quote: Quote; onReopen: () => void; onDetailed: (detailed: boolean) => void
}) {
  const t = useT()
  const unit = useUnit()
  const [file, setFile] = useState<File | null>()
  useEffect(() => {
    let live = true
    // Старият файл се маха веднага, за да не се прати по погрешка другият вид оферта.
    setFile(undefined)
    quotePdf(quote).then((f) => live && setFile(f), (e) => { console.error(e); if (live) setFile(null) })
    return () => { live = false }
  }, [quote])
  return (
    <>
      <p className="note">{t('approvedInfo')}</p>
      <DetailedCheck quote={quote} onChange={onDetailed} />
      {file === undefined && <Working>{t('preparing')}</Working>}
      {file === null && <p className="error" role="alert">{t('pdfError')}</p>}
      {file && <FileActions file={file} label={t('download')} />}
      <section>
        <h2>{t('lines')}</h2>
        <ul className="list">
          {quote.lines.map((l) => (
            <li key={l.id} className="static">
              <strong>{lineName(l, quote.lang ?? 'es')}</strong>
              <span>{formatQty(l.qty!)} {unit(l.unit)}</span>
              <small>{formatMoney(lineTotals(l)!.total)}</small>
            </li>
          ))}
        </ul>
      </section>
      <Totals quote={quote} />
      <button onClick={() => confirm(t('confirmReopen')) && onReopen()}>{t('reopen')}</button>
    </>
  )
}

export function QuoteScreen({ id }: { id: string }) {
  const t = useT()
  const [quote, update] = useRecord(db.quotes, id)
  const siteId = quote?.siteId ?? ''
  const site = useLiveQuery(() => db.sites.get(siteId), [siteId])
  const settings = useLiveQuery(() => db.settings.get('main'))
  const [picking, setPicking] = useState(false)
  if (!quote) return <Loading value={quote} />
  if (!site || !settings) return <Loading value={undefined} />

  const { company } = settings
  const { client, address } = site
  const lang = quote.lang ?? 'es'
  const missing = missingFields(quote, company, client, address)
  const addLine = (line: Omit<QuoteLine, 'id' | 'qty'>) =>
    void build('.fold.small', () => update({ lines: [...quote.lines, { ...line, id: newId(), qty: null }] }))

  const approve = () => {
    const over = quoteTotals(quote.lines, quote.vatRate).overMaterialLimit
    if (quote.vatRate === 10 && over && !confirm(t('confirmApprove10'))) return
    lastDeleted.set(null)
    update({ approved: { at: new Date().toISOString(), company, client, address } })
    scrollTo(0, 0)
  }

  return (
    <>
      <a className="back" href={`#/site/${site.id}`}>‹ {t('site')}</a>
      <Hero eyebrow={client.name || t('unnamed')} title={`${t('quote')} ${quote.number}`} subtitle={address}>
        <span className={`badge ${quote.approved ? 'ok' : ''}`}>{quote.approved ? t('approved') : t('draft')}</span>
        <strong className="hero-total">{formatMoney(quoteTotals(quote.lines, quote.vatRate).total)}</strong>
      </Hero>
      {quote.approved ? (
        <ApprovedQuote quote={quote} onReopen={() => update({ approved: null })} onDetailed={(detailed) => update({ detailed })} />
      ) : (
        <>
          <Folds>
          <Fold icon="kind" title={t('quoteKind')} open={false}
            summary={`${lang === 'ca' ? 'Català' : 'Español'} · ${t(quote.detailed ? 'withBreakdown' : 'noBreakdown')}`}>
            <LanguagePicker quote={quote} update={update} />
            <DetailedCheck quote={quote} onChange={(detailed) => update({ detailed })} />
          </Fold>
          <Fold icon="deadline" title={t('quoteData')} open={false} state={quoteDescription(quote).trim() && quote.durationDays ? 'done' : 'next'}
            summary={`${formatDate(quote.date)}${quote.durationDays ? ` · ${quote.durationDays} ${t('workDays')}` : ''}`}>
            {lang === 'ca'
              ? <Text label={t('descriptionCa')} multiline value={quote.descriptionCa ?? ''} onChange={(descriptionCa) => update({ descriptionCa })} />
              : <Text label={t('descriptionEs')} multiline value={quote.description} onChange={(description) => update({ description })} />}
            <div className="grid">
              <Text label={t('date')} type="date" value={quote.date} onChange={(date) => update({ date })} />
              <Days label={t('validDays')} value={quote.validDays} onChange={(validDays) => update({ validDays })} />
              <Text label={t('startDate')} type="date" value={quote.startDate} onChange={(startDate) => update({ startDate })} />
              <Days label={t('durationDays')} value={quote.durationDays} onChange={(durationDays) => update({ durationDays })} />
            </div>
          </Fold>
          </Folds>
          <section>
            <h2>{t('lines')}{quote.lines.length > 0 && ` (${quote.lines.length})`}</h2>
            <Folds name="lines">
            {quote.lines.map((line, i) => (
              <LineCard key={line.id} line={line} lang={lang} detailed={!!quote.detailed} rooms={site.rooms}
                onChange={(p) => update((now) => ({ lines: now.lines.map((l) => (l.id === line.id ? { ...l, ...p } : l)) }))}
                onDelete={(from) => removeItem({
                  question: t('confirmDelete'), name: line.nameBg || line.nameEs || t('customLine'), from,
                  remove: () => update((now) => ({ lines: now.lines.filter((l) => l.id !== line.id) })),
                  restore: () => restoreLine(id, line, i),
                })} />
            ))}
            </Folds>
            <LineDictation rooms={site.rooms} onAdd={(added) => build('.fold.small', () => update((now) => ({ lines: [...now.lines, ...added] })))} />
            {picking ? (
              <Picker onClose={() => setPicking(false)} onPick={({ nameBg, nameEs, nameCa, unit, material, labor }) => {
                addLine({ nameBg, nameEs, nameCa: catalanName({ nameEs, nameCa }), unit, material, labor })
                setPicking(false)
              }} />
            ) : (
              <div className="actions">
                <button className="primary" onClick={() => setPicking(true)}>{t('addFromList')}</button>
                <button onClick={() => addLine({ nameBg: '', nameEs: '', unit: 'ud', material: null, labor: null })}>{t('customLine')}</button>
              </div>
            )}
          </section>
          <Totals quote={quote} onVat={(vatRate) => update({ vatRate })} />
          {missing.length > 0 && (
            <div className="note">
              <strong>{t('missing')}</strong>
              <ul>{missing.map((m) => <li key={m}>{t(MISSING_LABEL[m])}</li>)}</ul>
              {missing.some((m) => m.startsWith('company') || m === 'signature') && <p><a href={`#/settings/${missing.some((m) => m.startsWith('company')) ? 'company' : 'sign'}`}>{t('goSettings')}</a></p>}
              {missing.some((m) => m === 'clientName' || m === 'address') && <p><a href={`#/site/${site.id}`}>{t('goSite')}</a></p>}
            </div>
          )}
          <button className="primary wide" disabled={missing.length > 0} onClick={approve}>{t('approve')}</button>
          <button className="link danger" onClick={() => removeItem({
            question: t('confirmDelete'), name: `${t('quote')} ${quote.number}, ${client.name || t('unnamed')}`, from: null,
            remove: async () => { await db.quotes.delete(id); location.hash = `#/site/${site.id}` },
          })}>{t('delete')}: {quote.number}</button>
        </>
      )}
    </>
  )
}
