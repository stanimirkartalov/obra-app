const COLORS = `<defs>
  <linearGradient id="bv-fur" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9db3c1"/><stop offset="1" stop-color="#56707f"/></linearGradient>
  <linearGradient id="bv-hat" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffd95a"/><stop offset="1" stop-color="#f0a818"/></linearGradient>
  <linearGradient id="bv-vest" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f59a43"/><stop offset="1" stop-color="#d96c12"/></linearGradient>
  <linearGradient id="bv-tail" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4a5f70"/><stop offset="1" stop-color="#25333f"/></linearGradient>
</defs>`
const BODY = `  <ellipse cx="50" cy="126" rx="36" ry="3.500" fill="#17212b" opacity=".14"/>
  <path class="beaver-tail" d="M36 118C20 122 3 112 4 96c1-11 15-12 21-3 5 8 8 15 15 19z" fill="url(#bv-tail)"/>
  <path d="M24 60c0-24 14-38 33-38 18 0 29 13 29 29 0 9-5 14-9 19-3 5-1 11-1 21 0 21-8 34-27 34S24 112 24 92z" fill="url(#bv-fur)"/>
  <path d="M24 80c14 8 35 8 51-2 1 4 1 8 1 13 0 9-1 16-5 22-14 7-31 7-43 0-3-6-4-13-4-21z" fill="url(#bv-vest)"/>
  <path d="M24 95c17 7 35 7 52-1v7c-17 8-35 8-51 1z" fill="#fff" opacity=".85"/>
  <path class="beaver-jaw" d="M66 66h20c-1 9-6 13-12 12-5-1-8-6-8-12z" fill="#33434f"/>
  <path d="M75 62h12v8.500a1.500 1.500 0 0 1-1.500 1.500h-3.700l-.800-2-.800 2h-3.700a1.500 1.500 0 0 1-1.500-1.500z" fill="#fff"/>
  <path d="M62 56c0-8 7-12 15-12 10 0 17 5 17 11 0 7-7 10-16 10s-16-2-16-9z" fill="#e3ebef"/>
  <path d="M85 45c5-1 9 2 9 5s-3 4-6 3-6-7-3-8z" fill="#17212b"/>
  <g class="beaver-eye"><circle cx="66" cy="41" r="3.600" fill="#17212b"/><circle cx="67.200" cy="39.800" r="1.100" fill="#fff"/></g>
  <path d="M29 34C29 17 41 7 56 7c14 0 24 9 26 22l7 2c3 1 2 5-1 5H32c-2 0-3-1-3-2z" fill="url(#bv-hat)"/>
  <path d="M50 8c4-2 9-2 13 0l3 19H48z" fill="#fff" opacity=".28"/>
`

/** Бобърът на приложението: стои (.stand) или е свит на кълбо и се търкаля (.ball). Собствен герой, движението е в style.css. */
export const BEAVER_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
${COLORS}
<g class="stand">
${BODY}</g>
<g class="ball">
  <circle cx="55" cy="90" r="35" fill="url(#bv-fur)"/>
  <path d="M22 78a35 35 0 0 1 52-17c-6 13-32 22-52 17z" fill="url(#bv-hat)"/>
  <path d="M90 92a35 35 0 0 1-48 30c4-15 28-31 48-30z" fill="url(#bv-tail)"/>
  <path d="M34 92a21 21 0 0 1 21-23M76 90a21 21 0 0 1-19 21" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/>
</g></svg>`

/** Бобърът в почивка: пие кафе, докато се чака (.coffee). */
export const COFFEE_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
${COLORS}
${BODY}
<g class="coffee-arm">
  <g class="coffee-cup">
    <path class="coffee-steam" d="M84 70c-4-4 3-7 0-12M92 70c-4-4 3-7 0-12" fill="none" stroke="#8fa6b5" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M77 76h22l-2.200 21a3 3 0 0 1-3 2.700H82.200a3 3 0 0 1-3-2.700z" fill="#fff"/><path d="M77.800 83h20.400l-.900 8.500H78.700z" fill="url(#bv-vest)"/>
    <path d="M75.500 73.500h25a1.500 1.500 0 0 1 1.500 1.500v2.500h-28V75a1.500 1.500 0 0 1 1.500-1.500z" fill="#2c3e50"/>
  </g>
  <path d="M42 84c7 13 21 16 36 9" fill="none" stroke="#6a8494" stroke-width="10" stroke-linecap="round"/>
</g></svg>`
