import { WORKER_SVG } from './worker'

const WORK_MS = 2600
const FALL_MS = 1100

/** Копие на елемента в рамка със стиловете на родителя му, защото оригиналът се маха веднага. */
function copyOf(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement
  const fields = (root: HTMLElement) => root.querySelectorAll<HTMLInputElement>('input, select, textarea')
  fields(el).forEach((f, i) => { fields(copy)[i].value = f.value })
  el.querySelectorAll('img').forEach((img, i) => {
    // Адресът на снимката се освобождава с оригинала, затова се прерисува.
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || 1
    canvas.height = img.naturalHeight || 1
    canvas.getContext('2d')?.drawImage(img, 0, 0)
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
 * Изтрива веднага, а после показва как човечето къртѝ елемента. Анимацията е отгоре и не пречи на работата:
 * дори приложението да се затвори по средата, изтритото вече е изтрито.
 */
export function demolish(from: Element | null, remove: () => unknown) {
  const el = (from?.closest('.material, .card, .hero, li') ?? document.querySelector('.hero, main h1')) as HTMLElement | null
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return void remove()

  const rect = el.getBoundingClientRect()
  const margin = parseFloat(getComputedStyle(el).marginBottom) || 0
  // Само видимата част; ако елементът е извън екрана, се показва най-горе.
  const offscreen = rect.bottom < 40 || rect.top > innerHeight - 40
  const shift = offscreen ? 90 - rect.top : 0
  const top = Math.max(rect.top + shift, 0)
  const height = Math.min(rect.bottom + shift, innerHeight) - top
  const hiddenAbove = top - (rect.top + shift)

  const layer = document.createElement('div')
  layer.className = 'demolition'
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const cols = Math.min(6, Math.max(3, Math.round(rect.width / 80)))
  const rows = Math.min(3, Math.max(1, Math.round(height / 90)))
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
    piece.animate([
      { opacity: 1 },
      { transform: `translate(${out * 160}px, ${260 + Math.random() * 160}px) rotate(${out * 160}deg)`, opacity: 0 },
    ], { delay: WORK_MS + (rows - 1 - r) * 120 + Math.random() * 150, duration: FALL_MS, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' })
  }

  const digger = document.createElement('div')
  digger.className = 'digger'
  digger.innerHTML = WORKER_SVG
  // Стои върху горния ръб, но никога извън екрана.
  digger.style.top = `${Math.max(top - 78, 4)}px`
  layer.append(digger)
  const start = rect.left - 34
  const end = Math.min(rect.right, innerWidth) - 84
  digger.animate([
    { transform: `translate(${start}px, -60px)`, opacity: 0 },
    { transform: `translate(${start}px, 0)`, opacity: 1, offset: 0.08 },
    { transform: `translate(${end}px, 0)`, opacity: 1, offset: 0.62 },
    { transform: `translate(${end + 6}px, -36px)`, opacity: 1, offset: 0.74 },
    { transform: `translate(${end + 20}px, 120px)`, opacity: 0 },
  ], { duration: WORK_MS / 0.62, fill: 'forwards' })
  document.body.append(layer)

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
