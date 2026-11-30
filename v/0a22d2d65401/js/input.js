export class Input {
  constructor(el, { onAimMove, onAimEnd, onTap } = {}) {
    this.el = el;
    this.mx = 0; this.mz = 0;
    this.keys = new Set();
    this.pid = null; this.ox = 0; this.oy = 0; this.cx = 0; this.cy = 0;
    this.aiming = null;
    this.skipPid = null;
    this.enabled = false;
    this.cb = { onAimMove, onAimEnd, onTap };
    this.R = 56;
    this.stickEl = document.createElement('div');
    this.stickEl.className = 'stick';
    this.stickEl.innerHTML = '<i></i>';
    document.body.appendChild(this.stickEl);
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('lostpointercapture', (e) => this.up(e));
    window.addEventListener('keydown', (e) => { if (!this.enabled) return; const k = this.key(e); if (k) { this.keys.add(k); e.preventDefault(); } });
    window.addEventListener('keyup', (e) => { const k = this.key(e); if (k) this.keys.delete(k); });
    window.addEventListener('blur', () => { this.keys.clear(); this.release(); });
  }
  key(e) {
    const m = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    return m[e.code] || null;
  }
  down(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.pid != null || e.pointerId === this.skipPid) return;
    this.pid = e.pointerId;
    try { this.el.setPointerCapture(e.pointerId); } catch (err) {   }
    const r = this.el.getBoundingClientRect();
    this.ox = this.cx = e.clientX - r.left; this.oy = this.cy = e.clientY - r.top;
    this.t0 = performance.now();
    if (this.aiming) { this.cb.onAimMove?.(this.cx, this.cy); return; }
    this.stickEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    this.stickEl.classList.add('on');
    this.knob(0, 0);
  }
  move(e) {
    if (e.pointerId !== this.pid) return;
    const r = this.el.getBoundingClientRect();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const last = evs[evs.length - 1] || e;
    this.cx = last.clientX - r.left; this.cy = last.clientY - r.top;
    if (this.aiming) { this.cb.onAimMove?.(this.cx, this.cy); return; }
    let dx = this.cx - this.ox, dy = this.cy - this.oy;
    const d = Math.hypot(dx, dy);
    if (d > this.R * 1.25) { const k = (d - this.R * 1.25) / d; this.ox += dx * k; this.oy += dy * k; dx = this.cx - this.ox; dy = this.cy - this.oy; this.stickEl.style.transform = `translate(${this.ox + r.left}px, ${this.oy + r.top}px)`; }
    const m = Math.min(1, Math.hypot(dx, dy) / this.R);
    const a = Math.atan2(dy, dx);
    this.mx = m < 0.12 ? 0 : Math.cos(a) * m;
    this.mz = m < 0.12 ? 0 : Math.sin(a) * m;
    this.knob(Math.cos(a) * m * this.R, Math.sin(a) * m * this.R);
  }
  beginAim(a) {
    if (this.pid != null) { this.skipPid = this.pid; this.release(); }
    this.aiming = a;
  }
  up(e) {
    if (e.pointerId === this.skipPid) { this.skipPid = null; return; }
    if (e.pointerId !== this.pid) return;
    if (this.aiming) { this.cb.onAimEnd?.(this.cx, this.cy); this.aiming = null; }
    else if (performance.now() - this.t0 < 220 && Math.hypot(this.cx - this.ox, this.cy - this.oy) < 8) this.cb.onTap?.(this.cx, this.cy);
    this.release();
  }
  release() {
    this.pid = null; this.mx = 0; this.mz = 0;
    this.stickEl.classList.remove('on');
  }
  knob(x, y) { this.stickEl.firstChild.style.transform = `translate(${x}px, ${y}px)`; }
  read() {
    let mx = this.mx, mz = this.mz;
    if (this.keys.size) {
      let kx = 0, kz = 0;
      if (this.keys.has('l')) kx -= 1; if (this.keys.has('r')) kx += 1;
      if (this.keys.has('u')) kz -= 1; if (this.keys.has('d')) kz += 1;
      const l = Math.hypot(kx, kz);
      if (l) { mx = kx / l; mz = kz / l; }
    }
    return { mx: Math.round(mx * 64) / 64, mz: Math.round(mz * 64) / 64 };
  }
  setEnabled(v) { this.enabled = v; if (!v) { this.release(); this.keys.clear(); this.aiming = null; this.skipPid = null; } }
}
