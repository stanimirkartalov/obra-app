import { db, newId } from './db'
import { createStore } from './store'

/** Всяка част е самостоятелен файл под лимита от 25 MB, дори ако телефонът записва с високо качество. */
const PART_MS = 10 * 60 * 1000
const SAVE_EVERY_MS = 5000

interface Active { id: string; siteId: string; startedAt: number }
export const activeRecording = createStore<Active | null>(null)
export const recorderFailed = createStore(false)

interface Session {
  active: Active
  stream: MediaStream
  recorder: MediaRecorder
  stopped: Promise<void>[]
  writes: Promise<unknown>[]
  timer: ReturnType<typeof setInterval>
  lock?: WakeLockSentinel
}
let session: Session | null = null
let busy = false

const seconds = (a: Active) => Math.round((Date.now() - a.startedAt) / 1000)

const keepAwake = async () => {
  const current = session
  if (!current || document.visibilityState !== 'visible') return
  const lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
  if (session === current) current.lock = lock
  else void lock?.release()
}
const warnOnLeave = (e: BeforeUnloadEvent) => e.preventDefault()

export async function startRecording(siteId: string): Promise<void> {
  if (session || busy) return
  busy = true
  recorderFailed.set(false)
  let stream: MediaStream | undefined
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const input = stream
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
      .find((m) => MediaRecorder.isTypeSupported(m))
    const active: Active = { id: newId(), siteId, startedAt: Date.now() }
    const now = new Date().toISOString()
    await db.recordings.add({ id: active.id, siteId, createdAt: now, consentAt: now, seconds: 0, texts: [] })
    const stopped: Promise<void>[] = []
    const writes: Promise<unknown>[] = []

    const startPart = (part: number) => {
      const recorder = new MediaRecorder(input, { mimeType, audioBitsPerSecond: 32000 })
      // Записва се на всеки 5 секунди, за да не се изгуби разговорът, ако приложението бъде затворено.
      recorder.ondataavailable = ({ data }) => {
        if (!data.size) return
        writes.push(
          db.transaction('rw', db.audioChunks, db.recordings, async () => {
            await db.audioChunks.add({ recordingId: active.id, part, blob: data })
            await db.recordings.update(active.id, { seconds: seconds(active) })
          }).catch(fail))
      }
      stopped.push(new Promise((resolve) => { recorder.onstop = () => resolve() }))
      recorder.onerror = fail
      recorder.start(SAVE_EVERY_MS)
      return recorder
    }

    let part = 0
    const recorder = startPart(part)
    const timer = setInterval(() => {
      if (!session || Date.now() - active.startedAt < (part + 1) * PART_MS) return
      // Новата част тръгва преди края на старата, за да няма пропуск.
      const old = session.recorder
      session.recorder = startPart(++part)
      if (old.state !== 'inactive') old.stop()
    }, 1000)
    session = { active, stream, recorder, stopped, writes, timer }
    stream.getAudioTracks()[0].onended = fail
    addEventListener('beforeunload', warnOnLeave)
    document.addEventListener('visibilitychange', keepAwake)
    activeRecording.set(active)
    void keepAwake()
  } catch {
    stream?.getTracks().forEach((t) => t.stop())
    recorderFailed.set(true)
  } finally {
    busy = false
  }
}

function fail() {
  recorderFailed.set(true)
  void stopRecording()
}

export async function stopRecording(): Promise<void> {
  const s = session
  if (!s) return
  session = null
  clearInterval(s.timer)
  removeEventListener('beforeunload', warnOnLeave)
  document.removeEventListener('visibilitychange', keepAwake)
  if (s.recorder.state !== 'inactive') s.recorder.stop()
  await Promise.all(s.stopped)
  await Promise.all(s.writes)
  s.stream.getTracks().forEach((t) => t.stop())
  void s.lock?.release()
  activeRecording.set(null)
}
