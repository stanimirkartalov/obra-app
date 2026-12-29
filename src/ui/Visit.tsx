import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getAi, getKey, AiError, type AiErrorCode } from '../ai'
import { db, deleteRecording, newId } from '../db'
import { formatDate, todayIso } from '../domain/quote'
import { MESSAGE_LANGS, type MessageLang, type Question } from '../domain/types'
import { useT } from '../i18n'
import { jobs, processRecording } from '../process'
import { removeItem } from './remove'
import { Fold, Working } from './layout'
import { activeRecording, recorderFailed, startRecording, stopRecording } from '../recorder'
import { useStore } from '../store'
import { Loading, Text, useRecord } from './common'

export const formatDuration = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function AiErrorNote({ code }: { code: AiErrorCode }) {
  const t = useT()
  return (
    <p className="note warn" role="alert">
      {t(`ai_${code}`)} {(code === 'noKey' || code === 'key') && <a href="#/settings/ai">{t('goSettings')}</a>}
    </p>
  )
}

/** Вижда се на всеки екран, докато се записва. */
export function RecordingBar() {
  const t = useT()
  const active = useStore(activeRecording)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  if (!active) return null
  return (
    <div className="recording" role="status">
      <span><i aria-hidden="true" /> {t('recordingNow')} {formatDuration(Math.max(0, (now - active.startedAt) / 1000))}</span>
      <button onClick={() => {
        location.hash = `#/site/${active.siteId}`
        void stopRecording()
      }}>{t('stop')}</button>
    </div>
  )
}

export function Recordings({ siteId }: { siteId: string }) {
  const t = useT()
  const active = useStore(activeRecording)
  const failed = useStore(recorderFailed)
  const running = useStore(jobs)
  const [consent, setConsent] = useState(false)
  const recordings = useLiveQuery(() => db.recordings.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])
  const protocols = useLiveQuery(() => db.protocols.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])

  const make = async (id: string) => {
    const here = location.hash
    const protocolId = await processRecording(id)
    if (protocolId && location.hash === here) location.hash = `#/protocol/${protocolId}`
  }
  return (
    <Fold icon="visit" title={t('visit')} open={false} state={protocols?.length ? 'done' : undefined} force={!!recordings?.length || failed}
      summary={protocols?.length ? `${t('protocol')}: ${protocols.length}` : ''}>
      {protocols && protocols.length > 0 && (
        <ul className="list">
          {protocols.map((p) => (
            <li key={p.id}>
              <a href={`#/protocol/${p.id}`}>
                <strong>{t('protocol')} {formatDate(todayIso(new Date(p.createdAt)))}</strong>
                <small>{t('openQuestions')}: {p.questions.filter((q) => !q.done).length}</small>
              </a>
            </li>
          ))}
        </ul>
      )}
      {recordings?.filter((r) => r.id !== active?.id).map((r) => {
        const job = running[r.id]
        const step = job && 'step' in job ? job.step : null
        return (
          <div className="card" key={r.id}>
            <p><strong>{t('recording')} {formatDate(todayIso(new Date(r.createdAt)))}</strong> · {formatDuration(r.seconds)}</p>
            {job && 'error' in job && <AiErrorNote code={job.error} />}
            {step ? <Working>{t(step)}</Working> : (
              <div className="actions">
                <button className="primary" onClick={() => make(r.id)}>{t('makeProtocol')}</button>
                <button className="danger" onClick={(e) => removeItem({
                  question: t('confirmDeleteRecording'), name: `${t('recording')} ${formatDate(todayIso(new Date(r.createdAt)))} · ${formatDuration(r.seconds)}`,
                  from: e.currentTarget, remove: () => deleteRecording(r.id),
                })}>{t('delete')}</button>
              </div>
            )}
          </div>
        )
      })}
      {failed && <p className="note warn" role="alert">{t('micError')}</p>}
      {!active && (
        <>
          <p className="muted">{t('askConsent')}</p>
          <blockquote lang="es">¿Le parece bien que grabe la conversación para preparar el presupuesto? OpenAI, un servicio de inteligencia artificial, la convertirá en texto y después borraré el audio.</blockquote>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{t('consent')}</span>
          </label>
          <button className="primary" disabled={!consent} onClick={() => { setConsent(false); void startRecording(siteId) }}>{t('startRecording')}</button>
          <p className="muted hint">{t('recordHint')}{!getKey() && <> <a href="#/settings/ai">{t('needKey')}</a></>}</p>
        </>
      )}
    </Fold>
  )
}

export function ProtocolScreen({ id }: { id: string }) {
  const t = useT()
  const [protocol, update] = useRecord(db.protocols, id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AiErrorCode | null>(null)
  const [copied, setCopied] = useState(false)
  if (!protocol) return <Loading value={protocol} />

  const { questions, message, messageLang } = protocol
  const open = questions.filter((q) => !q.done && q.text.trim())
  const setQuestion = (qid: string, patch: Partial<Question>) =>
    update({ questions: questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) })

  const write = async () => {
    if (message && !confirm(t('confirmRewrite'))) return
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      update({ message: await getAi().writeMessage(open.map((q) => q.text.trim()), messageLang) })
    } catch (e) {
      setError(e instanceof AiError ? e.code : 'service')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <a className="back" href={`#/site/${protocol.siteId}`}>‹ {t('back')}</a>
      <h1>{t('protocol')} {formatDate(todayIso(new Date(protocol.createdAt)))}</h1>
      <p className="note">{t('checkProtocol')}</p>
      <section>
        <Text label={t('wants')} multiline value={protocol.wants} onChange={(wants) => update({ wants })} />
        <Text label={t('agreed')} multiline value={protocol.agreed} onChange={(agreed) => update({ agreed })} />
      </section>
      <section>
        <h2>{t('questions')}</h2>
        {questions.length === 0 && <p className="muted">{t('noQuestions')}</p>}
        {questions.map((q, i) => (
          <div className="card" key={q.id}>
            <Text label={`${t('question')} ${i + 1}`} multiline value={q.text} onChange={(text) => setQuestion(q.id, { text })} />
            <div className="title-row">
              <label className="check">
                <input type="checkbox" checked={q.done} onChange={(e) => setQuestion(q.id, { done: e.target.checked })} />
                <span>{t('resolved')}</span>
              </label>
              <button className="link danger" onClick={() => update({ questions: questions.filter((x) => x.id !== q.id) })}>{t('delete')}</button>
            </div>
          </div>
        ))}
        <button onClick={() => update({ questions: [...questions, { id: newId(), text: '', done: false }] })}>{t('addQuestion')}</button>
      </section>
      <section>
        <h2>{t('clientMessage')}</h2>
        <fieldset className="segmented" disabled={busy}>
          <legend>{t('messageLang')}</legend>
          {MESSAGE_LANGS.map((lang: MessageLang) => (
            <label key={lang}>
              <input type="radio" name="messageLang" checked={messageLang === lang} onChange={() => update({ messageLang: lang })} />
              <span lang={lang}>{lang === 'es' ? 'Español' : 'Català'}</span>
            </label>
          ))}
        </fieldset>
        <button className={message ? '' : 'primary'} disabled={busy || !open.length} onClick={write}>{busy ? t('writing') : t('writeMessage')}</button>
        {error && <AiErrorNote code={error} />}
        {message && (
          <div className="message">
            <Text label={t('reviewMessage')} multiline value={message} onChange={(m) => { setCopied(false); update({ message: m }) }} />
            <div className="actions">
              {'share' in navigator && (
                <button className="primary" onClick={() => navigator.share({ text: message }).catch(() => undefined)}>{t('share')}</button>
              )}
              <button onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true))}>{copied ? t('copied') : t('copy')}</button>
            </div>
          </div>
        )}
      </section>
      {protocol.transcript && (
        <details>
          <summary>{t('transcript')}</summary>
          <p className="transcript">{protocol.transcript}</p>
          <button className="danger" onClick={() => confirm(t('confirmDelete')) && update({ transcript: '' })}>{t('deleteTranscript')}</button>
        </details>
      )}
      <button className="link danger" onClick={() => removeItem({
        question: t('confirmDelete'), name: `${t('protocol')} ${formatDate(todayIso(new Date(protocol.createdAt)))}`, from: null,
        remove: async () => { await db.protocols.delete(id); location.hash = `#/site/${protocol.siteId}` },
      })}>{t('deleteProtocol')}</button>
    </>
  )
}
