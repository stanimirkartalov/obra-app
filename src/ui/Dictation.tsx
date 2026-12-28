import { useEffect, useRef, useState } from 'react'
import { AiError, getAi, getKey, type AiErrorCode } from '../ai'
import { db, newId } from '../db'
import { lineFromDictation } from '../domain/dictation'
import { formatMoney, formatQty } from '../domain/number'
import { isEstimated } from '../domain/surface'
import type { QuoteLine, Room } from '../domain/types'
import { useT } from '../i18n'
import { activeRecording, recordClip, type Clip } from '../recorder'
import { useStore } from '../store'
import { useUnit } from './common'
import { AiErrorNote } from './Visit'

type Step = 'idle' | 'recording' | 'working' | 'review'

/** Майсторът диктува, преглежда разпознатото и чак тогава то влиза в офертата. Аудиото е само в паметта. */
export function Dictation({ rooms, onAdd }: { rooms: Room[]; onAdd: (lines: QuoteLine[]) => void }) {
  const t = useT()
  const unit = useUnit()
  const visit = useStore(activeRecording)
  const [step, setStep] = useState<Step>('idle')
  const [error, setError] = useState<AiErrorCode | 'mic' | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [text, setText] = useState('')
  const [lines, setLines] = useState<QuoteLine[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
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
        const said = pending.current.size ? await ai.transcribe(pending.current, 'dictation') : ''
        if (run.current !== mine) return
        if (!said) {
          pending.current = null
          throw new AiError('empty')
        }
        pending.current = said
      }
      const said = pending.current ?? ''
      const prices = await db.prices.orderBy('code').toArray()
      const items = await ai.readDictation(said, prices, rooms)
      if (run.current !== mine) return
      pending.current = null
      setText(said)
      setLines(items.map((i) => ({ ...lineFromDictation(i, prices, rooms), id: newId() })))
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
      <p className="muted">{t('dictateExample')}</p>
      <div className="actions">
        <button className="primary" onClick={() => clip.current?.stop()}>{t('dictateDone')}</button>
        <button onClick={reset}>{t('cancel')}</button>
      </div>
    </div>
  )
  if (step === 'working') return (
    <div className="card dictation">
      <p role="status">{t('dictateWorking')}</p>
      <button onClick={reset}>{t('cancel')}</button>
    </div>
  )
  if (step === 'review') {
    const chosen = lines.filter((l) => !skipped.includes(l.id))
    return (
      <div className="card dictation">
        <h3>{lines.length ? t('dictateReview') : t('dictateNothing')}</h3>
        <p className="muted">„{text}“</p>
        {lines.map((l) => {
          const used = rooms.filter((r) => l.roomIds?.includes(r.id))
          const about = l.surface && used.some((r) => isEstimated(r, l.surface!))
          return (
            <label className="check" key={l.id}>
              <input type="checkbox" checked={!skipped.includes(l.id)}
                onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== l.id) : [...skipped, l.id])} />
              <span>
                <strong>{l.nameBg || l.nameEs}</strong>
                {l.qty !== null && <> · {about && '≈ '}{formatQty(l.qty)} {unit(l.unit)}</>}
                {l.material !== null && l.labor !== null && <> × {formatMoney(l.material + l.labor)}</>}
                {used.length > 0 && <small>{used.map((r) => r.name || t(r.kind)).join(', ')} ({t(`surface_${l.surface!}`)})</small>}
                {l.qty === null && <small className="error">{t('dictateNoQty')}</small>}
                {l.material === null && <small className="error">{t('dictateNoPrice')}</small>}
              </span>
            </label>
          )
        })}
        <div className="actions">
          {lines.length > 0 && (
            <button className="primary" disabled={!chosen.length} onClick={() => { onAdd(chosen); reset() }}>{t('dictateAdd')} ({chosen.length})</button>
          )}
          <button onClick={start}>{t('dictateAgain')}</button>
          <button onClick={reset}>{t('cancel')}</button>
        </div>
      </div>
    )
  }
  return (
    <div className="dictation">
      <button className="wide" disabled={!!visit} onClick={start}>🎤 {t('dictate')}</button>
      <p className="muted hint">{t(visit ? 'dictateBusy' : 'dictateHint')}</p>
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
