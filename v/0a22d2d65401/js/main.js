import { Gfx } from './render/gfx.js';
import { BattleView } from './render/battleview.js';
import { BaseView, SLOTS } from './render/baseview.js';
import { loadAnimals } from './render/animals.js';
import { PORTRAITS } from './render/portraits.gen.js';
import { Input } from './input.js';
import * as Mt from './meta.js';
import * as C from './config.js';
import { makeStage, makeContest, makeDaily, makeVersus, versusLoadout, stageInfo, TYPE_NAMES, TYPE_GOALS, THEME_NAMES } from './stages.js';
import { createBattle, createVersus, stepBattle, followers, forfeitVs, VS_AIM } from './battle.js';
import { Net } from './net.js';
import { VsPlay } from './vsplay.js';
import { Clip, canRecord } from './clip.js';
import { LEADERS, leaderById } from './leaders.js';
import * as Store from './store.js';
import * as Sfx from './sfx.js';
import { makeCard, shareText, toJpeg, challengeQuery, parseChallenge, parseInvite, sec1 } from './share.js';
import { icon, fillIcons, RES_ICON } from './ui/icons.js';
export const VERSION = '1.0.0';
const WEB = window.DS_WEB || null;
const NATIVE = window.DS_NATIVE || null;
const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const VS_INTRO = 3.4;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function fmtN(n) {
  n = Math.floor(n || 0);
  if (n >= 1e8) return (n / 1e8).toFixed(n >= 1e9 ? 0 : 1) + '億';
  if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '万';
  return n.toLocaleString('ja-JP');
}
export function fmtT(sec) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return `${sec}秒`;
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m < 60) return s && m < 10 ? `${m}分${s}秒` : `${m}分`;
  const h = Math.floor(m / 60), mm = m % 60;
  return mm ? `${h}時間${mm}分` : `${h}時間`;
}
const costHtml = (cost, have) => Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="${have && (have[k] || 0) < v ? 'short' : ''}">${icon(RES_ICON[k])}${fmtN(v)}</span>`).join('');
const UNIT_IC = { inf: 'dog', tank: 'elephant', art: 'horse' };
const hexCss = (n) => '#' + n.toString(16).padStart(6, '0');
const mixHex = (n, t, k) => '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (t - c) * k).toString(16).padStart(2, '0')).join('');
const lightHex = (n) => ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 186;
function setTeamVars(hex) {
  const st = document.documentElement.style;
  st.setProperty('--team', hexCss(hex));
  st.setProperty('--team-d', mixHex(hex, 0, 0.42));
  st.setProperty('--team-l', mixHex(hex, 255, 0.3));
}
const leaderBadge = (l, locked = false) => {
  const pic = !locked && PORTRAITS[l.id];
  return `<span class="ldr-badge${pic ? ' pic' : ''}" style="--ac:${hexCss(l.accent)};--fg:${lightHex(l.accent) ? '#2b2118' : '#fff'}${pic ? `;--pic:url(${pic})` : ''}" ${pic ? `role="img" aria-label="${esc(l.name)}"` : ''}>${locked ? icon('lock') : pic ? '' : esc(l.name[0])}</span>`;
};
class App {
  constructor() {
    this.canvas = $('#stage');
    fillIcons(document);
    this.gfx = new Gfx(this.canvas);
    this.bv = new BattleView(this.gfx);
    this.base = new BaseView(this.gfx);
    this.timeOffset = 0;
    const now = this.now();
    this.persist = Store.canStore();
    this.state = Store.load(now) || Mt.newState(now);
    Mt.tick(this.state, now);
    Mt.fixSquad(this.state);
    this.challenge = parseChallenge(location.search, Mt.dayKey(now));
    this.invite = parseInvite(location.search);
    if (/[?&][cr]=/.test(location.search)) {
      try { history.replaceState(history.state, '', location.pathname + location.search.replace(/([?&])[cr]=[^&]*&?/g, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) {   }
    }
    Sfx.setEnabled({ sound: this.state.settings.sound, music: this.state.settings.music });
    this.applyQuality();
    setTeamVars(Mt.colorHex(this.state));
    this.screen = null;
    this.B = null; this.acc = 0; this.paused = false; this.actQ = [];
    this.input = new Input(this.canvas, {
      onAimMove: (x, y) => { const p = this.bv.pick(x, y); if (p) { const q = this.aimClamp(p); this.bv.aim = { x: q.x, z: q.z, r: 3 }; } },
      onAimEnd: (x, y) => this.aimEnd(x, y),
    });
    this.bindUi();
    this.bindBaseGestures();
    window.addEventListener('resize', () => { this.gfx.resize(); if (this.photo) this.photoGuide(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.save(true); if (this.vs) this._vsHid = performance.now(); if (this.screen === 'battle' && this.B?.status === 'play' && !this.vs) this.pause(true); Sfx.suspend(true); }
      else { Sfx.suspend(false); this.tickMeta(); }
    });
    window.addEventListener('pagehide', () => this.save(true));
    this.last = performance.now();
    this.metaT = 0; this.tagT = 0;
    if (!WEB) $('.t-ver').textContent = `ver ${VERSION}`;
    try { WEB?.attach?.({ version: VERSION, toast: (t) => this.toast(t), sfx: Sfx, phase: () => this.screen }); } catch (e) { console.error('web', e); }
    this.showTitle();
    requestAnimationFrame((t) => this.loop(t));
    setTimeout(() => $('#loading').classList.add('done'), 300);
    setTimeout(() => $('#loading').remove(), 900);
    if (!this.persist) setTimeout(() => this.toast('このモードでは記録が残りません'), 1200);
    if (DEBUG) this.debugApi();
    if (DEBUG) this.showErrors();
  }
  showErrors() {
    window.addEventListener('error', (e) => this.toast('ERR ' + (e.message || e.error) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
    window.addEventListener('unhandledrejection', (e) => this.toast('REJ ' + (e.reason?.message || e.reason)));
  }
  now() { return Date.now() + this.timeOffset; }
  save(now = false) {
    clearTimeout(this._saveT);
    const doit = () => { Mt.tick(this.state, this.now()); Store.save(this.state); };
    if (now) doit(); else this._saveT = setTimeout(doit, 250);
  }
  applyQuality() {
    const q = this.state.settings.quality;
    this.gfx.autoQuality = q === 'auto';
    if (q === 'high') this.gfx.setQualityLevel(0);
    if (q === 'low') this.gfx.setQualityLevel(4);
  }
  haptic(kind, ms = 15) {
    if (!this.state.settings.haptics) return;
    try {
      if (NATIVE?.haptic) { NATIVE.haptic({ kind }); return; }
      const t = performance.now();
      if (t - (this._vib || 0) < 90) return;
      this._vib = t;
      if (navigator.userActivation?.hasBeenActive && navigator.vibrate) navigator.vibrate(ms);
    } catch (e) {   }
  }
  toast(text) {
    const t = String(text);
    const ic = /^(ERR|REJ)/.test(t) ? '' : /^\+|おまかせ/.test(t) ? 'plastic' : /ができた/.test(t) ? 'hammer' : /になった/.test(t) ? 'blueprints' : /腕前|棚に/.test(t) ? 'medal' : '';
    const d = document.createElement('div');
    if (ic) d.innerHTML = icon(ic); else d.className = 'plain';
    const sp = document.createElement('span');
    sp.textContent = t;
    d.appendChild(sp);
    const box = $('#toast');
    while (box.childElementCount >= 3) box.firstElementChild.remove();
    box.appendChild(d);
    setTimeout(() => d.remove(), 2700);
  }
  float(x, z, html, cls = '', vars = '') {
    const p = this.bv.project?.(x, 1.4, z);
    if (!p || p.x < -40 || p.y < -40 || p.x > this.gfx.w + 40 || p.y > this.gfx.h + 40) return;
    const box = $('#floats');
    if (box.childElementCount > 10) box.firstElementChild.remove();
    const d = document.createElement('div');
    d.className = 'float ' + cls;
    d.style.cssText = `left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;${vars}`;
    d.innerHTML = html;
    box.appendChild(d);
    setTimeout(() => d.remove(), 1450);
  }
  transition(kind) {
    const f = $('#fade');
    if (!f) return;
    f.className = '';
    void f.offsetWidth;
    f.className = kind;
    clearTimeout(this._fadeT);
    this._fadeT = setTimeout(() => { f.className = ''; }, 900);
  }
  setScreen(name) {
    const prev = this.screen;
    this.screen = name;
    if (prev && prev !== name && name !== 'battle') this.transition('fade');
    $('#floats').textContent = '';
    $('#s-title').hidden = name !== 'title';
    $('#s-base').hidden = name !== 'base';
    $('#s-hud').hidden = name !== 'battle';
    this.input.setEnabled(name === 'battle');
  }
  showTitle() {
    this.bv.dispose();
    this.base.build(this.state, Mt.colorHex(this.state));
    this.base.titleMode = true;
    this.setScreen('title');
    this.renderTitleDaily();
  }
  renderTitleDaily() {
    $('.t-no').textContent = Mt.dayKey(this.now()).slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
    $('.t-vs').hidden = !this.vsUrl();
    const c = this.challenge, box = $('.t-chal:not(.t-inv)');
    box.hidden = !c;
    const inv = this.invite && this.vsUrl() ? this.invite : null, ib = $('.t-inv');
    ib.hidden = !inv;
    if (inv) $('.t-inv-b', ib).textContent = `合言葉 ${inv} の部屋で、友だちが待っています。`;
    $('.t-box').classList.toggle('chal-on', !!c || !!inv);
    if (c) $('.t-chal-b', box).textContent = `${this.dayLabel(c.day)}で、どうぶつを ${c.alive} 体残して勝った（${(c.t10 / 10).toFixed(1)} 秒）。この記録をこえられる？`;
  }
  dayLabel(day) {
    if (day === Mt.dayKey(this.now())) return '今日の1面';
    const [, m, d] = day.split('-').map(Number);
    return `${m}/${d} の1面`;
  }
  dailyName(day) { const [, m, d] = day.split('-').map(Number); return `${day === Mt.dayKey(this.now()) ? '今日の1面' : '1面'}（${m}/${d}）`; }
  stageLabel(st) { return st.contest ? '模型コンテスト' : st.daily ? this.dailyName(st.daily) : `${st.n}. ${st.name}`; }
  startDaily(day) {
    Sfx.unlock();
    Store.askPersist();
    this.startStage(makeDaily(day));
  }
  start() {
    Sfx.unlock();
    Sfx.play('ui');
    Store.askPersist();
    if (!this.state.flags.intro) { this.startStage(1); return; }
    this.showBase();
  }
  showBase() {
    this.exitPhoto(true);
    this.vsEnd();
    this.closeSheet();
    $('#result').hidden = true;
    this.bv.dispose();
    this.B = null;
    this.releaseWake();
    if (!this.base.root) this.base.build(this.state, Mt.colorHex(this.state));
    this.base.titleMode = false;
    this.base.focus.set(0, 0, -7.5);
    this.setScreen('base');
    Sfx.playMusic('base');
    this.tickMeta();
    this.renderBaseHud();
    this.baseHint();
  }
  baseHint() {
    const s = this.state, h = $('#s-base .hint');
    let text = '';
    if (s.flags.intro && Mt.hqLv(s) < 2 && !s.build) text = '司令部を押して、強化してみよう';
    else if (Mt.hqLv(s) >= 2 && Mt.level(s, 'barracks') === 0 && !s.build) text = '兵舎を組み立てると、連れていけるどうぶつが増える';
    else if (Mt.maxCleared(s) === 1 && !s.build && !s.flags.hintSortie) text = '「出撃」でつぎのステージへ。勲章が司令部の強化に要る';
    else if (!s.build && Mt.hqLv(s) < C.HQ_MAX) {
      const i = Mt.buildInfo(s, 'hq', 0);
      if (i.cost && i.cost.glue > 0 && Mt.level(s, 'glueLab') === 0) text = '司令部の強化に接着剤が要る。接着剤ラボを組み立てよう';
      else if (i.cost && i.cost.paint > 0 && Mt.level(s, 'paintShelf') === 0 && s.res.paint < i.cost.paint) text = '司令部の強化に塗料が要る。塗料棚を組み立てよう';
      else if (i.ok) text = `司令部を Lv${i.to} に強化できる！`;
    }
    if (!text) {
      const cap = Mt.storageCap(s), full = ['plastic', 'paint', 'glue'].filter((k) => s.res[k] >= cap && (k === 'plastic' || s.res[k] > 0));
      if (full.length) {
        const st = Mt.buildInfo(s, 'storage', 0);
        text = `${full.map((k) => Mt.RES_NAMES[k]).join('・')}が倉庫にいっぱい。` + (Mt.level(s, 'storage') === 0 && Mt.hqLv(s) < 3 ? '司令部を Lv3 にすると倉庫を組み立てられる' : st.ok || st.short ? '倉庫を強化しよう' : '建物の強化に使おう');
      }
    }
    if (h.hidden !== !text) h.hidden = !text;
    if (h.textContent !== text) h.textContent = text;
  }
  renderBaseHud() {
    const s = this.state, now = this.now();
    this._resPrev = this._resPrev || {};
    for (const el of $$('#s-base .res[data-r]')) {
      const r = el.dataset.r;
      const v = s.res[r] || 0;
      if (this._resPrev[r] != null && v > this._resPrev[r]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      this._resPrev[r] = v;
      el.querySelector('b').textContent = fmtN(v);
      el.setAttribute('aria-label', `${Mt.RES_NAMES[r]} ${fmtN(v)}${r !== 'blueprints' && v >= Mt.storageCap(s) ? '（倉庫がいっぱい）' : ''}`);
      el.classList.toggle('full', r !== 'blueprints' && s.res[r] >= Mt.storageCap(s));
      el.hidden = (r === 'glue' && Mt.hqLv(s) < 9 && !s.res.glue) || (r === 'paint' && Mt.hqLv(s) < 5 && !s.res.paint) || (r === 'blueprints' && Mt.hqLv(s) < 7 && !s.res.blueprints);
    }
    $('#s-base .medal b').textContent = Mt.totalMedals(s);
    $('#s-base .power b').textContent = fmtN(Mt.power(s));
    const p = Mt.pendingAll(s, now);
    const sum = p.plastic + p.paint + p.glue;
    const cb = $('#s-base .collect');
    const cap = Mt.storageCap(s);
    const canTake = ['plastic', 'paint', 'glue'].some((k) => p[k] > 0 && s.res[k] < cap);
    cb.hidden = sum < 1 || !canTake;
    cb.querySelector('em').textContent = ['plastic', 'paint', 'glue'].filter((k) => p[k] > 0).map((k) => `+${fmtN(p[k])} ${Mt.RES_NAMES[k]}`).join('  ');
    const claim = (s.daily?.tasks || []).filter((t) => !t.claimed && t.have >= t.need).length;
    const bd = $('#s-base [data-act=tasks] .badge');
    bd.hidden = !claim; bd.textContent = claim;
    this.baseHint();
  }
  renderTags() {
    const s = this.state, now = this.now();
    const box = $('#tags');
    const want = [];
    if (s.build) {
      const key = `${s.build.kind}.${s.build.slot}`, left = Mt.buildLeft(s, now);
      want.push({ key, cls: left <= C.FREE_FINISH ? 'ready' : '', ic: left <= C.FREE_FINISH ? 'check' : 'hammer', text: left <= C.FREE_FINISH ? `無料で完成 ${fmtT(left)}` : `組み立て中 ${fmtT(left)}` });
    }
    if (s.research) {
      const left = Mt.researchLeft(s, now);
      want.push({ key: 'lab.0', cls: left <= C.FREE_FINISH ? 'ready' : '', ic: left <= C.FREE_FINISH ? 'check' : 'blueprints', text: `研究 ${C.UNIT[s.research.type].name} ${fmtT(left)}`, y: 3.6 });
    }
    if (!s.build) {
      let nUp = 0;
      for (const key of ['hq.0', ...Object.keys(SLOTS).filter((k) => k !== 'hq.0')]) {
        const [kind, slot] = key.split('.');
        if (!s.b[kind] || !(s.b[kind][+slot] > 0) || !this.base.meshes.has(key)) continue;
        const i = Mt.buildInfo(s, kind, +slot);
        if (!i.ok) continue;
        want.push({ key, cls: 'up', ic: 'arrow', text: `Lv${i.to} にできる`, y: 2.9 });
        if (++nUp >= 3) break;
      }
    }
    for (const key of Object.keys(SLOTS)) {
      const [kind, slot] = key.split('.');
      if (!s.b[kind] || s.b[kind][+slot] > 0) continue;
      if (s.build && s.build.kind === kind && s.build.slot === +slot) continue;
      if (Mt.hqLv(s) >= C.BUILDINGS[kind].unlock[+slot] && this.base.meshes.has(key)) want.push({ key, cls: 'kit', ic: 'box', text: `${C.BUILDINGS[kind].name}を組み立てる`, y: 1.6 });
    }
    const have = new Map($$('.tag', box).map((t) => [t.dataset.key + '|' + t.dataset.y, t]));
    const keep = new Set();
    for (const w of want) {
      const id = w.key + '|' + (w.y || '');
      let el = have.get(id);
      if (!el) { el = document.createElement('button'); el.className = 'tag'; el.dataset.key = w.key; el.dataset.y = w.y || ''; el.addEventListener('click', () => this.openBuilding(w.key)); box.appendChild(el); }
      el.className = 'tag ' + w.cls;
      if (el.dataset.ic !== w.ic) { el.dataset.ic = w.ic; el.innerHTML = icon(w.ic) + '<span></span>'; }
      const sp = el.lastElementChild;
      if (sp.textContent !== w.text) sp.textContent = w.text;
      const p = this.base.screenOf(w.key, w.y || 2.8);
      if (p) {
        el.hidden = false;
        const half = el.offsetWidth / 2, vw = box.clientWidth || innerWidth;
        const x = Math.max(half + 6, Math.min(vw - half - 6, p.x));
        el.style.left = `${x}px`; el.style.top = `${p.y}px`;
        el.style.setProperty('--ax', `${Math.max(12 - half, Math.min(half - 12, p.x - x)).toFixed(1)}px`);
      } else el.hidden = true;
      keep.add(id);
    }
    for (const [id, el] of have) if (!keep.has(id)) el.remove();
  }
  tickMeta() {
    const done = Mt.tick(this.state, this.now());
    for (const d of done) {
      if (d.k === 'build') { this.toast(`${C.BUILDINGS[d.kind].name} Lv${d.to} ができた`); Sfx.play('build'); this.haptic('build', 25); }
      if (d.k === 'research') { this.toast(`${C.UNIT[d.type].name}が Lv${d.to} になった`); Sfx.play('medal'); }
    }
    if (done.length) { this.base.sync(this.state, this.now()); this.save(); this.baseHint(); }
    if (this.screen === 'base') this.renderBaseHud();
    if (this.sheetRefresh && this.sheetLive) this.sheetRefresh(true);
  }
  bindBaseGestures() {
    const c = this.canvas;
    const pts = new Map();
    let moved = false, t0 = 0, pinch = 0, lastY = 0;
    c.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'base') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { c.setPointerCapture(e.pointerId); } catch (err) {   }
      if (pts.size === 1) { moved = false; t0 = performance.now(); lastY = e.clientY; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); moved = true; }
    });
    c.addEventListener('pointermove', (e) => {
      if (this.screen !== 'base' || !pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId);
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) this.base.zoomBy(d / pinch);
        pinch = d;
        return;
      }
      const dy = e.clientY - lastY;
      if (Math.abs(e.clientY - lastY) > 0 && (moved || Math.abs(dy) > 6)) { moved = true; this.base.pan(-dy); lastY = e.clientY; }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (this.screen !== 'base') return;
      if (!moved && pts.size === 0 && performance.now() - t0 < 400) {
        const r = c.getBoundingClientRect();
        const key = this.base.pick(e.clientX - r.left, e.clientY - r.top);
        if (key) this.openBuilding(key);
      }
      if (pts.size < 2) pinch = 0;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (this.screen === 'base') { this.base.zoomBy(e.deltaY > 0 ? 0.92 : 1.08); e.preventDefault(); } }, { passive: false });
  }
  openSheet(render, { onClose, live = false } = {}) {
    const sh = $('#sheet');
    sh.hidden = false;
    this.sheetLive = live;
    this.sheetRender = render;
    this.sheetOnClose = onClose;
    this.sheetRefresh = (auto = false) => {
      const html = render();
      if (auto && (html === this._sheetHtml || this._sheetDown)) return;
      const body = $('.sheet-body', sh); const st = body.scrollTop; body.innerHTML = html; body.scrollTop = st; this._sheetHtml = html;
    };
    this._sheetHtml = render();
    $('.sheet-body', sh).innerHTML = this._sheetHtml;
    $('.sheet-body', sh).scrollTop = 0;
    this._lastFocus = document.activeElement;
    for (const el of [$('#ui > .screen:not([hidden])'), this.canvas]) el?.setAttribute('inert', '');
    document.body.classList.add('sheet-open');
    setTimeout(() => $('.sheet-x', sh)?.focus({ preventScroll: true }), 50);
  }
  closeSheet() {
    const sh = $('#sheet');
    if (sh.hidden) return;
    sh.hidden = true;
    this.sheetRefresh = null;
    for (const el of $$('#ui > .screen, #stage')) el.removeAttribute('inert');
    document.body.classList.toggle('sheet-open', false);
    const cb = this.sheetOnClose; this.sheetOnClose = null;
    cb?.();
    try { this._lastFocus?.focus?.({ preventScroll: true }); } catch (e) {   }
  }
  bindUi() {
    $('#sheet').addEventListener('pointerdown', () => { this._sheetDown = true; });
    for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, () => { setTimeout(() => { this._sheetDown = false; }, 0); });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const act = b.dataset.act;
      const fn = this.acts[act];
      if (fn) { try { fn.call(this, b, e); } catch (err) { console.error(err); if (DEBUG) this.toast('ERR ' + err.message); } }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!$('#sheet').hidden) this.closeSheet(); else if (this.photo) this.exitPhoto(); else if (this.screen === 'battle') this.pause(true); return; }
      if (this.screen !== 'battle' || this.paused || !$('#sheet').hidden) return;
      if (e.code === 'Space') { e.preventDefault(); this.acts.skill.call(this); }
      if (e.code === 'KeyE') { this.queueStrikeAhead(); }
      if (e.code === 'KeyQ') this.acts.form.call(this);
    });
  }
  get acts() {
    return {
      start: () => this.start(),
      'clip-cancel': () => { this.clipping?.cancel(); },
      vs: () => { Sfx.unlock(); Sfx.play('ui'); this.openVersus(); },
      daily: () => { Sfx.play('ui'); this.startDaily(Mt.dayKey(this.now())); },
      chal: () => { if (!this.challenge) return; Sfx.play('ui'); this.startDaily(this.challenge.day); },
      inv: () => {
        const code = this.invite;
        if (!code) return;
        Sfx.unlock(); Sfx.play('ui');
        this.invite = null; this.renderTitleDaily();
        this.openVersus();
        this.vsLobby.codeIn = code;
        this.vsConnect('join', code);
      },
      close: () => { Sfx.play('ui'); this.closeSheet(); },
      settings: () => { Sfx.play('ui'); this.openSettings(); },
      collect: () => {
        const got = Mt.collectAll(this.state, this.now());
        const sum = got.plastic + got.paint + got.glue;
        if (sum > 0) { Sfx.play('coin'); this.haptic('coin', 12); this.toast(['plastic', 'paint', 'glue'].filter((k) => got[k] > 0).map((k) => `+${fmtN(got[k])} ${Mt.RES_NAMES[k]}`).join('  ')); }
        else this.toast('倉庫がいっぱい。倉庫を強化しよう');
        this.renderBaseHud(); this.save();
      },
      squad: () => { Sfx.play('ui'); this.openSquad(); },
      tasks: () => { Sfx.play('ui'); this.openTasks(); },
      sortie: () => { Sfx.play('ui'); this.state.flags.hintSortie = true; this.openMap(); this.baseHint(); },
      pause: () => this.pause(true),
      form: () => {
        if (!this.B) return;
        const v = this.me().formation === 'tight' ? 'spread' : 'tight';
        this.actQ.push({ k: 'form', v });
        Sfx.play('ui');
      },
      skill: () => {
        const B = this.B;
        if (!B || this.paused) return;
        if (this.me().skill.charge < 1) { Sfx.play('ui'); return; }
        if (this.me().leaderDef.aim) { this.beginAim('skill'); return; }
        this.actQ.push({ k: 'skill' });
      },
      strike: () => {
        const B = this.B;
        if (!B || this.paused) return;
        if (this.me().strike.charge < 1) { Sfx.play('ui'); return; }
        this.beginAim('strike');
      },
    };
  }
  openBuilding(key) {
    Sfx.play('ui');
    const [kind, slotS] = key.split('.');
    const slot = +slotS;
    const render = () => {
      const s = this.state, now = this.now();
      const def = C.BUILDINGS[kind];
      const i = Mt.buildInfo(s, kind, slot);
      const lv = i.cur;
      const mine = s.build && s.build.kind === kind && s.build.slot === slot;
      let h = `<h2 class="sh-title">${def.name}${lv ? ` <small>Lv${lv}</small>` : ''}</h2><p class="sh-sub">${def.desc}</p>`;
      if (lv > 0) {
        const nextLv = mine ? s.build.to : i.cost ? i.to : 0;
        h += `<div class="pips" aria-hidden="true">${Array.from({ length: C.HQ_MAX }, (_, k) => `<i class="${k < lv ? 'on' : k + 1 === nextLv ? 'next' : k + 1 > i.max ? 'cap' : ''}"></i>`).join('')}</div>`;
      }
      h += `<dl class="eff">${this.effectRows(kind, slot, lv, i.to)}</dl>`;
      if (mine) {
        const left = Mt.buildLeft(s, now);
        h += `<div class="busy">${icon('hammer')}<div>組み立て中… のこり <b>${fmtT(left)}</b></div></div>`;
        h += `<div class="actions"><button class="btn btn-ok" data-act="b-free" ${left <= C.FREE_FINISH ? '' : 'disabled'}>${left <= C.FREE_FINISH ? '無料で完成' : `5分を切ったら無料で完成`}</button></div>`;
      } else if (i.cost) {
        h += `<div class="cost">${costHtml(i.cost, s.res)}<span>${icon('timer')}${fmtT(i.time)}</span>${i.medals ? `<span class="${Mt.totalMedals(s) < i.medals ? 'short' : ''}">${icon('medal')}${i.medals}</span>` : ''}</div>`;
        if (i.reason) h += `<p class="why">${i.reason}${i.busy && s.build ? `（${C.BUILDINGS[s.build.kind].name}：のこり ${fmtT(Mt.buildLeft(s, now))}）` : ''}</p>`;
        h += `<div class="actions"><button class="btn btn-ok" data-act="b-up" ${i.ok ? '' : 'disabled'}>${icon('hammer')}${lv ? `Lv${i.to} に強化` : '組み立てる'}</button></div>`;
      } else h += `<p class="why">${i.reason}</p>`;
      if (kind === 'lab' && lv > 0) h += this.researchHtml();
      if (kind === 'paintBooth' && lv > 0) h += `<h3 class="sec">部隊の色</h3>${this.swatchesHtml()}`;
      return h;
    };
    this.openSheet(render, { live: true });
    this.sheetActs = {
      'b-up': () => {
        const r = Mt.startBuild(this.state, kind, slot, this.now());
        if (r.ok) { Sfx.play('build'); this.haptic('build', 20); this.base.sync(this.state, this.now()); this.save(); this.renderBaseHud(); this.baseHint(); this.closeSheet(); }
        else this.toast(r.reason);
      },
      'b-free': () => { Mt.freeFinish(this.state, this.now()); this.tickMeta(); this.closeSheet(); },
    };
  }
  effectRows(kind, slot, lv, to) {
    const s = this.state;
    const row = (k, a, b) => `<dt>${k}</dt><dd><span>${a}</span>${b != null && b !== a ? `${icon('arrow')}<b>${b}</b>` : ''}</dd>`;
    const nx = to <= (kind === 'hq' ? C.HQ_MAX : Mt.hqLv(s)) ? to : null;
    switch (kind) {
      case 'hq': return row('ほかの建物の上限', `Lv${lv}`, nx && `Lv${nx}`) + (lv < 10 && nx >= 10 ? row('台座', '1 段', '2 段') : '');
      case 'barracks': return row('出撃コスト', C.barracksCap(lv), nx && C.barracksCap(nx)) + row('歩兵のレベル上限', C.unitCap(Math.max(1, lv)), nx && C.unitCap(nx));
      case 'plasticShop': return row('プラ / 時', fmtN(C.plasticRate(lv)), nx && fmtN(C.plasticRate(nx))) + row('たまる上限', fmtN(C.plasticRate(lv) * C.PROD_HOURS), nx && fmtN(C.plasticRate(nx) * C.PROD_HOURS));
      case 'paintShelf': return row('塗料 / 時', fmtN(C.paintRate(lv)), nx && fmtN(C.paintRate(nx)));
      case 'glueLab': return row('接着剤 / 時', fmtN(C.glueRate(lv)), nx && fmtN(C.glueRate(nx)));
      case 'storage': return row('資源の上限', fmtN(C.storageCap(lv)), nx && fmtN(C.storageCap(nx)));
      case 'tankYard': return row('ゾウ', lv ? '出せる' : 'まだ', '出せる') + row('ゾウのレベル上限', C.unitCap(lv), nx && C.unitCap(nx));
      case 'artPit': return row('ウマ砲兵', lv ? '出せる' : 'まだ', '出せる') + row('ウマ砲兵のレベル上限', C.unitCap(lv), nx && C.unitCap(nx));
      case 'paintBooth': return row('体力と攻撃', `+${Math.round(C.paintBonus(lv) * 100)}%`, nx && `+${Math.round(C.paintBonus(nx) * 100)}%`);
      case 'lab': return row('研究の時間', `−${lv * 3}%`, nx && `−${nx * 3}%`);
      default: return '';
    }
  }
  researchHtml() {
    const s = this.state, now = this.now();
    let h = `<h3 class="sec">研究（どうぶつのレベル）</h3>`;
    if (s.research) {
      const left = Mt.researchLeft(s, now);
      h += `<div class="sh-row"><div class="u-ic">${icon('blueprints')}</div><div class="grow"><h4>${C.UNIT[s.research.type].name} <small>Lv${s.research.to} へ</small></h4><p>${icon('timer')}のこり ${fmtT(left)}</p></div><button class="btn btn-sm btn-ok" data-act="r-free" ${left <= C.FREE_FINISH ? '' : 'disabled'}>無料で完成</button></div>`;
    }
    for (const t of C.TYPES) {
      const i = Mt.researchInfo(s, t);
      h += `<div class="sh-row"><div class="u-ic">${icon(UNIT_IC[t])}</div><div class="grow"><h4>${C.UNIT[t].name} <small>Lv${i.cur}</small></h4><p>${i.reason && !i.busy ? i.reason : `体力と攻撃 +10%　${icon('timer')}${fmtT(i.time)}`}</p><div class="cost">${costHtml(i.cost, s.res)}</div></div>
        <button class="btn btn-sm btn-ok" data-act="r-go" data-t="${t}" ${i.ok ? '' : 'disabled'}>上げる</button></div>`;
    }
    this.sheetActsExtra = {
      'r-go': (b) => { const r = Mt.startResearch(this.state, b.dataset.t, this.now()); if (r.ok) { Sfx.play('build'); this.save(); this.sheetRefresh?.(); this.renderBaseHud(); } else this.toast(r.reason); },
      'r-free': () => { Mt.researchFreeFinish(this.state, this.now()); this.tickMeta(); },
    };
    return h;
  }
  swatchesHtml() {
    const s = this.state;
    return `<div class="swatches">${C.PALETTE.map((p) => `<button style="background:#${p.hex.toString(16).padStart(6, '0')}" class="${s.color === p.id ? 'on' : ''}" data-act="color" data-c="${p.id}" aria-label="${p.name}"></button>`).join('')}</div>`;
  }
  openMap() {
    const s = this.state;
    const mc = Mt.maxCleared(s);
    let tab = Math.min(2, Math.floor(Math.min(C.STAGES - 1, mc) / 12));
    const render = () => {
      const pw = Mt.power(s);
      let h = `<h2 class="sh-title">出撃</h2><p class="sh-sub">${icon('shield')}部隊の戦力 <b>${fmtN(pw)}</b>　・おまかせ 今日のこり ${s.daily?.auto ?? 0} 回</p>`;
      {
        const today = Mt.dayKey(this.now());
        const td = s.today?.day === today ? s.today : null;
        const sk = Mt.streakNow(s, today);
        const bits = [td?.best ? `今日の記録 残り ${td.best.alive} 体・${(td.best.t10 / 10).toFixed(1)} 秒` : 'みんな同じ形・同じ部隊'];
        if (sk >= 2) bits.push(`${sk} 日連続`);
        if (!td?.claimed) bits.push('勝つと設計図 3');
        h += `<div class="stage daily"><div class="num wk">${icon('flag')}</div><div><h4>今日の1面 <small>${today.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/')}</small></h4><p>${bits.join('・')}</p></div>
          <div class="acts"><button class="btn btn-sm btn-ok" data-act="m-daily">${icon('play')}出撃</button></div></div>`;
      }
      if (this.vsUrl()) h += `<div class="stage vs"><div class="num wk">${icon('target')}</div><div><h4>オンライン対戦</h4><p>ほかの人と 1 対 1・${s.vsStats.win} 勝 ${s.vsStats.lose} 敗</p></div>
          <div class="acts"><button class="btn btn-sm btn-ok" data-act="m-vs">${icon('play')}対戦</button></div></div>`;
      h += `<div class="tabs">${THEME_NAMES.map((n, t) => { const op = Mt.stageOpen(s, t * 12 + 1); return `<button class="t${t} ${t === tab ? 'on' : ''}" data-act="m-tab" data-t="${t}" ${op ? '' : 'disabled'}>${op ? '<i class="dot"></i>' : icon('lock')}${n}</button>`; }).join('')}</div>`;
      if (mc >= 3 && tab === Math.min(2, Math.floor(Math.min(C.STAGES - 1, mc) / 12))) {
        const wk = Mt.weekKey(this.now());
        const c = s.contest?.week === wk ? s.contest : null;
        h += `<div class="stage contest"><div class="num wk">${icon('medal')}</div><div><h4>今週の<wbr>模型コンテスト</h4><p>${c?.best ? `いちばん速い記録 ${c.best.time} 秒` : '週ごとに形が変わる'}・${c?.claimed ? '報酬は受け取りずみ' : '初クリアで設計図 15'}</p></div>
          <div class="acts"><button class="btn btn-sm btn-ok" data-act="m-contest">${icon('play')}出撃</button></div></div>`;
      }
      for (let i = 1; i <= 12; i++) {
        const n = tab * 12 + i;
        const info = stageInfo(n);
        const open = Mt.stageOpen(s, n);
        const rec = s.stages[n];
        const m = rec?.m || [false, false, false];
        const need = C.stagePower(n, s.cycle);
        const all = m.every(Boolean);
        const boss = info.type === 'boss';
        const isNext = open && !m[0] && n === mc + 1;
        h += `<div class="stage t${tab} ${open ? '' : 'locked'} ${m[0] ? 'cleared' : ''} ${boss ? 'boss' : ''} ${isNext ? 'next' : ''}"><div class="num">${open ? n : icon('lock')}</div>
          <div><h4>${info.name}<span class="medals" aria-label="勲章 ${m.filter(Boolean).length} / 3">${m.map((x) => icon('medalS', x ? '' : 'off')).join('')}</span></h4><p>${isNext ? '<span class="chip next">つぎ</span>' : ''}<span class="chip ${boss ? 'boss' : ''}">${TYPE_NAMES[info.type]}</span><span class="pw ${pw >= need ? 'ok' : pw >= need * 0.7 ? 'mid' : 'low'}">目安 ${fmtN(need)}</span></p></div>
          <div class="acts">${open ? `<button class="btn btn-sm ${m[0] ? 'btn-sub' : 'btn-ok'}" data-act="m-go" data-n="${n}">${icon('play')}出撃</button>` : ''}${all ? `<button class="btn btn-sm btn-sub" data-act="m-auto" data-n="${n}" ${(s.daily?.auto ?? 0) > 0 ? '' : 'disabled'}>おまかせ</button>` : ''}</div></div>`;
      }
      return h;
    };
    this.openSheet(render);
    requestAnimationFrame(() => { const nx = $('#sheet .stage.next'); if (nx && mc >= 3) nx.scrollIntoView({ block: 'center' }); });
    this.sheetActs = {
      'm-tab': (b) => { tab = +b.dataset.t; Sfx.play('ui'); this.sheetRefresh(); },
      'm-go': (b) => { this.closeSheet(); this.startStage(+b.dataset.n); },
      'm-daily': () => { this.closeSheet(); this.startDaily(Mt.dayKey(this.now())); },
      'm-vs': () => { this.closeSheet(); this.openVersus(); },
      'm-contest': () => { this.closeSheet(); this.startStage(makeContest(Mt.weekKey(this.now()), Math.max(3, mc), s.cycle)); },
      'm-auto': (b) => {
        const r = Mt.autoRun(s, +b.dataset.n, this.now());
        if (!r.ok) { this.toast(r.reason); return; }
        Sfx.play('coin');
        this.toast('おまかせ：' + Object.entries(r.rewards).filter(([, v]) => v > 0).map(([k, v]) => `+${fmtN(v)} ${Mt.RES_NAMES[k]}`).join('  '));
        this.save(); this.renderBaseHud(); this.sheetRefresh();
      },
    };
  }
  openSquad() {
    const render = () => {
      const s = this.state;
      const cap = Mt.squadCap(s), used = Mt.squadCost(s.squad);
      let h = `<h2 class="sh-title">部隊</h2><p class="sh-sub">${icon('shield')}戦力 <b>${fmtN(Mt.power(s))}</b>・塗装 +${Math.round(Mt.paintBonus(s) * 100)}%${s.prestige.points ? `・腕前 +${Math.round(Mt.skillAtk(s) * 100)}%` : ''}</p>`;
      h += `<h3 class="sec">隊長（自分で動かす）</h3><div class="leaders">${LEADERS.map((l) => {
        const have = s.leaders.includes(l.id);
        return `<button class="leader ${s.leader === l.id ? 'on' : ''} ${have ? '' : 'lock'}" data-act="q-leader" data-id="${l.id}" ${have ? '' : 'disabled'}>${leaderBadge(l, !have)}<h4>${l.name}</h4><p>${have ? `<b>${l.skill}</b>：${l.skillDesc}<br>${l.passive}` : `ステージ ${l.unlock} をクリアで加わる`}</p></button>`;
      }).join('')}</div>`;
      h += `<h3 class="sec">連れていくどうぶつ　${used} / ${cap}</h3><div class="capbar"><i style="width:${Math.min(100, (used / cap) * 100)}%"></i></div>`;
      for (const t of C.TYPES) {
        const u = C.UNIT[t];
        const ok = Mt.unitUnlocked(s, t);
        h += `<div class="sh-row ${ok ? '' : 'lockrow'}"><div class="u-ic">${icon(UNIT_IC[t])}</div><div class="grow"><h4>${u.name} <small>Lv${s.lv[t]}</small></h4><p>${ok ? `コスト ${u.cost}・${t === 'inf' ? '速くて数が多い。ウマ砲兵に強い' : t === 'tank' ? '硬い。歩兵に強い' : '遠くから広く撃つ。ゾウに強い'}` : `${C.BUILDINGS[t === 'tank' ? 'tankYard' : 'artPit'].name}を組み立てると出せる`}</p></div>
          ${ok ? `<div class="stepper"><button data-act="q-dec" data-t="${t}" aria-label="減らす">−</button><b>${s.squad[t]}</b><button data-act="q-inc" data-t="${t}" aria-label="増やす">＋</button></div>` : ''}</div>`;
      }
      h += `<div class="actions" style="margin-bottom:6px"><button class="btn btn-sub btn-sm" data-act="q-auto">おすすめに並べる</button></div>`;
      h += `<h3 class="sec">部隊の色</h3>${Mt.level(s, 'paintBooth') > 0 ? this.swatchesHtml() : '<p class="small">塗装ブースを組み立てると、色を変えられる。</p>'}`;
      return h;
    };
    this.openSheet(render);
    const s = this.state;
    const bump = (t, d) => {
      const cap = Mt.squadCap(s);
      const nv = Math.max(0, s.squad[t] + d);
      const test = { ...s.squad, [t]: nv };
      if (Mt.squadCost(test) > cap) { this.toast('出撃コストの上限をこえる'); return; }
      s.squad[t] = nv; s.flags.squadEdited = true;
      Sfx.play('ui'); this.save(); this.sheetRefresh();
    };
    this.sheetActs = {
      'q-leader': (b) => { s.leader = b.dataset.id; Sfx.play('ui'); this.save(); this.sheetRefresh(); },
      'q-inc': (b) => bump(b.dataset.t, 1),
      'q-dec': (b) => bump(b.dataset.t, -1),
      'q-auto': () => {
        const cap = Mt.squadCap(s);
        const sq = { inf: 0, tank: 0, art: 0 };
        if (Mt.unitUnlocked(s, 'tank')) sq.tank = Math.floor(cap * 0.3 / 5);
        if (Mt.unitUnlocked(s, 'art')) sq.art = Math.floor(cap * 0.15 / 3);
        sq.inf = cap - Mt.squadCost(sq);
        s.squad = sq; s.flags.squadEdited = false;
        Sfx.play('ui'); this.save(); this.sheetRefresh();
      },
    };
  }
  setColor(id) {
    this.state.color = id;
    Sfx.play('brush');
    this.save();
    this.base.build(this.state, Mt.colorHex(this.state));
    setTeamVars(Mt.colorHex(this.state));
    this.sheetRefresh?.();
  }
  openTasks() {
    const render = () => {
      const s = this.state;
      Mt.ensureDaily(s, this.now());
      const r = Mt.dailyReward(s);
      let h = `<h2 class="sh-title">今日のお題</h2><p class="sh-sub">1 つにつき ${Object.entries(r).map(([k, v]) => `${icon(RES_ICON[k] || 'plastic')}${Mt.RES_NAMES[k]} ${fmtN(v)}`).join('・')}。日付が変わると入れかわる。</p>`;
      s.daily.tasks.forEach((t, i) => {
        const done = t.have >= t.need;
        h += `<div class="task ${t.claimed ? 'done' : done ? 'ready' : ''}"><span class="t-check">${icon('check')}</span><div class="grow"><b>${Mt.taskText(t)}</b><div class="bar"><i style="width:${Math.min(100, (t.have / t.need) * 100)}%"></i></div><p class="small" style="margin:4px 0 0">${t.have} / ${t.need}</p></div>
          ${t.claimed ? '<span class="small">受け取りずみ</span>' : `<button class="btn btn-sm ${done ? 'btn-ok' : ''}" data-act="t-claim" data-i="${i}" ${done ? '' : 'disabled'}>受け取る</button>`}</div>`;
      });
      h += `<h3 class="sec">台座の完成（転生）</h3>`;
      if (Mt.canPrestige(s)) {
        h += `<p class="small">司令部 Lv15 とステージ 36 をクリアした。いまの台座を棚に飾って、新しい台座で最初からはじめられる。<br>腕前ポイント <b>+${Mt.prestigePoints(s)}</b>（攻撃 +${C.SKILL_ATK * 100}% ずつ、ずっと残る）。建物・資源・兵種のレベル・勲章は最初に戻る。隊長と色は残る。2 台目からは敵が強く、報酬が多く、建設が速い。</p>
          <div class="actions"><button class="btn btn-ok" data-act="t-prestige">台座を完成させる</button></div>`;
      } else h += `<p class="small">司令部 Lv15・ステージ 36 のクリアで、いまの台座を完成させて次の台座へ進める（いま 司令部 Lv${Mt.hqLv(s)}・ステージ ${Mt.maxCleared(s)}）。</p>`;
      if (s.prestige.shelf.length) h += `<h3 class="sec">棚に飾った台座</h3><div class="shelf">${s.prestige.shelf.map((x) => `<span>${icon('medal')}${x.cycle} 台目・${x.date}・勲章 ${x.medals}</span>`).join('')}</div>`;
      h += `<h3 class="sec">これまで</h3><p class="small">出撃 ${s.stats.played} 回・勝ち ${s.stats.wins} 回・塗ったどうぶつ ${fmtN(s.stats.rescued)} 体・倒した敵 ${fmtN(s.stats.kills)}</p>`;
      return h;
    };
    this.openSheet(render);
    this.sheetActs = {
      't-claim': (b) => { const r = Mt.claimTask(this.state, +b.dataset.i); if (r) { Sfx.play('coin'); this.toast(Object.entries(r).map(([k, v]) => `+${fmtN(v)} ${Mt.RES_NAMES[k]}`).join('  ')); this.save(); this.renderBaseHud(); this.sheetRefresh(); } },
      't-prestige': (b) => {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'もう一度押すと完成させる'; return; }
        const r = Mt.doPrestige(this.state, this.now());
        if (r) { Sfx.play('win'); this.toast(`台座を棚に飾った。腕前 +${r.points}`); this.save(true); this.closeSheet(); this.base.build(this.state, Mt.colorHex(this.state)); this.showBase(); }
      },
    };
  }
  openSettings() {
    let codeOut = '';
    let showIn = false;
    const render = () => {
      const s = this.state.settings;
      const tg = (k, label) => `<button class="toggle ${s[k] ? 'on' : ''}" data-act="st-toggle" data-k="${k}" style="width:100%"><b>${label}</b><span class="sw"></span></button>`;
      let h = `<h2 class="sh-title">せってい</h2>`;
      h += tg('sound', '効果音') + tg('music', 'BGM') + tg('haptics', '振動');
      h += `<h3 class="sec">画質</h3><div class="tabs">${[['auto', '自動'], ['high', '高い'], ['low', '軽い']].map(([k, n]) => `<button class="${s.quality === k ? 'on' : ''}" data-act="st-q" data-q="${k}">${n}</button>`).join('')}</div>`;
      h += `<h3 class="sec">引き継ぎコード</h3><p class="small">記録はこのブラウザの中にだけある。別の端末やブラウザへ移すときは、コードを書き出して、移す先で読み込む。</p>`;
      h += `<div class="actions" style="margin:8px 0"><button class="btn btn-sm btn-sub" data-act="st-export">書き出す</button><button class="btn btn-sm btn-sub" data-act="st-import">読み込む</button></div>`;
      if (codeOut) h += `<textarea class="code" readonly>${esc(codeOut)}</textarea><div class="actions" style="margin:6px 0 10px"><button class="btn btn-sm" data-act="st-copy">コピー</button></div>`;
      if (showIn) h += `<textarea class="code" id="code-in" placeholder="DS1- で始まるコードをはりつける"></textarea><div class="actions" style="margin:6px 0 10px"><button class="btn btn-sm btn-ok" data-act="st-load">このコードで上書きする</button></div>`;
      h += `<h3 class="sec">このゲーム</h3><p class="small">ジオラマ戦線 ver ${VERSION}。three.js（MIT License）・Zen Maru Gothic（SIL Open Font License 1.1）を使っています。</p><div id="web-foot"></div>`;
      h += `<h3 class="sec">記録を消す</h3><div class="actions"><button class="btn btn-sm btn-sub btn-danger" data-act="st-wipe">最初からやり直す</button></div>`;
      return h;
    };
    this.openSheet(render);
    const fillFoot = () => { try { WEB?.onSettings?.($('#web-foot')); } catch (e) { console.error('web', e); } };
    fillFoot();
    const refresh = this.sheetRefresh;
    this.sheetRefresh = () => { refresh(); fillFoot(); };
    const s = this.state;
    this.sheetActs = {
      'st-toggle': (b) => { const k = b.dataset.k; s.settings[k] = !s.settings[k]; Sfx.setEnabled({ sound: s.settings.sound, music: s.settings.music }); Sfx.play('ui'); this.save(); this.sheetRefresh(); },
      'st-q': (b) => { s.settings.quality = b.dataset.q; this.applyQuality(); Sfx.play('ui'); this.save(); this.sheetRefresh(); },
      'st-export': async () => { Mt.tick(s, this.now()); codeOut = await Store.exportCode(s); showIn = false; this.sheetRefresh(); },
      'st-copy': async () => { try { await navigator.clipboard.writeText(codeOut); this.toast('コピーした'); } catch (e) { $('.code')?.select(); this.toast('長押しでコピーしてください'); } },
      'st-import': () => { showIn = true; codeOut = ''; this.sheetRefresh(); },
      'st-load': async (b) => {
        const v = $('#code-in')?.value || '';
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'いまの記録は消える。もう一度押す'; return; }
        try {
          const ns = await Store.importCode(v, this.now());
          this.state = ns; Mt.tick(ns, this.now()); Mt.fixSquad(ns); this.save(true);
          this.toast('読み込んだ'); this.closeSheet(); this.base.build(ns, Mt.colorHex(ns)); this.showBase();
        } catch (e) { this.toast('読めないコード：' + e.message); b.dataset.sure = ''; }
      },
      'st-wipe': (b) => {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'ほんとうに消す（もう一度押す）'; return; }
        Store.wipe(); this.state = Mt.newState(this.now()); Mt.tick(this.state, this.now()); this.save(true);
        this.closeSheet(); this.base.build(this.state, Mt.colorHex(this.state)); this.showTitle();
      },
    };
  }
  startStage(nOrStage) {
    this.exitPhoto(true);
    this.vsEnd();
    Sfx.unlock();
    const s = this.state;
    const stage = typeof nOrStage === 'number' ? makeStage(nOrStage, s.cycle) : nOrStage;
    Mt.fixSquad(s);
    const lo = stage.loadout ? { ...stage.loadout, units: { ...stage.loadout.units }, levels: { ...stage.loadout.levels } }
      : { leader: s.leader, units: { ...s.squad }, levels: { ...s.lv }, paint: Mt.paintBonus(s), skillAtk: Mt.skillAtk(s), formation: 'tight' };
    this.closeSheet();
    $('#result').hidden = true;
    this.base.dispose();
    this.stage = stage;
    this.B = createBattle(stage, lo);
    this.runDate = Mt.dayKey(this.now());
    this.bv.build(stage, Mt.colorHex(s));
    this.transition('iris');
    this.acc = 0; this.paused = false; this.actQ = []; this.endT = null; this.resultShown = false; this.endShot = null; this.shareBlob = null;
    this.setScreen('battle');
    $('.hud-name').textContent = this.stageLabel(stage);
    $('.hud-text').textContent = TYPE_GOALS[stage.type];
    $('.hud-skill b').textContent = this.B.leaderDef.skill;
    const endIc = { advance: 'flag', destroy: 'target', defend: 'shield', boss: 'target' }[stage.type] || 'flag';
    const he = $('.hud-end');
    if (he.dataset.ic !== endIc) { he.dataset.ic = endIc; he.textContent = ''; fillIcons(he.parentNode); }
    this._squadN = null; this._tagN = null; this.tagBump = null;
    $('.hud-hint').hidden = !!s.flags.intro || (stage.n !== 1 && !stage.daily);
    this.updateForm();
    this.msg(stage.contest ? '今週の模型コンテスト' : stage.daily ? `みんな同じ部隊。隊長は ${this.B.leaderDef.name}` : TYPE_GOALS[stage.type]);
    Sfx.playMusic('battle');
    this.requestWake();
  }
  msg(text) {
    const el = $('.hud-msg');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  updateForm() {
    const f = (this.B ? this.me().formation : null) || 'tight';
    const b = $('.hud-form');
    b.classList.toggle('spread', f === 'spread');
    b.querySelector('span').textContent = f === 'tight' ? '密集' : '散開';
    const ic = b.querySelector('.hud-ic');
    if (ic && ic.dataset.ic !== f) { ic.dataset.ic = f; ic.textContent = ''; fillIcons(b); }
  }
  beginAim(kind) {
    this.input.beginAim({ kind });
    $(kind === 'skill' ? '.hud-skill' : '.hud-strike').classList.add('aiming');
    const P = this.me(), L = P.leader;
    this.bv.aim = { x: L.x, z: L.z + P.fwd * 7, r: 3 };
    this.msg('落とす所をなぞって離す');
  }
  aimClamp(p) {
    if (!this.vs || !this.B) return p;
    const L = this.me().leader, dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(dx, dz), R = VS_AIM;
    return d <= R ? p : { x: L.x + (dx / d) * R, z: L.z + (dz / d) * R };
  }
  aimEnd(x, y) {
    const p = this.bv.pick(x, y) || this.bv.aim;
    const kind = this.input.aiming?.kind;
    $$('.aiming').forEach((e) => e.classList.remove('aiming'));
    this.bv.aim = null;
    if (!p || !kind) return;
    this.actQ.push({ k: kind, x: p.x, z: p.z });
  }
  queueStrikeAhead() {
    const B = this.B;
    if (!B || this.me().strike.charge < 1) return;
    const P = this.me(), L = P.leader;
    let best = null, bn = 0;
    for (const u of B.units) {
      if (u.side === P.side || !u.alive) continue;
      if (Math.hypot(u.x - L.x, u.z - L.z) > 16) continue;
      let n = 0;
      for (const v of B.units) if (v.side !== P.side && v.alive && Math.hypot(v.x - u.x, v.z - u.z) < 3) n++;
      if (n > bn) { bn = n; best = u; }
    }
    const t = best || { x: L.x, z: L.z + P.fwd * 8 };
    this.actQ.push({ k: 'strike', x: t.x, z: t.z });
  }
  pause(on) {
    if (this.screen !== 'battle' || !this.B || this.B.status !== 'play') return;
    if (this.vs) { if (on) this.vsMenu(); return; }
    if (on && this.photo) return;
    this.paused = on;
    this.input.setEnabled(!on);
    if (on) {
      this.openSheet(() => `<h2 class="sh-title">一時停止</h2><p class="sh-sub">${this.stageLabel(this.stage)}・${TYPE_GOALS[this.stage.type]}</p>
        <div class="actions"><button class="btn btn-ok" data-act="p-resume">${icon('play')}つづける</button><button class="btn btn-sub" data-act="p-quit">${icon('home')}やめて台座へ</button></div>
        <div class="actions"><button class="btn btn-sub" data-act="p-photo">${icon('camera')}写真を撮る（ぬい撮り）</button></div>
        <h3 class="sec">あそびかた</h3><p class="small">画面のどこでもなぞると隊長が動き、部隊がついてくる。撃つのは自動。<br>透明の包み（ブリスター）に触れると、中の灰色のどうぶつが塗られて味方になる。<br>歩兵（イヌ・ウサギ・クマ）はウマ砲兵に、ウマ砲兵はゾウに、ゾウは歩兵に強い。<br>「密集」は撃つ力が上がるが砲撃に弱い。「散開」は砲撃に強い。<br>赤い輪は大物の攻撃の予告。輪の外へ逃げよう。<br>パソコン：WASD で動く・Space でスキル・E で支援砲撃・Q で隊形。</p>`,
        { onClose: () => { if (this.paused && !this.photo) this.pause(false); } });
      this.sheetActs = {
        'p-photo': () => { this.photo = { from: 'pause' }; this.closeSheet(); this.enterPhoto('pause'); },
        'p-resume': () => { this.closeSheet(); },
        'p-quit': () => { this.paused = false; this.closeSheet(); this.showBase(); },
      };
    } else this.closeSheet();
  }
  requestWake() { try { navigator.wakeLock?.request('screen').then((w) => { this.wake = w; }).catch(() => {}); } catch (e) {   } }
  releaseWake() { try { this.wake?.release(); } catch (e) {   } this.wake = null; }
  battleFrame(dt) {
    const B = this.B;
    if (this.vs) this.vsFrame(dt);
    else if (!this.paused && B.status === 'play') {
      this.acc += dt * (this.bv.timeScale ?? 1);
      let n = 0;
      while (this.acc >= C.DT && n < 6) {
        const inp = this.input.read();
        if (this.input.aiming) { inp.mx = 0; inp.mz = 0; }
        if (this.actQ.length) inp.act = this.actQ.shift();
        stepBattle(B, inp);
        this.acc -= C.DT; n++;
      }
      if (n === 6) this.acc = 0;
    }
    if (B.status === 'play' && (this.input.mx || this.input.mz || this.input.keys.size)) $('.hud-hint').hidden = true;
    this.bv.update(B, this.paused && !this.photo ? 0 : dt);
    this.handleEvents(B);
    B.ev.length = 0;
    if (this.photo?.yaw != null) this.bv.photoCamera(this.photo);
    else this.bv.updateCamera(B, dt);
    this.updateHud(B);
    if (B.status !== 'play' && !this.resultShown) {
      this.endT = (this.endT ?? 0) + dt;
      if (!this.endShot && this.endT > 0.55) { try { this.endShot = this.gfx.snapshot(); } catch (e) { this.endShot = null; } }
      if (this.endT > 1.4) { this.resultShown = true; if (B.versus) this.showVsResult(); else this.showResult(); }
    }
  }
  handleEvents(B) {
    const P = this.me(), L = P.leader, mine = (e) => (e.side ?? 0) === P.side;
    for (const e of B.ev) {
      switch (e.k) {
        case 'shot': Sfx.play(mine(e) ? 'shot' : 'shotE', { vol: e.big ? 1.3 : 0.8 }); break;
        case 'cannon': Sfx.play('cannon', { vol: e.big ? 1.4 : 1 }); break;
        case 'arty': Sfx.play('arty'); break;
        case 'boom': {
          Sfx.play(e.big ? 'bigBoom' : 'boom', { vol: e.big ? 1 : 0.8 });
          if (L.alive && Math.hypot(e.x - L.x, e.z - L.z) < 5) this.haptic('boom', 18);
          break;
        }
        case 'die': if (this.vs || e.u.side === 1 && e.u.type === 'inf' || e.u.side === 0) Sfx.play('pop'); break;
        case 'reinforce': if (mine(e)) { Sfx.play('blister', { vol: 0.6 }); this.float(e.x, e.z, `+${e.n}<small>体</small>`, 'paint'); } break;
        case 'blister':
          Sfx.play('blister'); if (mine(e)) this.haptic('paint', 25);
          if (e.n > 0) this.float(e.x, e.z, `+${e.n}<small>体</small>`, 'paint');
          if (e.full && mine(e)) this.msg('これ以上は連れていけない');
          break;
        case 'skill': {
          Sfx.play('skill'); if (mine(e)) this.haptic('skill', 30);
          const ld = (B.P[e.side ?? 0] || P).leaderDef;
          this.float(e.x, e.z, `${icon('burst')}${esc(ld.skill)}`, 'skill', `--o:${mixHex(ld.accent, 0, 0.55)}`);
          break;
        }
        case 'gate': {
          Sfx.play(e.n >= 0 ? 'gate' : 'gateBad', { vol: mine(e) ? 1 : 0.6 });
          if (mine(e)) this.haptic(e.n >= 0 ? 'paint' : 'down', e.n >= 0 ? 30 : 55);
          const t = e.n > 0 ? `+${e.n}` : e.n < 0 ? `−${-e.n}` : '±0';
          this.float(e.x, e.z, `${t}<small>体</small>`, 'gate ' + (e.n >= 0 ? 'up' : 'down'));
          if (mine(e)) this.tagBump = e.n >= 0 ? 'up' : 'down';
          break;
        }
        case 'strike': Sfx.play('drop'); break;
        case 'wave': Sfx.play('alert'); this.msg(`第 ${e.n} 波`); break;
        case 'alert': Sfx.play('alert', { vol: 0.6 }); break;
        case 'bossWake': Sfx.play('warn'); this.msg('大物が動いた！'); break;
        case 'leaderDown':
          if (mine(e)) { this.msg(this.vs ? '隊長が倒れた…4 秒で戻る' : '隊長が倒れた…すぐ戻る'); this.haptic('down', 60); }
          else if (this.vs) this.msg('相手の隊長を倒した！');
          break;
        case 'end': {
          const w = e.winner;
          Sfx.play(w === P.side ? 'win' : w < 0 ? 'ui' : 'lose');
          if (w === P.side) this.haptic('win', 40);
          this.msg(w === P.side ? (e.reason === 'left' ? '相手が抜けた' : '勝ち！') : w < 0 ? (['net', 'desync'].includes(e.reason) ? '中止' : '引き分け') : '負け…');
          break;
        }
        case 'drop': Sfx.play('drop'); break;
        case 'late': Sfx.play('warn'); this.haptic('down', 40); this.msg('ラストスパート！見張りが止まった'); break;
        case 'win': Sfx.play('win'); this.haptic('win', 40); this.msg(this.stage.type === 'boss' ? '大物を倒した！' : this.stage.type === 'defend' ? '旗を守りきった！' : '台座を取り戻した！'); break;
        case 'lose': Sfx.play('lose'); this.msg('撤退…'); break;
        case 'form': if (mine(e)) this.updateForm(); break;
      }
    }
  }
  goalMark(B) {
    const el = $('#goalMark');
    const g = this.stage.goal;
    let t = null;
    if (B.versus) { const h = B.hqs[1 - this.vsSide]; if (h.alive) t = { x: h.x, y: 3.2, z: h.z, label: '相手の司令部' }; }
    else if (g?.kind === 'flag') t = { x: g.x, y: 2.6, z: g.z, label: 'ゴール' };
    else if (g?.kind === 'hq' && B.goalObj?.alive) t = { x: B.goalObj.x, y: 3.2, z: B.goalObj.z, label: '司令部' };
    else if (g?.kind === 'boss' && B.boss?.alive) t = { x: B.boss.x, y: 4.6, z: B.boss.z, label: '大物' };
    const p = t && B.status === 'play' && !this.photo && !(this.vsIntro > 0) ? this.bv.project(t.x, t.y, t.z) : null;
    if (!p) { if (!el.hidden) el.hidden = true; return; }
    const w = this.gfx.w, h = this.gfx.h, mx = 40, top = 130, bot = 170;
    const inside = p.x > mx && p.x < w - mx && p.y > top && p.y < h - bot;
    let x = p.x, y = p.y, ang = 90;
    if (!inside) {
      const cx = w / 2, cy = (top + h - bot) / 2, dx = p.x - cx, dy = p.y - cy;
      const k = Math.min(dx ? (dx > 0 ? w - mx - cx : mx - cx) / dx : 1e9, dy ? (dy > 0 ? h - bot - cy : top - cy) / dy : 1e9);
      x = cx + dx * k; y = cy + dy * k;
      ang = Math.atan2(dy, dx) * 180 / Math.PI;
    }
    if (el.hidden) el.hidden = false;
    el.classList.toggle('edge', !inside);
    el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px';
    el.style.setProperty('--a', ang.toFixed(0) + 'deg');
    const b = el.lastElementChild;
    if (b.textContent !== t.label) b.textContent = t.label;
  }
  updateHud(B) {
    this.goalMark(B);
    if (B.versus) { this.updateVsHud(B); return; }
    const st = this.stage, L = B.leader, g = st.goal;
    let p = 0;
    if (g.kind === 'flag') { const z0 = B.startZ ?? st.start.z; p = (z0 - (L.alive ? L.z : z0)) / (z0 - g.z); }
    else if (g.kind === 'hq') p = 1 - B.goalObj.hp / B.goalObj.maxHp;
    else if (g.kind === 'boss') p = 1 - B.boss.hp / B.boss.maxHp;
    else p = Math.min(1, B.t / 70);
    if (B.status === 'win') p = 1;
    const pct = Math.max(0, Math.min(100, p * 100)).toFixed(0) + '%';
    const bar = $('.hud-fill');
    if (bar.style.width !== pct) bar.style.width = pct;
    const fs = followers(B);
    const n = fs.length;
    this.squadTag(B, fs, n);
    const sq = $('.hud-squad');
    if (sq.textContent !== String(n)) {
      if (this._squadN != null && n < this._squadN) { const hc = sq.parentNode; hc.classList.remove('hit'); void hc.offsetWidth; hc.classList.add('hit'); }
      this._squadN = n;
      sq.textContent = n;
    }
    const sk = $('.hud-skill'), sr = $('.hud-strike');
    sk.style.setProperty('--p', `${B.skill.charge * 100}%`);
    sr.style.setProperty('--p', `${B.strike.charge * 100}%`);
    sk.classList.toggle('ready', B.status === 'play' && B.skill.charge >= 1);
    sr.classList.toggle('ready', B.status === 'play' && B.strike.charge >= 1);
  }
  enterPhoto(from) {
    const B = this.B;
    if (!B || this.screen !== 'battle' || this.vs) return;
    const L = B.leader;
    const x = L.alive ? L.x : this.bv.camFocus.x, z = L.alive ? L.z : this.bv.camFocus.z + 3;
    const face = L.alive ? (this.bv.yaw.get(L.id) ?? L.face) : Math.PI;
    this.photo = { from, x, z, yaw: face + Math.PI + 0.45, pitch: 0.3, dist: 4.4, blur: 1, tilt0: this.photo?.tilt0 ?? this.gfx.tilt, pts: new Map() };
    this.bv.photoOn = true;
    this.bv.pose = from === 'result' && B.status === 'win' ? 'Win' : 'Idle';
    this.bv.photoLook = false;
    this.gfx.tilt = 1.6;
    if (from === 'result') this.paused = true;
    document.body.classList.add('photo-on');
    const el = $('#photo');
    el.hidden = false;
    this.photoMarks();
    this.photoGuide();
    if (!this._photoWired) {
      this._photoWired = true;
      el.addEventListener('pointerdown', (e) => this.photoDown(e));
      el.addEventListener('pointermove', (e) => this.photoMove(e));
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, (e) => this.photoUp(e));
      el.addEventListener('wheel', (e) => { if (!this.photo) return; e.preventDefault(); this.photo.dist = Math.max(1.6, Math.min(16, this.photo.dist * Math.exp(e.deltaY * 0.0015))); }, { passive: false });
    }
    this.photoActs = {
      'ph-pose': (b) => { this.bv.pose = b.dataset.p; Sfx.play('ui'); this.photoMarks(); },
      'ph-look': () => { this.bv.photoLook = !this.bv.photoLook; Sfx.play('ui'); this.photoMarks(); },
      'ph-blur': () => { this.photo.blur = (this.photo.blur + 1) % 3; this.gfx.tilt = [0, 1.6, 3][this.photo.blur]; Sfx.play('ui'); this.photoMarks(); },
      'ph-shot': () => this.photoShot(),
      'ph-back': () => this.exitPhoto(),
    };
    Sfx.play('ui');
  }
  photoGuide() {
    const el = $('#photo .ph-guide'), w = this.gfx.w, h = this.gfx.h;
    const CW = 1080, CH = 1350 - 150 + 36;
    const k = Math.max(CW / w, CH / h), sw = CW / k, sh = CH / k;
    const y0 = Math.max(0, Math.min(h - sh, h * (h > w ? 0.56 : 0.5) - sh / 2));
    Object.assign(el.style, { left: `${((w - sw) / 2).toFixed(1)}px`, top: `${y0.toFixed(1)}px`, width: `${sw.toFixed(1)}px`, height: `${sh.toFixed(1)}px` });
  }
  photoMarks() {
    const P = this.photo;
    for (const b of $$('#photo [data-act=ph-pose]')) b.classList.toggle('on', b.dataset.p === this.bv.pose);
    $('#photo [data-act=ph-look]').classList.toggle('on', !!this.bv.photoLook);
    $('#photo [data-act=ph-blur]').textContent = 'ぼかし ' + ['なし', '中', '強'][P.blur];
  }
  photoDown(e) {
    const P = this.photo;
    if (!P || e.target.closest('.ph-bar')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    P.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  photoUp(e) {
    const P = this.photo;
    if (P) P.pts.delete(e.pointerId);
  }
  photoMove(e) {
    const P = this.photo;
    const p = P?.pts.get(e.pointerId);
    if (!p) return;
    if (P.pts.size >= 2) {
      const [a, b] = [...P.pts.values()];
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      p.x = e.clientX; p.y = e.clientY;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y);
      if (d0 > 10 && d1 > 10) P.dist = Math.max(1.6, Math.min(16, P.dist * d0 / d1));
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    P.yaw -= dx * 0.008;
    P.pitch = Math.max(0.04, Math.min(1.25, P.pitch + dy * 0.006));
  }
  async photoShot() {
    const P = this.photo;
    if (!P || P.busy) return;
    P.busy = true;
    try {
      Sfx.play('shutter');
      this.haptic('paint', 20);
      const shot = this.gfx.snapshot();
      const f = $('#photo .ph-flash');
      f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
      const W = WEB?.shareInfo?.() || null;
      const info = { photo: true, team: Mt.colorHex(this.state), hashtag: W?.hashtag };
      const blob = await toJpeg(makeCard(shot, info)).catch(() => null);
      if (this.photo !== P) return;
      if (!blob) { this.toast('絵を作れませんでした'); return; }
      const text = shareText(info);
      this.openShareSheet(blob, text, W ? `${text}\n${W.hashtag} ${W.url}` : text, W, true, info);
    } catch (e) {
      console.error(e);
      this.toast('絵を作れませんでした');
    } finally { P.busy = false; }
  }
  exitPhoto(quiet = false) {
    const P = this.photo;
    if (!P) return;
    this.photo = null;
    this.photoActs = null;
    this.bv.photoOn = false; this.bv.pose = null; this.bv.photoLook = false;
    this.gfx.tilt = P.tilt0 ?? 1;
    document.body.classList.remove('photo-on');
    $('#photo').hidden = true;
    if (quiet) return;
    Sfx.play('ui');
    this.paused = false;
    if (P.from === 'pause') this.pause(true);
  }
  prepShare(shot, info) {
    this.shareInfo = info;
    this.shareText = shareText(info);
    this.shareBlob = null;
    const card = makeCard(shot, info);
    this.shareCard = card;
    this.shareP = toJpeg(card).then((b) => { this.shareBlob = b; return b; }).catch(() => null);
  }
  async share() {
    if (this._sharing) return;
    this._sharing = true;
    try { await this.shareNow(); } finally { this._sharing = false; }
  }
  async shareNow() {
    Sfx.play('ui');
    const W = WEB?.shareInfo?.() || null;
    const text = this.shareText || '';
    const url = W ? (W.urlFor ? W.urlFor(this.shareInfo?.q) : W.url) : '';
    const full = W ? `${text}\n${W.hashtag} ${url}` : text;
    const blob = this.shareBlob || (await this.shareP);
    if (!blob) { this.toast('絵を作れませんでした'); return; }
    let file = null;
    try { file = new File([blob], this.shareInfo?.photo ? 'diorama-sensen-photo.jpg' : 'diorama-sensen.jpg', { type: 'image/jpeg' }); } catch (e) { file = null; }
    if (file && navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: full }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    this.openShareSheet(blob, text, full, W);
  }
  openShareSheet(blob, text, full, W, offerShare = false, info = this.shareInfo) {
    const url = URL.createObjectURL(blob);
    const links = W?.links ? W.links(text, info?.q) : [];
    const name = info?.photo ? 'diorama-sensen-photo.jpg' : 'diorama-sensen.jpg';
    let file = null;
    try { file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) { file = null; }
    const canShare = offerShare && file && navigator.share && navigator.canShare?.({ files: [file] });
    this.openSheet(() => `<h2 class="sh-title">シェアする</h2>
      <img class="share-img" src="${url}" alt="シェアの絵">
      <p class="small share-text">${esc(full).replace(/\n/g, '<br>')}</p>
      ${canShare ? `<button class="btn btn-share" data-act="sh-share">${icon('share')}シェアする</button>` : ''}
      <div class="actions wrap"><a class="btn btn-ok" href="${url}" download="${name}">${icon('save')}絵を保存</a><button class="btn btn-sub" data-act="sh-copy">${icon('copy')}文をコピー</button></div>
      ${links.length ? `<div class="actions wrap">${links.map(([name, href]) => `<a class="btn btn-sub" href="${esc(href)}" target="_blank" rel="noopener">${esc(name)}</a>`).join('')}</div><p class="small">絵は「絵を保存」してから、投稿の画面で添えてください。</p>` : ''}`,
    { onClose: () => { URL.revokeObjectURL(url); this.shareActs = null; } });
    this.shareActs = {
      'sh-share': async () => { try { await navigator.share({ files: [file], text: full }); } catch (e) {   } },
      'sh-copy': async () => {
        try { await navigator.clipboard.writeText(full); this.toast('文をコピーした'); } catch (e) { this.toast('コピーできませんでした'); }
      },
    };
  }
  squadTag(B, fs, n) {
    const el = $('#squadTag');
    const L = this.me().leader;
    let x = 0, z = 0, k = 0;
    for (const u of fs) { x += u.x; z += u.z; k++; }
    if (L.alive) { x += L.x * 3; z += L.z * 3; k += 3; }
    const back = this.vs && this.vsSide === 1 ? -1 : 1;
    const p = k && B.status === 'play' && $('.hud-hint').hidden && !(this.vsIntro > 0) ? this.bv.project?.(x / k, 2.5, z / k - 0.6 * back) : null;
    if (!p) { if (!el.hidden) el.hidden = true; return; }
    if (el.hidden) el.hidden = false;
    el.style.left = p.x.toFixed(1) + 'px'; el.style.top = p.y.toFixed(1) + 'px';
    const b = el.firstElementChild;
    if (this._tagN !== n) { this._tagN = n; b.innerHTML = `${n}<small>体</small>`; }
    if (this.tagBump) { el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(this.tagBump); this.tagBump = null; }
  }
  showResult() {
    const s = this.state, B = this.B, st = this.stage;
    const res = B.result;
    const before = st.contest || st.daily ? null : (s.stages[st.n]?.m || [false, false, false]).slice();
    const out = Mt.applyResult(s, st, res, this.now(), this.runDate);
    if (st.n === 1 && !st.contest && !st.daily) s.flags.intro = true;
    this.save(true);
    this.releaseWake();
    const labels = ['勝つ', '半分以上残る', '隊長が無事'];
    const stamps = [];
    const medals = res.medals.map((m, i) => {
      const d = m ? 0.4 + stamps.length * 0.28 : 0;
      if (m) stamps.push(d);
      return `<div class="r-medal ${m ? 'on' : ''} ${m && before && !before[i] ? 'new' : ''}" style="--d:${d.toFixed(2)}s">${icon('medal')}${labels[i]}</div>`;
    }).join('');
    const rewAt = st.contest ? 0.45 : 0.45 + stamps.length * 0.28;
    const rewList = out.rewards ? Object.entries(out.rewards).filter(([, v]) => v > 0) : [];
    const rew = rewList.map(([k, v], j) => `<span style="--d:${(rewAt + j * 0.1).toFixed(2)}s">${icon(RES_ICON[k] || 'plastic')}<b data-to="${v}">+0</b></span>`).join('');
    const next = !st.contest && !st.daily && res.won && st.n < C.STAGES && Mt.stageOpen(s, st.n + 1) ? st.n + 1 : null;
    let h = `<div class="r-card"><div class="r-ribbon ${res.won ? 'win' : 'lose'}"><h2 class="r-head ${res.won ? 'win' : 'lose'}">${res.won ? '勝利' : '撤退'}</h2></div>
      <p class="r-sub">${this.stageLabel(st)}・${sec1(res.time)} 秒・残ったどうぶつ ${res.alive} 体（いちばん多いとき ${res.peak}）</p>`;
    if (!st.contest) h += `<div class="r-medals">${medals}</div>`;
    if (st.contest && res.won) h += `<p class="r-sub">今週の記録 ${s.contest.best.time} 秒</p>`;
    const run = Mt.runOf(res);
    const isToday = !!st.daily && st.daily === this.runDate;
    const td = isToday && s.today?.day === st.daily ? s.today : null;
    const sk = isToday ? Mt.streakNow(s, st.daily) : 0;
    const chal = st.daily && this.challenge?.day === st.daily ? this.challenge : null;
    const beat = !!chal && res.won && Mt.betterRun(run, chal);
    if (td?.best) h += `<p class="r-sub">今日の記録 残り ${td.best.alive} 体・${(td.best.t10 / 10).toFixed(1)} 秒${out.todayBest ? '（更新！）' : ''}${sk >= 2 ? `・${sk} 日連続` : ''}</p>`;
    if (chal) {
      const why = beat ? 'あなたの勝ち！' : !res.won ? '相手の勝ち。もう一度！' : run.alive === chal.alive ? 'あと少し速ければ勝ち' : `相手まであと ${chal.alive - run.alive} 体`;
      h += `<div class="r-chal ${beat ? 'win' : ''}">${icon('medal')}<div>挑戦状：相手は残り ${chal.alive} 体（${(chal.t10 / 10).toFixed(1)} 秒）<b>${why}</b></div></div>`;
    }
    if (rew) h += `<div class="r-rew">${rew}</div>`;
    if (out.leader) h += `<div class="r-new">${leaderBadge(leaderById(out.leader.id))}<div><b>${out.leader.name}</b> が加わった！「部隊」で隊長にできる。</div></div>`;
    if (!res.won && st.daily) h += `<p class="small">青い門をくぐると部隊がふえる。赤い輪をよけて、ブリスターのどうぶつも拾おう。</p>`;
    else if (!res.won) h += `<p class="small">${Mt.power(s) < C.stagePower(st.n || 1, s.cycle) * 0.8 ? '戦力が目安より低い。建物と研究で部隊を育てよう。' : '赤い輪をよけて、ブリスターのどうぶつを拾おう。散開は砲撃に強い。'}</p>`;
    h += `<div class="actions r-shares"><button class="btn btn-share" data-act="r-share">${icon('share')}${st.daily && res.won ? '挑戦状を送る' : 'シェアする'}</button><button class="btn btn-sub r-photo" data-act="r-photo">${icon('camera')}記念写真</button>${canRecord() ? `<button class="btn btn-sub r-clip" data-act="r-clip">${icon('film')}動画</button>` : ''}</div>`;
    h += `<div class="actions"><button class="btn btn-sub" data-act="r-base">${icon('home')}台座へ</button>${res.won && !st.daily ? (next ? `<button class="btn btn-ok" data-act="r-next">次へ${icon('play')}</button>` : '') : `<button class="btn btn-ok" data-act="r-again">${icon('retry')}もう一度</button>`}</div></div>`;
    const el = $('#result');
    el.className = 'result' + (res.won ? ' win' : '');
    el.innerHTML = h;
    el.hidden = false;
    for (const d of stamps) setTimeout(() => { if (!el.hidden) Sfx.play('medal'); }, (d + 0.2) * 1000);
    const nums = $$('.r-rew b[data-to]', el);
    if (nums.length) {
      const t0 = performance.now() + rewAt * 1000, dur = 700;
      const step = (t) => {
        const k = Math.max(0, Math.min(1, (t - t0) / dur));
        const e = 1 - Math.pow(1 - k, 3);
        for (const b of nums) b.textContent = '+' + fmtN(+b.dataset.to * e);
        if (k < 1 && b0.isConnected) requestAnimationFrame(step);
      };
      const b0 = nums[0];
      requestAnimationFrame(step);
      setTimeout(() => { for (const b of nums) if (b.isConnected) b.textContent = '+' + fmtN(+b.dataset.to); }, (rewAt + 1.2) * 1000);
    }
    const info = { stage: this.stageLabel(st), won: res.won, time: res.time, alive: res.alive, peak: res.peak, medals: res.medals, contest: !!st.contest, team: Mt.colorHex(s), hashtag: WEB?.shareInfo?.()?.hashtag };
    if (st.daily) {
      const marks = B.gates.filter((g) => g.pick >= 0).map((g) => (g.gain < 0 ? '🟥' : g.best ? '🟦' : '🟨')).join('');
      info.daily = { day: st.daily, no: Mt.dailyNo(st.daily), streak: sk, marks, chal, beat };
      info.q = res.won ? challengeQuery(st.daily, run) : chal ? challengeQuery(chal.day, chal) : null;
    }
    this.prepShare(this.endShot, info);
    this.sheetActs = {
      'r-share': () => this.share(),
      'r-photo': () => this.enterPhoto('result'),
      'r-clip': () => this.makeClip(),
      'r-base': () => { el.hidden = true; this.showBase(); },
      'r-next': () => { el.hidden = true; this.startStage(next); },
      'r-again': () => { el.hidden = true; this.startStage(st.daily ? makeDaily(st.daily) : st.contest ? st : st.n); },
    };
  }
  me() { return this.B.P[this.vs ? this.vsSide : 0]; }
  vsUrl() {
    if (DEBUG) { const m = /[?&]vs=([^&]+)/.exec(location.search); if (m) return decodeURIComponent(m[1]); }
    try { return String(WEB?.versusUrl?.() || ''); } catch (e) { return ''; }
  }
  openVersus() {
    const s = this.state;
    if (!LEADERS.some((l) => l.id === this.vsLeader)) this.vsLeader = s.leader;
    const L = this.vsLobby = this.vsLobby && this.vsLobby.st !== 'error' && (this.vsLobby.st === 'menu' || this.vsNet?.live) ? this.vsLobby : { st: 'menu' };
    const ready = !!this.vsUrl();
    const ERR = { nocode: 'その合言葉の部屋はありません。数字を確かめてください', full: 'その部屋はもう 2 人います', version: 'ゲームの版がちがいます。ページを読み直してください', net: 'つながりませんでした。通信できる所で、もう一度ためしてください', mode: 'つながりませんでした' };
    const render = () => {
      let h = `<h2 class="sh-title">オンライン対戦</h2><p class="sh-sub">ほかの人と 1 対 1。相手の司令部を先に壊したほうの勝ち（3 分）</p>`;
      if (!ready) return h + `<p class="why">オンライン対戦は準備中です。</p>`;
      if (L.st === 'menu' || L.st === 'error') {
        h += `<h3 class="sec">隊長を選ぶ（部隊はみんな同じ）</h3><div class="leaders vs-leaders">${LEADERS.map((l) => `<button class="leader ${this.vsLeader === l.id ? 'on' : ''}" data-act="v-leader" data-id="${l.id}">${leaderBadge(l)}<h4>${esc(l.name)}</h4><p><b>${esc(l.skill)}</b>：${esc(l.skillDesc)}</p></button>`).join('')}</div>`;
        if (L.st === 'error') h += `<div class="vs-err"><p class="why">${esc(ERR[L.err] || ERR.net)}</p>${L.mode ? `<button class="btn btn-sm btn-sub" data-act="v-retry">${icon('retry')}もう一度つなぐ</button>` : ''}</div>`;
        h += `<div class="actions"><button class="btn btn-ok" data-act="v-quick">${icon('play')}だれかと対戦</button></div>`;
        h += `<div class="actions"><button class="btn btn-sub" data-act="v-host">${icon('home')}部屋を作る</button></div>`;
        h += `<div class="vs-join"><input id="vs-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="合言葉（6 けた）" aria-label="合言葉（6 けたの数字）" value="${esc(L.codeIn || '')}"><button class="btn btn-sub" data-act="v-join">入る</button></div>`;
        h += `<p class="small">通信して対戦します。送るのは、操作と、選んだ隊長と色だけです（名前や記録は送りません）。</p>`;
      } else if (L.st === 'connecting') {
        h += `<div class="vs-wait-box"><i class="spin"></i><p>つないでいます…</p></div><div class="actions"><button class="btn btn-sub" data-act="v-cancel">やめる</button></div>`;
      } else if (L.st === 'waiting') {
        if (L.mode === 'host') {
          const W = WEB?.shareInfo?.(), url = W?.urlFor ? W.urlFor(`r=${L.code}`) : '';
          const links = url && W?.links ? W.links(`ジオラマ戦線で対戦しよう！ 合言葉 ${L.code}`, `r=${L.code}`) : [];
          h += `<div class="vs-wait-box"><p>相手に、この合言葉を伝えてください</p><b class="vs-code">${esc(L.code)}</b>
            <div class="actions wrap">${url ? `<button class="btn btn-sm btn-share" data-act="v-invite">${icon('share')}招待を送る</button>` : ''}<button class="btn btn-sm btn-sub" data-act="v-copy">${icon('copy')}${url ? 'リンクをコピー' : 'コピー'}</button></div>
            ${links.length ? `<div class="actions wrap">${links.map(([n, href]) => `<a class="btn btn-sm btn-sub" href="${esc(href)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}</div>` : ''}
            <p class="small">${url ? 'リンクを開くとすぐ入れます。' : ''}相手は「オンライン対戦」→ 合言葉を入れて「入る」でも入れます</p></div>`;
        }
        else h += `<div class="vs-wait-box"><i class="spin"></i><p>相手をさがしています…</p></div>`;
        h += `<div class="actions"><button class="btn btn-sub" data-act="v-cancel">やめる</button></div>`;
      }
      return h;
    };
    this.openSheet(render, { onClose: () => { this.vsSheetOpen = false; if (!this.vs) this.vsCancel(); } });
    this.vsSheetOpen = true;
    this.sheetActs = {
      'v-leader': (b) => { this.vsLeader = b.dataset.id; Sfx.play('ui'); this.sheetRefresh?.(); },
      'v-quick': () => this.vsConnect('quick'),
      'v-host': () => this.vsConnect('host'),
      'v-join': () => {
        const code = ($('#vs-code')?.value || '').replace(/\D/g, '');
        L.codeIn = code;
        if (!/^\d{6}$/.test(code)) { this.toast('合言葉は 6 けたの数字'); return; }
        this.vsConnect('join', code);
      },
      'v-cancel': () => { Sfx.play('ui'); this.vsCancel(); L.st = 'menu'; this.sheetRefresh?.(); },
      'v-retry': () => { if (L.mode === 'join') this.vsConnect('join', L.code || L.codeIn); else if (L.mode) this.vsConnect(L.mode); },
      'v-copy': async () => {
        const W = WEB?.shareInfo?.(), url = W?.urlFor ? W.urlFor(`r=${L.code}`) : '';
        try { await navigator.clipboard.writeText(url ? `ジオラマ戦線で対戦しよう！ 合言葉 ${L.code}\n${url}` : L.code); this.toast(url ? '招待のリンクをコピーした' : '合言葉をコピーした'); } catch (e) { this.toast('コピーできませんでした'); }
      },
      'v-invite': async () => {
        const W = WEB?.shareInfo?.(), url = W?.urlFor ? W.urlFor(`r=${L.code}`) : '';
        if (!url) return;
        const text = `ジオラマ戦線で対戦しよう！ 合言葉 ${L.code}`;
        if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(`${text}\n${url}`); this.toast('招待のリンクをコピーした'); } catch (e) { this.toast('コピーできませんでした'); }
      },
    };
  }
  vsSheet() { if (this.vsSheetOpen) this.sheetRefresh?.(); }
  vsConnect(mode, code = '', retry = false) {
    const url = this.vsUrl();
    if (!url) { this.toast('オンライン対戦は準備中です'); return; }
    Sfx.play('ui');
    Store.askPersist();
    const L = this.vsLobby;
    Object.assign(L, { st: 'connecting', mode, code, err: '', tries: retry ? L.tries || 0 : 0 });
    this.vsNet?.close();
    this.vsNet = new Net(url, { msg: (m) => this.vsMsg(m), closed: () => this.vsClosed() });
    this.vsNet.open(mode, code, { leader: this.vsLeader, color: this.state.color });
    this.vsNet.keepAlive(15000);
    this.vsSelfGone = false;
    this.vsSheet();
    clearTimeout(this._vsT);
    this._vsT = setTimeout(() => { if (L.st === 'connecting' && !this.vs) { this.vsNet?.close(); L.st = 'error'; L.err = 'net'; this.vsSheet(); } }, 12000);
  }
  vsMsg(m) {
    const L = this.vsLobby || {};
    switch (m.t) {
      case 'wait': if (!this.vs) { L.st = 'waiting'; if (m.code) L.code = String(m.code).replace(/\D/g, '').slice(0, 6); this.vsSheet(); } break;
      case 'matched':
        L.st = 'connecting'; this.vsSheet();
        clearTimeout(this._vsT);
        this._vsT = setTimeout(() => { if (!this.vs && L.st === 'connecting' && L.mode === 'quick') this.vsRequeue(); }, 8000);
        break;
      case 'start': this.vsStart(m); break;
      case 'in': this.vs?.onIn(m.k, m.d); break;
      case 'h': this.vs?.onHash(m.k, m.h); break;
      case 'again': this.vsPeerAgain = true; this.vsAgainMark(); break;
      case 'left': this.vsLeft(); break;
      case 'q': {
        this.vsPeerGone = true;
        if (this.vs && this.B?.status === 'play') {
          const now = performance.now();
          const stalled = now - (this._vsAdv || 0) > 8000 || (this._vsHid && now - this._vsHid < 60000);
          if (m.r === 'desync' || this.vs.desync) this.vsBroken('desync');
          else if (m.r === 'timeout' && stalled) forfeitVs(this.B, this.vsSide, 'timeout');
          else this.vs.forfeit();
        }
        this.vsAgainMark();
        break;
      }
      case 'err':
        if (m.m === 'busy' && L.mode === 'host' && (L.tries || 0) < 3) { L.tries = (L.tries || 0) + 1; this.vsConnect('host', '', true); return; }
        this.vsNet?.close();
        L.st = 'error'; L.err = String(m.m || 'net'); this.vsSheet();
        break;
    }
  }
  vsClosed() {
    const L = this.vsLobby || {};
    this.vsSelfGone = true;
    if (this.vs && this.B?.status === 'play') { this.vsBroken('net'); return; }
    if (!this.vs && L.st !== 'menu') { L.st = 'error'; L.err = 'net'; this.vsSheet(); }
    this.vsAgainMark();
  }
  vsLeft() {
    const L = this.vsLobby || {};
    if (!this.vs && L.mode === 'quick' && (L.st === 'connecting' || L.st === 'waiting')) { this.vsRequeue(); return; }
    this.vsPeerGone = true;
    if (this.vs && this.B?.status === 'play') {
      if (this.vs.desync) this.vsBroken('desync');
      else this.vs.forfeit();
    }
    this.vsAgainMark();
  }
  vsRequeue() { const L = this.vsLobby; if (L) { L.st = 'connecting'; this.vsConnect('quick', '', true); } }
  vsBroken(reason) {
    const B = this.B;
    if (!B || B.status !== 'play') return;
    B.status = 'end';
    B.result = { winner: -1, reason, time: B.t, sides: B.P.map((P) => ({ alive: followers(B, P.side).length, peak: P.stats.peak, hq: Math.max(0, B.hqs[P.side].hp / B.hqs[P.side].maxHp), stats: P.stats })) };
    B.ev.push({ k: 'end', winner: -1, reason });
    this.vsSelfGone = true;
    this.vsNet?.close();
  }
  vsCancel() {
    clearTimeout(this._vsT);
    this.vsNet?.close(); this.vsNet = null;
    if (this.vsLobby && this.vsLobby.st !== 'error') this.vsLobby.st = 'menu';
  }
  vsEnd() {
    if (!this.vs && !this.vsNet) return;
    this.vsCancel();
    this.vs = null; this.vsSide = 0;
    if (this.vsLobby) this.vsLobby.st = 'menu';
    document.body.classList.remove('vs-on');
    $('#vsWait').hidden = true;
    this.vsIntro = 0;
    const vi = $('#vsIntro'); vi.hidden = true; vi.classList.remove('show', 'go');
  }
  vsStart(m) {
    if (!(m.side === 0 || m.side === 1) || !Number.isInteger(m.seed) || m.seed < 0) return;
    clearTimeout(this._vsT);
    const s = this.state;
    const foe = m.foe && typeof m.foe === 'object' ? m.foe : {};
    const myL = this.vsLeader || s.leader, foeL = LEADERS.some((l) => l.id === foe.leader) ? foe.leader : 'hachi';
    const myC = Mt.colorHex(s);
    let foeId = C.PALETTE.some((p) => p.id === foe.color) ? foe.color : 'shu';
    const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
    const far = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    if (far(C.PALETTE.find((p) => p.id === foeId).hex, myC) < 120) foeId = C.PALETTE.filter((p) => p.id !== s.color).reduce((a, b) => (far(b.hex, myC) > far(a.hex, myC) ? b : a)).id;
    const foeC = C.PALETTE.find((p) => p.id === foeId).hex;
    const side = m.side;
    const leaders = side === 0 ? [myL, foeL] : [foeL, myL];
    const colors = side === 0 ? [myC, foeC] : [foeC, myC];
    if (this.vsSheetOpen) { this.vsSheetOpen = false; this.sheetOnClose = null; this.closeSheet(); }
    this.closeSheet();
    $('#result').hidden = true;
    this.exitPhoto(true);
    this.base.dispose();
    const stage = makeVersus(m.seed);
    this.stage = stage;
    this.B = createVersus(stage, leaders.map(versusLoadout));
    this.vsSide = side;
    this.vs = new VsPlay(this.B, side, (o) => this.vsNet?.send(o), () => this.vsNet?.rtt ?? null);
    this.vsIntro = VS_INTRO;
    this.vsPeerAgain = false; this.vsAgainSent = false; this.vsPeerGone = false; this.vsSelfGone = false; this.vsCounted = false;
    this.vsNet?.keepAlive(2000);
    this.vsInfo = { foeLeader: foeL, colors };
    this.runDate = Mt.dayKey(this.now());
    this.bv.build(stage, myC, { me: side, colors });
    this.transition('iris');
    this.acc = 0; this.paused = false; this.actQ = []; this.endT = null; this.resultShown = false; this.endShot = null; this.shareBlob = null;
    this.setScreen('battle');
    document.body.classList.add('vs-on');
    $('.hud-name').textContent = 'オンライン対戦';
    $('.hud-text').textContent = '相手の司令部を壊せ';
    $('.hud-skill b').textContent = this.me().leaderDef.skill;
    const he = $('.hud-end');
    if (he.dataset.ic !== 'target') { he.dataset.ic = 'target'; he.textContent = ''; fillIcons(he.parentNode); }
    $('.vs-hud .me').style.setProperty('--c', hexCss(colors[side]));
    $('.vs-hud .foe').style.setProperty('--c', hexCss(colors[1 - side]));
    $('.vs-hud .vs-foe-name').textContent = leaderById(foeL).name;
    $('.hud-hint').hidden = true;
    this._squadN = null; this._tagN = null; this.tagBump = null;
    this.updateForm();
    const vi = $('#vsIntro'), meL = leaderById(myL), foeLd = leaderById(foeL);
    $('.vi-side.me', vi).style.setProperty('--c', hexCss(colors[side]));
    $('.vi-side.foe', vi).style.setProperty('--c', hexCss(colors[1 - side]));
    $('.vi-side.me .vi-badge', vi).innerHTML = leaderBadge(meL);
    $('.vi-side.foe .vi-badge', vi).innerHTML = leaderBadge(foeLd);
    $('.vi-side.me .vi-name', vi).textContent = meL.name;
    $('.vi-side.foe .vi-name', vi).textContent = foeLd.name;
    $('.vi-sub', vi).textContent = `${stage.themeName}・3 分・相手の司令部を壊せ`;
    $('.vi-count', vi).textContent = '';
    vi.classList.remove('go'); vi.hidden = false; void vi.offsetWidth; vi.classList.add('show');
    Sfx.play('alert');
    Sfx.playMusic('battle');
    this.requestWake();
  }
  readVsInput() {
    const inp = this.input.read();
    if (this.input.aiming || this.vsIntro > 0) { inp.mx = 0; inp.mz = 0; }
    if (this.vsSide === 1) { inp.mx = -inp.mx; inp.mz = -inp.mz; }
    if (this.actQ.length && !(this.vsIntro > 0)) inp.act = this.actQ.shift();
    return inp;
  }
  vsFrame(dt) {
    const vs = this.vs, B = this.B;
    if (this.vsIntro > 0) {
      const before = Math.ceil(this.vsIntro);
      this.vsIntro -= dt;
      const now = Math.ceil(this.vsIntro);
      const vi = $('#vsIntro'), ce = $('.vi-count', vi);
      if (now !== before && now > 0 && now <= 3) { ce.textContent = String(now); ce.classList.remove('pop'); void ce.offsetWidth; ce.classList.add('pop'); Sfx.play('ui'); }
      if (this.vsIntro <= 0) {
        ce.textContent = 'はじめ！'; ce.classList.remove('pop'); void ce.offsetWidth; ce.classList.add('pop');
        vi.classList.add('go');
        setTimeout(() => { if (vi.classList.contains('go')) { vi.hidden = true; vi.classList.remove('show', 'go'); } }, 700);
        Sfx.play('alert');
      }
      return;
    }
    if (vs.frame(dt, () => this.readVsInput()) > 0) this._vsAdv = performance.now();
    if (vs.desync && B.status === 'play') { this.vsNet?.send({ t: 'q', r: 'desync' }); this.vsBroken('desync'); this.toast('通信のずれで、この試合は中止'); }
    const w = $('#vsWait');
    const waiting = B.status === 'play' && vs.wait > 0.6;
    if (w.hidden === waiting) w.hidden = !waiting;
    if (waiting) w.querySelector('b').textContent = vs.wait > 4 ? `相手の通信を待っています（${Math.max(0, Math.ceil(15 - vs.wait))}）` : '通信を待っています…';
    if (B.status === 'play' && vs.wait > 15) {
      if (this.vsNet?.alive(6000)) { this.vsNet.send({ t: 'q', r: 'timeout' }); vs.forfeit(); this.vsPeerGone = true; }
      else this.vsBroken('net');
      this.vsNet?.close();
    }
  }
  updateVsHud(B) {
    const P = this.me(), F = B.P[1 - P.side];
    const myHq = B.hqs[P.side], foeHq = B.hqs[F.side];
    const pct = (u) => Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100)).toFixed(0) + '%';
    const a = $('.vs-hud .me i'), b = $('.vs-hud .foe i');
    if (a.style.width !== pct(myHq)) a.style.width = pct(myHq);
    if (b.style.width !== pct(foeHq)) b.style.width = pct(foeHq);
    const left = Math.max(0, Math.ceil(B.stage.timeLimit - B.t));
    const tt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const te = $('.vs-time');
    if (te.textContent !== tt) { te.textContent = tt; te.classList.toggle('low', !!B.late || left <= 30); }
    const bar = $('.hud-fill'), p = (100 - (foeHq.hp / foeHq.maxHp) * 100).toFixed(0) + '%';
    if (bar.style.width !== p) bar.style.width = p;
    const fs = followers(B, P.side);
    const n = fs.length;
    const fn = String(followers(B, F.side).length), fe = $('.vs-foe-n b');
    if (fe.textContent !== fn) fe.textContent = fn;
    this.squadTag(B, fs, n);
    const sq = $('.hud-squad');
    if (sq.textContent !== String(n)) {
      if (this._squadN != null && n < this._squadN) { const hc = sq.parentNode; hc.classList.remove('hit'); void hc.offsetWidth; hc.classList.add('hit'); }
      this._squadN = n;
      sq.textContent = n;
    }
    const sk = $('.hud-skill'), sr = $('.hud-strike');
    sk.style.setProperty('--p', `${P.skill.charge * 100}%`);
    sr.style.setProperty('--p', `${P.strike.charge * 100}%`);
    sk.classList.toggle('ready', B.status === 'play' && P.skill.charge >= 1);
    sr.classList.toggle('ready', B.status === 'play' && P.strike.charge >= 1);
  }
  vsMenu() {
    const rtt = this.vsNet?.rtt;
    this.openSheet(() => `<h2 class="sh-title">対戦中</h2><p class="sh-sub">オンライン対戦は止められません。やめると負けになります。</p>
      ${rtt != null ? `<p class="small">通信の往復 ${Math.round(rtt)} ms${rtt > 250 ? '（遅め。動きが重く感じることがあります）' : ''}</p>` : ''}
      <div class="actions"><button class="btn btn-ok" data-act="vm-back">${icon('play')}つづける</button><button class="btn btn-sub" data-act="vm-quit">${icon('home')}やめる</button></div>`);
    this.sheetActs = {
      'vm-back': () => this.closeSheet(),
      'vm-quit': () => {
        this.closeSheet();
        if (this.B?.status === 'play') { this.state.vsStats.lose++; this.save(true); this.vsNet?.send({ t: 'q', r: 'quit' }); }
        this.vsNet?.close();
        this.showBase();
      },
    };
  }
  vsAgainMark() {
    const el = $('#result .vs-again');
    if (!el) return;
    el.textContent = this.vsSelfGone ? '通信が切れました' : this.vsPeerGone ? '相手は抜けました' : this.vsPeerAgain ? (this.vsAgainSent ? 'まもなく始まります' : '相手は「もう一度」を待っています') : this.vsAgainSent ? '相手を待っています…' : '';
    const bt = $('#result [data-act=vr-again]');
    if (bt) bt.disabled = this.vsPeerGone || this.vsSelfGone || this.vsAgainSent;
  }
  showVsResult() {
    if (!$('#sheet').hidden) this.closeSheet();
    const s = this.state, B = this.B, r = B.result, P = this.me(), me = P.side;
    const won = r.winner === me, draw = r.winner < 0, voided = ['net', 'desync'].includes(r.reason);
    if (!this.vsCounted && !['net', 'desync'].includes(r.reason)) {
      this.vsCounted = true;
      s.vsStats[won ? 'win' : draw ? 'draw' : 'lose']++;
      this.save(true);
    }
    this.releaseWake();
    const sameHq = Math.round(r.sides[0].hq * 1000) === Math.round(r.sides[1].hq * 1000);
    const WHY = { hq: won ? '相手の司令部を壊した' : draw ? '司令部が同時に壊れた' : '司令部を壊された', time: draw ? '時間切れ（司令部も部隊も同じ）' : sameHq ? '時間切れ（残った部隊の数で比べた）' : '時間切れ（司令部の残りで比べた）', left: won ? '相手が抜けた' : '試合をやめた', timeout: '通信が止まったまま（相手の勝ち）', net: '通信が切れた（勝ち負け無し）', desync: '通信のずれで中止（勝ち負け無し）' };
    const row = (lab, a, b) => `<tr><th>${lab}</th><td>${a}</td><td>${b}</td></tr>`;
    const sd = r.sides, F = 1 - me;
    const kills = (st) => st.kills.inf + st.kills.tank + st.kills.art + st.kills.leader;
    let h = `<div class="r-card vs-card"><div class="r-ribbon ${won ? 'win' : 'lose'}"><h2 class="r-head ${won ? 'win' : 'lose'}">${won ? '勝ち' : voided ? '中止' : draw ? '引き分け' : '負け'}</h2></div>
      <p class="r-sub">オンライン対戦・${esc(WHY[r.reason] || '')}・${sec1(r.time)} 秒</p>
      <table class="vs-table"><thead><tr><th></th><td style="--c:${hexCss(this.vsInfo.colors[me])}">あなた<small>${esc(P.leaderDef.name)}</small></td><td style="--c:${hexCss(this.vsInfo.colors[F])}">相手<small>${esc(B.P[F].leaderDef.name)}</small></td></tr></thead><tbody>
      ${row('司令部の残り', Math.round(sd[me].hq * 100) + '%', Math.round(sd[F].hq * 100) + '%')}
      ${row('残った部隊', sd[me].alive + ' 体', sd[F].alive + ' 体')}
      ${row('いちばん多い部隊', sd[me].peak + ' 体', sd[F].peak + ' 体')}
      ${row('倒した数', kills(sd[me].stats) + ' 体', kills(sd[F].stats) + ' 体')}
      </tbody></table>
      <p class="small">対戦の成績：${s.vsStats.win} 勝 ${s.vsStats.lose} 敗 ${s.vsStats.draw} 分</p>
      <p class="small vs-again"></p>
      ${voided ? '' : `<div class="actions r-shares"><button class="btn btn-share" data-act="r-share">${icon('share')}シェアする</button></div>`}
      <div class="actions"><button class="btn btn-sub" data-act="vr-base">${icon('home')}台座へ</button><button class="btn btn-ok" data-act="vr-again">${icon('retry')}もう一度</button></div></div>`;
    const el = $('#result');
    el.className = 'result' + (won ? ' win' : '');
    el.innerHTML = h;
    el.hidden = false;
    this.vsAgainMark();
    const pc = (u) => Math.round(Math.max(0, u) * 100);
    if (!voided) this.prepShare(this.endShot, { stage: 'オンライン対戦', won, team: Mt.colorHex(s), hashtag: WEB?.shareInfo?.()?.hashtag, time: r.time, alive: sd[me].alive, peak: sd[me].peak,
      vs: { won, draw, my: pc(sd[me].hq), foe: pc(sd[F].hq), myAlive: sd[me].alive, foeAlive: sd[F].alive, foeLeader: B.P[F].leaderDef.name, theme: B.stage.themeName } });
    this.sheetActs = {
      'r-share': () => this.share(),
      'vr-base': () => { el.hidden = true; this.showBase(); },
      'vr-again': () => {
        if (this.vsPeerGone || this.vsSelfGone || this.vsAgainSent) return;
        this.vsAgainSent = true;
        this.vsNet?.send({ t: 'again' });
        Sfx.play('ui');
        this.vsAgainMark();
      },
    };
  }
  async makeClip() {
    if (this.clipping || !this.B || this.B.versus || !canRecord()) return;
    const B = this.B, st = this.stage, s = this.state, team = Mt.colorHex(s);
    Sfx.play('ui');
    let clip;
    try { clip = new Clip({ gfx: this.gfx, bv: this.bv, stage: st, lo: B.lo, B, team, label: this.stageLabel(st), head: B.result?.won ? '勝利！' : '撤退…' }); }
    catch (e) { console.error(e); this.toast('動画を作れませんでした'); this.bv.build(st, team); return; }
    this.clipping = clip;
    $('#result').hidden = true;
    document.body.classList.add('clip-on');
    $('#clipBar').hidden = false;
    const blob = await clip.done;
    this.clipping = null;
    document.body.classList.remove('clip-on');
    $('#clipBar').hidden = true;
    this.bv.build(st, team);
    this.bv.update(B, 0); B.ev.length = 0;
    this.bv.updateCamera(B, 1);
    $('#result').hidden = false;
    if (blob) this.openClipSheet(blob, clip.ext);
    else if (!clip.cancelled) this.toast('動画を作れませんでした');
  }
  openClipSheet(blob, ext) {
    const url = URL.createObjectURL(blob), name = `diorama-sensen.${ext}`;
    let file = null;
    try { file = new File([blob], name, { type: blob.type }); } catch (e) { file = null; }
    const canShare = file && navigator.share && navigator.canShare?.({ files: [file] });
    const W = WEB?.shareInfo?.();
    const text = `ジオラマ戦線「${this.stageLabel(this.stage)}」${this.B?.result?.won ? 'に勝った！' : ''}`;
    this.openSheet(() => `<h2 class="sh-title">動画（10 秒）</h2>
      <video class="clip-video" src="${url}" controls playsinline muted loop autoplay></video>
      <div class="actions wrap">${canShare ? `<button class="btn btn-share" data-act="cl-share">${icon('share')}シェアする</button>` : ''}<a class="btn ${canShare ? 'btn-sub' : 'btn-ok'}" href="${url}" download="${name}">${icon('save')}保存</a></div>
      <p class="small">動画は、この端末の中で作りました（音は入っていません）。縦長なので、そのままショート動画に使えます。</p>`,
    { onClose: () => { URL.revokeObjectURL(url); this.shareActs = null; } });
    this.shareActs = {
      'cl-share': async () => { try { await navigator.share({ files: [file], text: W ? `${text}\n${W.hashtag} ${W.url}` : text }); } catch (e) {   } },
    };
  }
  loop(t) {
    const dtMs = t - this.last;
    this.last = t;
    const dt = Math.min(0.1, Math.max(0, dtMs / 1000));
    this.gfx.watch(dtMs);
    if (this.clipping) {
      try {
        this.clipping.frame(dt);
        $('#clipBar .clip-prog i').style.width = `${(this.clipping.progress * 100).toFixed(1)}%`;
      } catch (e) { console.error(e); this.clipping.cancel(); }
      requestAnimationFrame((tt) => this.loop(tt));
      return;
    }
    try {
      if (this.screen === 'battle' && this.B) this.battleFrame(dt);
      else if (this.base.root) {
        this.metaT += dt;
        if (this.metaT > 1) { this.metaT = 0; this.tickMeta(); }
        this.base.update(this.state, this.now(), dt);
        if (this.screen === 'base') { this.tagT += dt; if (this.tagT > 0.05) { this.tagT = 0; this.renderTags(); } }
        else $('#tags').innerHTML = '';
      }
      this.gfx.render();
    } catch (e) { console.error(e); }
    requestAnimationFrame((tt) => this.loop(tt));
  }
  debugApi() {
    window.__ds = {
      app: this,
      get state() { return window.__ds.app.state; },
      stage: (n) => this.startStage(n),
      give: (o) => { for (const k in o) this.state.res[k] = (this.state.res[k] || 0) + o[k]; this.renderBaseHud(); this.save(); },
      hours: (h) => { this.timeOffset += h * 3600e3; this.tickMeta(); },
      win: () => {
        const B = this.B; if (!B) return;
        const g = B.stage.goal;
        for (const u of B.units) if (u.side === 1 && u.alive && u !== B.goalObj && u !== B.boss) { u.alive = false; u.deadT = B.t; }
        if (g.kind === 'flag') { B.leader.x = g.x; B.leader.z = g.z; B.leader.alive = true; }
        if (g.kind === 'hq') { B.goalObj.alive = false; B.goalObj.deadT = B.t; }
        if (g.kind === 'boss') { B.boss.alive = false; B.boss.hp = 0; B.boss.deadT = B.t; }
        if (g.kind === 'defend') B.t = 70;
      },
      setHq: (lv) => { this.state.b.hq[0] = lv; this.base.build(this.state, Mt.colorHex(this.state)); },
      clearTo: (n) => { for (let i = 1; i <= n; i++) this.state.stages[i] = { m: [true, true, true], clears: 1 }; this.state.flags.intro = true; },
    };
    window.__dsReady = true;
  }
}
let app = null;
const loadFail = (msg) => {
  const ld = document.getElementById('loading');
  if (ld) { ld.classList.remove('done'); ld.innerHTML = `<p style="max-width:80vw;text-align:center;line-height:1.7">${msg}</p>`; }
};
loadAnimals().then(() => {
  try { app = new App(); } catch (e) {
    console.error(e);
    loadFail('読みこめませんでした。<br>このブラウザでは 3D の表示（WebGL2）が使えないのかもしれません。<br>ほかのブラウザか、新しい端末で開いてください。');
  }
  window.__dsApp = DEBUG ? app : undefined;
}, (e) => {
  console.error(e);
  loadFail('どうぶつのモデルを読みこめませんでした。<br>通信できる所で、もう一度開いてください。');
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!app || !b || b.disabled) return;
  const k = b.dataset.act;
  if (k === 'color') { app.setColor(b.dataset.c); return; }
  const fn = app.sheetActs?.[k] || app.sheetActsExtra?.[k] || app.shareActs?.[k] || app.photoActs?.[k];
  if (fn && !app.acts[k]) fn(b, e);
});
