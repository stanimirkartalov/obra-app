import { PULLER_SVG } from './worker'

const PULL_MS = 2300
const LEAVE_MS = 450
const TUGS = 4
/** Ширина на бобъра заедно с въжетата. */
const PULLER = 157

let stop = () => {}

/**
 * Създава нещо, а бобърът го издърпва с въжета на мястото му. Записът не чака анимацията,
 * а първото докосване, клавиш или превъртане я приключва, за да може веднага да се работи.
 */
export async function build(selector: string, add: () => unknown) {
  const find = () => [...document.querySelectorAll<HTMLElement>(`main :is(${selector})`)]
  const before = new Set(find())
  await add()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const deadline = performance.now() + 1500
  const look = () => {
    const added = find().filter((el) => !before.has(el))
    if (added.length) pull(added)
    else if (performance.now() < deadline) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

function pull(added: HTMLElement[]) {
  stop()
  // На телефон менюто е долу.
  const nav = document.querySelector('nav')?.getBoundingClientRect()
  const floor = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight
  const inView = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return r.bottom > 60 && r.top < floor - 40
  }
  if (!added.some(inView)) added[0].scrollIntoView({ block: 'center' })
  const blocks = added.filter(inView)
  if (!blocks.length) return
  const rect = blocks[0].getBoundingClientRect()
  const top = Math.max(rect.top, 0)
  const height = Math.min(rect.bottom, floor) - top

  const layer = document.createElement('div')
  layer.className = 'pulling'
  layer.setAttribute('aria-hidden', 'true')
  const puller = document.createElement('div')
  puller.innerHTML = PULLER_SVG
  // Стъпва на долния ръб, а при висок блок е по средата му.
  const feet = Math.max(top + Math.min(height, height / 2 + 57), 118)
  Object.assign(puller.style, { left: `${rect.right}px`, top: `${feet - 114}px`, width: `${PULLER}px` })
  layer.append(puller)
  document.body.append(layer)

  // Блокът и бобърът се движат заедно, на няколко дърпания.
  const distance = rect.right + PULLER
  const path = Array.from({ length: TUGS + 1 }, (_, i) => ({
    transform: `translateX(${-distance * (1 - i / TUGS)}px)`, easing: 'cubic-bezier(.45,0,.25,1)',
  }))
  const moves = [...blocks, puller].map((el) => el.animate(path, { duration: PULL_MS, fill: 'backwards' }))
  const leave = () => {
    puller.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${PULLER}px)`, opacity: 0 }],
      { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' })
    timer = setTimeout(finish, LEAVE_MS)
  }
  const events = ['pointerdown', 'keydown', 'wheel', 'hashchange'] as const
  const finish = () => {
    clearTimeout(timer)
    events.forEach((e) => removeEventListener(e, finish, true))
    stop = () => {}
    moves.forEach((m) => m.cancel())
    layer.remove()
  }
  let timer = setTimeout(leave, PULL_MS)
  events.forEach((e) => addEventListener(e, finish, { capture: true, passive: true }))
  stop = finish
}
