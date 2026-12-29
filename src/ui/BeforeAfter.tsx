import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { IMAGE_LABELS } from '../domain/visual'
import type { Photo } from '../domain/types'
import { compareImage } from '../images'
import { useT } from '../i18n'
import { useStore } from '../store'
import { forgetVisual, visualize, visuals } from '../visualize'
import { TextDictation } from './Dictation'
import { Fold, Working } from './layout'
import { removeItem } from './remove'
import { Text } from './common'
import { AiErrorNote } from './Visit'

function useBlobUrl(blob?: Blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) return setUrl('')
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

export function PhotoImage({ photo, alt }: { photo: Photo; alt: string }) {
  const url = useBlobUrl(photo.blob)
  return url ? <img src={url} alt={alt} /> : null
}

/** Двете снимки една върху друга; плъзгачът открива едната. */
function Compare({ before, after }: { before?: Photo; after: Photo }) {
  const t = useT()
  const [at, setAt] = useState(50)
  const [old, now] = [useBlobUrl(before?.blob), useBlobUrl(after.blob)]
  if (!now) return null
  if (!old) return <div className="compare"><img src={now} alt={t('visualAfter')} /></div>
  return (
    <div className="compare">
      <img src={now} alt={t('visualAfter')} />
      <img src={old} alt={t('visualBefore')} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
      <i style={{ left: `${at}%` }} />
      <span>{t('visualBefore')}</span><span>{t('visualAfter')}</span>
      <input type="range" min="0" max="100" value={at} aria-label={t('visualSlide')} onChange={(e) => setAt(Number(e.target.value))} />
    </div>
  )
}

/** „Преди и след“: от снимка и описание прави примерна картинка за клиента. */
export function BeforeAfter({ siteId }: { siteId: string }) {
  const t = useT()
  const all = useLiveQuery(() => db.photos.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])
  const quotes = useLiveQuery(() => db.quotes.where('siteId').equals(siteId).sortBy('createdAt'), [siteId])
  const job = useStore(visuals)[siteId]
  const [photoId, setPhotoId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [failed, setFailed] = useState(false)
  const photos = all?.filter((p) => !p.beforeId) ?? []
  const made = all?.filter((p) => p.beforeId).toReversed() ?? []
  const fixing = made.find((p) => p.id === photoId)
  const chosen = fixing ?? photos.find((p) => p.id === photoId)
  const work = [...new Set(quotes?.at(-1)?.lines.map((l) => l.nameBg || l.nameEs).filter(Boolean) ?? [])]
  const busy = !!job && !job.error

  const start = async () => {
    const id = await visualize(siteId, chosen!.id, prompt.trim())
    if (id) { setPhotoId(''); setPrompt('') }
  }
  const send = async (p: Photo) => {
    setFailed(false)
    try {
      const lang = quotes?.at(-1)?.lang ?? 'es'
      const image = await compareImage(all!.find((x) => x.id === p.beforeId)?.blob, p.blob, IMAGE_LABELS[lang])
      const file = new File([image], lang === 'ca' ? 'abans-despres.jpg' : 'antes-despues.jpg', { type: 'image/jpeg' })
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setFailed(true)
    }
  }
  return (
    <Fold icon="photos" id="visual" title={t('visual')} open={false} force={!!job} state={made.length ? 'done' : undefined} summary={made.length || t('visualShort')}>
      {made.map((p) => (
        <div className="visual" key={p.id}>
          <Compare before={all!.find((x) => x.id === p.beforeId)} after={p} />
          <p className="muted">{p.prompt}</p>
          <div className="actions">
            <button className="primary" onClick={() => void send(p)}>{t('visualSend')}</button>
            <button onClick={() => { setPhotoId(p.id); setPrompt('') }}>{t('visualFix')}</button>
            <button className="danger" onClick={(e) => removeItem({
              question: t('confirmDelete'), name: t('visual'), from: e.currentTarget.closest('.visual'), remove: () => db.photos.delete(p.id),
            })}>{t('delete')}</button>
          </div>
        </div>
      ))}
      {failed && <p className="error" role="alert">{t('visualSendError')}</p>}
      {busy ? <><Working>{t('visualWorking')}</Working><p className="muted">{t('visualWait')}</p></> : (
        <>
          <h3>{fixing ? t('visualFix') : `1. ${t('visualPick')}`}</h3>
          {photos.length === 0 && <p className="muted">{t('visualNoPhotos')}</p>}
          <div className="photo-pick">
            {(fixing ? [fixing] : photos).map((p, i) => (
              <button key={p.id} aria-pressed={p.id === chosen?.id} onClick={() => setPhotoId(p.id)}><PhotoImage photo={p} alt={`${t('photo')} ${i + 1}`} /></button>
            ))}
          </div>
          {chosen && (
            <>
              <h3>{fixing ? t('visualWhatFix') : `2. ${t('visualWhat')}`}</h3>
              <Text label={t('visualText')} value={prompt} onChange={setPrompt} multiline />
              <TextDictation label={t('visualDictate')} onText={(said) => setPrompt((old) => [old.trim(), said].filter(Boolean).join('\n'))} />
              {!fixing && work.length > 0 && <button onClick={() => setPrompt((old) => [old.trim(), ...work.filter((w) => !old.includes(w))].filter(Boolean).join('\n'))}>{t('visualFromQuote')}</button>}
              <p className="muted">{t('visualPrivacy')}</p>
              <div className="actions">
                <button className="primary" disabled={!prompt.trim()} onClick={() => void start()}>{t('visualMake')}</button>
                {fixing && <button onClick={() => setPhotoId('')}>{t('cancel')}</button>}
              </div>
            </>
          )}
          {job?.error && (
            <>
              <AiErrorNote code={job.error} />
              <div className="actions">
                <button className="primary" onClick={() => void visualize(siteId, job.photoId, job.prompt)}>{t('retry')}</button>
                <button onClick={() => { setPhotoId(job.photoId); setPrompt(job.prompt); forgetVisual(siteId) }}>{t('visualEdit')}</button>
              </div>
            </>
          )}
        </>
      )}
    </Fold>
  )
}
