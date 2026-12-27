import { AiError, getAi, type AiErrorCode } from './ai'
import { db, newId } from './db'
import { createStore } from './store'

type Job = { step: 'transcribing' | 'writing' } | { error: AiErrorCode }
export const jobs = createStore<Record<string, Job>>({})
const setJob = (id: string, job: Job) => jobs.set({ ...jobs.get(), [id]: job })

/**
 * Запис → текст → протокол. Всяка готова част се пази, за да не се плаща повторно след прекъсване.
 * Аудиото се изтрива в една транзакция със записването на протокола. Връща id на протокола.
 */
export async function processRecording(id: string): Promise<string | null> {
  const running = jobs.get()[id]
  if (running && 'step' in running) return null
  setJob(id, { step: 'transcribing' })
  try {
    const ai = getAi()
    const recording = await db.recordings.get(id)
    if (!recording) return null
    const chunks = await db.audioChunks.where('recordingId').equals(id).sortBy('id')
    const parts = [...new Set(chunks.map((c) => c.part))].sort((a, b) => a - b)
    const texts = [...recording.texts]
    for (const [i, part] of parts.entries()) {
      if (texts[i] !== undefined) continue
      const blobs = chunks.filter((c) => c.part === part).map((c) => c.blob)
      texts[i] = await ai.transcribe(new Blob(blobs, { type: blobs[0].type.split(';')[0] }))
      await db.recordings.update(id, { texts: [...texts] })
    }
    const transcript = texts.filter(Boolean).join('\n\n')
    if (!transcript) throw new AiError('empty')

    setJob(id, { step: 'writing' })
    const site = await db.sites.get(recording.siteId)
    const draft = await ai.makeProtocol(transcript, site?.rooms ?? [])
    const protocolId = newId()
    const list = (items: string[]) => items.map((s) => `• ${s}`).join('\n')
    return await db.transaction('rw', db.recordings, db.audioChunks, db.protocols, async () => {
      // Записът или обектът може да е изтрит, докато сме чакали.
      if (!(await db.recordings.get(id))) return null
      await db.protocols.add({
        id: protocolId, siteId: recording.siteId, createdAt: recording.createdAt, consentAt: recording.consentAt,
        wants: list(draft.wants), agreed: list(draft.agreed),
        questions: draft.questions.map((text) => ({ id: newId(), text, done: false })),
        messageLang: 'es', message: '', transcript,
      })
      await db.audioChunks.where('recordingId').equals(id).delete()
      await db.recordings.delete(id)
      return protocolId
    })
  } catch (e) {
    if (!(e instanceof AiError)) console.error(e)
    setJob(id, { error: e instanceof AiError ? e.code : 'service' })
    return null
  } finally {
    const job = jobs.get()[id]
    if (job && 'step' in job) {
      const { [id]: _, ...rest } = jobs.get()
      jobs.set(rest)
    }
  }
}
