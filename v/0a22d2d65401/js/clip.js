import { createBattle, stepBattle, stateHash } from './battle.js';
import { DT } from './config.js';
export const SECONDS = 10, TAIL = 1.6, VW = 720, VH = 1280, BAND = 190;
const FONT = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
export function canRecord() {
  try { return typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function' && !!pickMime(); } catch (e) { return false; }
}
function pickMime() {
  for (const m of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    try { if (MediaRecorder.isTypeSupported?.(m)) return m; } catch (e) {   }
  }
  return '';
}
export function replayInputs(log) {
  const by = new Map();
  for (const e of log) {
    const o = by.get(e[0]) || {};
    if (typeof e[1] === 'number') { o.mx = e[1]; o.mz = e[2]; } else o.act = e[1];
    by.set(e[0], o);
  }
  return by;
}
export class Clip {
  constructor({ gfx, bv, stage, lo, B, team, label, head }) {
    this.gfx = gfx; this.bv = bv; this.B = B; this.label = label; this.head = head;
    this.inputs = replayInputs(B.log);
    this.end = B.tick;
    this.cur = { mx: 0, mz: 0 };
    this.R = createBattle(stage, lo);
    this.cancelled = false; this.ok = true;
    this.done = new Promise((res) => { this.resolve = res; });
    this.step(Math.max(0, this.end - SECONDS * 60), true);
    bv.build(stage, team);
    bv.update(this.R, 0);
    this.c = document.createElement('canvas');
    this.c.width = VW; this.c.height = VH;
    this.g = this.c.getContext('2d');
    this.team = '#' + team.toString(16).padStart(6, '0');
    this.mime = pickMime();
    this.ext = this.mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    this.chunks = [];
    const stream = this.c.captureStream(30);
    this.rec = new MediaRecorder(stream, { mimeType: this.mime, videoBitsPerSecond: 3.5e6 });
    this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); this.resolve(this.cancelled || !this.ok ? null : new Blob(this.chunks, { type: this.mime.split(';')[0] })); };
    this.acc = 0; this.tail = 0; this.t = 0;
    this.total = Math.min(SECONDS, (this.end - this.R.tick) * DT) + TAIL;
    this.draw();
    this.rec.start(250);
  }
  step(to, quiet) {
    const R = this.R;
    while (R.tick < to && R.status === 'play') {
      const e = this.inputs.get(R.tick + 1);
      if (e && 'mx' in e) this.cur = { mx: e.mx, mz: e.mz };
      stepBattle(R, e?.act ? { ...this.cur, act: e.act } : this.cur);
      if (quiet) R.ev.length = 0;
      if (R.tick === this.end && stateHash(R) !== stateHash(this.B)) this.ok = false;
    }
  }
  frame(dt) {
    if (this.finished) return true;
    const R = this.R, bv = this.bv;
    this.t += dt;
    if (R.status === 'play' && R.tick < this.end) {
      this.acc += dt * (bv.timeScale ?? 1);
      const n = Math.floor(this.acc / DT);
      this.acc -= n * DT;
      this.step(Math.min(this.end, R.tick + Math.min(n, 6)), false);
    } else this.tail += dt;
    bv.update(R, dt);
    R.ev.length = 0;
    bv.updateCamera(R, dt);
    this.gfx.render();
    this.draw();
    if (this.tail >= TAIL || this.cancelled) this.stop();
    return this.finished;
  }
  get progress() { return Math.min(1, this.t / this.total); }
  cancel() { this.cancelled = true; this.stop(); }
  stop() {
    if (this.finished) return;
    this.finished = true;
    try { this.rec.stop(); } catch (e) { this.resolve(null); }
  }
  draw() {
    const g = this.g, src = this.gfx.renderer.domElement, ih = VH - BAND + 30;
    g.fillStyle = '#1d1712'; g.fillRect(0, 0, VW, VH);
    const s = Math.max(VW / src.width, ih / src.height);
    const sw = VW / s, sh = ih / s;
    g.drawImage(src, (src.width - sw) / 2, Math.max(0, Math.min(src.height - sh, src.height * 0.55 - sh / 2)), sw, sh, 0, 0, VW, ih);
    const fade = g.createLinearGradient(0, ih - 160, 0, ih);
    fade.addColorStop(0, 'rgba(29,23,18,0)'); fade.addColorStop(1, 'rgba(29,23,18,0.92)');
    g.fillStyle = fade; g.fillRect(0, ih - 160, VW, 160);
    const by = VH - BAND;
    g.fillStyle = '#211a13'; g.fillRect(0, by, VW, BAND);
    g.fillStyle = this.team; g.fillRect(0, by - 2, VW, 6);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#fff'; g.font = `900 46px ${FONT}`; g.fillText('ジオラマ戦線', 36, by + 70);
    g.fillStyle = '#cdbb98'; g.font = `700 26px ${FONT}`; g.fillText(this.label, 38, by + 116, VW - 260);
    g.fillStyle = '#a8977a'; g.font = `700 20px ${FONT}`; g.fillText('どうぶつ小隊で、台座を塗り戻せ', 38, by + 154);
    if (this.R.status !== 'play' && this.head) {
      g.textAlign = 'right'; g.font = `900 72px ${FONT}`;
      g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#3a2a12'; g.strokeText(this.head, VW - 36, by + 108);
      g.fillStyle = '#ffe27a'; g.fillText(this.head, VW - 36, by + 108);
    }
  }
}
