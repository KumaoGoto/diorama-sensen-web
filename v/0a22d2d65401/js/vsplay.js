import { DT } from './config.js';
import { stepBattle, stateHash, forfeitVs } from './battle.js';
export const TURN = 4, DELAY = 2, MAX_DELAY = 8, HASH_EVERY = 45;
const NONE = Object.freeze({ mx: 0, mz: 0 });
const clampI = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : 0);
export function encode(inp) {
  const d = [clampI((inp.mx || 0) * 64, -64, 64), clampI((inp.mz || 0) * 64, -64, 64)];
  const a = inp.act;
  if (a?.k === 'skill') { d.push(1); if (a.x != null) d.push(clampI(a.x * 10, -700, 700), clampI(a.z * 10, -9999, 0)); }
  else if (a?.k === 'strike') d.push(2, clampI(a.x * 10, -700, 700), clampI(a.z * 10, -9999, 0));
  else if (a?.k === 'form') d.push(3, a.v === 'spread' ? 1 : 0);
  return d;
}
export function decode(d) {
  if (!Array.isArray(d)) return NONE;
  const out = { mx: clampI(d[0], -64, 64) / 64, mz: clampI(d[1], -64, 64) / 64 };
  const k = d[2];
  if (k === 1) out.act = d.length >= 5 ? { k: 'skill', x: clampI(d[3], -700, 700) / 10, z: clampI(d[4], -9999, 0) / 10 } : { k: 'skill' };
  else if (k === 2 && d.length >= 5) out.act = { k: 'strike', x: clampI(d[3], -700, 700) / 10, z: clampI(d[4], -9999, 0) / 10 };
  else if (k === 3) out.act = { k: 'form', v: d[3] === 1 ? 'spread' : 'tight' };
  return out;
}
const still = (i) => (i.act ? { mx: i.mx, mz: i.mz } : i);
export class VsPlay {
  constructor(B, side, send, rttOf = () => null) {
    this.B = B; this.side = side; this.send = send; this.rttOf = rttOf;
    this.delay = DELAY;
    this.sent = DELAY - 1;
    this.turn = 0;
    this.mine = new Map(); this.theirs = new Map();
    for (let k = 0; k < DELAY; k++) { this.mine.set(k, NONE); this.theirs.set(k, NONE); }
    this.acc = 0; this.wait = 0;
    this.myHash = new Map(); this.peerHash = new Map();
    this.desync = false;
  }
  onIn(k, d) { if (Number.isInteger(k) && k >= this.turn && k < this.turn + 600 && !this.theirs.has(k)) this.theirs.set(k, decode(d)); }
  onHash(k, h) { if (Number.isInteger(k)) { this.peerHash.set(k, String(h)); this.checkHash(k); } }
  checkHash(k) {
    const a = this.myHash.get(k), b = this.peerHash.get(k);
    if (a == null || b == null) return;
    if (a !== b) this.desync = true;
    this.myHash.delete(k); this.peerHash.delete(k);
  }
  frame(dt, readLocal) {
    const B = this.B, T = TURN * DT;
    if (B.status !== 'play' || this.desync) return 0;
    this.acc = Math.min(this.acc + dt, T * 8);
    const rtt = this.rttOf();
    if (rtt != null) this.delay = Math.max(DELAY, Math.min(MAX_DELAY, Math.ceil((rtt / 2 + 40) / (T * 1000)) + 1));
    let n = 0;
    while (this.acc >= T && n < 6 && B.status === 'play') {
      const k = this.turn, want = k + this.delay;
      if (this.sent < want) {
        const inp = readLocal();
        const d0 = encode(inp), d1 = encode({ mx: inp.mx, mz: inp.mz });
        for (let first = true; this.sent < want; first = false) {
          this.sent++;
          const d = first ? d0 : d1;
          this.mine.set(this.sent, decode(d));
          this.send({ t: 'in', k: this.sent, d });
        }
      }
      if (!this.theirs.has(k)) break;
      const a = this.mine.get(k), b = this.theirs.get(k);
      const ins = this.side === 0 ? [a, b] : [b, a];
      for (let i = 0; i < TURN && B.status === 'play'; i++) stepBattle(B, i === 0 ? ins : [still(ins[0]), still(ins[1])]);
      this.mine.delete(k); this.theirs.delete(k);
      this.turn++; this.acc -= T; n++;
      if (this.turn % HASH_EVERY === 0) {
        const h = stateHash(B);
        this.myHash.set(this.turn, h);
        this.send({ t: 'h', k: this.turn, h });
        this.checkHash(this.turn);
      }
    }
    this.wait = this.acc >= T && !this.theirs.has(this.turn) ? this.wait + dt : 0;
    return n;
  }
  forfeit() { forfeitVs(this.B, 1 - this.side); }
}
