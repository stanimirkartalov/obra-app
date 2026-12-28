import { MASON_SVG } from './worker'

const BUILD_MS = 2200
const HOLD_MS = 400
const FADE_MS = 300
const ROWS = 3
const COLS = 4
const BRICK = { width: 26, height: 12 }

/** Създава нещо, а долу за малко зидар реди малка стена. Не закрива новото и не пречи на докосванията. */
export async function build(add: () => unknown) {
  await add()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.querySelector('.building')?.remove()
  const scene = document.createElement('div')
  scene.className = 'building'
  scene.setAttribute('aria-hidden', 'true')
  const mason = document.createElement('div')
  mason.className = 'mason'
  mason.innerHTML = MASON_SVG
  const wall = document.createElement('div')
  wall.className = 'wall'
  const width = COLS * BRICK.width
  for (let r = 0; r < ROWS; r++) {
    // През ред тухлите са разместени с половин.
    const shift = r % 2 ? BRICK.width / 2 : 0
    const count = COLS + (r % 2)
    for (let c = 0; c < count; c++) {
      const from = Math.max(c * BRICK.width - shift, 0)
      const to = Math.min((c + 1) * BRICK.width - shift, width)
      const brick = document.createElement('i')
      Object.assign(brick.style, { left: `${from}px`, bottom: `${r * BRICK.height}px`, width: `${to - from - 1.5}px`, height: `${BRICK.height - 1.5}px` })
      brick.animate([{ transform: 'translateY(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { delay: (BUILD_MS * (r + c / count)) / ROWS, duration: 160, easing: 'ease-in', fill: 'backwards' })
      wall.append(brick)
    }
  }
  scene.append(mason, wall)
  document.body.append(scene)
  scene.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 200 })
  setTimeout(() => {
    scene.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
    setTimeout(() => scene.remove(), FADE_MS)
  }, BUILD_MS + HOLD_MS)
}
