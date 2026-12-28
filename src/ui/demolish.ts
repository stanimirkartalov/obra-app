import { BEAVER_SVG } from './worker'

const ENTER_MS = 500
const EAT_MS = 2700
const EXIT_MS = 650
const SIZE = 96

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
 * Остатъкът след n хапки като SVG път. Яде се по колони, наляво-надясно, в една надолу, в следващата нагоре.
 * Дъгите са следите от зъбите.
 */
export function leftover(n: number, xs: number[], ys: number[]): string {
  const rows = ys.length - 1
  const col = Math.floor(n / rows)
  const eaten = n % rows
  if (col >= xs.length - 1) return 'M0 0'
  const down = col % 2 === 0
  // При посока нагоре фигурата е същата, но огледална.
  const y = (r: number) => ys[down ? r : rows - r]
  const right = xs[xs.length - 1]
  const bite = (x: number, r: number, size: number) => `A${size * 0.6} ${size * 0.6} 0 0 ${down ? 0 : 1} ${x} ${y(r)}`
  const side = (x: number, from: number, to: number) => {
    let path = ''
    for (let r = from - 1; r >= to; r--) path += x === 0 ? `L0 ${y(r)}` : bite(x, r, Math.abs(y(r + 1) - y(r)))
    return path
  }
  return `M${right} ${y(0)}L${right} ${y(rows)}L${xs[col]} ${y(rows)}` + side(xs[col], rows, eaten) +
    (eaten ? bite(xs[col + 1], eaten, xs[col + 1] - xs[col]) + side(xs[col + 1], eaten, 0) : '') + 'Z'
}

/**
 * Изтрива веднага, а после показва как бобърът изяжда елемента. Анимацията е отгоре и не пречи на работата:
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
  // Първият и последният ред стигат до краищата, дори да са извън екрана.
  const xs = Array.from({ length: cols + 1 }, (_, c) => (c * rect.width) / cols)
  const ys = Array.from({ length: rows + 1 }, (_, r) => (r === 0 ? 0 : r === rows ? rect.height : hiddenAbove + (r * height) / rows))
  const piece = document.createElement('div')
  piece.className = 'piece'
  Object.assign(piece.style, { left: `${rect.left}px`, top: `${rect.top + shift}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  piece.append(copyOf(el))
  const beaver = document.createElement('div')
  beaver.className = 'beaver rolling'
  beaver.innerHTML = BEAVER_SVG
  layer.append(piece, beaver)

  const bites = cols * rows
  const total = ENTER_MS + EAT_MS + EXIT_MS
  // Устата е вдясно на рисунката и малко над средата.
  const at = (x: number, y: number) => `translate(${x - SIZE * 0.72}px, ${Math.min(Math.max(y - SIZE * 0.55, 4), innerHeight - SIZE * 1.2)}px)`
  const steps: Keyframe[] = []
  for (let n = 0; n < bites; n++) {
    const c = Math.floor(n / rows)
    const r = c % 2 ? rows - 1 - (n % rows) : n % rows
    const x = rect.left + ((c + 0.6) * rect.width) / cols
    const y = top + ((r + 0.5) * height) / rows
    if (n === 0) steps.push({ transform: at(-SIZE / 2, y), easing: 'cubic-bezier(.2,.8,.3,1)' })
    // Спира за всяка хапка и плавно минава към следващата.
    steps.push({ transform: at(x, y), offset: (ENTER_MS + (n * EAT_MS) / bites) / total },
      { transform: at(x, y), offset: (ENTER_MS + ((n + 0.55) * EAT_MS) / bites) / total, easing: 'cubic-bezier(.4,0,.2,1)' })
    if (n === bites - 1) steps.push({ transform: at(x, y), offset: (ENTER_MS + EAT_MS) / total, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: at(innerWidth + SIZE * 1.5, y) })
    setTimeout(() => {
      piece.style.clipPath = `path('${leftover(n + 1, xs, ys)}')`
      for (let i = 0; i < 3; i++) {
        const crumb = document.createElement('i')
        Object.assign(crumb.style, { left: `${x}px`, top: `${y}px`, background: ['#c3ced7', '#8fa6b5', '#e67e22'][i] })
        crumb.animate([{ opacity: 1 }, { transform: `translate(${(Math.random() - 0.5) * 70}px, ${30 + Math.random() * 40}px) scale(.3)`, opacity: 0 }],
          { duration: 500, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' })
        layer.append(crumb)
      }
    }, ENTER_MS + ((n + 0.5) * EAT_MS) / bites)
  }
  beaver.animate(steps, { duration: total, fill: 'forwards' })
  setTimeout(() => beaver.classList.remove('rolling'), ENTER_MS)
  setTimeout(() => beaver.classList.add('rolling'), ENTER_MS + EAT_MS + 100)
  document.body.append(layer)

  // Следващият елемент държи мястото празно, докато бобърът се нахрани.
  const next = el.nextElementSibling
  if (!offscreen && next && el.matches('.card, .material')) {
    next.animate([{ marginTop: `${rect.height + margin}px` }, { marginTop: getComputedStyle(next).marginTop }],
      { delay: ENTER_MS + EAT_MS, duration: 500, easing: 'ease-in-out', fill: 'backwards' })
  }
  el.style.display = 'none'
  void Promise.resolve(remove()).finally(() => setTimeout(() => {
    layer.remove()
    if (el.isConnected) el.style.display = ''
  }, total))
}
