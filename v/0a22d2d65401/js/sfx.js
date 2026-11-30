let ctx = null, LIVE = null;
let enabled = { sound: true, music: true };
let wantMusic = null;
const BANK = new Map();
let bankP = null;
const last = new Map(), active = new Map();
let voices = 0;
const EPS = 0.0001;
const MUS_LVL = 1;
function softCurve() {
  const n = 2048, c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(x);
    const y = a < 0.62 ? a : 0.62 + 0.33 * Math.tanh((a - 0.62) / 0.33);
    c[i] = Math.sign(x) * y;
  }
  return c;
}
let CURVE = null;
function roomIR(c) {
  const sr = c.sampleRate, len = Math.round(sr * 0.7), ir = c.createBuffer(2, len, sr);
  let seed = 991;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0, x1 = 0, y1 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const k = 0.1 + 0.75 * Math.min(1, t / 0.45);
      lp = lp * k + rnd() * (1 - k);
      const y = lp - x1 + 0.995 * y1; x1 = lp; y1 = y;
      d[i] = t < 0.008 ? 0 : y * Math.exp(-t / 0.085);
    }
    let e = 0; for (let i = 0; i < len; i++) e += d[i] * d[i];
    const sc = 0.8 / Math.sqrt(e || 1);
    for (let i = 0; i < len; i++) d[i] *= sc;
    for (const [ms, g] of [[5, 0.32], [9, -0.24], [14, 0.18], [21, -0.13], [29, 0.09]]) {
      const i = Math.round(((ms + ch * 1.3) / 1000) * sr);
      if (i < len) d[i] += g;
    }
  }
  return ir;
}
function comp(c, thr, knee, ratio, att, rel) {
  const k = c.createDynamicsCompressor();
  k.threshold.value = thr; k.knee.value = knee; k.ratio.value = ratio; k.attack.value = att; k.release.value = rel;
  return k;
}
function buildChain(c, raw = false) {
  CURVE = CURVE || softCurve();
  const out = c.createGain(); out.gain.value = 1; out.connect(c.destination);
  const clip = c.createWaveShaper(); clip.curve = CURVE; clip.oversample = 'none'; clip.connect(out);
  const half = c.createGain(); half.gain.value = 0.5; half.connect(clip);
  const lim = comp(c, -4, 0, 20, 0.001, 0.08); lim.connect(half);
  const glue = comp(c, -10, 6, 2, 0.01, 0.25); glue.connect(lim);
  const pre = c.createGain(); pre.gain.value = 0.5; pre.connect(raw ? out : glue);
  const sfx = c.createGain(); sfx.gain.value = enabled.sound ? 1 : 0; sfx.connect(pre);
  const duckG = c.createGain(); duckG.connect(pre);
  const mus = c.createGain(); mus.gain.value = enabled.music ? MUS_LVL : 0; mus.connect(duckG);
  const revIn = c.createGain();
  const conv = c.createConvolver(); conv.normalize = false; conv.buffer = roomIR(c);
  const ret = c.createGain(); ret.gain.value = 1;
  revIn.connect(conv); conv.connect(ret); ret.connect(pre);
  return { c, sfx, mus, duck: duckG, revIn, duckUntil: 0, duckLvl: 1 };
}
function hold0(p, t) {
  if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t);
  else { p.cancelScheduledValues(t); p.setValueAtTime(Math.min(1, p.value), t); }
}
function duck(B, t, lvl, hold) {
  if (t < B.duckUntil && lvl >= B.duckLvl) return;
  const p = B.duck.gain;
  hold0(p, t);
  p.setTargetAtTime(lvl, t, 0.02);
  p.setTargetAtTime(1, t + hold, 0.35);
  B.duckUntil = t + hold + 0.25; B.duckLvl = lvl;
}
const BUFS = new Map();
function bufs(c) {
  const sr = c.sampleRate;
  if (BUFS.has(sr)) return BUFS.get(sr);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mk = (sec, fill) => {
    const b = c.createBuffer(1, Math.round(sec * sr), sr), d = b.getChannelData(0);
    fill(d);
    let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= 0.95 / m;
    return b;
  };
  const o = {
    white: mk(1.5, (d) => { for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }),
    brown: mk(2.5, (d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.985 + (rnd() * 2 - 1) * 0.06; d[i] = v; } }),
    crackle: mk(2, (d) => {
      let i = 0;
      while (i < d.length) {
        i += 1 + Math.floor(-Math.log(1 - rnd() * 0.999) * sr / 240);
        const a = rnd() * 2 - 1;
        for (let k = 0; k < 14 && i + k < d.length; k++) d[i + k] += a * Math.exp(-k / 2.8) * (k % 2 ? -1 : 1);
      }
    }),
  };
  BUFS.set(sr, o);
  return o;
}
const link = (n, out) => { if (Array.isArray(out)) { for (const o of out) if (o) n.connect(o); } else n.connect(out); };
function done(src, nodes) {
  if (src.context !== ctx) return;
  voices++;
  src.onended = () => { voices--; for (const n of nodes) { try { n.disconnect(); } catch (e) {   } } };
}
function eg(c, t, a, peak, d, hold = 0) {
  const g = c.createGain(), p = Math.max(EPS, peak);
  a = Math.max(0.0006, a);
  g.gain.setValueAtTime(EPS, t);
  g.gain.exponentialRampToValueAtTime(p, t + a);
  if (hold > 0) g.gain.setValueAtTime(p, t + a + hold);
  g.gain.exponentialRampToValueAtTime(EPS, t + a + hold + Math.max(0.004, d));
  return g;
}
function osc(c, out, t, { type = 'sine', f, f2 = 0, glide = 0, d, a = 0.002, peak = 0.3, hold = 0, detune = 0, lp = 0, q = 0.7, vib = null }) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide || a + hold + d));
  if (detune) o.detune.value = detune;
  const nodes = [o];
  let head = o;
  if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.Q.value = q; head.connect(fl); head = fl; nodes.push(fl); }
  const g = eg(c, t, a, peak, d, hold);
  head.connect(g); link(g, out); nodes.push(g);
  const end = t + a + hold + d + 0.02;
  if (vib) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = vib[0]; lg.gain.value = vib[1];
    l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end); nodes.push(l, lg);
  }
  o.start(t); o.stop(end);
  done(o, nodes);
}
function nz(c, out, t, { buf = 'white', d, a = 0.001, peak = 0.5, hold = 0, type = 'bandpass', f = 1000, f2 = 0, q = 0.8, rate = 1, hp = 0, pre = false }) {
  const s = c.createBufferSource();
  s.buffer = bufs(c)[buf]; s.loop = true; s.playbackRate.value = rate;
  const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + hold + d);
  const g = eg(c, t, a, peak, d, hold);
  const nodes = [s, fl, g];
  let head;
  if (pre) { s.connect(g); g.connect(fl); head = fl; } else { s.connect(fl); fl.connect(g); head = g; }
  if (hp) { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp; head.connect(h); head = h; nodes.push(h); }
  link(head, out);
  s.start(t, Math.random() * (s.buffer.duration - 0.05));
  s.stop(t + a + hold + d + (pre ? 0.15 : 0.02));
  done(s, nodes);
}
const BELL = [[1, 1, 1], [2.01, 0.3, 0.7], [3.02, 0.12, 0.5], [4.18, 0.07, 0.4]];
const MBOX = [[1, 1, 1], [2, 0.1, 0.6], [4.02, 0.2, 0.32], [6.1, 0.05, 0.22]];
const GLOCK = [[1, 1, 1], [2.76, 0.22, 0.4], [5.4, 0.07, 0.25]];
function bell(c, out, t, f, peak = 0.3, d = 0.8, P = BELL) {
  for (const [m, g, k] of P) osc(c, out, t, { f: f * m, d: d * k, a: 0.0015, peak: peak * g });
}
function brass(c, out, t, f, dur, peak, { bright = 6, a = 0.025, rel = 0.09 } = {}) {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.3;
  const top = Math.min(f * bright, 11000);
  lp.frequency.setValueAtTime(Math.min(f * 1.3, 11000), t);
  lp.frequency.exponentialRampToValueAtTime(top, t + a + 0.02);
  lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, top * 0.45), t + a + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(EPS, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(peak * 0.72, t + a + dur);
  g.gain.exponentialRampToValueAtTime(EPS, t + a + dur + rel);
  lp.connect(g); link(g, out);
  const end = t + a + dur + rel + 0.02;
  const nodes = [lp, g];
  for (const det of [-9, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(end); nodes.push(o); }
  done(nodes[2], nodes);
}
function pad(c, out, t, freqs, dur, peak) {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1150; lp.Q.value = 0.5;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
  g.gain.setValueAtTime(peak, t + dur * 0.75);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.3);
  lp.connect(g); link(g, out);
  const nodes = [lp, g], end = t + dur + 0.32;
  for (const f of freqs) for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(end); nodes.push(o); }
  done(nodes[2], nodes);
}
const kick = (c, o, t, p) => { osc(c, o, t, { f: 125, f2: 42, glide: 0.11, d: 0.22, a: 0.001, peak: p }); nz(c, o, t, { type: 'highpass', f: 3500, d: 0.004, peak: p * 0.25 }); };
const snare = (c, o, t, p) => { nz(c, o, t, { type: 'bandpass', f: 1900, q: 0.7, d: 0.11, peak: p }); osc(c, o, t, { type: 'triangle', f: 210, f2: 165, d: 0.05, peak: p * 0.55 }); };
const crash = (c, o, t, p) => nz(c, o, t, { type: 'highpass', f: 5200, q: 0.5, d: 1.1, a: 0.003, peak: p });
const tick = (c, o, t, f, p) => nz(c, o, t, { type: 'bandpass', f, q: 9, d: 0.003, a: 0.0004, peak: p, pre: true });
const ticks = (c, o, t0, t1, n, p) => { for (let k = 0; k < n; k++) tick(c, o, t0 + Math.random() * (t1 - t0), 2400 + Math.random() * 2600, p * (0.4 + Math.random() * 0.6)); };
const NOTE = (n) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) return null;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * Math.pow(2, (base + (+m[3] + 1) * 12 - 69) / 12);
};
const R = {
  shot: [0.16, (c, o, t) => {
    const f = 700 + Math.random() * 180;
    nz(c, o, t, { type: 'bandpass', f: 2600, q: 0.9, d: 0.007, a: 0.0003, peak: 0.8 });
    osc(c, o, t, { f: f * 1.7, f2: f * 0.6, glide: 0.04, d: 0.065, a: 0.0012, peak: 0.62 });
    osc(c, o, t, { type: 'triangle', f: f * 0.85, f2: f * 0.45, glide: 0.05, d: 0.05, a: 0.002, peak: 0.24 });
    nz(c, o, t + 0.002, { type: 'lowpass', f: 950, d: 0.055, a: 0.002, peak: 0.16 });
  }],
  shotE: [0.16, (c, o, t) => {
    const f = 470 + Math.random() * 110;
    nz(c, o, t, { type: 'bandpass', f: 1700, q: 1, d: 0.007, a: 0.0003, peak: 0.6 });
    osc(c, o, t, { f: f * 1.6, f2: f * 0.6, glide: 0.045, d: 0.07, a: 0.0015, peak: 0.6, lp: 1800 });
    osc(c, o, t, { type: 'triangle', f: f * 0.8, f2: f * 0.45, glide: 0.05, d: 0.05, a: 0.002, peak: 0.22 });
    nz(c, o, t + 0.002, { type: 'lowpass', f: 700, d: 0.06, a: 0.002, peak: 0.16 });
  }],
  cannon: [0.75, (c, o, t) => {
    nz(c, o, t, { type: 'highpass', f: 2500, d: 0.008, a: 0.0005, peak: 0.8 });
    osc(c, o, t, { f: 135, f2: 38, glide: 0.25, d: 0.38, a: 0.001, peak: 1 });
    nz(c, o, t, { buf: 'brown', type: 'lowpass', f: 1900, f2: 170, d: 0.45, a: 0.002, peak: 0.85 });
    ticks(c, o, t + 0.09, t + 0.2, 3, 1);
  }],
  arty: [1.05, (c, o, t) => {
    osc(c, o, t, { f: 95, f2: 40, glide: 0.25, d: 0.3, a: 0.001, peak: 0.9 });
    nz(c, o, t, { buf: 'brown', type: 'lowpass', f: 650, d: 0.28, a: 0.002, peak: 0.6 });
    nz(c, o, t, { type: 'highpass', f: 1800, d: 0.006, peak: 0.3 });
    osc(c, o, t + 0.14, { f: 1550, f2: 480, glide: 0.8, d: 0.7, a: 0.12, peak: 0.075, vib: [7, 14] });
  }],
  boom: [1.35, (c, o, t) => {
    osc(c, o, t, { f: 88, f2: 28, glide: 0.55, d: 0.7, a: 0.001, peak: 1 });
    nz(c, o, t, { buf: 'brown', type: 'lowpass', f: 2600, f2: 140, d: 0.85, a: 0.003, peak: 0.95 });
    nz(c, o, t, { type: 'highpass', f: 1200, d: 0.05, a: 0.0005, peak: 0.55 });
    nz(c, o, t + 0.04, { buf: 'crackle', type: 'highpass', f: 1700, d: 0.9, a: 0.01, peak: 0.4 });
    ticks(c, o, t + 0.18, t + 0.75, 5, 1);
  }],
  bigBoom: [2.3, (c, o, t) => {
    osc(c, o, t, { f: 68, f2: 22, glide: 0.95, d: 1.25, a: 0.001, peak: 1 });
    nz(c, o, t, { buf: 'brown', type: 'lowpass', f: 3200, f2: 90, d: 1.5, a: 0.003, peak: 1 });
    nz(c, o, t, { type: 'highpass', f: 1000, d: 0.07, a: 0.0005, peak: 0.6 });
    nz(c, o, t + 0.05, { buf: 'brown', type: 'lowpass', f: 220, d: 1.7, a: 0.12, peak: 0.55 });
    nz(c, o, t + 0.05, { buf: 'crackle', type: 'highpass', f: 1500, d: 1.5, a: 0.02, peak: 0.45 });
    ticks(c, o, t + 0.2, t + 1.5, 9, 1);
  }],
  pop: [0.3, (c, o, t) => {
    nz(c, o, t, { type: 'lowpass', f: 750, q: 0.8, d: 0.075, a: 0.004, peak: 0.9 });
    nz(c, o, t, { type: 'bandpass', f: 1900, q: 1.1, d: 0.03, a: 0.002, peak: 0.22 });
    osc(c, o, t, { f: 175, f2: 82, glide: 0.08, d: 0.085, a: 0.003, peak: 0.5 });
    if (Math.random() < 0.6) { const f = 1450 + Math.random() * 500; osc(c, o, t + 0.035, { type: 'square', f, f2: f * 1.22, glide: 0.07, d: 0.075, a: 0.012, peak: 0.075, lp: 3400, vib: [26, 45] }); }
  }],
  gate: [1.0, (c, o, t) => {
    [523, 659, 784, 1047].forEach((f, i) => { osc(c, o, t + i * 0.055, { f: f * 1.5, f2: f, glide: 0.03, d: 0.07, a: 0.001, peak: 0.42 }); nz(c, o, t + i * 0.055, { type: 'bandpass', f: 2400, q: 1, d: 0.006, peak: 0.35 }); });
    [2093, 2637].forEach((f, i) => bell(c, o, t + 0.24 + i * 0.07, f, 0.22, 0.55, GLOCK));
    nz(c, o, t + 0.2, { type: 'highpass', f: 6000, d: 0.35, a: 0.03, peak: 0.08 });
  }],
  gateBad: [0.9, (c, o, t) => {
    osc(c, o, t, { type: 'sawtooth', f: 330, f2: 150, glide: 0.55, d: 0.45, a: 0.02, hold: 0.12, peak: 0.28, lp: 1300, vib: [11, 14] });
    osc(c, o, t, { type: 'square', f: 165, f2: 75, glide: 0.55, d: 0.45, a: 0.02, hold: 0.12, peak: 0.12, lp: 700 });
    nz(c, o, t, { buf: 'brown', type: 'lowpass', f: 500, d: 0.3, a: 0.01, peak: 0.25 });
  }],
  shutter: [0.3, (c, o, t) => {
    nz(c, o, t, { type: 'bandpass', f: 3200, q: 2.5, d: 0.012, a: 0.0006, peak: 0.9 });
    nz(c, o, t + 0.004, { type: 'bandpass', f: 1300, q: 1.5, d: 0.03, a: 0.001, peak: 0.4 });
    nz(c, o, t + 0.085, { type: 'bandpass', f: 2600, q: 2.5, d: 0.016, a: 0.0006, peak: 0.7 });
    nz(c, o, t + 0.088, { type: 'bandpass', f: 1000, q: 1.5, d: 0.04, a: 0.001, peak: 0.3 });
  }],
  brush: [0.34, (c, o, t) => { nz(c, o, t, { type: 'bandpass', f: 2200, f2: 5200, q: 2, a: 0.03, d: 0.22, peak: 0.8 }); }],
  blister: [1.15, (c, o, t) => {
    for (let k = 0; k < 11; k++) nz(c, o, t + Math.random() * 0.24, { type: 'bandpass', f: 2400 + Math.random() * 4200, q: 2.5, d: 0.012 + Math.random() * 0.02, a: 0.0006, peak: 0.45 + Math.random() * 0.55 });
    osc(c, o, t, { type: 'triangle', f: 760, f2: 520, d: 0.05, peak: 0.35 });
    [1047, 1319, 1568, 2093].forEach((f, i) => bell(c, o, t + 0.12 + i * 0.065, f, 0.32, 0.6));
  }],
  ui: [0.1, (c, o, t) => {
    nz(c, o, t, { type: 'bandpass', f: 1250 + Math.random() * 60, q: 12, d: 0.004, a: 0.0004, peak: 6, pre: true });
    nz(c, o, t, { type: 'bandpass', f: 3100, q: 10, d: 0.003, a: 0.0004, peak: 2, pre: true });
    osc(c, o, t, { f: 1250, d: 0.03, peak: 0.05 });
  }],
  build: [1.15, (c, o, t) => {
    for (let k = 0; k < 6; k++) tick(c, o, t + k * 0.034, 2600 + k * 60, 2 - k * 0.18);
    bell(c, o, t + 0.24, 1568, 0.5, 0.75);
    bell(c, o, t + 0.31, 2093, 0.3, 0.65);
  }],
  coin: [0.8, (c, o, t) => {
    nz(c, o, t, { type: 'highpass', f: 5000, d: 0.004, peak: 0.25 });
    bell(c, o, t, 1319, 0.45, 0.25);
    bell(c, o, t + 0.075, 1976, 0.5, 0.6);
  }],
  medal: [1.7, (c, o, t) => {
    [1047, 1319, 1568].forEach((f, i) => bell(c, o, t + i * 0.09, f, 0.38, 1.0));
    bell(c, o, t + 0.27, 2093, 0.34, 1.15);
    nz(c, o, t + 0.25, { type: 'highpass', f: 7000, d: 0.6, a: 0.05, peak: 0.07 });
  }],
  win: [2.4, (c, o, t) => {
    for (let k = 0; k < 6; k++) snare(c, o, t + k * 0.055, 0.12 + k * 0.03);
    const n = [[392, 0.34, 0.1], [523, 0.46, 0.1], [659, 0.58, 0.1]];
    for (const [f, at, d] of n) brass(c, o, t + at, f, d, 0.28, { bright: 7 });
    brass(c, o, t + 0.72, 784, 0.12, 0.3, { bright: 7 });
    for (const f of [523, 659, 784]) brass(c, o, t + 0.9, f, 0.85, 0.16, { bright: 5, a: 0.03, rel: 0.4 });
    brass(c, o, t + 0.9, 1047, 0.85, 0.24, { bright: 6, a: 0.03, rel: 0.4 });
    kick(c, o, t + 0.9, 0.6); crash(c, o, t + 0.9, 0.3);
    [2093, 2637, 3136].forEach((f, i) => bell(c, o, t + 1.0 + i * 0.06, f, 0.1, 0.7, GLOCK));
  }],
  lose: [2.0, (c, o, t) => {
    [[392, 0], [349, 0.2], [311, 0.4]].forEach(([f, at]) => osc(c, o, t + at, { type: 'triangle', f, d: 0.25, a: 0.04, hold: 0.1, peak: 0.45, lp: 1800, vib: [5, 3] }));
    osc(c, o, t + 0.6, { type: 'triangle', f: 262, d: 0.9, a: 0.05, hold: 0.2, peak: 0.5, lp: 1500, vib: [4.5, 3] });
    osc(c, o, t + 0.6, { f: 131, d: 1.1, a: 0.1, peak: 0.25 });
  }],
  skill: [0.95, (c, o, t) => {
    nz(c, o, t, { type: 'bandpass', f: 380, f2: 3200, q: 1.2, a: 0.12, d: 0.3, peak: 0.7 });
    for (const f of [523, 659, 784]) brass(c, o, t + 0.1, f, 0.22, 0.2, { bright: 6 });
    bell(c, o, t + 0.18, 2093, 0.2, 0.5, GLOCK); bell(c, o, t + 0.24, 2637, 0.18, 0.5, GLOCK);
  }],
  alert: [0.4, (c, o, t) => {
    for (const at of [0, 0.12]) { osc(c, o, t + at, { type: 'square', f: 880, d: 0.07, a: 0.004, peak: 0.35, lp: 2400 }); osc(c, o, t + at, { f: 1760, d: 0.06, a: 0.004, peak: 0.1 }); }
  }],
  drop: [1.2, (c, o, t) => {
    osc(c, o, t, { f: 2000, f2: 320, glide: 1.0, d: 1.0, a: 0.05, peak: 0.4, vib: [6.5, 22] });
    nz(c, o, t, { type: 'bandpass', f: 3000, f2: 900, q: 3, d: 1.0, a: 0.2, peak: 0.08 });
  }],
  warn: [1.6, (c, o, t) => {
    brass(c, o, t, 110, 0.75, 0.42, { bright: 4, a: 0.15, rel: 0.3 });
    brass(c, o, t, 165, 0.75, 0.3, { bright: 4, a: 0.15, rel: 0.3 });
    for (let k = 0; k < 10; k++) { const p = 0.15 + k * 0.05; osc(c, o, t + k * 0.05, { f: 74, f2: 66, d: 0.12, a: 0.002, peak: p }); nz(c, o, t + k * 0.05, { buf: 'brown', type: 'lowpass', f: 320, d: 0.08, peak: p * 0.6 }); }
    osc(c, o, t + 0.55, { f: 78, f2: 60, glide: 0.4, d: 0.6, a: 0.002, peak: 0.9 });
    nz(c, o, t + 0.55, { buf: 'brown', type: 'lowpass', f: 380, d: 0.4, peak: 0.6 });
  }],
};
const PROF = {
  shot: { lvl: 0.56, gap: 0.028, max: 8, cents: 150, pan: 0.35, send: 0.08, v: 4 },
  shotE: { lvl: 0.5, gap: 0.04, max: 6, cents: 120, pan: 0.35, send: 0.08, v: 3 },
  pop: { lvl: 0.38, gap: 0.035, max: 5, cents: 200, pan: 0.3, send: 0.1, v: 4 },
  cannon: { lvl: 1.03, gap: 0.07, max: 3, cents: 90, pan: 0.25, send: 0.16, duck: 0.75, v: 2 },
  arty: { lvl: 0.79, gap: 0.1, max: 3, cents: 70, pan: 0.25, send: 0.14, v: 2 },
  boom: { lvl: 1.31, gap: 0.05, max: 5, cents: 100, pan: 0.3, send: 0.2, duck: 0.7, v: 3 },
  bigBoom: { lvl: 1.75, gap: 0.1, max: 2, cents: 60, pan: 0.12, send: 0.24, duck: 0.45, duckHold: 0.5, v: 2 },
  brush: { lvl: 0.41, gap: 0.08, max: 2, cents: 120, send: 0.1 },
  gate: { lvl: 0.8, gap: 0.15, max: 2, send: 0.22 },
  shutter: { lvl: 0.6, max: 2, send: 0.08 },
  gateBad: { lvl: 0.75, gap: 0.15, max: 2, send: 0.18 },
  blister: { lvl: 0.75, max: 2, send: 0.22 },
  ui: { lvl: 0.32, gap: 0.03, max: 3, cents: 30, send: 0.04, v: 3 },
  build: { lvl: 0.66, max: 2, send: 0.25 },
  coin: { lvl: 0.66, max: 3, send: 0.25, cents: 20, v: 2 },
  medal: { lvl: 0.66, max: 2, send: 0.3 },
  win: { lvl: 0.97, max: 1, send: 0.28, duck: 0.3, duckHold: 2 },
  lose: { lvl: 0.82, max: 1, send: 0.3, duck: 0.35, duckHold: 1.8 },
  skill: { lvl: 0.87, max: 2, send: 0.2, duck: 0.7 },
  alert: { lvl: 0.47, gap: 0.2, max: 2, send: 0.1 },
  drop: { lvl: 0.5, gap: 0.1, max: 3, send: 0.15, cents: 60, v: 2 },
  warn: { lvl: 0.98, max: 1, send: 0.26, duck: 0.45, duckHold: 1 },
};
function offline(ch, len, sr) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return OC ? new OC(ch, len, sr) : null;
}
function renderCtx(oc) {
  return new Promise((res, rej) => {
    oc.oncomplete = (e) => res(e.renderedBuffer);
    try { const p = oc.startRendering(); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); }
  });
}
async function recordDry(name, sr) {
  const [dur, fn] = R[name];
  const oc = offline(1, Math.ceil((dur + 0.02) * sr), sr);
  if (!oc) return null;
  fn(oc, oc.destination, 0.005);
  const b = await renderCtx(oc);
  const d = b.getChannelData(0);
  let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (!(m > 1e-5) || !Number.isFinite(m)) return null;
  let end = d.length - 1;
  while (end > 0 && Math.abs(d[end]) < m * 2e-4) end--;
  const len = Math.min(d.length, end + 64);
  const nb = oc.createBuffer(1, len, sr), nd = nb.getChannelData(0);
  for (let i = 0; i < len; i++) nd[i] = d[i] * (0.95 / m);
  return nb;
}
const ORDER = ['ui', 'shot', 'shotE', 'pop', 'boom', 'cannon', 'arty', 'blister', 'gate', 'gateBad', 'shutter', 'coin', 'build', 'medal', 'skill', 'alert', 'drop', 'warn', 'bigBoom', 'win', 'lose', 'brush'];
function ensureBank(sr) {
  if (bankP) return bankP;
  bankP = (async () => {
    for (const name of ORDER) {
      const n = PROF[name].v || 1, list = [];
      for (let i = 0; i < n; i++) { const b = await recordDry(name, sr); if (b) list.push(b); }
      if (list.length) BANK.set(name, list);
    }
  })();
  return bankP;
}
function voice(c, B, name, t, vol) {
  const P = PROF[name];
  const lv = P.lvl * vol * (1 + (Math.random() * 2 - 1) * 0.1);
  const g = c.createGain(); g.gain.value = lv;
  const nodes = [g];
  let head = g;
  if (P.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = (Math.random() * 2 - 1) * P.pan; g.connect(p); head = p; nodes.push(p); }
  head.connect(B.sfx);
  if (P.send) { const s = c.createGain(); s.gain.value = P.send; head.connect(s); s.connect(B.revIn); nodes.push(s); }
  const list = BANK.get(name);
  let src = null;
  if (list?.length) {
    src = c.createBufferSource();
    src.buffer = list[(Math.random() * list.length) | 0];
    src.playbackRate.value = Math.pow(2, ((Math.random() * 2 - 1) * (P.cents || 0)) / 1200);
    src.connect(g); src.start(t); nodes.push(src);
  } else {
    const tmp = c.createGain(); tmp.gain.value = 0.7; tmp.connect(g); nodes.push(tmp);
    R[name][1](c, tmp, t);
  }
  if (P.duck) duck(B, t, P.duck, P.duckHold ?? 0.25);
  if (c === ctx) {
    active.set(name, (active.get(name) || 0) + 1);
    const fin = () => { active.set(name, Math.max(0, (active.get(name) || 1) - 1)); for (const n of nodes) { try { n.disconnect(); } catch (e) {   } } };
    if (src) { voices++; src.onended = () => { voices--; fin(); }; } else setTimeout(fin, R[name][0] * 1000 + 150);
  }
}
export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      LIVE = buildChain(ctx);
      const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
      ensureBank(ctx.sampleRate).catch((e) => console.error('audio bank', e));
      if (wantMusic) setTimeout(() => { if (wantMusic) playMusic(wantMusic); }, 0);
    }
    if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
  } catch (e) { console.error('audio', e); }
}
export function setEnabled(o) {
  enabled = { ...enabled, ...o };
  if (!ctx) return;
  const t = ctx.currentTime;
  LIVE.sfx.gain.setTargetAtTime(enabled.sound ? 1 : 0, t, 0.03);
  LIVE.mus.gain.setTargetAtTime(enabled.music ? MUS_LVL : 0, t, 0.1);
}
export function suspend(v) {
  if (!ctx) return;
  try { (v ? ctx.suspend() : ctx.resume())?.catch?.(() => {}); } catch (e) {   }
}
export function play(name, { vol = 1 } = {}) {
  if (!ctx || !enabled.sound || ctx.state !== 'running') return;
  const P = PROF[name];
  if (!P) return;
  const t = ctx.currentTime;
  if (P.gap && t - (last.get(name) ?? -9) < P.gap) return;
  if ((active.get(name) || 0) >= (P.max || 4)) return;
  if (P.gap && voices > 44) return;
  last.set(name, t);
  try { voice(ctx, LIVE, name, t, vol); } catch (e) { console.error('audio', e); }
}
const seq = (s) => s.trim().split(/\s+/);
const isNote = (n) => n && n !== '-' && n !== 'x';
const CH = { C: ['C4', 'E4', 'G4'], Am: ['A3', 'C4', 'E4'], F: ['A3', 'C4', 'F4'], G: ['G3', 'B3', 'D4'], G7: ['B3', 'D4', 'F4'], Dm: ['A3', 'D4', 'F4'] };
const CHF = Object.fromEntries(Object.entries(CH).map(([k, v]) => [k, v.map(NOTE)]));
const SONGS = {
  battle: {
    bpm: 122, wet: 0.22, vol: 1.2,
    lead: seq(`G4 - C5 - C5 D5 E5 C5  D5 - G4 - B4 C5 D5 B4  C5 - E5 - G5 - E5 C5  D5 - - - G4 - - -  E5 - F5 - G5 - E5 C5  F5 - A5 - G5 F5 E5 D5  E5 C5 D5 B4 C5 - G4 -  C5 - - - x - - -
               A5 - G5 - F5 - C5 -  E5 - D5 - C5 - G4 -  F5 - E5 - D5 - A4 -  B4 - C5 D5 G5 - - -  A5 - G5 - F5 - A5 -  G5 - E5 - C5 - E5 -  D5 - G5 - F5 E5 D5 B4  C5 - - - x - - -`),
    bass: seq(`C2 x G2 x C2 x G2 x  G1 x D2 x G1 x D2 x  C2 x G2 x C2 x G2 x  G1 x D2 x G1 x B1 x  C2 x G2 x C2 x E2 x  F1 x C2 x F1 x A1 x  C2 x G1 x G1 x B1 x  C2 x G2 x C2 x x x
               F1 x C2 x F1 x C2 x  C2 x G1 x C2 x G1 x  D2 x A1 x D2 x A1 x  G1 x D2 x G1 x B1 x  F1 x C2 x F1 x C2 x  C2 x G1 x C2 x G1 x  G1 x D2 x G1 x B1 x  C2 x G1 x C2 x x x`),
    chords: seq('C C G G C C G G7 C C F F C G C C  F F C C Dm Dm G G F F C C G G7 C C'),
    drums: ('C.S.K.Ss K.S.K.Ss K.S.K.S. K.S.RRRR K.S.K.Ss K.S.K.Ss K.S.K.S. K.SsRRRR ' +
            'C.S.K.Ss K.SsK.S. K.S.K.Ss K.S.RRRR K.SsK.S. K.S.K.Ss K.S.K.S. K.S.RRRR').replace(/ /g, ''),
    step(c, o, t, i, loop, e) {
      const n = this.lead.length;
      const tok = this.lead[i];
      if (isNote(tok)) {
        let len = 1; while (this.lead[(i + len) % n] === '-' && len < 8) len++;
        const f = NOTE(tok);
        brass(c, o, t, f, Math.max(0.05, e * len * 0.82 - 0.03), 0.075, { bright: 5 });
        if (i >= 64 || loop % 2) bell(c, o, t, f * 2, 0.03, 0.5, GLOCK);
      }
      const b = this.bass[i];
      if (isNote(b)) { const f = NOTE(b); osc(c, o, t, { type: 'square', f, d: e * 1.1, a: 0.006, peak: 0.075, lp: 420 }); osc(c, o, t, { f, d: e * 1.25, a: 0.006, peak: 0.12 }); }
      if (i % 2 === 1) for (const f of CHF[this.chords[i >> 2]]) osc(c, o, t, { type: 'square', f, d: 0.07, a: 0.002, peak: 0.018, lp: 1700 });
      const d = this.drums[i];
      if (d === 'K') kick(c, o, t, 0.34);
      else if (d === 'C') { kick(c, o, t, 0.36); crash(c, o, t, 0.06); }
      else if (d === 'S') snare(c, o, t, 0.15);
      else if (d === 's') snare(c, o, t, 0.05);
      else if (d === 'R') { const r = (i % 8) / 8; snare(c, o, t, 0.07 + r * 0.08); snare(c, o, t + e / 2, 0.09 + r * 0.08); }
    },
  },
  base: {
    bpm: 86, wet: 0.5, vol: 1.35,
    lead: seq('E5 - G5 - A5 - G5 E5  D5 - E5 - G5 - - -  C5 - D5 - E5 - G5 -  A5 - G5 - E5 - - -  G5 - A5 - C6 - A5 G5  E5 - G5 - D5 - - -  C5 - E5 - D5 - C5 A4  C5 - - - x - - -'),
    bass: seq('C3 x x x A2 x x x  F2 x x x G2 x x x  C3 x x x A2 x x x  F2 x x x G2 x x x  F2 x x x C3 x x x  A2 x x x G2 x x x  F2 x x x G2 x x x  C3 x x x x x x x'),
    chords: seq('C Am F G C Am F G F C Am G F G C C'),
    step(c, o, t, i, loop, e) {
      const tok = this.lead[i];
      if (isNote(tok)) bell(c, o, t, NOTE(tok), 0.11, 1.5, MBOX);
      const b = this.bass[i];
      if (isNote(b)) { const f = NOTE(b); osc(c, o, t, { f, d: 0.55, a: 0.003, peak: 0.15 }); osc(c, o, t, { f: f * 4, d: 0.07, a: 0.002, peak: 0.025 }); }
      if (i % 4 === 0) pad(c, o, t, CHF[this.chords[i >> 2]], e * 4, 0.016);
      if (i % 2 === 0) tick(c, o, t, i % 4 === 0 ? 2900 : 2300, 0.1);
      if (loop % 2 === 1 && i % 2 === 1 && !isNote(tok)) {
        const ch = CHF[this.chords[i >> 2]];
        bell(c, o, t, ch[(i >> 1) % ch.length] * 4, 0.022, 0.6, GLOCK);
      }
    },
  },
};
for (const s of Object.values(SONGS)) s.e = 60 / s.bpm / 2;
function songOut(c, B, song) {
  const g = c.createGain(); g.gain.value = 1;
  const v = c.createGain(); v.gain.value = song.vol; g.connect(v); v.connect(B.mus);
  const w = c.createGain(); w.gain.value = song.wet; v.connect(w); w.connect(B.revIn);
  return { g, w };
}
let music = null;
export function playMusic(name) {
  wantMusic = name;
  if (!ctx) return;
  if (music?.name === name) return;
  endMusic();
  const song = SONGS[name];
  if (!song) return;
  const so = songOut(ctx, LIVE, song);
  const t0 = ctx.currentTime;
  so.g.gain.setValueAtTime(0, t0); so.g.gain.linearRampToValueAtTime(1, t0 + 0.6);
  const m = { name, song, so, step: 0, next: t0 + 0.12, timer: null };
  const sched = () => {
    const now = ctx.currentTime;
    if (m.next < now - 0.05) m.next = now + 0.03;
    while (m.next < now + 0.3) {
      const n = song.lead.length;
      if (enabled.music) { try { song.step(ctx, so.g, m.next, m.step % n, Math.floor(m.step / n), song.e); } catch (e) { console.error('music', e); } }
      m.step++; m.next += song.e;
    }
  };
  m.timer = setInterval(sched, 50);
  sched();
  music = m;
}
export function stopMusic() { wantMusic = null; endMusic(); }
function endMusic() {
  if (!music) return;
  clearInterval(music.timer);
  const { g, w } = music.so, t = ctx.currentTime;
  hold0(g.gain, t); g.gain.linearRampToValueAtTime(0, t + 0.35);
  setTimeout(() => { try { g.disconnect(); w.disconnect(); } catch (e) {   } }, 2500);
  music = null;
}
export async function renderOffline({ sounds = [], music: mname = null, seconds = 2, sr = 48000, raw = false, from = 0, to = 1e9 } = {}) {
  await ensureBank(sr);
  const oc = offline(2, Math.ceil(seconds * sr), sr);
  if (!oc) return null;
  const B = buildChain(oc, raw);
  for (const s of sounds) voice(oc, B, s.name, s.at || 0, s.vol ?? 1);
  if (mname) {
    const song = SONGS[mname], so = songOut(oc, B, song), n = song.lead.length;
    for (let step = 0, t = 0.05; t < seconds; step++, t += song.e) song.step(oc, so.g, t, step % n, Math.floor(step / n), song.e);
  }
  const b = await renderCtx(oc);
  let peak = 0, sum = 0, nan = 0, cnt = 0;
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const d = b.getChannelData(ch), i1 = Math.min(d.length, Math.round(to * sr));
    for (let i = Math.round(from * sr); i < i1; i++) { const v = d[i]; if (!Number.isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; cnt++; }
  }
  const rms = Math.sqrt(sum / Math.max(1, cnt));
  const db = (x) => (x > 0 ? 20 * Math.log10(x) : -999);
  return { peak, rms, peakDb: +db(peak).toFixed(1), rmsDb: +db(rms).toFixed(1), nan, bank: BANK.size };
}
export function stats() { return { voices, active: [...active.values()].reduce((a, b) => a + b, 0), bank: BANK.size, state: ctx?.state || 'none', music: music?.name || null }; }
