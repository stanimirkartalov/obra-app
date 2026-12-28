/**
 * Бобърът на приложението, собствен герой с каска. Движението е в style.css.
 * Козината са къси косъмчета, пресметнати веднъж с постоянно зърно, за да изглежда винаги еднакво.
 */
const HAIRS = ['#3a2314', '#5d3a20', '#8a5e38', '#b98c5c']

/** Косъмчета в кръг около (cx, cy); angle дава посоката им в градуси за всяка точка. */
function fur(count: number, cx: number, cy: number, rx: number, ry: number, angle: (x: number, y: number) => number): string {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const paths = HAIRS.map(() => '')
  for (let i = 0; i < count; i++) {
    const far = Math.sqrt(random())
    const turn = random() * Math.PI * 2
    const x = cx + rx * far * Math.cos(turn)
    const y = cy + ry * far * Math.sin(turn)
    const way = ((angle(x, y) + (random() - 0.5) * 36) * Math.PI) / 180
    const long = 3.5 + random() * 4
    // Светлите са горе вляво, откъдето идва светлината, а тъмните са в сянката.
    const light = 0.5 - ((x - cx) / rx) * 0.22 - ((y - cy) / ry) * 0.3 + (random() - 0.5) * 0.7
    const tone = Math.min(3, Math.max(0, Math.floor(light * 4)))
    paths[tone] += `M${x.toFixed(1)} ${y.toFixed(1)}l${(long * Math.cos(way)).toFixed(1)} ${(long * Math.sin(way)).toFixed(1)}`
  }
  return paths.map((d, i) => `<path d="${d}" stroke="${HAIRS[i]}"/>`).join('')
}

const BODY_SHAPE = 'M60 42C44 44 31 60 26 82c-5 23 2 41 25 43 24 1 34-12 33-32-1-17-5-30-9-42z'
const HEAD_SHAPE = 'M45 42c-2-15 9-26 23-26 13 0 23 9 27 20 3 9 1 17-8 21-8 4-17 5-26 2-9-2-15-8-16-17z'
const TAIL_SHAPE = 'M40 112C28 106 14 103 5 107c-7 4-7 12 0 16 10 5 26 4 39-1z'

const COLORS = `<defs>
  <radialGradient id="bv-fur" cx=".32" cy=".22" r=".95"><stop stop-color="#a87a4c"/><stop offset=".5" stop-color="#7a4f2d"/><stop offset="1" stop-color="#40260f"/></radialGradient>
  <radialGradient id="bv-belly"><stop stop-color="#c9a273" stop-opacity=".75"/><stop offset="1" stop-color="#c9a273" stop-opacity="0"/></radialGradient>
  <linearGradient id="bv-hat" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#ffe27a"/><stop offset=".55" stop-color="#f5bd27"/><stop offset="1" stop-color="#cf8a0e"/></linearGradient>
  <linearGradient id="bv-tooth" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#d9771c"/><stop offset="1" stop-color="#f6ab4e"/></linearGradient>
  <linearGradient id="bv-tail" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#6d6058"/><stop offset="1" stop-color="#2e2723"/></linearGradient>
  <pattern id="bv-scales" width="5" height="4" patternUnits="userSpaceOnUse"><path d="M0 0q2.500 4 5 0M-2.500 2q2.500 4 5 0M2.500 2q2.500 4 5 0" fill="none" stroke="#1d1815" stroke-width=".7" opacity=".75"/></pattern>
  <clipPath id="bv-body-clip"><path d="${BODY_SHAPE}"/></clipPath><clipPath id="bv-head-clip"><path d="${HEAD_SHAPE}"/></clipPath>
</defs>`

const HAIR = 'fill="none" stroke-width=".9" stroke-linecap="round" opacity=".8"'

const BODY = `
  <ellipse cx="50" cy="126" rx="40" ry="3" fill="#17212b" opacity=".18"/>
  <g class="beaver-tail"><path d="${TAIL_SHAPE}" fill="url(#bv-tail)"/><path d="${TAIL_SHAPE}" fill="url(#bv-scales)"/></g>
  <path d="${BODY_SHAPE}" fill="url(#bv-fur)" stroke="#68431f" stroke-width="3" stroke-dasharray=".6 .9"/>
  <g clip-path="url(#bv-body-clip)"><g ${HAIR}>${fur(420, 55, 84, 31, 43, (x) => 100 + (55 - x) * 0.7)}</g><ellipse cx="72" cy="92" rx="17" ry="30" fill="url(#bv-belly)"/></g>
  <path d="M48 119c8-6 20-6 28-2l12 4c3 1 3 5 0 5H50c-5 0-6-4-2-7z" fill="#33261f"/><path d="M70 119l8 6M77 119l7 5" stroke="#6b564a" stroke-width="1"/>
  <path class="beaver-jaw" d="M72 56h17c0 7-4 11-9 11-5-1-8-5-8-11z" fill="#4a2a1c"/>
  <path d="M81 55h4.600v9.500q-2.300 1.500-4.600 0zM86 55h4.600v9q-2.300 1.500-4.600 .5z" fill="url(#bv-tooth)" stroke="#8a4a12" stroke-width=".6"/>
  <circle cx="50" cy="29" r="6.500" fill="#5d3a20"/><circle cx="50.500" cy="30" r="3.500" fill="#2e1b0f"/>
  <path d="${HEAD_SHAPE}" fill="url(#bv-fur)" stroke="#68431f" stroke-width="3" stroke-dasharray=".6 .9"/>
  <g clip-path="url(#bv-head-clip)"><g ${HAIR}>${fur(230, 70, 38, 27, 23, (_, y) => 165 + (y - 38) * -1.6)}</g><ellipse cx="86" cy="49" rx="15" ry="11" fill="url(#bv-belly)"/></g>
  <path d="M88 34c4-2 8 0 8 4 0 3-3 5-6 4s-5-6-2-8z" fill="#1c1310"/><path d="M90 35.500q2-1 3.500 .3" stroke="#8d7a70" stroke-width="1" fill="none" stroke-linecap="round"/>
  <path d="M90 43q-1 6-7 7" stroke="#2e1b0f" stroke-width="1.300" fill="none" stroke-linecap="round"/>
  <path d="M84 47l15 1M84 49l14 5M83 51l11 8" stroke="#f0e2d0" stroke-width=".5" opacity=".8"/>
  <g class="beaver-eye"><circle cx="75" cy="33.500" r="3.300" fill="#120b07"/><circle cx="76" cy="32.400" r="1" fill="#fff"/></g>
  <g transform="translate(20 -4) scale(.8)">
    <path d="M30 38q28 5 58-1" stroke="#1c1006" stroke-width="4" opacity=".3" fill="none"/>
    <path d="M29 34C29 17 41 7 56 7c14 0 24 9 26 22l9 3c3 1 2 5-1 5H32c-2 0-3-1-3-3z" fill="url(#bv-hat)"/>
    <path d="M51 7.500q-4 11-4 23M61 7.500q4 10 5 22" stroke="#c4830d" stroke-width="1.500" fill="none"/><path d="M38 17q5-6 11-7" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
    <path d="M30 32.500h52" stroke="#b87708" stroke-width="1.500" opacity=".7"/>
  </g>
`
/** Предна лапа от рамото до (x, y) с къси пръсти. */
const arm = (x: number, y: number) => `<path d="M47 74Q54 ${y + 7} ${x} ${y}" fill="none" stroke="#40260f" stroke-width="12" stroke-linecap="round"/>
  <path d="M47 73Q54 ${y + 5} ${x - 1} ${y - 1}" fill="none" stroke="#83572f" stroke-width="8" stroke-linecap="round"/>
  <path d="M48 72Q55 ${y + 2} ${x - 3} ${y - 3}" fill="none" stroke="#b98c5c" stroke-width="2" stroke-dasharray="3 2.500" stroke-linecap="round" opacity=".7"/>
  <path d="M${x} ${y - 4}l6-1M${x + 1} ${y - 1}l7 0M${x} ${y + 2}l6 2" stroke="#2b1a10" stroke-width="2.600" stroke-linecap="round"/>`

/** Стои (.stand) или е свит на кълбо и се търкаля (.ball). */
export const BEAVER_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
${COLORS}
<g class="stand">${BODY}${arm(74, 84)}</g>
<g class="ball">
  <circle cx="55" cy="90" r="34" fill="url(#bv-fur)" stroke="#68431f" stroke-width="3" stroke-dasharray=".6 .9"/>
  <g ${HAIR}>${fur(380, 55, 90, 32, 32, (x, y) => (Math.atan2(y - 90, x - 55) * 180) / Math.PI + 80)}</g>
  <path d="M25 74a34 34 0 0 1 48-13q-20 19-48 13z" fill="url(#bv-hat)"/>
  <path d="M88 98a34 34 0 0 1-46 23q12-22 46-23z" fill="url(#bv-tail)"/><path d="M88 98a34 34 0 0 1-46 23q12-22 46-23z" fill="url(#bv-scales)"/>
</g></svg>`

/** Пие кафе, докато се чака (.coffee). */
export const COFFEE_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
${COLORS}
${BODY}
<g class="coffee-arm">
  <g class="coffee-cup">
    <path class="coffee-steam" d="M90 62c-4-4 3-7 0-12M98 62c-4-4 3-7 0-12" fill="none" stroke="#8fa6b5" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M83 70h22l-2.200 21a3 3 0 0 1-3 2.700H88.200a3 3 0 0 1-3-2.700z" fill="#fff" stroke="#c3ced7"/><path d="M83.800 77h20.400l-.900 8.500H84.700z" fill="#e67e22"/>
    <path d="M81.500 67.500h25a1.500 1.500 0 0 1 1.500 1.500v2.500H80V69a1.500 1.500 0 0 1 1.500-1.500z" fill="#2c3e50"/>
  </g>
  ${arm(81, 85)}
</g></svg>`

/** Дърпа с въжета блока зад себе си (.puller). */
export const PULLER_SVG = `<svg viewBox="-70 0 180 130" aria-hidden="true">
${COLORS}
<g fill="none" stroke="#8c6433" stroke-width="4" stroke-linecap="round"><path d="M-68 62 46 82M-68 112 46 82"/></g>
<g stroke="#d9b27c" stroke-width="2.200" stroke-dasharray="3 2.500"><path d="M-68 62 46 82M-68 112 46 82"/></g>
<circle cx="-67" cy="62" r="4" fill="#2c3e50"/><circle cx="-67" cy="112" r="4" fill="#2c3e50"/>
<g class="puller">${BODY}
  <path d="M36 78Q52 98 78 88" fill="none" stroke="#8c6433" stroke-width="4.500" stroke-linecap="round"/><path d="M36 78Q52 98 78 88" fill="none" stroke="#d9b27c" stroke-width="2.400" stroke-dasharray="3 2.500"/>
  ${arm(73, 88)}
</g></svg>`
