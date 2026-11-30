const K = '#2b2118';
const S = `stroke="${K}" stroke-linejoin="round" stroke-linecap="round"`;
const f2 = (n) => +n.toFixed(2);
function star(cx, cy, R, r, n = 5) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (-90 + (i * 180) / n) * (Math.PI / 180);
    const rr = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + f2(cx + Math.cos(a) * rr) + ' ' + f2(cy + Math.sin(a) * rr);
  }
  return d + 'Z';
}
function gear() {
  let d = '';
  const N = 8;
  for (let i = 0; i < N; i++) {
    const c = (i * 360) / N;
    for (const [a, r] of [[c - 17, 10.6], [c - 9, 14], [c + 9, 14], [c + 17, 10.6]]) {
      const t = (a * Math.PI) / 180;
      d += (d ? 'L' : 'M') + f2(16 + Math.cos(t) * r) + ' ' + f2(16 + Math.sin(t) * r);
    }
  }
  return `${d}Z M16 11.2a4.8 4.8 0 1 0 0 9.6a4.8 4.8 0 1 0 0-9.6Z`;
}
const svg = (body) => `<svg viewBox="0 0 32 32" focusable="false" aria-hidden="true">${body}</svg>`;
const TEAM = 'style="fill:var(--team)"';
export const ICONS = {
  plastic: svg(`
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 7h22v19H5z M5 16.5h22 M11 7v2.4 M20 14v2.5 M11 16.5v2.6 M21 16.5v2.3" stroke="${K}" stroke-width="5"/>
      <path d="M5 7h22v19H5z M5 16.5h22 M11 7v2.4 M20 14v2.5 M11 16.5v2.6 M21 16.5v2.3" stroke="#c9c9c4" stroke-width="2.3"/>
      <path d="M6.5 7h19" stroke="#efefeb" stroke-width="1"/>
    </g>
    <g ${S} stroke-width="1.6" fill="#b6b6b1">
      <circle cx="11" cy="12.2" r="3"/><rect x="16.2" y="9.4" width="7.6" height="4.6" rx="1.2"/>
      <rect x="7.6" y="19" width="7" height="4.6" rx="2.3"/><circle cx="21" cy="21.6" r="2.8"/>
    </g>
    <g fill="#fff" opacity=".75"><circle cx="10" cy="11.2" r=".9"/><circle cx="20.1" cy="20.7" r=".8"/></g>`),
  paint: svg(`
    <rect x="7.5" y="13" width="17" height="15" rx="3" fill="#f3efe4"/>
    <rect x="7.5" y="18" width="17" height="5.2" fill="#cf4a2e"/>
    <rect x="7.5" y="13" width="17" height="15" rx="3" fill="none" ${S} stroke-width="1.8"/>
    <path d="M10 15.6v2 M10 24v1.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>
    <rect x="6" y="6" width="20" height="8" rx="2.6" fill="#2f55a4" ${S} stroke-width="1.8"/>
    <path d="M12 8.6v3.4 M16 8.6v3.4 M20 8.6v3.4" stroke="#1f3b78" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M8.4 8.3h2" stroke="#a9c0ef" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M21.2 13.9v3.6a1.4 1.4 0 0 0 2.8 0v-3.6" fill="#2f55a4" ${S} stroke-width="1.4"/>`),
  glue: svg(`
    <g transform="rotate(-35 16 16)" ${S} stroke-width="1.7">
      <rect x="2.5" y="11" width="4.6" height="10" rx="1" fill="#dcd7ca"/>
      <path d="M4.2 12.5v7 M5.6 12.5v7" stroke-width=".9"/>
      <path d="M7 11.2L20 12.6v6.8L7 20.8z" fill="#f7f4ed"/>
      <path d="M11 11.65l5 .55v7.6l-5 .55z" fill="#e8a823" stroke="none"/>
      <path d="M7 11.2L20 12.6v6.8L7 20.8z" fill="none"/>
      <path d="M20 12.6l3 1.6v3.6l-3 1.6z" fill="#f7f4ed"/>
      <rect x="23" y="13.1" width="6.6" height="5.8" rx="1.3" fill="#cf4a2e"/>
      <path d="M8.6 13.3l9.6 1" stroke="#fff" stroke-width="1.3"/>
    </g>`),
  blueprints: svg(`
    <rect x="6" y="9" width="20" height="18.5" rx="1.5" fill="#4f7fc0" ${S} stroke-width="1.8"/>
    <path d="M6.9 14h18.2M6.9 19h18.2M6.9 24h18.2M11 10v16.6M16 10v16.6M21 10v16.6" stroke="#d6e5f8" stroke-width=".8" opacity=".5"/>
    <path d="M10.5 24v-4.6l5.5-3.8 5.5 3.8V24z" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
    <rect x="4.5" y="4.5" width="23" height="6.5" rx="3.25" fill="#6e98d6" ${S} stroke-width="1.8"/>
    <path d="M7.6 6.7h11" stroke="#d4e3f7" stroke-width="1.3" stroke-linecap="round"/>
    <ellipse cx="27.3" cy="7.75" rx="1.5" ry="3.25" fill="#2f5a96" ${S} stroke-width="1.4"/>`),
  medal: svg(`
    <g ${S} stroke-width="1.7">
      <path d="M8.2 2.5h6.2l3.6 10.5h-6.2z" fill="#cf4a2e"/>
      <path d="M23.8 2.5h-6.2L14 13h6.2z" fill="#2f55a4"/>
      <circle cx="16" cy="20.2" r="9.4" fill="#e3ad3b"/>
    </g>
    <circle cx="16" cy="20.2" r="6.9" fill="#f3cb5e" stroke="#ad7b1d" stroke-width="1.1"/>
    <path d="${star(16, 20.4, 4.7, 2)}" fill="#fff3c2" stroke="#ad7b1d" stroke-width=".9" stroke-linejoin="round"/>
    <path d="M10.3 16.6a7.2 7.2 0 0 1 4.1-3.8" stroke="#fff" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".8"/>`),
  medalS: svg(`
    <circle cx="16" cy="16" r="12.5" fill="#e3ad3b" ${S} stroke-width="2"/>
    <circle cx="16" cy="16" r="9" fill="#f3cb5e" stroke="#ad7b1d" stroke-width="1.3"/>
    <path d="${star(16, 16.3, 6.2, 2.7)}" fill="#fff3c2" stroke="#ad7b1d" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M8.6 11.6a9.4 9.4 0 0 1 5.2-4.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".8"/>`),
  timer: svg(`
    <g ${S} stroke-width="1.8">
      <rect x="13.3" y="2.4" width="5.4" height="3.6" rx="1" fill="#c9c9c4"/>
      <path d="M16 6v2.4 M24.3 8.4l2 2" fill="none"/>
      <circle cx="16" cy="18.2" r="10.4" fill="#fbf4e4"/>
      <path d="M16 18.2v-6.4 M16 18.2l4 2.6" fill="none" stroke-width="2"/>
    </g>
    <circle cx="16" cy="18.2" r="1.5" fill="#cf4a2e"/>
    <path d="M9.4 14a7.6 7.6 0 0 1 3-3.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>`),
  helmet: svg(`
    <g ${S} stroke-width="1.8">
      <path d="M9 23.2c0 3 3.1 5.3 7 5.3s7-2.3 7-5.3" fill="none" stroke-width="1.5"/>
      <path d="M5.2 20.6C5.2 12.6 10 7 16 7s10.8 5.6 10.8 13.6z" fill="#6f7f3e"/>
      <path d="M2.6 21.7c0-1 1-1.7 2-1.7h22.8c1 0 2 .7 2 1.7s-1 1.8-2 1.8H4.6c-1 0-2-.8-2-1.8z" fill="#55632c"/>
    </g>
    <path d="M9.6 15.6c.8-3 2.9-5.2 5.4-5.8" stroke="#b3c27c" stroke-width="2" stroke-linecap="round" fill="none"/>
    <circle cx="16" cy="15.4" r="2.3" fill="#e8c35a" ${S} stroke-width="1.2"/>`),
  clipboard: svg(`
    <g ${S} stroke-width="1.8">
      <rect x="5.5" y="5" width="21" height="24" rx="2.6" fill="#b07a45"/>
      <rect x="8.5" y="8.6" width="15" height="17.6" rx="1" fill="#fbf6ea"/>
      <rect x="11" y="3" width="10" height="5.6" rx="1.6" fill="#c9c9c4"/>
    </g>
    <g stroke="#4f9a3a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M10.8 13.3l1.4 1.4 2.5-2.7"/><path d="M10.8 19.3l1.4 1.4 2.5-2.7"/>
    </g>
    <path d="M17 13.6h4.4 M17 19.6h4.4" stroke="#bda98a" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M7.4 7.5v18" stroke="#d9a771" stroke-width="1.3" stroke-linecap="round"/>`),
  soldier: svg(`
    <g ${S} stroke-width="1.6">
      <ellipse cx="16" cy="27.6" rx="8.2" ry="2.6" fill="#4a3a2a"/>
      <path d="M21.4 22.4l3.4-19" fill="none" stroke-width="1.8"/>
      <path d="M12.6 26.6v-7.4h6.8v7.4z" ${TEAM}/>
      <path d="M10.8 20v-7.2c0-1.6 1.2-2.7 2.7-2.7h5c1.5 0 2.7 1.1 2.7 2.7V20z" ${TEAM}/>
      <circle cx="16" cy="7.2" r="3" fill="#e2aa7d"/>
      <path d="M12.1 6.8c0-2.8 1.8-4.3 3.9-4.3s3.9 1.5 3.9 4.3z" fill="#55632c"/>
    </g>
    <path d="M13 13v4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".5"/>`),
  tank: svg(`
    <g ${S} stroke-width="1.6">
      <path d="M18.5 12.6h10.5" stroke-width="2.4"/>
      <path d="M9.2 14.2c0-2.6 2-4.2 4.6-4.2h2.8c2.6 0 4.2 1.6 4.2 4.2v1.2H9.2z" ${TEAM}/>
      <path d="M3.6 15.2h24.8l-2 5H5.6z" ${TEAM}/>
      <rect x="3.4" y="19.6" width="25.2" height="7.2" rx="3.6" fill="#57534d"/>
      <g fill="#9a958a" stroke-width="1.2"><circle cx="8" cy="23.2" r="1.8"/><circle cx="13.3" cy="23.2" r="1.8"/><circle cx="18.7" cy="23.2" r="1.8"/><circle cx="24" cy="23.2" r="1.8"/></g>
    </g>
    <path d="M7 16.6h9" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".45"/>`),
  cannon: svg(`
    <path d="M6.5 22.5L27 9.5" stroke="${K}" stroke-width="5.4" stroke-linecap="round"/>
    <path d="M6.5 22.5L27 9.5" style="stroke:var(--team)" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M12.5 23.5l-9 4.5" stroke="${K}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="13" cy="22.2" r="6.2" fill="#8a5a33" ${S} stroke-width="1.8"/>
    <path d="M13 16.6v11.2 M7.4 22.2h11.2 M9 18.2l8 8 M17 18.2l-8 8" stroke="#5a3a1e" stroke-width="1.1"/>
    <circle cx="13" cy="22.2" r="1.7" fill="${K}"/>`),
  dog: svg(`
    <g ${S} stroke-width="1.6">
      <path d="M8.6 8.4c-3.4.6-5.4 5.4-4.6 10.2.4 2.6 2.6 3.2 4 1.6l2.6-9.4z" ${TEAM}/>
      <path d="M23.4 8.4c3.4.6 5.4 5.4 4.6 10.2-.4 2.6-2.6 3.2-4 1.6l-2.6-9.4z" ${TEAM}/>
      <circle cx="16" cy="16.6" r="10" ${TEAM}/>
      <ellipse cx="16" cy="21.2" rx="4.8" ry="3.5" fill="#fff6e8" stroke-width="1.3"/>
    </g>
    <path d="M8.6 8.4c-3.4.6-5.4 5.4-4.6 10.2.4 2.6 2.6 3.2 4 1.6l2.6-9.4z M23.4 8.4c3.4.6 5.4 5.4 4.6 10.2-.4 2.6-2.6 3.2-4 1.6l-2.6-9.4z" fill="#000" opacity=".16"/>
    <ellipse cx="16" cy="19.7" rx="1.8" ry="1.25" fill="${K}"/>
    <circle cx="11.7" cy="15.2" r="1.3" fill="${K}"/><circle cx="20.3" cy="15.2" r="1.3" fill="${K}"/>
    <path d="M10.6 10.4c1.4-1.4 3.2-2.2 5.2-2.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".55"/>`),
  elephant: svg(`
    <g ${S} stroke-width="1.6">
      <circle cx="6.8" cy="13.6" r="5.4" ${TEAM}/><circle cx="25.2" cy="13.6" r="5.4" ${TEAM}/>
      <circle cx="16" cy="14.6" r="9.2" ${TEAM}/>
      <path d="M14.2 19.6c-.2 3.6.4 6.2 2.4 7.4 1.4.8 3 .2 3.4-1.2" fill="none" stroke-width="5"/>
    </g>
    <path d="M14.2 19.6c-.2 3.6.4 6.2 2.4 7.4 1.4.8 3 .2 3.4-1.2" fill="none" style="stroke:var(--team)" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="6.8" cy="13.6" r="2.9" fill="#000" opacity=".14"/><circle cx="25.2" cy="13.6" r="2.9" fill="#000" opacity=".14"/>
    <circle cx="12.2" cy="13.4" r="1.3" fill="${K}"/><circle cx="19.8" cy="13.4" r="1.3" fill="${K}"/>
    <path d="M11 8.6c1.4-1.2 3-1.8 4.8-1.9" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".55"/>`),
  horse: svg(`
    <g ${S} stroke-width="1.6">
      <path d="M10.4 9.6L9.6 3.4l4.6 3.6z M21.6 9.6l.8-6.2-4.6 3.6z" ${TEAM}/>
      <ellipse cx="16" cy="15.2" rx="8.4" ry="9.6" ${TEAM}/>
      <ellipse cx="16" cy="22.4" rx="6.6" ry="4.6" fill="#f1dcae"/>
      <path d="M13.6 6.4c1.2-1.6 3.6-1.6 4.8 0-.4 1.8-1.4 2.8-2.4 3.4-1-.6-2-1.6-2.4-3.4z" fill="#6b4a2a"/>
    </g>
    <circle cx="13.6" cy="22.2" r="1" fill="${K}"/><circle cx="18.4" cy="22.2" r="1" fill="${K}"/>
    <circle cx="11.8" cy="14.2" r="1.3" fill="${K}"/><circle cx="20.2" cy="14.2" r="1.3" fill="${K}"/>
    <path d="M10.6 10.8c1.2-1.4 2.8-2.2 4.6-2.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".55"/>`),
  shield: svg(`
    <path d="M16 3l10.6 4v8.2c0 6.6-4.7 11.5-10.6 14.1C10.1 26.7 5.4 21.8 5.4 15.2V7z" ${TEAM} ${S} stroke-width="1.8"/>
    <path d="M16 6.2l7.8 3v6c0 4.9-3.3 8.8-7.8 11z" fill="#fff" opacity=".16"/>
    <path d="${star(16, 15.6, 5.6, 2.4)}" fill="#f3cb5e" ${S} stroke-width="1.2"/>`),
  flag: svg(`
    <g ${S} stroke-width="1.7">
      <path d="M8 29V3.5" fill="none" stroke-width="2.2"/>
      <path d="M8.6 4.5c4-1.6 6.6 1.4 10.4 0 2.2-.8 4.2-1 6.6-.4v11.6c-2.4-.6-4.4-.4-6.6.4-3.8 1.4-6.4-1.6-10.4 0z" ${TEAM}/>
      <ellipse cx="8" cy="29" rx="4.4" ry="1.6" fill="#8a5a33"/>
    </g>
    <path d="M11 7.8c2.4-.6 4.2.6 6.2.4" stroke="#fff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".55"/>`),
  hammer: svg(`
    <g ${S} stroke-width="1.7">
      <path d="M8 27.5l11.6-12.8" stroke="${K}" stroke-width="5.2" fill="none"/>
      <path d="M8 27.5l11.6-12.8" stroke="#c48a4c" stroke-width="2.6" fill="none"/>
      <path d="M14.6 8.6l5.4-5 9.4 9.4-5 5.4-2.4-2.4-2.2 2.2-4.6-4.6 2.2-2.2z" fill="#a6a6a0"/>
    </g>
    <path d="M18.6 6.4l2-1.8" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>`),
  box: svg(`
    <g ${S} stroke-width="1.7">
      <path d="M4 11l12-5 12 5v13l-12 5-12-5z" fill="#e8dcc0"/>
      <path d="M4 11l12 5 12-5 M16 16v13" fill="none"/>
      <path d="M4 11l12 5v4.2L4 15.2z" fill="#2f55a4"/>
    </g>
    <path d="M18.5 19.5l7-2.9v3l-7 2.9z" fill="#cf4a2e"/>`),
  gear: svg(`<path d="${gear()}" fill="currentColor" fill-rule="evenodd"/>`),
  pause: svg(`<rect x="8" y="6.5" width="5.6" height="19" rx="2" fill="currentColor"/><rect x="18.4" y="6.5" width="5.6" height="19" rx="2" fill="currentColor"/>`),
  close: svg(`<path d="M9 9l14 14M23 9L9 23" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" fill="none"/>`),
  play: svg(`<path d="M10.5 6.8c0-1.6 1.7-2.5 3-1.7l12.4 8.4c1.2.8 1.2 2.6 0 3.4L13.5 25.3c-1.3.8-3-.1-3-1.7z" fill="currentColor"/>`),
  check: svg(`<path d="M7 16.5l5.6 5.6L25.5 9.5" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  lock: svg(`<path d="M10.5 14v-3.4a5.5 5.5 0 0 1 11 0V14" stroke="currentColor" stroke-width="2.8" fill="none"/><rect x="7" y="13.6" width="18" height="13.4" rx="3" fill="currentColor"/><circle cx="16" cy="19.4" r="1.8" fill="#0005"/><path d="M16 20.4v3" stroke="#0005" stroke-width="1.8" stroke-linecap="round"/>`),
  arrow: svg(`<path d="M6 16h17 M17 9.5l6.5 6.5-6.5 6.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  burst: svg(`<path d="${star(16, 16.5, 13.5, 6.2, 8)}" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="16" cy="16.5" r="3.4" fill="#0003"/>`),
  target: svg(`<circle cx="16" cy="16" r="9.5" stroke="currentColor" stroke-width="2.6" fill="none"/><circle cx="16" cy="16" r="3" fill="currentColor"/><path d="M16 2.5v6 M16 23.5v6 M2.5 16h6 M23.5 16h6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`),
  tight: svg(`<g fill="currentColor"><circle cx="16" cy="10" r="3.2"/><circle cx="10.6" cy="13.4" r="3.2"/><circle cx="21.4" cy="13.4" r="3.2"/><circle cx="16" cy="16.8" r="3.2"/><circle cx="10.6" cy="20.2" r="3.2"/><circle cx="21.4" cy="20.2" r="3.2"/><circle cx="16" cy="23.6" r="3.2"/></g>`),
  spread: svg(`<g fill="currentColor"><circle cx="6" cy="8" r="3"/><circle cx="26" cy="8" r="3"/><circle cx="16" cy="16" r="3"/><circle cx="6" cy="24" r="3"/><circle cx="26" cy="24" r="3"/></g>`),
  sparkle: svg(`<path d="M16 3c1 6.6 3.4 9 10 10-6.6 1-9 3.4-10 10-1-6.6-3.4-9-10-10 6.6-1 9-3.4 10-10z" fill="currentColor"/><path d="M25 21c.4 2.4 1.2 3.2 3.6 3.6-2.4.4-3.2 1.2-3.6 3.6-.4-2.4-1.2-3.2-3.6-3.6 2.4-.4 3.2-1.2 3.6-3.6z" fill="currentColor" opacity=".7"/>`),
  retry: svg(`<path d="M24.5 12.5A9.5 9.5 0 1 0 25.5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M26.5 5.5v8h-8" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  home: svg(`<path d="M4.5 15.5L16 5.5l11.5 10" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M8.5 14v12.5h5.5v-7h4v7h5.5V14" fill="currentColor"/>`),
  share: svg(`<path d="M11 12.5H9.5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-10a2 2 0 0 0-2-2H21" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" fill="none"/><path d="M16 19V4.5M11 9l5-5 5 5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  camera: svg(`<path d="M5 11.5a2.5 2.5 0 0 1 2.5-2.5h3l2-3h7l2 3h3a2.5 2.5 0 0 1 2.5 2.5v11a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 5 22.5z" fill="currentColor"/><circle cx="16" cy="16.5" r="5" fill="#0006"/><circle cx="16" cy="16.5" r="3" fill="currentColor"/>`),
  copy: svg(`<rect x="10.5" y="10.5" width="15" height="16" rx="2.5" stroke="currentColor" stroke-width="2.6" fill="none"/><path d="M7 20.5V8a2.5 2.5 0 0 1 2.5-2.5H19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>`),
  film: svg(`<rect x="4.5" y="7.5" width="23" height="17" rx="3" fill="currentColor"/><path d="M13.5 12v8l6.5-4z" fill="#0008"/><path d="M8 7.5v17M24 7.5v17" stroke="#0004" stroke-width="1.6"/>`),
  save: svg(`<path d="M16 5v14M10 13.5l6 6 6-6" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M6 21v3.5A2.5 2.5 0 0 0 8.5 27h15a2.5 2.5 0 0 0 2.5-2.5V21" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>`),
};
export const RES_ICON = { plastic: 'plastic', paint: 'paint', glue: 'glue', blueprints: 'blueprints' };
export function icon(name, cls = '') {
  return `<i class="ic ic-${name}${cls ? ' ' + cls : ''}" aria-hidden="true">${ICONS[name] || ''}</i>`;
}
export function fillIcons(root = document) {
  for (const el of root.querySelectorAll('[data-ic]')) {
    if (el.firstElementChild) continue;
    const n = el.dataset.ic;
    el.classList.add('ic', `ic-${n}`);
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = ICONS[n] || '';
  }
}
