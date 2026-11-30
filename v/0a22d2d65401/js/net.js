import { VERSUS } from './stages.js';
export const PROTO = VERSUS.ver;
export class Net {
  constructor(url, on) {
    this.url = String(url).replace(/\/+$/, '');
    this.on = on;
    this.ws = null;
    this.hello = null;
    this.done = false;
    this.lastPong = 0;
    this.timer = null;
  }
  open(mode, code, hello) {
    this.hello = hello;
    this.done = false;
    this.connect(mode === 'join' ? `mode=join&code=${encodeURIComponent(code)}` : `mode=${mode}`, mode !== 'quick');
  }
  connect(q, sayHello) {
    this.drop();
    let ws;
    try { ws = new WebSocket(`${this.url}/ws?v=${PROTO}&${q}`); } catch (e) { this.on.closed?.(0); return; }
    this.ws = ws;
    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.lastPong = Date.now();
      if (sayHello) this.send({ t: 'hello', ...this.hello });
    };
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'p') {
        this.lastPong = Date.now();
        const c = Number(m.c);
        if (Number.isFinite(c)) { let d = (Date.now() % 1e9) - c; if (d < 0) d += 1e9; if (d < 10000) this.rtt = this.rtt == null ? d : this.rtt * 0.7 + d * 0.3; }
        return;
      }
      if (m.t === 'match' && typeof m.code === 'string') { this.connect(`mode=room&code=${encodeURIComponent(m.code)}`, true); this.on.msg?.({ t: 'matched' }); return; }
      this.on.msg?.(m);
    };
    ws.onclose = (e) => { if (ws !== this.ws) return; this.ws = null; if (!this.done) this.on.closed?.(e.code); };
    ws.onerror = () => {   };
  }
  keepAlive(ms) {
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (this.done) { clearInterval(this.timer); return; } this.send({ t: 'p', c: Date.now() % 1e9 }); }, ms);
  }
  alive(ms) { return this.live && Date.now() - this.lastPong < ms; }
  send(o) {
    const ws = this.ws;
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(o)); return true; } catch (e) {   } }
    return false;
  }
  drop() {
    const ws = this.ws;
    this.ws = null;
    if (ws) { try { ws.onclose = null; ws.close(1000, 'bye'); } catch (e) {   } }
  }
  close() { this.done = true; clearInterval(this.timer); this.drop(); }
  get live() { return !!this.ws && this.ws.readyState === 1; }
}
