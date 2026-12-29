import { AiError, getAi, type AiErrorCode } from './ai'
import { db, newId } from './db'
import { visualSize } from './domain/visual'
import { createStore } from './store'

/** Картинка, която се прави в момента, или последната грешка; по обект. */
type Job = { photoId: string; prompt: string; error?: AiErrorCode }
export const visuals = createStore<Record<string, Job>>({})
const set = (siteId: string, job: Job | null) => {
  const { [siteId]: _, ...rest } = visuals.get()
  visuals.set(job ? { ...rest, [siteId]: job } : rest)
}
export const forgetVisual = (siteId: string) => set(siteId, null)

/** Продължава и след излизане от екрана: картинката е платена и не бива да се загуби. Връща id на новата. */
export async function visualize(siteId: string, photoId: string, prompt: string): Promise<string | null> {
  const running = visuals.get()[siteId]
  if (running && !running.error) return null
  set(siteId, { photoId, prompt })
  try {
    const ai = getAi()
    const photo = await db.photos.get(photoId)
    if (!photo) return forgetVisual(siteId), null
    const bitmap = await createImageBitmap(photo.blob)
    const size = visualSize(bitmap.width, bitmap.height)
    bitmap.close()
    const blob = await ai.editPhoto(photo.blob, prompt, size)
    const id = newId()
    await db.transaction('rw', db.sites, db.photos, async () => {
      // Обектът може да е изтрит, докато сме чакали.
      if (!(await db.sites.get(siteId))) return
      // Поправка на готова картинка пак се сравнява с истинската снимка.
      await db.photos.add({ id, siteId, blob, createdAt: new Date().toISOString(), beforeId: photo.beforeId ?? photo.id, prompt })
    })
    forgetVisual(siteId)
    return id
  } catch (e) {
    if (!(e instanceof AiError)) console.error(e)
    set(siteId, { photoId, prompt, error: e instanceof AiError ? e.code : 'service' })
    return null
  }
}
