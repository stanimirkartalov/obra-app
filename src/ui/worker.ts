/**
 * Бобърът на приложението, собствен герой с каска. Движението е в style.css.
 * Всяка подвижна част е отделна картинка и се рисува веднъж: ако се движи нещо вътре в самия SVG,
 * телефонът рисува всички косъмчета наново във всеки кадър и забива.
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

const HAIR = 'fill="none" stroke-width=".7" stroke-linecap="round" opacity=".85"'

const BODY = `
  <ellipse cx="50" cy="126" rx="40" ry="3" fill="#17212b" opacity=".18"/>
  <g><path d="${TAIL_SHAPE}" fill="url(#bv-tail)"/><path d="${TAIL_SHAPE}" fill="url(#bv-scales)"/></g>
  <path d="${BODY_SHAPE}" fill="url(#bv-fur)" stroke="#68431f" stroke-width="3" stroke-dasharray=".6 .9"/>
  <g clip-path="url(#bv-body-clip)"><g ${HAIR}>${fur(760, 55, 84, 31, 43, (x) => 100 + (55 - x) * 0.7)}</g><ellipse cx="72" cy="92" rx="17" ry="30" fill="url(#bv-belly)"/><ellipse cx="66" cy="55" rx="26" ry="11" fill="#1c1006" opacity=".28"/></g>
  <path d="M48 119c8-6 20-6 28-2l12 4c3 1 3 5 0 5H50c-5 0-6-4-2-7z" fill="#33261f"/><path d="M70 119l8 6M77 119l7 5" stroke="#6b564a" stroke-width="1"/>
  <path d="M72 56h17c0 2.500-4 4-9 4-5-.4-8-1.800-8-4z" fill="#4a2a1c"/>
  <path d="M81 55h4.600v9.500q-2.300 1.500-4.600 0zM86 55h4.600v9q-2.300 1.500-4.600 .5z" fill="url(#bv-tooth)" stroke="#8a4a12" stroke-width=".6"/>
  <circle cx="50" cy="29" r="6.500" fill="#5d3a20"/><circle cx="50.500" cy="30" r="3.500" fill="#2e1b0f"/>
  <path d="${HEAD_SHAPE}" fill="url(#bv-fur)" stroke="#68431f" stroke-width="3" stroke-dasharray=".6 .9"/>
  <g clip-path="url(#bv-head-clip)"><g ${HAIR}>${fur(430, 70, 38, 27, 23, (_, y) => 165 + (y - 38) * -1.6)}</g><ellipse cx="86" cy="49" rx="15" ry="11" fill="url(#bv-belly)"/></g>
  <path d="M88 34c4-2 8 0 8 4 0 3-3 5-6 4s-5-6-2-8z" fill="#1c1310"/><path d="M90 35.500q2-1 3.500 .3" stroke="#8d7a70" stroke-width="1" fill="none" stroke-linecap="round"/>
  <path d="M90 43q-1 6-7 7" stroke="#2e1b0f" stroke-width="1.300" fill="none" stroke-linecap="round"/>
  <path d="M84 47l15 1M84 49l14 5M83 51l11 8" stroke="#f0e2d0" stroke-width=".5" opacity=".8"/>
  <g><circle cx="75" cy="33.500" r="3.300" fill="#120b07"/><circle cx="76" cy="32.400" r="1" fill="#fff"/></g>
  <g transform="translate(20 -4) scale(.8)">
    <path d="M30 38q28 5 58-1" stroke="#1c1006" stroke-width="4" opacity=".3" fill="none"/>
    <path d="M29 34C29 17 41 7 56 7c14 0 24 9 26 22l9 3c3 1 2 5-1 5H32c-2 0-3-1-3-3z" fill="url(#bv-hat)"/>
    <path d="M51 7.500q-4 11-4 23M61 7.500q4 10 5 22" stroke="#c4830d" stroke-width="1.500" fill="none"/><path d="M38 17q5-6 11-7" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
    <path d="M30 32.500h52" stroke="#b87708" stroke-width="1.500" opacity=".7"/>
  </g>
`
/** Картинка върху цялата рисунка; class я движи само с transform или opacity. */
const picture = (viewBox: string, name: string, inner: string) =>
  `<img class="${name}" alt="" decoding="sync" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>`)}">`

/** Предна лапа от рамото до (x, y) с къси пръсти. */
const arm = (x: number, y: number) => `<path d="M47 74Q54 ${y + 7} ${x} ${y}" fill="none" stroke="#40260f" stroke-width="12" stroke-linecap="round"/>
  <path d="M47 73Q54 ${y + 5} ${x - 1} ${y - 1}" fill="none" stroke="#83572f" stroke-width="8" stroke-linecap="round"/>
  <path d="M48 72Q55 ${y + 2} ${x - 3} ${y - 3}" fill="none" stroke="#b98c5c" stroke-width="2" stroke-dasharray="3 2.500" stroke-linecap="round" opacity=".7"/>
  <path d="M${x} ${y - 4}l6-1M${x + 1} ${y - 1}l7 0M${x} ${y + 2}l6 2" stroke="#2b1a10" stroke-width="2.600" stroke-linecap="round"/>`

/** Къртѝ с къртач при изтриване: .drill се тресе, .driller-body ходи. */
const DRILLER_BOX = '0 0 150 140'
export const DRILLER_ART = picture(DRILLER_BOX, 'driller-body', COLORS + BODY) + picture(DRILLER_BOX, 'drill', `<defs>
  <linearGradient id="dr-steel" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#59626b"/><stop offset=".4" stop-color="#e3e8ec"/><stop offset="1" stop-color="#4b535b"/></linearGradient>
  <linearGradient id="dr-body" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#a9510c"/><stop offset=".4" stop-color="#f9a950"/><stop offset="1" stop-color="#8f430a"/></linearGradient>
  <linearGradient id="dr-dark" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#14171a"/><stop offset=".4" stop-color="#5b646e"/><stop offset="1" stop-color="#14171a"/></linearGradient>
</defs>
<g>
  <path d="M109 108h6v21l-3 9-3-9z" fill="url(#dr-steel)" stroke="#2a3036" stroke-width=".6"/>
  <path d="M105 101h14v9q0 2-2 2h-10q-2 0-2-2z" fill="url(#dr-dark)"/><path d="M106 105h12M106 108h12" stroke="#14171a" stroke-width="1"/>
  <path d="M102 72h20q2 0 2 2l-2 27h-20l-2-27q0-2 2-2z" fill="url(#dr-body)" stroke="#6e3407" stroke-width=".7"/>
  <path d="M103 90h18M103 94h18" stroke="#1b1e22" stroke-width="1.800" opacity=".7"/><path d="M107 78h10v7h-10z" fill="#1b1e22"/><path d="M109 80.500h6M109 82.500h4" stroke="#f5c518" stroke-width=".9"/>
  <path d="M106 64h12v8h-12z" fill="url(#dr-dark)"/>
  <path d="M95 74v-4q0-3 3-3h28q3 0 3 3v4" fill="none" stroke="#2a3036" stroke-width="3.500"/>
  <path d="M88 75h14M122 75h14" stroke="#14171a" stroke-width="6.500" stroke-linecap="round"/><path d="M89 74h11M124 74h11" stroke="#59626b" stroke-width="1.200" stroke-linecap="round"/>
</g>
${arm(90, 76)}`)

/** Пие кафе, докато се чака (.coffee). */
const COFFEE_BOX = '0 0 110 130'
export const COFFEE_ART = `${picture(COFFEE_BOX, 'coffee-body', COLORS + BODY)}<span class="coffee-arm"><span class="coffee-cup">${
  picture(COFFEE_BOX, 'coffee-steam', '<path d="M90 62c-4-4 3-7 0-12M98 62c-4-4 3-7 0-12" fill="none" stroke="#8fa6b5" stroke-width="2.500" stroke-linecap="round"/>')}${picture(COFFEE_BOX, 'cup', `
    <path d="M83 70h22l-2.200 21a3 3 0 0 1-3 2.700H88.200a3 3 0 0 1-3-2.700z" fill="#fff" stroke="#c3ced7"/><path d="M83.800 77h20.400l-.900 8.500H84.700z" fill="#e67e22"/>
    <path d="M81.500 67.500h25a1.500 1.500 0 0 1 1.500 1.500v2.500H80V69a1.500 1.500 0 0 1 1.500-1.500z" fill="#2c3e50"/>
`)}</span>${picture(COFFEE_BOX, 'arm', arm(81, 85))}</span>`

/** Гума с джанта; върти се около (x, y), което е и transform-origin в style.css. */
const wheel = (x: number, y: number, r: number) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="#1b1e22"/><circle cx="${x}" cy="${y}" r="${r - 1.2}" fill="none" stroke="#3b4148" stroke-width="2.400" stroke-dasharray="2.200 2.600"/>
  <circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="url(#fl-rim)" stroke="#0e1013"/><circle cx="${x}" cy="${y}" r="${r * 0.2}" fill="#4a525a"/>
  ${[0, 72, 144, 216, 288].map((a) => `<circle cx="${x}" cy="${y - r * 0.4}" r="1.300" fill="#2a2f35" transform="rotate(${a} ${x} ${y})"/>`).join('')}`

/** Ширина и височина на рисунката; вилиците са вляво от 0, а мачтата опира в товара. Земята е на 150. */
export const FORKLIFT = { left: -64, width: 220, height: 152 }

/** Бобърът кара мотокар с вилици наляво (.forks се спускат, .wheel се въртят). Собствена рисунка, без марка. */
const FORKLIFT_BOX = `${FORKLIFT.left} 0 ${FORKLIFT.width} ${FORKLIFT.height}`
const FORKLIFT_COLORS = `<defs>
  <linearGradient id="fl-body" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f9a950"/><stop offset=".35" stop-color="#e67e22"/><stop offset="1" stop-color="#a9510c"/></linearGradient>
  <linearGradient id="fl-iron" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5b646e"/><stop offset=".5" stop-color="#343b43"/><stop offset="1" stop-color="#1c2126"/></linearGradient>
  <linearGradient id="fl-mast" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#20252a"/><stop offset=".4" stop-color="#6d7781"/><stop offset="1" stop-color="#2a3036"/></linearGradient>
  <linearGradient id="fl-fork" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#aab3bb"/><stop offset="1" stop-color="#4b535b"/></linearGradient>
  <radialGradient id="fl-rim" cx=".35" cy=".3" r=".9"><stop stop-color="#eef1f3"/><stop offset=".6" stop-color="#a5aeb6"/><stop offset="1" stop-color="#6a737c"/></radialGradient>
  <pattern id="fl-stripes" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0h9v9H0z" fill="#f5c518"/><path d="M0 0h4.500v9H0z" fill="#1b1e22"/></pattern>
</defs>`
export const FORKLIFT_ART = [
  ['cab', `${COLORS}<ellipse cx="76" cy="149" rx="74" ry="2.600" fill="#17212b" opacity=".28"/>
<g>
  <path d="M108 86 103 22" stroke="#20252a" stroke-width="5" stroke-linecap="round"/>
  <path d="M88 62q9-2 10 5l3 33H88z" fill="#23282d"/><path d="M90 66q5-1 6 3l2 24" stroke="#4a525a" stroke-width="1.500" fill="none"/>
  <g transform="translate(101 24) scale(-.6 .6)">${BODY}${arm(88, 94)}</g>
  <path d="M34 104 44 82" stroke="#20252a" stroke-width="3.500"/><path d="M39 76l10 11" stroke="#14171a" stroke-width="4.500" stroke-linecap="round"/>
  <path d="M20 122V97q0-6 6-6h10q5 0 6 5l3 14h15l3-10q1-4 6-4h27q4-11 14-12h14q15 1 17 17l3 25q0 6-6 6h-6a18 18 0 0 0-35 0H52a21 21 0 0 0-32-18z" fill="url(#fl-body)"/>
  <path d="M97 96q4-10 13-11h14q13 1 15 16l3 24q0 5-5 5h-4a18 18 0 0 0-30-9z" fill="url(#fl-iron)"/>
  <path d="M107 90h16q9 1 11 9" stroke="#8b95a0" stroke-width="1.400" fill="none" opacity=".8"/>
  <path d="M112 100h14M112 104h15M112 108h16" stroke="#14171a" stroke-width="2" stroke-linecap="round"/>
  <path d="M135 112l5 0 2 13q0 5-5 5h-3z" fill="url(#fl-stripes)"/>
  <path d="M64 101h26" stroke="#ffd9ad" stroke-width="1.600" stroke-linecap="round" opacity=".8"/><path d="M24 95h11" stroke="#ffd9ad" stroke-width="1.600" stroke-linecap="round" opacity=".8"/>
  <path d="M66 106h24v14H66z" fill="none" stroke="#8a420a" stroke-width="1"/><circle cx="87" cy="113" r="1.300" fill="#5e2c05"/>
  <path d="M45 112h15v5H45z" fill="#20252a"/><path d="M47 114.500h11" stroke="#59626b" stroke-width="1" stroke-dasharray="1.500 1.200"/>
  <path d="M25 94 38 22" stroke="#20252a" stroke-width="5" stroke-linecap="round"/><path d="M25.500 88 37 25" stroke="#6d7781" stroke-width="1"/>
  <path d="M33 17h74q5 0 5 4t-4 4H34q-4 0-4-4t3-4z" fill="url(#fl-iron)"/><path d="M36 18.500h68" stroke="#8b95a0" stroke-width="1"/>
  <path d="M90 17v-4h9v4z" fill="#20252a"/><path d="M91 13q0-7 3.500-7t3.500 7z" fill="#b85c00"/>
  <path d="M29 34h7v8h-7z" fill="#20252a"/><path d="M28 35h3v6h-3z" fill="#fff3c4"/>
</g>`],
  ['beacon', '<path d="M91 13q0-7 3.500-7t3.500 7z" fill="#ffd36b"/>'],
  ['wheel front', wheel(33, 131, 18)],
  ['wheel back', wheel(119, 134, 15)],
  ['mast', `<g>
  <path d="M3 12h5v128H3zM12 12h5v128h-5z" fill="url(#fl-mast)"/><path d="M3 12h14v4H3zM3 72h14v3H3zM3 134h14v5H3z" fill="#343b43"/>
  <path d="M10 20v110" stroke="#14171a" stroke-width="2" stroke-dasharray="1.600 1.200"/><path d="M16 118l14-6" stroke="#8b95a0" stroke-width="3" stroke-linecap="round"/>
</g>`],
  ['forks', `<g>
  <path d="M-1 74h5v60h-5z" fill="url(#fl-mast)"/><path d="M-1 82h12v5H-1zM-1 118h12v5H-1z" fill="#23282d"/>
  <path d="M3 128v9q0 3-3 3h-56q-6 0-8-3l64-3v-6z" fill="url(#fl-fork)" stroke="#2a3036" stroke-width=".6"/>
</g>`],
].map(([name, inner]) => picture(FORKLIFT_BOX, name, FORKLIFT_COLORS + inner)).join('')
