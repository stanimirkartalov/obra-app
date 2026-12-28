const BODY = `  <path d="M34 84 28 124M46 84l8 40" stroke="#2c3e50" stroke-width="11" stroke-linecap="round"/>
  <path d="M22 126h13M49 126h13" stroke="#1b2733" stroke-width="7" stroke-linecap="round"/>
  <path d="M29 48q12-8 24 2l-4 38H30z" fill="#e67e22"/>
  <path d="M31 62h21M30 74h20" stroke="#fff0cf" stroke-width="4"/>
  <circle cx="46" cy="32" r="13" fill="#e9b48a"/>
  <path d="M50 36q5 1 8-1" stroke="#1b2733" stroke-width="2" fill="none" stroke-linecap="round"/>
  <circle cx="53" cy="30" r="1.8" fill="#1b2733"/>
  <path d="M31 27a16 15 0 0 1 30-2l6 3H31z" fill="#f5c518"/><path d="M44 12v13" stroke="#d99a1c" stroke-width="4"/>
`

/** Човечето с къртача. Само чертеж; движението е в style.css (.digger). */
export const WORKER_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
<g class="digger-body">
${BODY}</g>
<g class="digger-tool">
  <path d="M66 58h26" stroke="#1b2733" stroke-width="6" stroke-linecap="round"/>
  <rect x="71" y="60" width="16" height="32" rx="3" fill="#586573"/><path d="M71 68h16M71 76h16" stroke="#d0d7de" stroke-width="3"/>
  <path d="M79 92v22" stroke="#1b2733" stroke-width="6"/><path d="M75 112h8l-4 15z" fill="#1b2733"/>
  <path d="M40 54 56 70 70 59" fill="none" stroke="#c96a17" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="70" cy="59" r="5" fill="#e9b48a"/>
</g></svg>`

/** Зидарят с тухла и мистрия (.mason). */
export const MASON_SVG = `<svg viewBox="0 0 110 130" aria-hidden="true">
<g>${BODY}</g>
<g class="mason-arm">
  <path d="M40 54 56 68 74 66" fill="none" stroke="#c96a17" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="75" cy="66" r="5" fill="#e9b48a"/>
  <rect x="74" y="68" width="30" height="15" rx="2" fill="#b9552f" stroke="#8d3f22" stroke-width="2"/>
</g>
<g class="mason-trowel"><path d="M36 56 26 74" stroke="#c96a17" stroke-width="8" stroke-linecap="round"/><circle cx="25" cy="76" r="4.5" fill="#e9b48a"/>
<path d="M24 78 20 88" stroke="#1b2733" stroke-width="4"/><path d="M13 86l14 5-13 14z" fill="#aab4be"/></g></svg>`
