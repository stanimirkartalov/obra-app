import { db } from './db'
import { createStore } from './store'

/**
 * Следи дали базата и екранът отговарят. Пази се само на устройството и без данни на клиенти:
 * час, какво е забило, колко секунди и на кой вид екран.
 */
export interface Stall { at: string; what: 'db' | 'screen' | 'animation'; seconds: number; route: string }

const KEY = 'obra-stalls'
const STILL_KEY = 'obra-still'
const CHECK_MS = 3000
const SLOW_MS = 3000

export const version = __BUILD__
export const dbStuck = createStore(false)

export function readStalls(): Stall[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Stall[] } catch { return [] }
}

/** again заменя последния запис със същата причина, когато стане ясно колко е продължило. */
function record(what: Stall['what'], ms: number, again = false) {
  const stall = { at: new Date().toISOString(), what, seconds: Math.round(ms / 100) / 10, route: location.hash.split('/')[1] ?? '' }
  const old = readStalls()
  const same = again ? old.findIndex((s) => s.what === what) : -1
  try { localStorage.setItem(KEY, JSON.stringify([stall, ...old.filter((_, i) => i !== same)].slice(0, 12))) } catch { /* няма място */ }
}

/** Колко прозореца с приложението са отворени: заключена база най-често идва от друг прозорец. */
export const openWindows = async () =>
  (await navigator.locks?.query())?.held?.filter((l) => l.name === 'obra-open').length ?? 1

export const isStill = () => localStorage.getItem(STILL_KEY) === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches
export const animationsOff = () => localStorage.getItem(STILL_KEY) === '1'
export const setAnimationsOff = (off: boolean) => (off ? localStorage.setItem(STILL_KEY, '1') : localStorage.removeItem(STILL_KEY))

/** Ако анимация забие екрана, спира веднага и повече не се пуска, докато не бъде включена от Настройки. */
export function watchFrames(layer: HTMLElement, end: () => void) {
  let last = performance.now()
  let hidden = false
  const frame = () => {
    const now = performance.now()
    if (!layer.isConnected) return
    hidden = document.hidden
    if (now - last > 1200 && !hidden) {
      record('animation', now - last)
      setAnimationsOff(true)
      return end()
    }
    last = now
    requestAnimationFrame(frame)
  }
  // Докато приложението е на заден план, кадри няма и това не е забиване.
  const back = () => { last = performance.now(); if (!layer.isConnected) document.removeEventListener('visibilitychange', back) }
  document.addEventListener('visibilitychange', back)
  requestAnimationFrame(() => { last = performance.now(); requestAnimationFrame(frame) })
}

export function startHealth() {
  void navigator.locks?.request('obra-open', { mode: 'shared' }, () => new Promise(() => {}))

  let asked = 0
  let away = false
  document.addEventListener('visibilitychange', () => { away = true })
  const check = async () => {
    if (asked || document.hidden) return
    asked = performance.now()
    away = false
    let noted = false
    // Записва се веднага, защото презареждането би изтрило следата. Заспал телефон не се брои.
    const slow = setTimeout(() => {
      if (away) return
      noted = true
      record('db', SLOW_MS)
      dbStuck.set(true)
    }, SLOW_MS)
    try { await db.settings.get('main') } catch { /* грешките се показват другаде */ }
    clearTimeout(slow)
    if (noted) record('db', performance.now() - asked, true)
    asked = 0
    dbStuck.set(false)
  }
  void check()
  setInterval(() => void check(), CHECK_MS)

  let last = performance.now()
  const reset = () => { last = performance.now() }
  document.addEventListener('visibilitychange', reset)
  // Въпросът за изтриване спира екрана нарочно.
  const ask = window.confirm.bind(window)
  window.confirm = (text) => { const answer = ask(text); reset(); return answer }
  setInterval(() => {
    const late = performance.now() - last - 500
    if (late > 1500 && !document.hidden) record('screen', late)
    reset()
  }, 500)
}
