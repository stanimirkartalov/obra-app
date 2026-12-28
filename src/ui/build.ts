import { MASON_SVG } from './worker'

const BUILD_MS = 3000
const REVEAL_MS = 500
const COLORS = ['#c8623a', '#b9552f', '#d4744a', '#c05a34']

let stop = () => {}

/**
 * Създава нещо и показва как зидарят го изгражда с тухли. Записът не чака анимацията,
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
    if (added.length) show(added)
    else if (performance.now() < deadline) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

function show(added: HTMLElement[]) {
  stop()
  // На телефон менюто е долу и стената спира над него.
  const nav = document.querySelector('nav')?.getBoundingClientRect()
  const floor = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight
  const inView = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return r.bottom > 60 && r.top < floor - 40
  }
  if (!added.some(inView)) added[0].scrollIntoView({ block: 'center' })
  const els = added.filter(inView)
  if (!els.length) return
  const rects = els.map((el) => el.getBoundingClientRect())
  const left = Math.min(...rects.map((r) => r.left))
  const width = Math.max(...rects.map((r) => r.right)) - left
  const top = Math.max(Math.min(...rects.map((r) => r.top)), 0)
  const height = Math.min(Math.max(...rects.map((r) => r.bottom)), floor) - top

  // Мести се заедно със страницата, а не с екрана.
  const layer = document.createElement('div')
  layer.className = 'building'
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, { left: `${left + scrollX}px`, top: `${top + scrollY}px`, width: `${width}px`, height: `${height}px` })

  const rows = Math.min(7, Math.max(2, Math.round(height / 36)))
  const rowMs = BUILD_MS / rows
  const tall = height / rows
  const cols = Math.max(3, Math.round(width / Math.max(tall * 2.2, 56)))
  const wide = width / cols
  const steps: Keyframe[] = []
  for (let r = 0; r < rows; r++) {
    const y = height - (r + 1) * tall
    // През ред тухлите са разместени с половин, а зидарят върви ту надясно, ту наляво.
    const shift = r % 2 ? wide / 2 : 0
    const count = cols + (r % 2)
    const right = r % 2 === 0
    for (let c = 0; c < count; c++) {
      const from = Math.max(c * wide - shift, 0)
      const to = Math.min((c + 1) * wide - shift, width)
      const brick = document.createElement('i')
      Object.assign(brick.style, {
        left: `${from + 1}px`, top: `${y + 1}px`, width: `${to - from - 2}px`, height: `${tall - 2}px`,
        background: COLORS[(r * 3 + c * 5 + (c >> 1)) % COLORS.length],
      })
      brick.animate([{ transform: 'translateY(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
        delay: rowMs * (r + (0.85 * (right ? c : count - 1 - c)) / count), duration: 170, easing: 'ease-in', fill: 'backwards',
      })
      layer.append(brick)
    }
    const at = (x: number) => `translate(${x}px, ${y + tall - 99}px) scaleX(${right ? 1 : -1})`
    const [a, b] = right ? [-20, width - 70] : [width - 70, -20]
    steps.push({ transform: at(a), offset: r / rows }, { transform: at(b), offset: (r + 0.94) / rows })
  }
  const mason = document.createElement('div')
  mason.className = 'mason'
  mason.innerHTML = MASON_SVG
  mason.animate(steps, { duration: BUILD_MS, fill: 'forwards' })
  layer.append(mason)
  document.body.append(layer)
  const hidden = els.map((el) => el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: BUILD_MS + REVEAL_MS }))

  const events = ['pointerdown', 'keydown', 'wheel', 'hashchange'] as const
  const finish = (ms: number) => {
    clearTimeout(timer)
    events.forEach((e) => removeEventListener(e, skip, true))
    stop = () => {}
    hidden.forEach((a) => a.cancel())
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' })
    setTimeout(() => layer.remove(), ms)
  }
  const skip = () => finish(120)
  const timer = setTimeout(() => finish(REVEAL_MS), BUILD_MS + 250)
  events.forEach((e) => addEventListener(e, skip, { capture: true, passive: true }))
  stop = () => finish(0)
}
