import { BEAVER_SVG } from './worker'

const BUILD_MS = 2200
const HOLD_MS = 700
const FADE_MS = 300
const ROWS = 3
const COLS = 4
const BRICK = { width: 26, height: 12 }

/** Създава нещо, а долу за малко бобърът се търкаля и нарежда малка стена. Не закрива новото и не пречи на докосванията. */
export async function build(add: () => unknown) {
  await add()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.querySelector('.building')?.remove()
  const scene = document.createElement('div')
  scene.className = 'building'
  scene.setAttribute('aria-hidden', 'true')
  const beaver = document.createElement('div')
  beaver.className = 'beaver rolling'
  beaver.innerHTML = BEAVER_SVG
  const wall = document.createElement('div')
  wall.className = 'wall'
  const width = COLS * BRICK.width
  const steps: Keyframe[] = []
  for (let r = 0; r < ROWS; r++) {
    // Търкаля се по реда ту надясно, ту наляво и оставя тухлите след себе си.
    const right = r % 2 === 0
    const lift = `${-r * BRICK.height}px`
    const [a, b] = right ? [-34, width] : [width, -34]
    steps.push({ transform: `translate(${a}px, ${lift})`, offset: r / ROWS, easing: 'cubic-bezier(.45,0,.55,1)' }, { transform: `translate(${b}px, ${lift})`, offset: (r + 0.9) / ROWS })
    // През ред тухлите са разместени с половин.
    const shift = r % 2 ? BRICK.width / 2 : 0
    const count = COLS + (r % 2)
    for (let c = 0; c < count; c++) {
      const from = Math.max(c * BRICK.width - shift, 0)
      const to = Math.min((c + 1) * BRICK.width - shift, width)
      const brick = document.createElement('i')
      Object.assign(brick.style, { left: `${from}px`, bottom: `${r * BRICK.height}px`, width: `${to - from - 1.5}px`, height: `${BRICK.height - 1.5}px` })
      brick.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { delay: (BUILD_MS * (r + 0.2 + (0.7 * (right ? c : count - 1 - c)) / count)) / ROWS, duration: 320, easing: 'cubic-bezier(.3,1.5,.6,1)', fill: 'backwards' })
      wall.append(brick)
    }
  }
  steps.push({ transform: `translate(${width}px, 0)` })
  beaver.animate(steps, { duration: BUILD_MS, fill: 'forwards' })
  setTimeout(() => beaver.classList.remove('rolling'), BUILD_MS)
  scene.append(wall, beaver)
  document.body.append(scene)
  scene.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' })
  setTimeout(() => {
    scene.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
    setTimeout(() => scene.remove(), FADE_MS)
  }, BUILD_MS + HOLD_MS)
}
