import { isStill, watchFrames } from '../health'
import { DRILLER_ART } from './worker'

const WORK_MS = 2600
const FALL_MS = 1100
/** Ширината на рисунката 150x140; стъпалата са на 126, а върхът на къртача е на (112, 138). */
const WIDTH = 126
const SCALE = WIDTH / 150

/** Копие на елемента в рамка със стиловете на родителя му, защото оригиналът се маха веднага. */
function copyOf(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement
  const fields = (root: HTMLElement) => root.querySelectorAll<HTMLInputElement>('input, select, textarea')
  fields(el).forEach((f, i) => { fields(copy)[i].value = f.value })
  el.querySelectorAll('img').forEach((img, i) => {
    // Адресът на снимката се освобождава с оригинала, затова се прерисува.
    const canvas = document.createElement('canvas')
    // Всяко парче носи копие, затова снимката се смалява.
    const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight, 1))
    canvas.width = Math.round(img.naturalWidth * scale) || 1
    canvas.height = Math.round(img.naturalHeight * scale) || 1
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
    copy.querySelectorAll('img, canvas')[i].replaceWith(canvas)
  })
  for (const x of [copy, ...copy.querySelectorAll('[id], [name], [role], [for]')])
    for (const a of ['id', 'name', 'role', 'for']) x.removeAttribute(a)
  const frame = (el.parentElement?.cloneNode(false) ?? document.createElement('div')) as HTMLElement
  frame.removeAttribute('id')
  frame.append(copy)
  return frame
}

/**
 * Изтрива веднага, а после показва как бобърът къртѝ елемента. Анимацията е отгоре и не пречи на работата:
 * дори приложението да се затвори по средата, изтритото вече е изтрито.
 */
export function demolish(from: Element | null, remove: () => unknown) {
  const el = (from?.closest('.material, .card, .hero, .note, li') ?? document.querySelector('.hero, main h1')) as HTMLElement | null
  if (!el || isStill()) return void remove()

  const rect = el.getBoundingClientRect()
  const margin = parseFloat(getComputedStyle(el).marginBottom) || 0
  // Само видимата част; ако елементът е извън екрана, се показва най-горе.
  const offscreen = rect.bottom < 40 || rect.top > innerHeight - 40
  const shift = offscreen ? 90 - rect.top : 0
  const top = Math.max(rect.top + shift, 0)
  const height = Math.min(rect.bottom + shift, innerHeight) - top
  const hiddenAbove = top - (rect.top + shift)

  // При няколко изтривания едно след друго се показва само последното.
  document.querySelectorAll('.demolition').forEach((x) => x.remove())
  const layer = document.createElement('div')
  layer.className = 'demolition'
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const cols = Math.min(5, Math.max(3, Math.round(rect.width / 90)))
  const rows = Math.min(2, Math.max(1, Math.round(height / 90)))
  // Обща решетка с разместени върхове, за да пасват парчетата едно до друго.
  const points = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c) => {
    const wobble = (edge: boolean, size: number) => (edge ? 0 : (Math.random() - 0.5) * size * 0.6)
    return [
      (c * rect.width) / cols + wobble(c === 0 || c === cols, rect.width / cols),
      hiddenAbove + (r * height) / rows + wobble(r === 0 || r === rows, height / rows),
    ]
  }))
  const copy = copyOf(el)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const piece = document.createElement('div')
    piece.className = 'piece'
    const corners = [points[r][c], points[r][c + 1], points[r + 1][c + 1], points[r + 1][c]]
    Object.assign(piece.style, {
      left: `${rect.left}px`, top: `${rect.top + shift}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      clipPath: `polygon(${corners.map(([x, y]) => `${x}px ${y}px`).join(',')})`,
      transformOrigin: `${((c + 0.5) * rect.width) / cols}px ${hiddenAbove + ((r + 0.5) * height) / rows}px`,
    })
    piece.append(copy.cloneNode(true))
    // cloneNode не копира въведеното в полетата и нарисуваното.
    const same = (q: string) => [copy.querySelectorAll<HTMLElement>(q), piece.querySelectorAll<HTMLElement>(q)]
    const [fromFields, toFields] = same('input, select, textarea')
    fromFields.forEach((f, i) => { (toFields[i] as HTMLInputElement).value = (f as HTMLInputElement).value })
    const [fromCanvas, toCanvas] = same('canvas')
    fromCanvas.forEach((f, i) => (toCanvas[i] as HTMLCanvasElement).getContext('2d')?.drawImage(f as HTMLCanvasElement, 0, 0))
    layer.append(piece)

    const hit = (WORK_MS * (c + 0.3)) / cols
    const out = Math.random() - 0.5
    piece.animate([{ transform: 'none' }, { transform: `translate(${out * 8}px, ${3 + r * 2}px) rotate(${out * 5}deg)` }],
      { delay: hit, duration: 160, fill: 'forwards' })
    if (r === 0) for (let i = 0; i < 4; i++) {
      // Прах и отломки изпод къртача.
      const chip = document.createElement('i')
      const size = i < 2 ? 16 + Math.random() * 10 : 3 + Math.random() * 4
      Object.assign(chip.style, {
        left: `${rect.left + ((c + 0.5) * rect.width) / cols - size / 2}px`, top: `${Math.max(top, 118) - size / 2}px`, width: `${size}px`, height: `${size}px`,
        background: i < 2 ? '#b9aea2' : ['#8f8a85', '#c9c2ba', '#6d6761', '#a89c90'][i - 2], borderRadius: i < 2 ? '50%' : '1px',
      })
      const side = (Math.random() - 0.5) * (i < 2 ? 50 : 110)
      chip.animate(i < 2
        ? [{ transform: 'scale(.3)', opacity: 0.55 }, { transform: `translate(${side}px, -22px) scale(2)`, opacity: 0 }]
        : [{ transform: 'none', opacity: 1 }, { transform: `translate(${side / 2}px, -34px) rotate(160deg)`, opacity: 1, offset: 0.4, easing: 'ease-in' }, { transform: `translate(${side}px, 60px) rotate(400deg)`, opacity: 0 }],
      { delay: hit + i * 25, duration: 750, easing: 'ease-out' })
      layer.append(chip)
    }
    piece.animate([
      { opacity: 1 },
      { transform: `translate(${out * 160}px, ${260 + Math.random() * 160}px) rotate(${out * 160}deg)`, opacity: 0 },
    ], { delay: WORK_MS + (rows - 1 - r) * 120 + Math.random() * 150, duration: FALL_MS, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' })
  }

  const driller = document.createElement('div')
  driller.className = 'driller'
  driller.innerHTML = DRILLER_ART
  // Ходи по горния ръб, но никога извън екрана.
  Object.assign(driller.style, { width: `${WIDTH}px`, top: `${Math.max(top - 126 * SCALE, 4)}px` })
  layer.append(driller)
  // Върхът на къртача минава над всяка колона, когато тя се напуква.
  const at = (c: number) => rect.left + ((c + 0.5) * rect.width) / cols - 112 * SCALE
  const total = WORK_MS + FALL_MS
  const steps: Keyframe[] = [{ transform: `translateX(${-WIDTH - 10}px)`, offset: 0 }]
  for (let c = 0; c < cols; c++) {
    // Спира, къртѝ и пристъпва към следващата колона.
    const hit = (WORK_MS * (c + 0.3)) / cols
    steps.push({ transform: `translateX(${at(c)}px)`, offset: (hit - (WORK_MS * 0.1) / cols) / total },
      { transform: `translateX(${at(c)}px)`, offset: (hit + (WORK_MS * 0.4) / cols) / total, easing: 'ease-in-out' })
  }
  steps.push({ transform: `translateX(${innerWidth + 20}px)`, offset: 1 })
  driller.animate(steps, { duration: total, fill: 'forwards' })
  document.body.append(layer)
  watchFrames(layer, () => layer.remove())

  // Следващият елемент държи мястото празно, докато парчетата паднат.
  const next = el.nextElementSibling
  if (!offscreen && next && el.matches('.card, .material')) {
    next.animate([{ marginTop: `${rect.height + margin}px` }, { marginTop: getComputedStyle(next).marginTop }],
      { delay: WORK_MS + 450, duration: 500, easing: 'ease-in-out', fill: 'backwards' })
  }
  el.style.display = 'none'
  void Promise.resolve(remove()).finally(() => setTimeout(() => {
    layer.remove()
    if (el.isConnected) el.style.display = ''
  }, WORK_MS + FALL_MS + 500))
}
