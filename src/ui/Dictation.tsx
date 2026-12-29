import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AiError, getAi, getKey, type AiErrorCode, type AiProvider } from '../ai'
import { db, newId } from '../db'
import { lineFromDictation } from '../domain/dictation'
import { materialFromDictation } from '../domain/materialDictation'
import { knownMaterials, materialCost } from '../domain/materials'
import { applyDictation, onFloor, type Drawing } from '../domain/drawing'
import { formatMoney, formatQty } from '../domain/number'
import { isReady, priceFromDictation, type PriceChange } from '../domain/priceDictation'
import { roomsFromDictation, type RoomChange } from '../domain/roomDictation'
import { DEFAULT_HEIGHT, isEstimated } from '../domain/surface'
import { PACKS, type Material, type QuoteLine, type Room } from '../domain/types'
import { useT } from '../i18n'
import { activeRecording, recordClip, type Clip } from '../recorder'
import { useStore } from '../store'
import { More, Working } from './layout'
import { useUnit } from './common'
import { AiErrorNote } from './Visit'

type Step = 'idle' | 'recording' | 'working' | 'review'

/** Майсторът диктува, преглежда разпознатото и чак тогава то се записва. Аудиото е само в паметта. */
function Dictation<T>({ label, hint, example, nothing, addLabel, read, show, onAdd, direct = false, about = 'dictation' }: {
  label: string; hint: string; example: string; nothing: string; addLabel: string
  read: (said: string, ai: AiProvider) => Promise<T[]>
  show: (item: T) => ReactNode
  onAdd: (items: T[]) => void
  /** Без преглед: текстът отива в поле, където и без това се вижда и поправя. */
  direct?: boolean
  about?: 'dictation' | 'drawing'
}) {
  const t = useT()
  const visit = useStore(activeRecording)
  const [step, setStep] = useState<Step>('idle')
  const [error, setError] = useState<AiErrorCode | 'mic' | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [text, setText] = useState('')
  const [items, setItems] = useState<T[]>([])
  const [skipped, setSkipped] = useState<T[]>([])
  const clip = useRef<Clip | null>(null)
  // За нов опит след грешка: аудиото, а щом е готов, само текстът.
  const pending = useRef<Blob | string | null>(null)
  // Сменя се при отказ и напускане, за да се пренебрегне закъснял отговор.
  const run = useRef(0)

  const reset = () => {
    run.current++
    clip.current?.cancel()
    clip.current = null
    pending.current = null
    setStep('idle')
    setError(null)
  }
  useEffect(() => () => {
    run.current++
    clip.current?.cancel()
  }, [])
  useEffect(() => {
    if (step !== 'recording') return
    const from = Date.now()
    setSeconds(0)
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500)
    return () => clearInterval(timer)
  }, [step])

  const process = async () => {
    const mine = ++run.current
    setStep('working')
    setError(null)
    try {
      const ai = getAi()
      if (pending.current instanceof Blob) {
        const said = pending.current.size ? await ai.transcribe(pending.current, about) : ''
        if (run.current !== mine) return
        if (!said) {
          pending.current = null
          throw new AiError('empty')
        }
        pending.current = said
      }
      const said = pending.current ?? ''
      const found = await read(said, ai)
      if (run.current !== mine) return
      pending.current = null
      if (direct) {
        onAdd(found)
        return setStep('idle')
      }
      setText(said)
      setItems(found)
      setSkipped([])
      setStep('review')
    } catch (e) {
      if (run.current !== mine) return
      setError(e instanceof AiError ? e.code : 'service')
      setStep('idle')
    }
  }

  const start = async () => {
    reset()
    if (!getKey()) return setError('noKey')
    const mine = run.current
    try {
      const c = await recordClip((audio) => {
        clip.current = null
        pending.current = audio
        void process()
      })
      if (run.current !== mine) return c.cancel()
      clip.current = c
      setStep('recording')
    } catch {
      if (run.current === mine) setError('mic')
    }
  }

  if (step === 'recording') return (
    <div className="card dictation">
      <p role="status"><i /> <strong>{t('listening')} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong></p>
      <p className="muted">{example}</p>
      <div className="actions">
        <button className="primary" onClick={() => clip.current?.stop()}>{t('dictateDone')}</button>
        <button onClick={reset}>{t('cancel')}</button>
      </div>
    </div>
  )
  if (step === 'working') return (
    <div className="card dictation">
      <Working>{t('dictateWorking')}</Working>
      <button onClick={reset}>{t('cancel')}</button>
    </div>
  )
  if (step === 'review') {
    const chosen = items.filter((i) => !skipped.includes(i))
    return (
      <div className="card dictation">
        <h3>{items.length ? t('dictateReview') : nothing}</h3>
        <p className="muted">„{text}“</p>
        {items.map((item, n) => (
          <label className="check" key={n}>
            <input type="checkbox" checked={!skipped.includes(item)}
              onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== item) : [...skipped, item])} />
            <span>{show(item)}</span>
          </label>
        ))}
        <div className="actions">
          {items.length > 0 && (
            <button className="primary" disabled={!chosen.length} onClick={() => { onAdd(chosen); reset() }}>{addLabel} ({chosen.length})</button>
          )}
          <button onClick={start}>{t('dictateAgain')}</button>
          <button onClick={reset}>{t('cancel')}</button>
        </div>
      </div>
    )
  }
  return (
    <div className="dictation">
      <button className="wide" disabled={!!visit} onClick={start}>🎤 {label}</button>
      {visit ? <p className="muted hint">{t('dictateBusy')}</p> : <More title={t('dictateWhat')}><p className="muted">{hint}</p></More>}
      {error === 'mic' && <p className="note warn" role="alert">{t('dictateMic')}</p>}
      {error && error !== 'mic' && <AiErrorNote code={error} />}
      {error && pending.current && (
        <div className="actions">
          <button className="primary" onClick={process}>{t('retry')}</button>
          <button onClick={reset}>{t('cancel')}</button>
        </div>
      )}
    </div>
  )
}

export function LineDictation({ rooms, onAdd }: { rooms: Room[]; onAdd: (lines: QuoteLine[]) => void }) {
  const t = useT()
  const unit = useUnit()
  return (
    <Dictation<QuoteLine> label={t('dictate')} hint={t('dictateHint')} example={t('dictateExample')}
      nothing={t('dictateNothing')} addLabel={t('dictateAdd')} onAdd={onAdd}
      read={async (said, ai) => {
        const prices = await db.prices.orderBy('code').toArray()
        const items = await ai.readDictation(said, prices, rooms)
        return items.map((i) => ({ ...lineFromDictation(i, prices, rooms), id: newId() }))
      }}
      show={(l) => {
        const used = rooms.filter((r) => l.roomIds?.includes(r.id))
        const about = l.surface && used.some((r) => isEstimated(r, l.surface!))
        return (
          <>
            <strong>{l.nameBg || l.nameEs}</strong>
            {l.qty !== null && <> · {about && '≈ '}{formatQty(l.qty)} {unit(l.unit)}</>}
            {l.material !== null && l.labor !== null && <> × {formatMoney(l.material + l.labor)}</>}
            {used.length > 0 && <small>{used.map((r) => r.name || t(r.kind)).join(', ')} ({t(`surface_${l.surface!}`)})</small>}
            {l.qty === null && <small className="error">{t('dictateNoQty')}</small>}
            {l.material === null && <small className="error">{t('dictateNoPrice')}</small>}
          </>
        )
      }} />
  )
}

export function RoomDictation({ rooms, onAdd }: { rooms: Room[]; onAdd: (changes: RoomChange[]) => void }) {
  const t = useT()
  const unit = useUnit()
  return (
    <Dictation<RoomChange> label={t('dictateRooms')} hint={t('dictateRoomsHint')} example={t('dictateRoomsExample')}
      nothing={t('dictateRoomsNothing')} addLabel={t('dictateRoomsAdd')} onAdd={onAdd}
      read={async (said, ai) => roomsFromDictation(await ai.readRooms(said), rooms, newId)}
      show={({ room, fills }) => (
        <>
          <strong>{t(room.kind)}{room.name && ` (${room.name})`}</strong>
          {room.area ? <> · {formatQty(room.area)} {unit('m2')}</> : null}
          {room.perimeter ? <small>{t('perimeter')}: {formatQty(room.perimeter)}</small> : null}
          <small>{t('height')}: {formatQty(room.height ?? DEFAULT_HEIGHT)}</small>
          {fills && <small>{t('dictateFills')}</small>}
          {!room.area && <small>{t('dictateNoArea')}</small>}
        </>
      )} />
  )
}

export function MaterialDictation({ onAdd }: { onAdd: (materials: Material[]) => void }) {
  const t = useT()
  return (
    <Dictation<Material> label={t('dictateMaterials')} hint={t('dictateMaterialsHint')} example={t('dictateMaterialsExample')}
      nothing={t('dictateMaterialsNothing')} addLabel={t('dictateMaterialsAdd')} onAdd={onAdd}
      read={async (said, ai) => {
        const known = knownMaterials(await db.quotes.toArray())
        return (await ai.readMaterials(said, known)).map((m) => ({ ...materialFromDictation(m, known), id: newId() }))
      }}
      show={(m) => {
        const cost = materialCost(m)
        return (
          <>
            <strong>{m.nameBg || m.nameEs}</strong>
            {m.qty !== null && <> · {formatQty(m.qty)} {t(`mu_${m.unit}`)}</>}
            {m.price !== null && <> × {formatMoney(m.price)}</>}
            {cost !== null && <> = {formatMoney(cost)}</>}
            {m.size !== null && PACKS.includes(m.unit) && <small>{t('packSize')}: {formatQty(m.size)} {t(`mu_${m.sizeUnit}`)}</small>}
            {m.qty === null && <small className="error">{t('materialNoQty')}</small>}
            {m.price === null && <small className="error">{t('materialNoPrice')}</small>}
          </>
        )
      }} />
  )
}

export function PriceDictation({ onAdd }: { onAdd: (changes: PriceChange[]) => void }) {
  const t = useT()
  const unit = useUnit()
  const split = (p: PriceChange['item']) => (
    <>
      {p.labor !== null && <>{t('laborShort')} {formatMoney(p.labor)}</>}
      {p.labor !== null && p.material !== null && ' + '}
      {p.material !== null && <>{t('materials')} {formatMoney(p.material)}</>}
      {p.labor !== null && p.material !== null && <> = {formatMoney(p.labor + p.material)}</>}
    </>
  )
  return (
    <Dictation<PriceChange> label={t('dictatePrices')} hint={t('dictatePricesHint')} example={t('dictatePricesExample')}
      nothing={t('dictateNothing')} addLabel={t('dictatePricesAdd')} onAdd={onAdd}
      read={async (said, ai) => {
        const prices = await db.prices.orderBy('code').toArray()
        return (await ai.readPrices(said, prices)).map((p) => priceFromDictation(p, prices, newId()))
      }}
      show={(c) => (
        <>
          <strong>{c.item.nameBg}</strong>{!c.unitMissing && <> / {unit(c.item.unit)}</>}
          <small>{split(c.item)}</small>
          {c.old && <small>{t('priceBefore')}: {split(c.old)} / {unit(c.old.unit)}</small>}
          {!isReady(c) && <small className="error">{t('priceIncomplete')}</small>}
        </>
      )} />
  )
}

/** Казаното влиза като текст в поле. */
export function TextDictation({ label, onText }: { label: string; onText: (said: string) => void }) {
  const t = useT()
  return <Dictation<string> direct label={label} hint={t('visualDictateHint')} example={t('visualExample')} nothing="" addLabel=""
    read={async (said) => [said]} show={(said) => said} onAdd={([said]) => onText(said)} />
}

/** Казаното веднага става чертеж; преглежда се на самия чертеж и се връща с „Върни“. */
export function DrawingDictation({ drawing, onDraw }: { drawing: Drawing; onDraw: (next: Drawing, said: string, missed: string) => void }) {
  const t = useT()
  const now = useRef(drawing)
  now.current = drawing
  return <Dictation<{ said: string; missed: string; next: Drawing }> direct about="drawing" label={t(drawing.items.length ? 'drawingFix' : 'drawingDictate')}
    hint={t('drawingHint')} example={t(drawing.items.length ? 'drawingFixExample' : 'drawingExample')} nothing="" addLabel=""
    read={async (said, ai) => {
      // Моделът вижда елементите отляво надясно, както са номерирани на чертежа.
      const base = { ...now.current, items: [...now.current.items].sort((a, b) => Number(!onFloor(a)) - Number(!onFloor(b)) || a.x - b.x || a.y - b.y) }
      const read = await ai.readDrawing(said, base.items, base.wall)
      if (!read.items.length && !base.items.length && read.wall === null) throw new AiError('empty')
      return [{ said, missed: read.missed ?? '', next: applyDictation(base, read, newId) }]
    }}
    show={() => null} onAdd={([r]) => onDraw(r.next, r.said, r.missed)} />
}
