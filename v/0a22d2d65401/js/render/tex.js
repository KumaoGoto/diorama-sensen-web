import * as THREE from 'three';
import { mulberry32 } from '../rng.js';
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function toTex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
const cache = new Map();
function once(key, make) { if (!cache.has(key)) { const t = make(); t.userData.shared = true; cache.set(key, t); } return cache.get(key); }
export function woodTex() {
  return once('wood', () => {
    const c = canvas(512, 128), g = c.getContext('2d');
    const rnd = mulberry32(7);
    g.fillStyle = '#7a4d2b'; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 90; i++) {
      const y = rnd() * 128, a = 0.05 + rnd() * 0.12;
      g.strokeStyle = rnd() < 0.5 ? `rgba(40,20,8,${a})` : `rgba(200,140,90,${a})`;
      g.lineWidth = 0.6 + rnd() * 2.2;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 3 + (rnd() - 0.5) * 1.5);
      g.stroke();
    }
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,220,170,0.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 128);
    return toTex(c, { repeat: true });
  });
}
export function matTex() {
  return once('mat', () => {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#2f5a4a'; g.fillRect(0, 0, 512, 512);
    const rnd = mulberry32(3);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`; g.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
    for (let i = 0; i <= 16; i++) {
      const p = i * 32;
      g.strokeStyle = i % 4 === 0 ? 'rgba(220,235,220,0.55)' : 'rgba(220,235,220,0.25)';
      g.lineWidth = i % 4 === 0 ? 2 : 1;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(512, p); g.stroke();
    }
    for (let i = 0; i < 30; i++) {
      g.strokeStyle = 'rgba(170,200,185,0.18)'; g.lineWidth = 1;
      const x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI, l = 20 + rnd() * 80;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return toTex(c, { repeat: true });
  });
}
export function blobTex() {
  return once('blob', () => {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return toTex(c, { srgb: false });
  });
}
export function ringTex() {
  return once('ring', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = 9;
    g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.28; g.fillStyle = '#fff';
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
    return toTex(c, { srgb: false });
  });
}
export function splatTex() {
  return once('splat', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    const rnd = mulberry32(11);
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(64, 64, 30, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, d = 30 + rnd() * 26, r = 3 + rnd() * 8;
      g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2); g.fill();
      g.lineWidth = r * 0.9; g.strokeStyle = '#fff';
      g.beginPath(); g.moveTo(64 + Math.cos(a) * 24, 64 + Math.sin(a) * 24); g.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); g.stroke();
    }
    return toTex(c, { srgb: false });
  });
}
export function puffTex() {
  return once('puff', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    const rnd = mulberry32(21);
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, d = rnd() * 26, r = 18 + rnd() * 20;
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(225,225,228,0.75)'); gr.addColorStop(1, 'rgba(160,160,170,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'destination-in';
    const m = g.createRadialGradient(64, 64, 20, 64, 64, 63);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, 128, 128);
    return toTex(c, { srgb: false });
  });
}
export function glowTex() {
  return once('glow', () => {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return toTex(c, { srgb: false });
  });
}
export function starTex() {
  return once('star', () => {
    const c = canvas(64, 64), g = c.getContext('2d');
    g.translate(32, 32);
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      const gr = g.createLinearGradient(0, 0, 0, -30);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(-4 - (i % 2) * 2, 0); g.lineTo(0, -30 + (i % 2) * 10); g.lineTo(4 + (i % 2) * 2, 0); g.fill();
    }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 14);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill();
    return toTex(c, { srgb: false });
  });
}
export function discTex() {
  return once('disc', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.97, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 7;
    for (let i = -128; i < 256; i += 18) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); }
    return toTex(c, { srgb: false });
  });
}
export function dashRingTex() {
  return once('dashRing', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(64, 64, 54, a + 0.08, a + Math.PI / 6 - 0.08); g.stroke(); }
    const gr = g.createRadialGradient(64, 64, 30, 64, 64, 58);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.25)');
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    return toTex(c, { srgb: false });
  });
}
export function flockBumpTex() {
  return once('flock', () => {
    const c = canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    const rnd = mulberry32(31);
    for (let i = 0; i < 9000; i++) {
      const v = (rnd() * 255) | 0;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      const x = rnd() * 256, y = rnd() * 256, s = 1 + rnd() * 2.2;
      g.fillRect(x, y, s, s);
      if (x < 4) g.fillRect(x + 256, y, s, s);
      if (y < 4) g.fillRect(x, y + 256, s, s);
    }
    return toTex(c, { repeat: true, srgb: false });
  });
}
export function rippleNormalTex() {
  return once('ripple', () => {
    const N = 128;
    const c = canvas(N, N), g = c.getContext('2d');
    const img = g.createImageData(N, N);
    const h = (x, y) => {
      let v = 0;
      for (let k = 1; k <= 4; k++) v += Math.sin((x * (k % 3 + 1) + y * k) * Math.PI * 2 / N + k * 1.7) / k + Math.sin((x * k - y * (k % 2 + 1)) * Math.PI * 2 / N + k) / (k * 1.5);
      return v;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
      const nx = -dx * 0.5, ny = -dy * 0.5, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * N + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return toTex(c, { repeat: true, srgb: false });
  });
}
export function blisterCardTex() {
  return once('card', () => {
    const c = canvas(256, 288), g = c.getContext('2d');
    g.fillStyle = '#f3e9d2'; g.fillRect(0, 0, 256, 288);
    const gr = g.createRadialGradient(128, 130, 10, 128, 130, 130);
    gr.addColorStop(0, '#fff8e6'); gr.addColorStop(1, '#e6d6b0');
    g.fillStyle = gr; g.fillRect(0, 26, 256, 200);
    for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(232,168,35,${0.12 + (i % 2) * 0.06})`; g.beginPath(); g.moveTo(128, 130); g.arc(128, 130, 190, (i / 16) * Math.PI * 2, ((i + 0.5) / 16) * Math.PI * 2); g.fill(); }
    g.fillStyle = '#2f55a4'; g.fillRect(0, 0, 256, 26);
    g.fillStyle = '#d9502f'; g.fillRect(0, 226, 256, 62);
    g.fillStyle = '#fff'; g.font = '900 30px "Zen Maru Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ぬって仲間に！', 128, 258, 230);
    g.font = '700 15px "Zen Maru Gothic", sans-serif'; g.fillText('どうぶつ小隊', 128, 13);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(28, 13, 6, 0, Math.PI * 2); g.fill();
    return toTex(c);
  });
}
export function gateSignTex(label, col) {
  return once('gsign:' + label + ':' + col, () => {
    const c = canvas(320, 160), g = c.getContext('2d');
    const hex = '#' + col.toString(16).padStart(6, '0');
    const r = 34;
    const rr = (x, y, w, h, rad) => { g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad); g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath(); };
    g.fillStyle = 'rgba(0,0,0,0.28)'; rr(10, 14, 300, 140, r); g.fill();
    g.fillStyle = '#fff'; rr(6, 6, 300, 140, r); g.fill();
    const gr = g.createLinearGradient(0, 14, 0, 140);
    gr.addColorStop(0, hex); gr.addColorStop(1, shade(hex, -0.28));
    g.fillStyle = gr; rr(16, 16, 280, 120, r - 10); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)'; rr(24, 22, 264, 44, 20); g.fill();
    g.font = '900 104px "Zen Maru Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.strokeStyle = shade(hex, -0.45); g.lineJoin = 'round';
    g.strokeText(label, 156, 82, 260);
    g.fillStyle = '#fff'; g.fillText(label, 156, 82, 260);
    return toTex(c);
  });
}
export function finishTex() {
  return once('finish', () => {
    const c = canvas(256, 32), g = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#2b2620' : '#f4efe4'; g.fillRect(i * 16, j * 16, 16, 16); }
    const t = toTex(c, { repeat: true });
    return t;
  });
}
export function gateFilmTex(col) {
  return once('gfilm:' + col, () => {
    const c = canvas(128, 256), g = c.getContext('2d');
    const hex = '#' + col.toString(16).padStart(6, '0');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, hex + 'e0'); gr.addColorStop(0.65, hex + '70'); gr.addColorStop(1, hex + '30');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 10;
    for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(k * 40, 256); g.lineTo(k * 40 + 140, 0); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, 0, 128, 6);
    return toTex(c);
  });
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
export function kitBoxTex(name) {
  const c = canvas(256, 192), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 192);
  gr.addColorStop(0, '#f4ead2'); gr.addColorStop(1, '#d8c8a2');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 192);
  const sky = g.createLinearGradient(0, 24, 0, 150);
  sky.addColorStop(0, '#f6c36a'); sky.addColorStop(1, '#e8845a');
  g.fillStyle = sky; g.fillRect(14, 28, 228, 112);
  g.fillStyle = '#6f8f45'; g.beginPath(); g.moveTo(14, 140); g.quadraticCurveTo(90, 84, 160, 118); g.quadraticCurveTo(210, 100, 242, 112); g.lineTo(242, 140); g.fill();
  g.fillStyle = '#3a2a1a'; g.fillRect(96, 92, 64, 30); g.beginPath(); g.moveTo(90, 94); g.lineTo(128, 70); g.lineTo(166, 94); g.fill();
  g.fillStyle = '#2f55a4'; g.fillRect(0, 0, 256, 24);
  g.fillStyle = '#cf4a2e'; g.fillRect(0, 150, 256, 42);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 26px "Zen Maru Gothic", sans-serif'; g.fillText(name, 128, 171, 236);
  g.font = '700 13px "Zen Maru Gothic", sans-serif'; g.fillText('ジオラマ キット  1/72', 128, 12);
  return toTex(c);
}
export function plotTex() {
  return once('plot', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.fillStyle = 'rgba(70,55,35,0.28)'; g.fillRect(8, 8, 112, 112);
    g.setLineDash([12, 8]); g.lineWidth = 5; g.strokeStyle = 'rgba(255,248,230,0.85)';
    g.strokeRect(10, 10, 108, 108);
    return toTex(c, { srgb: false });
  });
}
export function plateTex(text, sub = '') {
  const c = canvas(512, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#e9c873'); gr.addColorStop(0.45, '#b98a33'); gr.addColorStop(1, '#8a6224');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = 'rgba(60,40,10,0.7)'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116);
  for (const [x, y] of [[20, 20], [492, 20], [20, 108], [492, 108]]) {
    g.fillStyle = '#6b4a1a'; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#3a2608';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 54px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif';
  g.fillText(text, 256, sub ? 52 : 66, 440);
  if (sub) { g.font = '700 26px "Zen Maru Gothic", sans-serif'; g.fillText(sub, 256, 98, 440); }
  return toTex(c);
}
export function groundTex(stage, theme) {
  const W = stage.W, L = stage.L;
  const px = 28;
  const cw = Math.round(W * px), ch = Math.min(4096, Math.round(L * px));
  const sy = ch / L;
  const c = canvas(cw, ch), g = c.getContext('2d');
  const rnd = mulberry32(stage.seed ^ 0x5a5a);
  const T = THEMES[theme];
  g.fillStyle = T.ground; g.fillRect(0, 0, cw, ch);
  for (let i = 0; i < L * 1.6; i++) {
    const x = rnd() * cw, y = rnd() * ch, r = (0.8 + rnd() * 2.6) * px;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, T.patch[(rnd() * T.patch.length) | 0]); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < W * L * 1.2; i++) {
    const x = rnd() * cw, y = rnd() * ch, r = (0.12 + rnd() * 0.3) * px;
    g.fillStyle = T.speck[(rnd() * T.speck.length) | 0];
    g.globalAlpha = 0.08 + rnd() * 0.12;
    g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < (cw * ch) / 26; i++) {
    const x = rnd() * cw, y = rnd() * ch;
    g.fillStyle = T.speck[(rnd() * T.speck.length) | 0];
    g.globalAlpha = 0.25 + rnd() * 0.45;
    if (rnd() < 0.35 && theme !== 1) { const a = rnd() * Math.PI, l = 2 + rnd() * 4; g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-0.6, -l / 2, 1.2, l); g.restore(); }
    else g.fillRect(x, y, 1 + rnd() * 2.2, 1 + rnd() * 2.2);
  }
  g.globalAlpha = 1;
  const X = (x) => (x + W / 2) * px, Y = (z) => (L + z) * sy;
  const road = stage.road;
  if (road?.length > 1) {
    const walk = (fn, step = 0.18) => {
      for (let k = 1; k < road.length; k++) {
        const a = road[k - 1], b = road[k], len = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
        for (let t = 0; t < len; t += step) fn(a.x + (b.x - a.x) * t / len, a.z + (b.z - a.z) * t / len, nx, nz);
      }
    };
    g.fillStyle = T.roadEdge;
    walk((x, z) => { const r = (1.62 + (rnd() - 0.5) * 0.28) * px; g.beginPath(); g.arc(X(x + (rnd() - 0.5) * 0.15), Y(z), r, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = T.road;
    walk((x, z) => { const r = (1.28 + (rnd() - 0.5) * 0.22) * px; g.beginPath(); g.arc(X(x + (rnd() - 0.5) * 0.12), Y(z), r, 0, Math.PI * 2); g.fill(); });
    walk((x, z) => {
      if (rnd() < 0.5) return;
      const r = (0.4 + rnd() * 0.8) * px, cx = X(x + (rnd() - 0.5) * 1.8), cy = Y(z + (rnd() - 0.5) * 0.4);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, rnd() < 0.5 ? 'rgba(255,248,230,0.09)' : 'rgba(90,70,45,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }, 0.3);
    for (const off of [-0.52, 0.52]) {
      for (const [dw, col, lw] of [[0.1, 'rgba(255,248,230,0.1)', 0.1], [0, 'rgba(80,60,40,0.11)', 0.2]]) {
        g.strokeStyle = col; g.lineWidth = lw * px; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        let first = true;
        walk((x, z, nx, nz) => { const o = off + dw + Math.sin(z * 1.3 + off * 5) * 0.06; const xx = X(x + nx * o), yy = Y(z + nz * o); if (first) { g.moveTo(xx, yy); first = false; } else g.lineTo(xx, yy); }, 0.4);
        g.stroke();
      }
    }
    walk((x, z) => {
      for (let i = 0; i < 3; i++) {
        const rx = x + (rnd() - 0.5) * 2.8, rz = z + (rnd() - 0.5) * 0.3;
        g.fillStyle = rnd() < 0.5 ? 'rgba(255,250,235,0.5)' : 'rgba(95,80,60,0.45)';
        const s = 1 + rnd() * 2.5;
        g.fillRect(X(rx), Y(rz), s, s);
      }
    }, 0.12);
  }
  for (const b of stage.bands || []) {
    const y0 = Y(b.z0), y1 = Y(b.z1);
    const top = Math.min(y0, y1), hgt = Math.abs(y1 - y0);
    if (b.kind === 'chasm') { g.fillStyle = '#3a2b22'; g.fillRect(0, top, cw, hgt); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, top - 3, cw, 6); g.fillRect(0, top + hgt - 3, cw, 6); continue; }
    const gr = g.createLinearGradient(0, top, 0, top + hgt);
    gr.addColorStop(0, '#5a6a4a'); gr.addColorStop(0.12, '#2c5560'); gr.addColorStop(0.5, '#1f4752'); gr.addColorStop(0.88, '#2c5560'); gr.addColorStop(1, '#5a6a4a');
    g.fillStyle = gr; g.fillRect(0, top, cw, hgt);
    for (const yy of [top, top + hgt]) for (let x = 0; x < cw; x += 3) { g.fillStyle = rnd() < 0.5 ? 'rgba(80,62,40,0.55)' : 'rgba(220,205,170,0.4)'; const r = 2 + rnd() * 5; g.beginPath(); g.arc(x, yy + (rnd() - 0.5) * 8, r, 0, Math.PI * 2); g.fill(); }
  }
  if (stage.sea) {
    const x0 = stage.sea.side < 0 ? 0 : X(stage.sea.x);
    const x1 = stage.sea.side < 0 ? X(stage.sea.x) : cw;
    g.fillStyle = '#244e59'; g.fillRect(x0, 0, x1 - x0, ch);
    const ex = stage.sea.side < 0 ? x1 : x0;
    for (let y = 0; y < ch; y += 3) { g.fillStyle = rnd() < 0.5 ? 'rgba(80,62,40,0.55)' : 'rgba(220,205,170,0.45)'; const r = 2 + rnd() * 6; g.beginPath(); g.arc(ex + (rnd() - 0.5) * 10, y, r, 0, Math.PI * 2); g.fill(); }
  }
  return toTex(c);
}
export const THEMES = [
  {
    name: '春の村', ground: '#6f8f45', speck: ['#87a956', '#5c7a37', '#9db86a', '#4d6a2e', '#b5c47a'], patch: ['rgba(140,170,80,0.35)', 'rgba(70,95,40,0.35)', 'rgba(170,160,90,0.25)'],
    road: '#cbb795', roadEdge: '#a8916c', sky: 0x2a2520,
  },
  {
    name: '砂の谷', ground: '#b49a74', speck: ['#c4ab84', '#9c8260', '#d2bd98', '#857052'], patch: ['rgba(200,175,130,0.35)', 'rgba(140,115,80,0.35)', 'rgba(120,130,90,0.22)'],
    road: '#d8c8a6', roadEdge: '#a89474', sky: 0x2a2520,
  },
  {
    name: '港と鉄橋', ground: '#8a8f7a', speck: ['#9fa48c', '#767a66', '#b1b49e', '#64685a', '#7f9a5a'], patch: ['rgba(110,140,80,0.3)', 'rgba(90,90,80,0.35)', 'rgba(160,150,130,0.25)'],
    road: '#bdb3a2', roadEdge: '#8d8476', sky: 0x2a2520,
  },
];
