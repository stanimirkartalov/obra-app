import { isStill, watchFrames } from '../health'
import { FORKLIFT, FORKLIFT_ART } from './worker'

const DRIVE_MS = 2500
const LOWER_MS = 350
const LEAVE_MS = 700
const SCALE = 0.9
/** Колко е вдигнат товарът, докато пътува. */
const LIFT = 7
/** Радиусът на предната гума в пиксели, за да се търкаля точно колкото пътят. */
const WHEEL = 18 * SCALE

let stop = () => {}

/**
 * Създава нещо, а бобърът го докарва с мотокар на мястото му. Записът не чака анимацията,
 * а първото докосване, клавиш или превъртане я приключва, за да може веднага да се работи.
 */
export async function build(selector: string, add: () => unknown) {
  const find = () => [...document.querySelectorAll<HTMLElement>(`main :is(${selector})`)]
  const before = new Set(find())
  await add()
  if (isStill()) return
  const deadline = performance.now() + 1500
  const look = () => {
    const added = find().filter((el) => !before.has(el))
    if (added.length) pull(added)
    else if (performance.now() < deadline) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

let creating = false
let last = { button: null as Element | null, doneAt: 0, freeAt: 0 }

/**
 * Създаване от бутон: едно натискане прави един запис. Ако телефонът забие, натрупаните натискания
 * идват накуп, затова се пропуска всяко отпреди края на предишното създаване.
 */
export async function buildOnce(selector: string, add: () => unknown) {
  const tap = window.event
  const tappedAt = tap?.timeStamp ?? performance.now()
  const button = tap?.target instanceof Element ? tap.target.closest('button') : null
  if (creating || tappedAt < (button === last.button ? last.freeAt : last.doneAt)) return
  creating = true
  const screen = location.hash
  try {
    await build(selector, add)
  } finally {
    creating = false
    // Докато се отвори новият екран, същият бутон още се вижда; при добавяне в същия екран няма какво да се чака.
    const doneAt = performance.now()
    last = { button, doneAt, freeAt: doneAt + (location.hash === screen ? 0 : 500) }
  }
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
  const layer = document.createElement('div')
  layer.className = 'pulling'
  layer.setAttribute('aria-hidden', 'true')
  const truck = document.createElement('div')
  truck.innerHTML = FORKLIFT_ART
  // Мачтата опира в десния край на блока, а вилиците (на 134 в рисунката) са под долния му ръб.
  const bottom = Math.min(rect.bottom, floor - 18)
  Object.assign(truck.style, {
    left: `${rect.right + (FORKLIFT.left + 2) * SCALE}px`, top: `${bottom - LIFT - 134 * SCALE}px`, width: `${FORKLIFT.width * SCALE}px`,
  })
  layer.append(truck)
  document.body.append(layer)

  // Вилиците сочат към товара: мотокарът го изтегля на заден ход, спуска го и се отдалечава.
  const away = (FORKLIFT.width + FORKLIFT.left) * SCALE
  const distance = rect.right + away
  const total = DRIVE_MS + LOWER_MS
  const easing = 'cubic-bezier(.35,0,.25,1)'
  const stopped = DRIVE_MS / total
  const turn = (px: number) => `rotate(${px / WHEEL}rad)`
  const wheels = [...truck.querySelectorAll('.wheel')]
  const moves = [
    ...blocks.map((el) => el.animate([
      { transform: `translate(${-distance}px, ${-LIFT}px)`, easing },
      { transform: `translate(0, ${-LIFT}px)`, offset: stopped, easing: 'ease-in-out' },
      { transform: 'none' },
    ], { duration: total })),
    truck.animate([{ transform: `translateX(${-distance}px)`, easing }, { transform: 'none', offset: stopped }, { transform: 'none' }], { duration: total }),
    truck.querySelector('.forks')!.animate([{ transform: 'none' }, { transform: 'none', offset: stopped }, { transform: `translateY(${LIFT}px)` }],
      { duration: total, fill: 'forwards' }),
    ...wheels.map((w) => w.animate([{ transform: turn(-distance), easing }, { transform: 'none', offset: stopped }, { transform: 'none' }], { duration: total })),
  ]
  const leave = () => {
    const gone = FORKLIFT.width * SCALE + 40
    const options = { duration: LEAVE_MS, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' } as const
    truck.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: `translateX(${gone}px)`, opacity: 0 }], options)
    wheels.forEach((w) => w.animate([{ transform: 'none' }, { transform: turn(gone) }], options))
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
  let timer = setTimeout(leave, total)
  events.forEach((e) => addEventListener(e, finish, { capture: true, passive: true }))
  stop = finish
  watchFrames(layer, finish)
}
