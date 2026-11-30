import { hypot, sin, cos, atan2, sq } from './dmath.js';
import { DT, SPEED, UNIT, counter, levelMult, FIELD_W, GATE } from './config.js';
import { gateGain, gateLabel } from './stages.js';
import { mulberry32 } from './rng.js';
import { leaderById } from './leaders.js';
const ORDER = { tank: 0, inf: 1, art: 2 };
const FORM = { tight: { per: 6, gap: 0.78, lat: 0.78 }, spread: { per: 5, gap: 1.35, lat: 1.45 } };
const CELL = 3;
function newPlayer(side, lo, fwd) {
  const ld = leaderById(lo.leader);
  const lv = lo.levels || { inf: 1, tank: 1, art: 1 };
  const paint = 1 + (lo.paint || 0);
  const atkBonus = 1 + (lo.skillAtk || 0);
  const P = {
    side, lo, fwd, back: -fwd, leaderDef: ld, leader: null, trail: [], formation: lo.formation || 'tight',
    skill: { charge: 0.5, rate: 1 / ld.charge }, strike: { charge: 0.4, rate: 1 / 24 },
    stats: { kills: { inf: 0, tank: 0, art: 0, boss: 0, hq: 0, leader: 0 }, rescued: 0, skills: 0, strikes: 0, peak: 0, gate: 0, gates: 0 },
    leaderFell: false, mods: { paint, atkBonus, lv }, _lz: 0,
  };
  let c = 0, s = 0;
  for (const t of ['inf', 'tank', 'art']) { const k = (lo.units?.[t] || 0) * UNIT[t].cost; c += k; s += k * levelMult(lv[t] || 1); }
  P.scale = (c ? s / c : 1) * paint * atkBonus;
  P.carryCost = c;
  return P;
}
function baseBattle(stage, rnd) {
  return {
    stage, rnd, t: 0, tick: 0, status: 'play', ev: [], units: [], dead: [], proj: [], zones: [], blisters: [], nextId: 1,
    waveIdx: 0, goalObj: null, boss: null, result: null, log: [], P: [], groups: [], bigs: [], versus: false,
  };
}
function buildObstacles(B, stage) {
  B.obs = [];
  for (const o of stage.obstacles) {
    if (o.kind === 'wall' || o.kind === 'fence' || o.kind === 'sandbag') {
      const n = Math.max(2, Math.round(o.len / 0.55));
      for (let k = 0; k <= n; k++) {
        const d = -o.len / 2 + (k * o.len) / n;
        B.obs.push({ x: o.x + cos(o.rot) * d, z: o.z - sin(o.rot) * d, r: 0.32 });
      }
    } else B.obs.push({ x: o.x, z: o.z, r: o.r * 0.85 });
  }
  B.obsGrid = new Map();
  for (const o of B.obs) {
    const x0 = Math.floor((o.x - o.r) / CELL), x1 = Math.floor((o.x + o.r) / CELL), z0 = Math.floor((o.z - o.r) / CELL), z1 = Math.floor((o.z + o.r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 1000 + j; if (!B.obsGrid.has(k)) B.obsGrid.set(k, []); B.obsGrid.get(k).push(o); }
  }
}
function placeSquad(B, P, start) {
  const lo = P.lo;
  const types = [];
  for (const t of ['tank', 'inf', 'art']) for (let k = 0; k < (lo.units?.[t] || 0); k++) types.push(t);
  const per = 8, rows = Math.ceil(types.length / per);
  const sz = P.back > 0 ? Math.min(start.z, -(rows * 0.72 + 2.2)) : Math.max(start.z, -B.stage.L + (rows * 0.72 + 2.2));
  const sx = start.x;
  P.leader = addUnit(B, P.side, 'leader', sx, sz);
  P.leader.face = P.leader.aim = P.fwd < 0 ? Math.PI : 0;
  P.start = start;
  P.startZ = sz;
  for (let k = 0; k < 30; k++) P.trail.push({ x: sx, z: P.back > 0 ? sz + k * 0.35 : sz - k * 0.35 });
  types.forEach((t, k) => {
    const row = Math.floor(k / per), col = k % per;
    const u = addUnit(B, P.side, t, sx + (col - (per - 1) / 2) * 0.72, P.back > 0 ? sz + 1.3 + row * 0.72 : sz - 1.3 - row * 0.72);
    if (P.fwd > 0) u.face = u.aim = 0;
  });
}
export function createBattle(stage, lo) {
  const rnd = mulberry32((stage.seed ^ 0x9e3779b9) >>> 0);
  const B = baseBattle(stage, rnd);
  B.lo = lo;
  B.enemyMult = stage.enemyMult;
  const P = newPlayer(0, lo, -1);
  B.P = [P];
  aliasPlayer(B, P);
  buildObstacles(B, stage);
  placeSquad(B, P, stage.start);
  B.startZ = P.startZ;
  for (const u of B.units) pushOut(B, u);
  for (const e of stage.enemies) addUnit(B, 1, e.type, e.x, e.z, { group: e.group });
  B.groups = stage.groups.map((g) => ({ ...g, state: 'idle' }));
  for (const u of B.units) if (u.side === 1 && u.group >= 0) { const g = B.groups[u.group]; g.spread = Math.max(g.spread || 0, hypot(u.x - g.x, u.z - g.z)); }
  for (const bl of stage.blisters) B.blisters.push({ ...bl, open: false, t: 0 });
  B.gates = (stage.gates || []).map((g) => ({ ...g, used: false, pick: -1, gain: 0, best: false }));
  for (const g of B.gates) if (g.z >= P.leader.z - 0.3) { g.used = true; g.skip = true; }
  P._lz = P.leader.z;
  const g = stage.goal;
  if (g?.kind === 'hq') B.goalObj = addUnit(B, 1, 'hq', g.x, g.z, { hp: g.hp });
  if (g?.kind === 'defend') {
    const hp = g.hp * (P.leaderDef.id === 'goro' ? 1.2 : 1);
    B.goalObj = addUnit(B, 0, 'flag', g.x, g.z, { hp });
  }
  if (g?.kind === 'boss') {
    B.boss = addUnit(B, 1, 'boss', g.x, g.z, { hp: g.hp, kind: g.boss });
    B.boss.state = 'idle';
  }
  B.bigs = [B.boss, B.goalObj];
  P.stats.peak = followers(B).length;
  return B;
}
export function createVersus(stage, los) {
  const rnd = mulberry32((stage.seed ^ 0x9e3779b9) >>> 0);
  const B = baseBattle(stage, rnd);
  B.versus = true;
  B.enemyMult = 1;
  B.P = [newPlayer(0, los[0], -1), newPlayer(1, los[1], 1)];
  aliasPlayer(B, B.P[0]);
  buildObstacles(B, stage);
  for (const P of B.P) placeSquad(B, P, stage.starts[P.side]);
  for (const u of B.units) pushOut(B, u);
  for (const bl of stage.blisters) B.blisters.push({ ...bl, open: false, t: 0 });
  B.gates = (stage.gates || []).map((g) => ({ ...g, used: false, pick: -1, gain: 0, best: false, by: -1 }));
  for (const P of B.P) P._lz = P.leader.z;
  B.hqs = stage.hqs.map((h, side) => addUnit(B, side, 'hq', h.x, h.z, { hp: h.hp, atk: h.atk, range: h.range, cd: h.cd, tower: true }));
  B.bigs = B.hqs.slice();
  for (const P of B.P) P.stats.peak = followers(B, P.side).length;
  return B;
}
function aliasPlayer(B, P) {
  for (const k of ['leaderDef', 'trail', 'skill', 'strike', 'stats', 'mods', 'scale', 'carryCost']) B[k] = P[k];
  for (const k of ['leader', 'formation', 'leaderFell']) Object.defineProperty(B, k, { get: () => P[k], set: (v) => { P[k] = v; }, enumerable: true, configurable: true });
}
function addUnit(B, side, type, x, z, o = {}) {
  const def = UNIT[type] || { hp: 100, atk: 0, range: 0, minRange: 0, cd: 1, speed: 0, splash: 0, r: 1 };
  const P = B.P[side];
  let hpM = 1, atkM = 1, rangeM = 1, spdM = 1;
  if (P && type !== 'flag' && type !== 'hq') {
    const ld = P.leaderDef;
    const lvl = type === 'leader' ? Math.max(P.mods.lv.inf || 1, 1) : (P.mods.lv[type] || 1);
    hpM = levelMult(lvl) * P.mods.paint;
    atkM = levelMult(lvl) * P.mods.paint * P.mods.atkBonus;
    if (type === 'leader') { hpM *= 1.5; atkM *= 1.3; }
    if (ld.id === 'hachi' && type === 'inf') spdM = 1.1;
    if (ld.id === 'moku' && type === 'art') rangeM = 1.15;
    if (ld.id === 'rin' && type === 'tank') hpM *= 1.15;
    if (ld.id === 'yuki' && type === 'leader') rangeM = 1.3;
  } else if (side === 1 && !B.versus) {
    hpM = atkM = B.enemyMult;
    spdM = 0.85;
  }
  const r = type === 'hq' ? 1.9 : type === 'flag' ? 0.9 : type === 'boss' ? (o.kind === 'railGun' ? 2.4 : o.kind === 'airship' ? 2.0 : 2.1) : def.r;
  const hp = o.hp ?? def.hp * hpM;
  const u = {
    id: B.nextId++, side, type, x, z, px: x, pz: z, hp, maxHp: hp, atk: o.atk ?? def.atk * atkM, range: o.range ?? def.range * rangeM,
    minRange: def.minRange, cdMax: o.cd ?? def.cd, cd: B.rnd() * (o.cd ?? def.cd), speed: def.speed * SPEED * spdM, splash: def.splash, r,
    alive: true, face: side === 0 ? Math.PI : 0, aim: side === 0 ? Math.PI : 0, target: null, retarget: B.rnd() * 0.3,
    conv: 0, flash: 0, shield: 0, buffSpd: 0, invuln: 0, group: o.group ?? -1, kind: o.kind, moving: 0, walk: B.rnd() * 6,
    static: type === 'hq' || type === 'flag', tower: !!o.tower,
  };
  B.units.push(u);
  return u;
}
export const followers = (B, side = 0) => B.units.filter((u) => u.side === side && u.alive && u.type !== 'leader' && u.type !== 'flag' && u.type !== 'hq');
function buildGrid(B) {
  const g = new Map();
  for (const u of B.units) {
    if (!u.alive) continue;
    const k = Math.floor(u.x / CELL) * 1000 + Math.floor(u.z / CELL);
    let a = g.get(k);
    if (!a) g.set(k, (a = []));
    a.push(u);
  }
  B.grid = g;
}
function near(B, x, z, r, cb) {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
    const a = B.grid.get(i * 1000 + j);
    if (a) for (const u of a) cb(u);
  }
}
function pushOut(B, u) {
  const st = B.stage;
  const W = FIELD_W / 2;
  const x0 = Math.floor((u.x - u.r) / CELL), x1 = Math.floor((u.x + u.r) / CELL), z0 = Math.floor((u.z - u.r) / CELL), z1 = Math.floor((u.z + u.r) / CELL);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
    const a = B.obsGrid.get(i * 1000 + j);
    if (!a) continue;
    for (const o of a) {
      const dx = u.x - o.x, dz = u.z - o.z, d = hypot(dx, dz), m = o.r + u.r;
      if (d < m) {
        if (d < 1e-4) { u.x += m; continue; }
        u.x = o.x + (dx / d) * m; u.z = o.z + (dz / d) * m;
      }
    }
  }
  if (u.type === 'boss' && u.kind === 'airship') { u.x = Math.max(-W + 1, Math.min(W - 1, u.x)); return; }
  for (const b of st.bands) {
    if (u.z < b.z0 + u.r && u.z > b.z1 - u.r) {
      const inGap = b.gaps.some((g) => u.x > g.x0 + u.r * 0.6 && u.x < g.x1 - u.r * 0.6);
      if (!inGap) {
        const toTop = b.z0 + u.r - u.z, toBot = u.z - (b.z1 - u.r);
        let bestGap = null, gd = 1e9;
        for (const g of b.gaps) { const cx = Math.max(g.x0 + u.r, Math.min(g.x1 - u.r, u.x)); const d = Math.abs(cx - u.x); if (d < gd) { gd = d; bestGap = cx; } }
        const m = Math.min(toTop, toBot);
        if (gd < m && bestGap != null) u.x = bestGap;
        else if (toTop < toBot) u.z = b.z0 + u.r; else u.z = b.z1 - u.r;
      }
    }
  }
  if (st.sea) {
    if (st.sea.side < 0 && u.x < st.sea.x + u.r) u.x = st.sea.x + u.r;
    if (st.sea.side > 0 && u.x > st.sea.x - u.r) u.x = st.sea.x - u.r;
  }
  u.x = Math.max(-W + u.r, Math.min(W - u.r, u.x));
  u.z = Math.max(-st.L + u.r, Math.min(-u.r, u.z));
}
function moveToward(B, u, tx, tz, spd) {
  const dx = tx - u.x, dz = tz - u.z, d = hypot(dx, dz);
  if (d < 0.05) { u.moving = 0; return; }
  const step = Math.min(d, spd * DT);
  u.x += (dx / d) * step; u.z += (dz / d) * step;
  u.moving = step / DT;
  u.face = atan2(-dx, -dz);
}
function slots(B, P) {
  const f = FORM[P.formation];
  const fs = followers(B, P.side).filter((u) => u.conv <= 0).sort((a, b) => ORDER[a.type] - ORDER[b.type] || a.id - b.id);
  const tr = P.trail;
  const rows = Math.ceil(fs.length / f.per);
  const need = 1.4 + rows * f.gap;
  const rowPos = [];
  let acc = 0, k = 1;
  for (let r = 0; r < rows; r++) {
    const s = 1.4 + r * f.gap;
    while (k < tr.length && acc + hypot(tr[k].x - tr[k - 1].x, tr[k].z - tr[k - 1].z) < s) { acc += hypot(tr[k].x - tr[k - 1].x, tr[k].z - tr[k - 1].z); k++; }
    if (k >= tr.length) {
      const last = tr[tr.length - 1], prev = tr[Math.max(0, tr.length - 2)];
      let dx = last.x - prev.x, dz = last.z - prev.z, dl = hypot(dx, dz) || 1;
      if (dl < 0.01) { dx = 0; dz = P.back; dl = 1; }
      const extra = s - acc;
      rowPos.push({ x: last.x + (dx / dl) * extra, z: last.z + (dz / dl) * extra, tx: dx / dl, tz: dz / dl });
    } else {
      const a = tr[k - 1], b = tr[k];
      const seg = hypot(b.x - a.x, b.z - a.z) || 1, t = (s - acc) / seg;
      rowPos.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / seg, tz: (b.z - a.z) / seg });
    }
  }
  fs.forEach((u, i) => {
    const r = Math.floor(i / f.per), c = i % f.per;
    const inRow = Math.min(f.per, fs.length - r * f.per);
    const p = rowPos[r];
    const lat = (c - (inRow - 1) / 2) * f.lat;
    u.sx = p.x + -p.tz * lat; u.sz = p.z + p.tx * lat;
    let bi = 0, bd = 1e9;
    for (let k2 = 0; k2 < tr.length; k2 += 2) { const d = sq(tr[k2].x - u.x) + sq(tr[k2].z - u.z); if (d < bd) { bd = d; bi = k2; } }
    const bp = tr[Math.max(0, bi - 5)];
    u.bx = bp.x; u.bz = bp.z;
  });
  let len = 0;
  for (let i = 1; i < tr.length; i++) { len += hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z); if (len > need + 6) { tr.length = i + 1; break; } }
}
function pickTarget(B, u) {
  let best = null, bs = 1e9;
  const R = u.range + 1;
  near(B, u.x, u.z, R, (v) => {
    if (v.side === u.side || !v.alive || v.conv > 0) return;
    const d = hypot(v.x - u.x, v.z - u.z) - v.r * 0.6;
    if (d > u.range || d < u.minRange) return;
    const m = counter(u.type === 'leader' ? 'none' : u.type, v.type);
    const s = d * (m > 1.1 ? 0.65 : m < 0.9 ? 1.35 : 1) + (v.type === 'flag' && u.side === 1 ? -3 : 0);
    if (s < bs) { bs = s; best = v; }
  });
  for (const v of B.bigs) {
    if (!v || !v.alive || v.side === u.side) continue;
    const d = hypot(v.x - u.x, v.z - u.z) - v.r;
    if (d <= u.range && d >= u.minRange && d < bs) { bs = d; best = v; }
  }
  return best;
}
function hurt(B, v, dmg, from) {
  if (!v.alive || v.invuln > 0 || v.conv > 0) return;
  if (v.shield > 0) dmg *= 0.5;
  const P = B.P[v.side];
  if (P && B.stage.type === 'defend' && P.leaderDef.id === 'goro') dmg *= 0.9;
  if (B.versus && v.type === 'hq' && B.late) dmg *= VS.lateDmg;
  v.hp -= dmg;
  v.flash = 1;
  if (v.side === 1 && v.group >= 0) { const g = B.groups[v.group]; if (g) g.state = 'engage'; }
  if (v.hp <= 0) kill(B, v, from);
}
function kill(B, v, from) {
  v.alive = false; v.hp = 0; v.deadT = B.t;
  v.fallDir = from ? atan2(v.x - from.x, v.z - from.z) : B.rnd() * 6.28;
  B.ev.push({ k: 'die', u: v });
  const key = v.type === 'boss' ? 'boss' : v.type === 'hq' ? 'hq' : v.type;
  if (!B.versus) {
    if (v.side === 1 && B.stats.kills[key] != null) B.stats.kills[key]++;
  } else if (from && from.side !== v.side && B.P[from.side]) {
    const k = B.P[from.side].stats.kills;
    if (k[key] != null) k[key]++;
  }
  if (v.type === 'leader') {
    const P = B.P[v.side];
    if (P) P.leaderFell = true;
    v.respawn = B.versus ? 4 : 3;
    B.ev.push({ k: 'leaderDown', side: v.side });
  }
}
function splash(B, side, x, z, r, dmg, atkType, from) {
  near(B, x, z, r + 2.5, (v) => {
    if (v.side === side || !v.alive) return;
    const d = hypot(v.x - x, v.z - z) - v.r * 0.5;
    if (d > r) return;
    let m = (1 - 0.65 * Math.max(0, d) / r) * counter(atkType, v.type);
    const P = B.P[v.side];
    if (P && v.type !== 'leader' && v.type !== 'flag' && v.type !== 'hq') m *= P.formation === 'tight' ? 1.2 : 0.6;
    hurt(B, v, dmg * m, from);
  });
  for (const v of B.bigs) {
    if (!v || !v.alive || v.side === side) continue;
    if (hypot(v.x - x, v.z - z) < r + v.r) hurt(B, v, dmg * 0.8, from);
  }
}
function fire(B, u, v) {
  const P = B.P[u.side];
  const tight = P && P.formation === 'tight' && u.type !== 'leader' && u.type !== 'hq' ? 1.15 : 1;
  const dmg = u.atk * tight;
  u.aim = atan2(-(v.x - u.x), -(v.z - u.z));
  if (u.type === 'inf' || u.type === 'leader' || u.type === 'hq') {
    hurt(B, v, dmg * counter(u.type === 'inf' ? 'inf' : 'none', v.type), u);
    B.ev.push({ k: 'shot', id: u.id, x: u.x, z: u.z, tx: v.x, tz: v.z, side: u.side, big: u.type !== 'inf', tower: u.type === 'hq' });
  } else if (u.type === 'tank') {
    const d = hypot(v.x - u.x, v.z - u.z);
    B.proj.push({ kind: 'shell', side: u.side, x: u.x, z: u.z, sx: u.x, sz: u.z, tx: v.x, tz: v.z, t: 0, T: Math.max(0.08, d / 24), dmg, r: u.splash, atkType: 'tank', from: u });
    B.ev.push({ k: 'cannon', id: u.id, x: u.x, z: u.z, side: u.side });
  } else if (u.type === 'art') {
    const spread = P ? 0.9 : 1.8;
    B.proj.push({ kind: 'arty', side: u.side, x: u.x, z: u.z, sx: u.x, sz: u.z, tx: v.x + (B.rnd() - 0.5) * spread, tz: v.z + (B.rnd() - 0.5) * spread, t: 0, T: 1.15, dmg, r: u.splash, atkType: 'art', from: u });
    B.ev.push({ k: 'arty', id: u.id, x: u.x, z: u.z, side: u.side });
  }
}
export function stepBattle(B, inp = {}) {
  if (B.status !== 'play') return;
  B.t += DT; B.tick++;
  for (const P of B.P) stepPlayer(B, P, (B.versus ? inp[P.side] : inp) || {});
  const st = B.stage;
  while (B.waveIdx < st.waves.length && B.t >= st.waves[B.waveIdx].t) {
    const w = st.waves[B.waveIdx++];
    const gid = B.groups.length;
    B.groups.push({ id: gid, x: 0, z: -st.L + 4, mode: 'advance', aggro: 99, state: 'engage' });
    for (const e of w.units) { const u = addUnit(B, 1, e.type, e.x, e.z, { group: gid }); u.wave = true; }
    B.ev.push({ k: 'wave', n: B.waveIdx, of: st.waves.length });
  }
  if (B.versus && !B.late && B.t >= st.timeLimit - VS.late) { B.late = true; B.ev.push({ k: 'late' }); }
  if (B.versus && B.tick % VS_EVERY === 0) for (const P of B.P) {
    const tr = P.trail, e = P.leader.alive ? tr[tr.length - 1] : P.start;
    reinforce(B, P, VS_REINF, e.x, e.z);
  }
  if (B.tick % 6 === 0) for (const P of B.P) slots(B, P);
  buildGrid(B);
  for (const g of B.groups) {
    if (g.state !== 'idle') continue;
    let seen = false;
    const R = g.aggro + (g.spread || 0);
    near(B, g.x, g.z, R, (v) => { if (v.side === 0 && v.alive && hypot(v.x - g.x, v.z - g.z) < R) seen = true; });
    if (seen) { g.state = 'engage'; B.ev.push({ k: 'alert', x: g.x, z: g.z }); }
  }
  for (const u of B.units) {
    if (!u.alive || u.type === 'leader') continue;
    if (u.flash > 0) u.flash = Math.max(0, u.flash - DT * 6);
    if (u.conv > 0) { u.conv -= DT; continue; }
    if (u.shield > 0) u.shield -= DT;
    if (u.buffSpd > 0) u.buffSpd -= DT;
    if (u.static) continue;
    if (u.type === 'boss') { stepBoss(B, u); continue; }
    if (B.P[u.side]) {
      if (u.sx != null) {
        const d = hypot(u.sx - u.x, u.sz - u.z);
        let sp = u.speed * (d > 1.6 ? 1.6 : d > 0.6 ? 1.15 : 0.8) * (u.buffSpd > 0 ? 1.3 : 1);
        if (u.target && u.cd < 0.3) sp *= 0.8;
        const far = d > 2.2 && u.bx != null && hypot(u.bx - u.x, u.bz - u.z) > 0.3;
        if (far) moveToward(B, u, u.bx, u.bz, sp);
        else if (d > 0.12) moveToward(B, u, u.sx, u.sz, sp); else u.moving = 0;
      }
    } else {
      const g = B.groups[u.group];
      if (g && g.state === 'engage') enemyMove(B, u, g);
      else u.moving = 0;
    }
  }
  for (const u of B.units) {
    if (!u.alive || u.static || u.conv > 0) continue;
    near(B, u.x, u.z, u.r + 0.8, (v) => {
      if (v === u || !v.alive || v.id < u.id && !v.static) return;
      const dx = u.x - v.x, dz = u.z - v.z, d = hypot(dx, dz), m = u.r + v.r;
      if (d >= m || d < 1e-5) return;
      const push = (m - d) * 0.5;
      if (v.static || v.type === 'boss') { u.x += (dx / d) * push * 2; u.z += (dz / d) * push * 2; }
      else if (u.type === 'boss') { v.x -= (dx / d) * push * 2; v.z -= (dz / d) * push * 2; }
      else { u.x += (dx / d) * push; u.z += (dz / d) * push; v.x -= (dx / d) * push; v.z -= (dz / d) * push; }
    });
  }
  for (const u of B.units) if (u.alive && !u.static && u.type !== 'boss') pushOut(B, u);
  if (B.boss?.alive) pushOut(B, B.boss);
  buildGrid(B);
  for (const u of B.units) {
    if (!u.alive || u.conv > 0 || u.atk <= 0 || u.type === 'boss' || (u.static && (!u.tower || B.late))) continue;
    u.cd -= DT; u.retarget -= DT;
    if (u.target && (!u.target.alive || hypot(u.target.x - u.x, u.target.z - u.z) - u.target.r * 0.6 > u.range)) u.target = null;
    if (!u.target && u.retarget <= 0) { u.target = pickTarget(B, u); u.retarget = 0.25; }
    if (u.target) u.aim = atan2(-(u.target.x - u.x), -(u.target.z - u.z));
    if (u.cd <= 0 && u.target) { fire(B, u, u.target); u.cd = u.cdMax * (0.9 + B.rnd() * 0.2); }
  }
  for (const p of B.proj) {
    p.t += DT;
    const k = Math.max(0, Math.min(1, p.t / p.T));
    p.x = p.sx + (p.tx - p.sx) * k; p.z = p.sz + (p.tz - p.sz) * k;
    p.y = p.kind === 'arty' || p.kind === 'strike' ? sin(k * Math.PI) * (p.kind === 'strike' ? 0 : 5) + (p.kind === 'strike' ? (1 - k) * 14 : 0) : 0.55;
    if (p.t >= p.T) {
      p.done = true;
      splash(B, p.side, p.tx, p.tz, p.r, p.dmg, p.atkType, p.from);
      B.ev.push({ k: 'boom', x: p.tx, z: p.tz, r: p.r, big: p.kind !== 'shell' });
    }
  }
  if (B.proj.some((p) => p.done)) B.proj = B.proj.filter((p) => !p.done);
  for (const zn of B.zones) {
    zn.t += DT;
    if (zn.t >= zn.T) {
      zn.done = true;
      if (zn.mark) continue;
      splash(B, zn.side, zn.x, zn.z, zn.r, zn.dmg, 'none', B.boss);
      B.ev.push({ k: 'boom', x: zn.x, z: zn.z, r: zn.r, big: true });
    }
  }
  if (B.zones.some((z) => z.done)) B.zones = B.zones.filter((z) => !z.done);
  if (B.tick % 30 === 0) {
    const keep = [];
    for (const u of B.units) {
      if (u.alive || u.type === 'leader' || u === B.boss || u === B.goalObj || u.type === 'hq') keep.push(u);
      else B.dead.push(u);
    }
    B.units = keep;
    if (B.dead.length > 400) B.dead.splice(0, B.dead.length - 400);
  }
  for (const P of B.P) P.stats.peak = Math.max(P.stats.peak, followers(B, P.side).length);
  if (B.versus) checkEndVs(B); else checkEnd(B);
}
function stepPlayer(B, P, inp) {
  const L = P.leader;
  const mx = inp.mx || 0, mz = inp.mz || 0;
  if (inp.mx !== P._lmx || inp.mz !== P._lmz) { B.log.push(B.versus ? [B.tick, P.side, mx, mz] : [B.tick, mx, mz]); P._lmx = inp.mx; P._lmz = inp.mz; }
  if (inp.act) { B.log.push(B.versus ? [B.tick, P.side, inp.act] : [B.tick, inp.act]); doAction(B, inp.act, P); }
  P.skill.charge = Math.min(1, P.skill.charge + P.skill.rate * DT);
  P.strike.charge = Math.min(1, P.strike.charge + P.strike.rate * DT);
  if (L.flash > 0) L.flash = Math.max(0, L.flash - DT * 6);
  if (L.shield > 0) L.shield -= DT;
  if (L.alive) {
    if (L.dash > 0) {
      L.dash -= DT;
      const sp = L.speed * 3.4;
      L.x += L.dashX * sp * DT; L.z += L.dashZ * sp * DT;
      L.moving = sp;
      near(B, L.x, L.z, 1.6, (v) => { if (v.side !== L.side && v.alive && !v.hitByDash && v.type !== 'boss' && v.type !== 'hq') { v.hitByDash = true; hurt(B, v, 26 * P.scale, L); } });
      if (B.boss && B.boss.alive && hypot(B.boss.x - L.x, B.boss.z - L.z) < B.boss.r + 1 && !B.boss.hitByDash) { B.boss.hitByDash = true; hurt(B, B.boss, 40 * P.scale, L); }
    } else {
      const m = hypot(mx, mz);
      if (m > 0.05) {
        const k = Math.min(1, m);
        L.x += (mx / m) * k * L.speed * DT; L.z += (mz / m) * k * L.speed * DT;
        L.face = atan2(-mx, -mz);
        L.moving = k * L.speed;
        L.lastDir = [mx / m, mz / m];
      } else L.moving = 0;
    }
    pushOut(B, L);
    const tr = P.trail;
    if (hypot(L.x - tr[0].x, L.z - tr[0].z) > 0.3) tr.unshift({ x: L.x, z: L.z });
    if (L.invuln > 0) L.invuln -= DT;
  } else {
    L.respawn -= DT;
    if (L.respawn <= 0) {
      const fs = followers(B, P.side);
      let x = P.start.x, z = P.start.z;
      if (B.versus && !fs.length) {
        reinforce(B, P, VS_RESERVE, x, z);
      } else if (fs.length) {
        x = 0; z = P.fwd < 0 ? -1e9 : 1e9;
        for (const f of fs) { x += f.x; if (P.fwd < 0 ? f.z > z : f.z < z) z = f.z; }
        x /= fs.length;
      }
      L.alive = true; L.hp = L.maxHp; L.x = x; L.z = z; L.invuln = 2; L.dash = 0;
      pushOut(B, L);
      P.trail.length = 0;
      for (let k = 0; k < 20; k++) P.trail.push({ x: L.x, z: P.back > 0 ? L.z + k * 0.35 : L.z - k * 0.35 });
      B.ev.push({ k: 'leaderUp', x: L.x, z: L.z, side: P.side });
    }
  }
  for (const bl of B.blisters) {
    if (bl.open || !L.alive) continue;
    if (hypot(bl.x - L.x, bl.z - L.z) < 1.5) openBlister(B, bl, P);
  }
  if (L.alive) {
    for (const g of B.gates) {
      if (g.used || !(P.fwd < 0 ? P._lz > g.z && L.z <= g.z : P._lz < g.z && L.z >= g.z)) continue;
      g.used = true;
      const [a, b] = g.opts;
      if (L.x < a.x0 - 0.4 || L.x > b.x1 + 0.4) continue;
      g.pick = L.x < (a.x1 + b.x0) / 2 ? 0 : 1;
      g.by = P.side;
      passGate(B, g, g.opts[g.pick], P);
    }
    P._lz = L.z;
  }
}
function enemyMove(B, u, g) {
  if (u.retarget <= 0 || !u.chase || !u.chase.alive) {
    let best = null, bd = 1e9;
    const R = g.mode === 'advance' ? 12 : 30;
    near(B, u.x, u.z, R, (v) => { if (v.side === 0 && v.alive && v.conv <= 0) { const d = hypot(v.x - u.x, v.z - u.z); if (d < bd) { bd = d; best = v; } } });
    if (!best && g.mode === 'advance' && B.goalObj?.alive) best = B.goalObj;
    if (!best && g.mode !== 'advance') {
      if (B.leader.alive) best = B.leader;
    }
    u.chase = best;
  }
  const v = u.chase;
  if (!v) { u.moving = 0; return; }
  const d = hypot(v.x - u.x, v.z - u.z) - v.r * 0.6;
  const sp = u.speed;
  if (u.type === 'art' && d < u.minRange + 1) {
    moveToward(B, u, u.x - (v.x - u.x), u.z - (v.z - u.z), sp * 0.8);
  } else if (d > u.range * 0.85) moveToward(B, u, v.x, v.z, sp);
  else u.moving = 0;
}
function openBlister(B, bl, P) {
  bl.open = true; bl.t = B.t; bl.by = P.side;
  const extra = P.leaderDef.id === 'mio' ? 1.3 : 1;
  const list = [];
  for (const t of bl.units) list.push(t);
  const nInf = bl.units.filter((t) => t === 'inf').length;
  for (let k = 0; k < Math.round(nInf * (extra - 1)); k++) list.push('inf');
  let cost = followers(B, P.side).reduce((s, u) => s + UNIT[u.type].cost, 0);
  const cap = Math.max(10, P.carryCost * 2);
  let k = 0;
  for (const t of list) {
    if (cost + UNIT[t].cost > cap) break;
    cost += UNIT[t].cost;
    const a = (k / Math.max(1, list.length)) * Math.PI * 2, rr = 0.4 + (k % 3) * 0.35;
    const u = addUnit(B, P.side, t, bl.x + cos(a) * rr, bl.z + sin(a) * rr);
    u.conv = 0.9 + k * 0.03; u.convMax = u.conv;
    k++;
  }
  P.stats.rescued += k;
  B.ev.push({ k: 'blister', x: bl.x, z: bl.z, n: k, full: k < list.length, side: P.side });
}
function passGate(B, g, o, P) {
  const fs = followers(B, P.side);
  const inf = fs.filter((u) => u.type === 'inf');
  const room = Math.max(0, GATE.cap(P.carryCost) - fs.length);
  const n = gateGain(o, inf.length, inf.length + room);
  const alt = gateGain(g.opts[1 - g.pick], inf.length, inf.length + room);
  g.gain = n; g.best = n >= alt;
  const cx = (o.x0 + o.x1) / 2;
  if (n > 0) {
    for (let k = 0; k < n; k++) {
      const a = B.rnd() * Math.PI, rr = 0.35 + B.rnd() * 1.2;
      const u = addUnit(B, P.side, 'inf', cx + cos(a) * rr, P.back > 0 ? g.z + 0.5 + sin(a) * rr * 0.8 : g.z - 0.5 - sin(a) * rr * 0.8);
      u.conv = 0.45 + k * 0.01; u.convMax = u.conv;
      pushOut(B, u);
    }
  } else if (n < 0) {
    const list = inf.map((u) => [hypot(u.x - cx, u.z - g.z), u]).sort((p, q) => p[0] - q[0]);
    for (let k = 0; k < -n && k < list.length; k++) { const u = list[k][1]; u.grayed = true; kill(B, u, null); }
  }
  P.stats.gate += n; P.stats.gates++;
  B.ev.push({ k: 'gate', x: cx, z: g.z, op: o.op, v: o.v, n, label: gateLabel(o), good: o.op === 'add' || o.op === 'mul', side: P.side });
}
export const VS_AIM = 14;
function aimIn(B, P, a) {
  if (!B.versus || a.x == null || a.z == null) return a;
  const L = P.leader, dx = a.x - L.x, dz = a.z - L.z, d = hypot(dx, dz);
  return d <= VS_AIM ? a : { ...a, x: L.x + (dx / d) * VS_AIM, z: L.z + (dz / d) * VS_AIM };
}
function doAction(B, a, P) {
  const L = P.leader;
  a = aimIn(B, P, a);
  if (a.k === 'form') { P.formation = a.v === 'spread' ? 'spread' : 'tight'; B.ev.push({ k: 'form', v: P.formation, side: P.side }); return; }
  if (a.k === 'strike') {
    if (P.strike.charge < 1) return;
    P.strike.charge = 0; P.stats.strikes++;
    for (let i = 0; i < 4; i++) {
      const x = a.x + (B.rnd() - 0.5) * 2.4, z = a.z + (B.rnd() - 0.5) * 2.4;
      B.proj.push({ kind: 'strike', side: P.side, sx: x, sz: z, x, z, tx: x, tz: z, t: -i * 0.18, T: 0.9, dmg: 30 * P.scale, r: 2.4, atkType: 'none', from: L });
    }
    B.zones.push({ x: a.x, z: a.z, r: 3, t: 0, T: 1.4, dmg: 0, side: P.side, mark: true });
    B.ev.push({ k: 'strike', x: a.x, z: a.z, side: P.side });
    return;
  }
  if (a.k !== 'skill' || P.skill.charge < 1 || !L.alive) return;
  const id = P.leaderDef.id;
  P.skill.charge = 0; P.stats.skills++;
  B.ev.push({ k: 'skill', id, x: L.x, z: L.z, side: P.side });
  if (id === 'hachi') {
    const d = L.lastDir || [0, P.fwd];
    L.dash = 0.42; L.dashX = d[0]; L.dashZ = d[1]; L.invuln = 0.6;
    for (const u of B.units) { u.hitByDash = false; if (u.side === P.side && u.type === 'inf') u.buffSpd = 5; }
  } else if (id === 'moku') {
    const x = a.x ?? L.x, z = a.z ?? (P.fwd < 0 ? L.z - 8 : L.z + 8);
    for (let i = 0; i < 3; i++) B.proj.push({ kind: 'arty', side: P.side, sx: L.x, sz: L.z, x: L.x, z: L.z, tx: x + (i - 1) * 1.2, tz: z + (i % 2) * 0.8, t: -i * 0.2, T: 1.0, dmg: 34 * P.scale, r: 2.6, atkType: 'art', from: L });
  } else if (id === 'rin') {
    const R = B.versus ? 11 : 9, more = B.versus ? 1.4 : 1;
    for (const u of B.units) if (u.side === P.side && u.alive && u.type !== 'hq' && hypot(u.x - L.x, u.z - L.z) < R) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * (u.type === 'tank' ? 0.5 : 0.25) * more);
  } else if (id === 'yuki') {
    let best = null;
    for (const u of B.units) if (u.side !== P.side && u.alive && !(B.versus && u.static) && hypot(u.x - L.x, u.z - L.z) < 24 && (!best || u.maxHp > best.maxHp)) best = u;
    if (best) { hurt(B, best, 70 * P.scale, L); B.ev.push({ k: 'shot', id: L.id, x: L.x, z: L.z, tx: best.x, tz: best.z, side: P.side, big: true, snipe: true }); }
  } else if (id === 'goro') {
    for (const u of B.units) if (u.side === P.side && u.alive && hypot(u.x - L.x, u.z - L.z) < 7) u.shield = 8;
  } else if (id === 'mio') {
    for (let k = 0; k < 5; k++) {
      const u = addUnit(B, P.side, 'inf', L.x + cos(k * 1.26) * 1.1, P.back > 0 ? L.z + 1 + sin(k * 1.26) * 1.1 : L.z - 1 - sin(k * 1.26) * 1.1);
      u.conv = 0.9; u.convMax = 0.9;
    }
    P.stats.rescued += 5;
  }
}
function stepBoss(B, u) {
  if (u.flash > 0) u.flash = Math.max(0, u.flash - DT * 6);
  const L = B.leader;
  const fs = B.units.filter((v) => v.side === 0 && v.alive && v.conv <= 0 && v.type !== 'flag');
  if (!fs.length) return;
  let cx = 0, cz = 0;
  for (const v of fs) { cx += v.x; cz += v.z; }
  cx /= fs.length; cz /= fs.length;
  const dNear = Math.min(...fs.map((v) => hypot(v.x - u.x, v.z - u.z)));
  if (u.state === 'idle') { if (dNear < 18) { u.state = 'fight'; u.cdA = 1.5; u.cdB = 0.5; u.cdC = 10; B.ev.push({ k: 'bossWake', kind: u.kind }); } else return; }
  const em = B.enemyMult;
  u.cdA -= DT; u.cdB -= DT; u.cdC -= DT;
  const aimAt = L.alive ? L : fs[0];
  u.aim = atan2(-(aimAt.x - u.x), -(aimAt.z - u.z));
  if (u.kind === 'heavyTank') {
    if (dNear > 8) moveToward(B, u, cx, cz, SPEED * 0.3);
    u.face = u.aim;
    if (u.cdA <= 0) { u.cdA = 3.4; B.zones.push({ x: aimAt.x, z: aimAt.z, r: 2.4, t: 0, T: 1.0, dmg: 16 * em, side: 1 }); B.ev.push({ k: 'cannon', id: u.id, x: u.x, z: u.z, side: 1, big: true }); }
    if (u.cdB <= 0) {
      u.cdB = 0.28;
      let best = null, bd = 10;
      for (const v of fs) { const d = hypot(v.x - u.x, v.z - u.z); if (d < bd) { bd = d; best = v; } }
      if (best) { hurt(B, best, 1.4 * em * counter('tank', best.type), u); B.ev.push({ k: 'shot', id: u.id, x: u.x, z: u.z, tx: best.x, tz: best.z, side: 1, boss: true }); }
    }
  } else if (u.kind === 'railGun') {
    u.x += Math.sign(cx - u.x) * Math.min(Math.abs(cx - u.x), SPEED * 0.25 * DT);
    u.x = Math.max(-3.5, Math.min(3.5, u.x));
    u.moving = 0;
    if (u.cdA <= 0) {
      u.cdA = 5.0;
      B.zones.push({ x: cx, z: cz, r: 3.2, t: 0, T: 1.5, dmg: 16 * em, side: 1 });
      B.zones.push({ x: aimAt.x + (B.rnd() - 0.5) * 2, z: aimAt.z + (B.rnd() - 0.5) * 2, r: 2.6, t: 0, T: 1.9, dmg: 13 * em, side: 1 });
      B.ev.push({ k: 'cannon', id: u.id, x: u.x, z: u.z, side: 1, big: true });
    }
    if (u.cdC <= 0) {
      u.cdC = 14;
      const gid = B.groups.length;
      B.groups.push({ id: gid, x: u.x, z: u.z - 2, mode: 'hold', aggro: 99, state: 'engage' });
      for (let k = 0; k < 6; k++) addUnit(B, 1, k < 4 ? 'inf' : 'art', u.x + (k - 2.5) * 0.9, Math.max(-B.stage.L + 1, u.z - 2.5), { group: gid });
      B.ev.push({ k: 'alert', x: u.x, z: u.z });
    }
  } else {
    const tx = aimAt.x * 0.7, tz = Math.min(cz - 7, u.z + 0.5);
    moveToward(B, u, tx, Math.max(-B.stage.L + 3, tz), SPEED * 0.28);
    u.face = Math.PI * 0.0;
    if (u.cdA <= 0) {
      u.cdA = 4.8;
      const ang = B.rnd() * Math.PI;
      for (let k = -2; k <= 2; k++) B.zones.push({ x: aimAt.x + cos(ang) * k * 2.2, z: aimAt.z + sin(ang) * k * 2.2, r: 1.9, t: -Math.abs(k) * 0.12, T: 1.25, dmg: 14 * em, side: 1 });
      B.ev.push({ k: 'drop', x: u.x, z: u.z });
    }
    if (u.cdB <= 0) {
      u.cdB = 0.35;
      let best = null, bd = 11;
      for (const v of fs) { const d = hypot(v.x - u.x, v.z - u.z); if (d < bd) { bd = d; best = v; } }
      if (best) { hurt(B, best, 1.2 * em, u); B.ev.push({ k: 'shot', id: u.id, x: u.x, z: u.z, tx: best.x, tz: best.z, side: 1, fromY: 2.5, boss: true }); }
    }
  }
}
function checkEnd(B) {
  const st = B.stage, L = B.leader;
  const fs = followers(B);
  let win = false, lose = false;
  if (!L.alive && fs.length === 0 && B.units.every((u) => !(u.side === 0 && u.alive && u.conv > 0))) lose = true;
  if (B.t > st.timeLimit) { if (st.goal?.kind === 'defend' && B.goalObj?.alive) win = true; else lose = true; }
  const g = st.goal;
  if (g?.kind === 'flag' && L.alive && (hypot(L.x - g.x, L.z - g.z) < 2.4 || L.z <= g.z + 0.6)) win = true;
  if (g?.kind === 'hq' && !B.goalObj.alive) win = true;
  if (g?.kind === 'boss' && !B.boss.alive) win = true;
  if (g?.kind === 'defend') {
    if (!B.goalObj.alive) lose = true;
    else if (B.waveIdx >= st.waves.length && !B.units.some((u) => u.side === 1 && u.alive)) win = true;
    else if (B.t >= 70) win = true;
  }
  if (lose && !win) finish(B, false);
  else if (win) finish(B, true);
}
function finish(B, won) {
  B.status = won ? 'win' : 'lose';
  const alive = followers(B).length;
  const surv = B.stats.peak ? alive / B.stats.peak : 0;
  B.result = {
    won, time: B.t, alive, peak: B.stats.peak, survival: surv,
    medals: won ? [true, surv >= 0.5, !B.leaderFell] : [false, false, false],
    stats: B.stats,
  };
  B.ev.push({ k: won ? 'win' : 'lose' });
}
const VS_EVERY = 25 * 60, VS_REINF = 5, VS_RESERVE = 8;
export const VS = { late: 45, lateDmg: 1.6 };
function reinforce(B, P, n, x, z) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, rr = 0.5 + (k % 2) * 0.45;
    const u = addUnit(B, P.side, 'inf', x + cos(a) * rr, z + sin(a) * rr);
    u.conv = 0.7 + k * 0.04; u.convMax = u.conv;
    pushOut(B, u);
  }
  B.ev.push({ k: 'reinforce', x, z, n, side: P.side });
}
function checkEndVs(B) {
  const l0 = !B.hqs[0].alive, l1 = !B.hqs[1].alive;
  if (l0 || l1) return finishVs(B, l0 && l1 ? -1 : l0 ? 1 : 0, 'hq');
  if (B.t >= B.stage.timeLimit) {
    const h = B.hqs.map((u) => Math.round((u.hp / u.maxHp) * 1000));
    const n = B.P.map((P) => followers(B, P.side).length);
    const w = h[0] !== h[1] ? (h[0] > h[1] ? 0 : 1) : n[0] !== n[1] ? (n[0] > n[1] ? 0 : 1) : -1;
    finishVs(B, w, 'time');
  }
}
export function forfeitVs(B, loser, reason = 'left') { if (B.status === 'play') finishVs(B, 1 - loser, reason); }
function finishVs(B, winner, reason) {
  B.status = 'end';
  B.result = {
    winner, reason, time: B.t,
    sides: B.P.map((P) => ({ alive: followers(B, P.side).length, peak: P.stats.peak, hq: Math.max(0, B.hqs[P.side].hp / B.hqs[P.side].maxHp), stats: P.stats })),
  };
  B.ev.push({ k: 'end', winner, reason });
}
const _f64 = new Float64Array(1), _u32 = new Uint32Array(_f64.buffer);
export function stateHash(B) {
  let h = 2166136261 >>> 0;
  const num = (v) => { _f64[0] = +v || 0; for (let i = 0; i < 2; i++) { h ^= _u32[i]; h = Math.imul(h, 16777619) >>> 0; } };
  const units = [...B.units, ...B.dead].sort((a, b) => a.id - b.id);
  num(B.t); num(B.tick); num(units.length);
  for (const u of units) { num(u.id); num(u.x); num(u.z); num(u.hp); num(u.alive ? 1 : 0); num(u.side); num(u.cd); }
  for (const p of B.proj) { num(p.x); num(p.z); num(p.t); }
  return h.toString(16).padStart(8, '0');
}
