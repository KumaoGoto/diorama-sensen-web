import { hypot } from './dmath.js';
import { mulberry32, hashStr } from './rng.js';
import { LEADERS } from './leaders.js';
import { FIELD_W, STAGES, stagePower, expectedCarry, enemyCost, UNIT, GATE } from './config.js';
export const THEME_NAMES = ['春の村', '砂の谷', '港と鉄橋'];
const NAMES = [
  ['はじまりの小道', '小川の橋', '石垣の陣', '風車の丘', '麦畑を守れ', '教会前の広場', '並木道', '果樹園の守り', '見張り塔', '村はずれの森', '水車小屋の陣', '灰色の大ゾウ'],
  ['乾いた川床', '岩のすき間', '崖の上の陣', 'つり橋', '砂ぼこりの守り', '古い鉱山の陣', '曲がる峡谷', 'オアシスを守れ', '岩山の砦', '風の通り道', '谷底の拠点', '灰色の大ライオン'],
  ['魚市場', '倉庫街', '灯台の陣', '運河の橋', '桟橋を守れ', 'クレーンの下の陣', '駅前通り', '船着き場の守り', '税関の砦', '線路沿い', '鉄橋の拠点', '風船の大ウサギ'],
];
const TYPE_SEQ = ['advance', 'advance', 'destroy', 'advance', 'defend', 'destroy', 'advance', 'defend', 'destroy', 'advance', 'destroy', 'boss'];
export const TYPE_NAMES = { advance: '前進', destroy: '拠点つぶし', defend: '守り', boss: '大物' };
export const TYPE_GOALS = { advance: '奥の旗まで進め', destroy: '灰色の司令部を壊せ', defend: '旗を守りきれ', boss: '灰色の大物を倒せ' };
const BOSS = ['heavyTank', 'railGun', 'airship'];
export function stageInfo(n) {
  const theme = Math.floor((n - 1) / 12), i = ((n - 1) % 12) + 1;
  return { n, theme, i, type: TYPE_SEQ[i - 1], name: NAMES[theme][i - 1], themeName: THEME_NAMES[theme] };
}
export function roadX(road, z) {
  for (let k = 1; k < road.length; k++) {
    const a = road[k - 1], b = road[k];
    if (z <= a.z && z >= b.z) { const t = (a.z - z) / (a.z - b.z || 1); return a.x + (b.x - a.x) * t; }
  }
  return z > road[0].z ? road[0].x : road[road.length - 1].x;
}
function distToRoad(road, x, z) {
  let best = 1e9;
  for (let k = 1; k < road.length; k++) {
    const a = road[k - 1], b = road[k];
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const px = a.x + dx * t - x, pz = a.z + dz * t - z;
    best = Math.min(best, hypot(px, pz));
  }
  return best;
}
function splitCost(rnd, total, tankFrac, artFrac) {
  const out = [];
  let tankC = Math.floor((total * tankFrac) / UNIT.tank.cost) * UNIT.tank.cost;
  let artC = Math.floor((total * artFrac) / UNIT.art.cost) * UNIT.art.cost;
  let infC = Math.max(1, total - tankC - artC);
  for (let k = 0; k < tankC / UNIT.tank.cost; k++) out.push('tank');
  for (let k = 0; k < artC / UNIT.art.cost; k++) out.push('art');
  for (let k = 0; k < infC; k++) out.push('inf');
  return out;
}
function clump(rnd, types, cx, cz, out, group) {
  const order = { tank: 0, inf: 1, art: 2 };
  types.sort((a, b) => order[a] - order[b]);
  const per = Math.max(3, Math.ceil(Math.sqrt(types.length * 1.4)));
  types.forEach((t, k) => {
    const row = Math.floor(k / per), col = k % per;
    const sp = t === 'tank' ? 1.5 : t === 'art' ? 1.3 : 0.85;
    const x = cx + (col - (per - 1) / 2) * sp + (rnd() - 0.5) * 0.3;
    const z = cz - row * sp + (rnd() - 0.5) * 0.3;
    out.push({ type: t, x: Math.max(-FIELD_W / 2 + 0.6, Math.min(FIELD_W / 2 - 0.6, x)), z, group });
  });
}
export function makeStage(n, cycle = 0, opts = {}) {
  const info = stageInfo(n);
  const { theme, i, type } = info;
  const seed = opts.seed ?? (n * 7919 + cycle * 104729 + 17);
  const rnd = mulberry32(seed);
  const W = FIELD_W;
  let L = n === 1 ? 38 : n === 2 ? 44 : 48 + i * 2.5 + theme * 4;
  if (type === 'defend') L = 40 + theme * 2;
  if (type === 'boss') L = 54 + theme * 3;
  L = Math.round(L);
  const power = opts.power ?? stagePower(n, cycle);
  const eCost = opts.enemyCost ?? enemyCost(n);
  const stage = {
    n, cycle, theme, i, type, name: opts.name ?? info.name, themeName: info.themeName, seed, W, L, power,
    road: [], bands: [], sea: null, obstacles: [], props: [], enemies: [], groups: [], waves: [], blisters: [], gates: [],
    start: { x: 0, z: -2.5 }, goal: null, enemyMult: power / (eCost * 10), timeLimit: type === 'defend' ? 75 : 200,
  };
  if (theme === 2) stage.sea = { side: rnd() < 0.5 ? -1 : 1, x: 0 };
  if (stage.sea) stage.sea.x = stage.sea.side * (W / 2 - 2.6);
  const xMin = -W / 2 + 1.5 + (stage.sea?.side < 0 ? 2.6 : 0), xMax = W / 2 - 1.5 - (stage.sea?.side > 0 ? 2.6 : 0);
  let x = 0;
  for (let z = -1; z > -L + 1; z -= 6) {
    stage.road.push({ x, z });
    x = Math.max(xMin + 1, Math.min(xMax - 1, x + (rnd() - 0.5) * 6));
  }
  stage.road.push({ x, z: -L + 1 });
  stage.start = { x: roadX(stage.road, -2.5), z: -2.5 };
  const wantBand = type !== 'defend' && n !== 1 && (type === 'boss' ? false : (i === 2 || i === 4 || rnd() < 0.45));
  if (wantBand) {
    const zc = -L * (0.35 + rnd() * 0.3);
    const width = theme === 1 ? 2.4 : 2.0;
    const bx = roadX(stage.road, zc);
    const gap = theme === 1 ? 2.4 : 3.0;
    stage.bands.push({ kind: theme === 1 ? 'chasm' : 'river', z0: zc + width / 2, z1: zc - width / 2, gaps: [{ x0: bx - gap / 2, x1: bx + gap / 2 }] });
    stage.props.push({ kind: theme === 1 ? 'ropeBridge' : theme === 2 ? 'truss' : 'bridge', x: bx, z: zc, w: gap, len: width + 1.2 });
  }
  const inBand = (z, pad = 0) => stage.bands.some((b) => z < b.z0 + pad && z > b.z1 - pad);
  const obs = stage.obstacles;
  const tryPlace = (kind, r, extra = {}, tries = 30) => {
    for (let t = 0; t < tries; t++) {
      const ox = xMin - 0.5 + rnd() * (xMax - xMin + 1), oz = -5 - rnd() * (L - 8);
      const rr = extra.len ? extra.len / 2 + 0.3 : r;
      if (inBand(oz, rr + 0.8)) continue;
      if (distToRoad(stage.road, ox, oz) < rr + 1.9) continue;
      if (obs.some((o) => hypot(o.x - ox, o.z - oz) < (o.len ? o.len / 2 + 0.3 : o.r) + rr + 0.4)) continue;
      const o = { kind, x: ox, z: oz, r, rot: rnd() * Math.PI * 2, seed: (rnd() * 1e6) | 0, ...extra };
      obs.push(o);
      return o;
    }
    return null;
  };
  const dens = L / 50;
  if (theme === 0) {
    for (let k = 0; k < 16 * dens; k++) tryPlace('tree', 0.7);
    for (let k = 0; k < 3 * dens; k++) tryPlace('house', 1.4);
    for (let k = 0; k < 4 * dens; k++) tryPlace('wall', 0.5, { len: 2.5 + rnd() * 2 });
    for (let k = 0; k < 3 * dens; k++) tryPlace('fence', 0.4, { len: 2.5 + rnd() * 2 });
  } else if (theme === 1) {
    for (let k = 0; k < 14 * dens; k++) tryPlace('rock', 0.9 + rnd() * 0.5);
    for (let k = 0; k < 6 * dens; k++) tryPlace('tree', 0.6);
    for (let k = 0; k < 3 * dens; k++) tryPlace('sandbag', 0.45, { len: 2.4 + rnd() * 1.5 });
    for (let z = -4; z > -L + 3; z -= 3.2) {
      for (const side of [-1, 1]) if (rnd() < 0.7) stage.props.push({ kind: 'cliff', x: side * (W / 2 - 0.4), z, s: 1 + rnd() * 0.8, seed: (rnd() * 1e6) | 0 });
    }
  } else {
    for (let k = 0; k < 8 * dens; k++) tryPlace('crate', 0.6);
    for (let k = 0; k < 2.5 * dens; k++) tryPlace('warehouse', 1.8);
    for (let k = 0; k < 4 * dens; k++) tryPlace('tree', 0.6);
    for (let k = 0; k < 2 * dens; k++) tryPlace('sandbag', 0.45, { len: 2.4 + rnd() * 1.5 });
    for (let z = -6; z > -L + 4; z -= 7 + rnd() * 6) stage.props.push({ kind: 'boat', x: stage.sea.side * (W / 2 - 1.2), z, seed: (rnd() * 1e6) | 0 });
    for (let z = -3; z > -L + 2; z -= 8) stage.props.push({ kind: 'pier', x: stage.sea.side * (W / 2 - 1.3), z });
  }
  for (let k = 0; k < L * 9; k++) {
    const px = -W / 2 + 0.3 + rnd() * (W - 0.6), pz = -0.5 - rnd() * (L - 1);
    if (inBand(pz, 0.3)) continue;
    if (stage.sea && (stage.sea.side < 0 ? px < stage.sea.x : px > stage.sea.x)) continue;
    if (distToRoad(stage.road, px, pz) < 1.3) continue;
    stage.props.push({ kind: 'tuft', x: px, z: pz, s: 0.7 + rnd() * 0.8, c: rnd() });
  }
  const rn = opts.ref ?? n;
  const tankFrac = rn >= 5 ? Math.min(0.3, (rn - 4) * 0.03) : 0;
  const artFrac = rn >= 9 ? Math.min(0.15, (rn - 8) * 0.02) : 0;
  const groupAt = (z, cost, mode = 'hold', aggro = 8.5) => {
    const gx = Math.max(xMin, Math.min(xMax, roadX(stage.road, z) + (rnd() - 0.5) * 5));
    const id = stage.groups.length;
    stage.groups.push({ id, x: gx, z, mode, aggro });
    clump(rnd, splitCost(rnd, cost, tankFrac, artFrac), gx, z, stage.enemies, id);
  };
  if (type === 'defend') {
    stage.start = { x: 0, z: -4 };
    stage.goal = { kind: 'defend', x: 0, z: -7, hp: Math.round(150 + power * 0.6) };
    const waves = 4;
    for (let w = 0; w < waves; w++) {
      const units = [];
      const types = splitCost(rnd, Math.round((eCost * (0.7 + w * 0.2)) / (waves * 0.85 + 0.6)), tankFrac, artFrac);
      clump(rnd, types, (rnd() - 0.5) * 6, -L + 4, units, 100 + w);
      stage.waves.push({ t: 4 + w * 15, units });
    }
    groupAt(-L * 0.55, Math.round(eCost * 0.12));
  } else {
    let rest = eCost;
    if (type === 'destroy') {
      const hz = -L + 5;
      stage.goal = { kind: 'hq', x: Math.max(xMin, Math.min(xMax, roadX(stage.road, hz))), z: hz, hp: Math.round(power * 1.6) };
      const d = Math.round(eCost * 0.28);
      rest -= d;
      const id = stage.groups.length;
      stage.groups.push({ id, x: stage.goal.x, z: hz + 3.2, mode: 'hold', aggro: 10 });
      clump(rnd, splitCost(rnd, d, tankFrac, artFrac), stage.goal.x, hz + 3.5, stage.enemies, id);
    } else if (type === 'boss') {
      const bz = -L + 9;
      stage.goal = { kind: 'boss', boss: BOSS[theme], x: 0, z: bz, hp: Math.round(power * 4.2) };
      rest = Math.round(eCost * 0.55);
    } else {
      stage.goal = { kind: 'flag', x: roadX(stage.road, -L + 3), z: -L + 3 };
    }
    const ng = Math.max(2, Math.min(6, 2 + Math.floor(i / 3) + (n === 1 ? -1 : 0)));
    const zFrom = type === 'boss' ? -L * 0.2 : -L * 0.25, zTo = type === 'boss' ? -L * 0.62 : -L * 0.86;
    for (let g = 0; g < ng; g++) {
      let z = zFrom + ((zTo - zFrom) * (g + 0.5)) / ng + (rnd() - 0.5) * 3;
      if (inBand(z, 2)) z -= 4;
      const share = g === ng - 1 ? rest : Math.round(rest / (ng - g) * (0.8 + rnd() * 0.4));
      rest -= share;
      if (share > 0) groupAt(z, share);
    }
  }
  const carry = expectedCarry(rn);
  const nb = n === 1 ? 2 : Math.min(6, 2 + Math.floor(i / 4) + (type === 'defend' ? 0 : 1));
  let bRest = Math.round(carry * (n === 1 ? 1.0 : 0.9));
  for (let b = 0; b < nb; b++) {
    const z = type === 'defend' ? -3 - rnd() * 14 : -6 - ((L - 14) * (b + 0.3)) / nb - rnd() * 4;
    if (inBand(z, 1.5)) continue;
    const off = (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 3.2);
    const bx = Math.max(xMin, Math.min(xMax, roadX(stage.road, z) + off));
    if (obs.some((o) => hypot(o.x - bx, o.z - z) < o.r + 1.2)) continue;
    const share = b === nb - 1 ? bRest : Math.max(2, Math.round(bRest / (nb - b)));
    bRest -= share;
    const units = [];
    let c = share;
    if (rn >= 6 && c >= 7 && rnd() < 0.45) { units.push('tank'); c -= 5; }
    if (rn >= 10 && c >= 5 && rnd() < 0.4) { units.push('art'); c -= 3; }
    for (let k = 0; k < c; k++) units.push('inf');
    stage.blisters.push({ x: bx, z, units });
  }
  if (type !== 'defend') {
    const gr = mulberry32((seed ^ 0x51a7e) >>> 0);
    const A1 = Math.max(3, Math.round(carry * GATE.add[0])), A2 = Math.max(4, Math.round(carry * GATE.add[1])), S = Math.max(2, Math.round(carry * GATE.sub));
    const PAIRS = [
      [{ op: 'add', v: A1 }, { op: 'mul', v: 2 }],
      [{ op: 'add', v: A2 }, { op: 'sub', v: S }],
      [{ op: 'mul', v: 2 }, { op: 'div', v: 2 }],
      [{ op: 'add', v: A1 }, { op: 'add', v: A2 }],
      [{ op: 'add', v: A2 }, { op: 'div', v: 2 }],
    ];
    const ZMAX = -12.5;
    let zs;
    if (n === 1) zs = [-7.5, -16];
    else {
      const gz = stage.groups.map((g) => g.z).sort((a, b) => b - a);
      const want = type === 'boss' ? 2 : gr() < 0.5 ? 1 : 2;
      zs = gz.map((z) => z + 6.5).filter((z) => z <= ZMAX).slice(0, want);
      for (let k = 0; type === 'boss' && zs.length < 2; k++) zs.push(stage.goal.z + 15 + k * 7);
    }
    const blocked = (z, cx) => inBand(z, 1.6) || stage.blisters.some((b) => Math.abs(b.z - z) < 1.8) || obs.some((o) => Math.abs(o.z - z) < (o.len ? o.len / 2 : o.r) + 0.5 && Math.abs(o.x - cx) < 2.6 + (o.len ? o.len / 2 : o.r));
    let pi = 0;
    for (const z0 of zs) {
      let z = n === 1 ? z0 : Math.min(ZMAX, z0), cx = 0, ok = false;
      for (const dz of [0, -2, 2, -4, 4, -6]) {
        const zz = n === 1 ? z + dz : Math.min(ZMAX, z + dz);
        cx = Math.max(xMin + 2.4, Math.min(xMax - 2.4, roadX(stage.road, zz)));
        if (!blocked(zz, cx) && !stage.gates.some((g) => Math.abs(g.z - zz) < 5)) { z = zz; ok = true; break; }
      }
      if (!ok) continue;
      const pair = n === 1 ? (pi === 0 ? [{ op: 'add', v: 5 }, { op: 'mul', v: 2 }] : [{ op: 'add', v: 8 }, { op: 'sub', v: 4 }]) : PAIRS[(gr() * PAIRS.length) | 0].map((o) => ({ ...o }));
      if (gr() < 0.5) pair.reverse();
      stage.gates.push({ z, opts: [{ ...pair[0], x0: cx - 2.4, x1: cx - 0.08 }, { ...pair[1], x0: cx + 0.08, x1: cx + 2.4 }] });
      pi++;
    }
    if (stage.gates.length && n > 1) stage.enemyMult *= GATE.enemyMult;
  }
  return stage;
}
export function gateGain(o, inf, cap = 1e9) {
  const room = Math.max(0, cap - inf);
  if (o.op === 'add') return Math.min(o.v, room);
  if (o.op === 'mul') return Math.min(inf * (o.v - 1), room);
  if (o.op === 'sub') return -Math.min(o.v, inf);
  if (o.op === 'div') return -(inf - Math.ceil(inf / o.v));
  return 0;
}
export const gateLabel = (o) => ({ add: '+', mul: '×', sub: '−', div: '÷' }[o.op] + o.v);
export function makeContest(weekKey, refN, cycle = 0) {
  const h = hashStr('contest:' + weekKey);
  const r = mulberry32(h);
  const theme = (r() * 3) | 0;
  const pick = [1, 3, 6, 9, 10][(r() * 5) | 0];
  const n = theme * 12 + pick;
  const ref = Math.max(1, Math.min(STAGES, refN));
  const s = makeStage(n, cycle, { seed: h, power: stagePower(ref, cycle), enemyCost: enemyCost(ref), name: '模型コンテスト' });
  s.contest = weekKey;
  return s;
}
export const DAILY = {
  ver: 1,
  ref: 14,
  bossRef: 9,
  units: { inf: 22, tank: 1, art: 1 },
  lv: 2,
};
export function makeDaily(day) {
  const h = hashStr(`daily${DAILY.ver}:${day}`);
  const r = mulberry32(h);
  const [y, m, d] = day.split('-').map(Number);
  const sunday = new Date(y, m - 1, d).getDay() === 0;
  const theme = (r() * 3) | 0;
  const type = sunday ? 'boss' : r() < 0.6 ? 'advance' : 'destroy';
  const pick = type === 'boss' ? 12 : type === 'advance' ? [2, 4, 7, 10][(r() * 4) | 0] : [3, 6, 9, 11][(r() * 4) | 0];
  const ld = LEADERS[(r() * LEADERS.length) | 0];
  const ref = type === 'boss' ? DAILY.bossRef : DAILY.ref;
  let s = null;
  for (let k = 0; k < 8 && !s?.gates.length; k++) {
    s = makeStage(theme * 12 + pick, 0, { seed: k ? hashStr(`daily${DAILY.ver}:${day}#${k}`) : h, power: stagePower(ref), enemyCost: enemyCost(ref), ref, name: '今日の1面' });
  }
  s.daily = day;
  s.loadout = { leader: ld.id, units: { ...DAILY.units }, levels: { inf: DAILY.lv, tank: DAILY.lv, art: DAILY.lv }, paint: 0, skillAtk: 0, formation: 'tight' };
  return s;
}
export const VERSUS = {
  ver: 2,
  L: 60, timeLimit: 180,
  hq: { hp: 700, atk: 3, range: 8, cd: 1.1 },
  units: { inf: 22, tank: 1, art: 1 }, lv: 2,
};
export function versusLoadout(leader) {
  return { leader, units: { ...VERSUS.units }, levels: { inf: VERSUS.lv, tank: VERSUS.lv, art: VERSUS.lv }, paint: 0, skillAtk: 0, formation: 'tight' };
}
export function makeVersus(seed, themeWant = -1) {
  const rnd = mulberry32(seed >>> 0);
  const W = FIELD_W, L = VERSUS.L, mid = -L / 2;
  const mir = (z) => -L - z;
  const theme = themeWant >= 0 ? themeWant : (rnd() * 3) | 0;
  const stage = {
    n: 0, cycle: 0, theme, i: 0, type: 'versus', name: 'オンライン対戦', themeName: THEME_NAMES[theme], seed: seed >>> 0, W, L, power: 0,
    road: [], bands: [], sea: null, obstacles: [], props: [], enemies: [], groups: [], waves: [], blisters: [], gates: [],
    start: { x: 0, z: -9 }, goal: null, enemyMult: 1, timeLimit: VERSUS.timeLimit, versus: true, starts: [], hqs: [],
  };
  if (theme === 2) stage.sea = { side: rnd() < 0.5 ? -1 : 1, x: 0 };
  if (stage.sea) stage.sea.x = stage.sea.side * (W / 2 - 2.6);
  const xMin = -W / 2 + 1.5 + (stage.sea?.side < 0 ? 2.6 : 0), xMax = W / 2 - 1.5 - (stage.sea?.side > 0 ? 2.6 : 0);
  const half = [];
  let x = 0;
  for (let z = -1; z > mid + 2; z -= 6) {
    half.push({ x, z });
    x = z < mid + 8 ? 0 : Math.max(xMin + 1, Math.min(xMax - 1, x + (rnd() - 0.5) * 6));
  }
  half.push({ x: 0, z: mid });
  stage.road = half.concat(half.slice(0, -1).reverse().map((p) => ({ x: p.x, z: mir(p.z) })));
  stage.hqs = [{ x: 0, z: -3.6, ...VERSUS.hq }, { x: 0, z: mir(-3.6), ...VERSUS.hq }];
  stage.starts = [{ x: roadX(stage.road, -9), z: -9 }, { x: roadX(stage.road, mir(-9)), z: mir(-9) }];
  stage.start = stage.starts[0];
  const width = theme === 1 ? 2.4 : 2.0, gap = theme === 1 ? 3.0 : 3.6;
  stage.bands.push({ kind: theme === 1 ? 'chasm' : 'river', z0: mid + width / 2, z1: mid - width / 2, gaps: [{ x0: -gap / 2, x1: gap / 2 }] });
  stage.props.push({ kind: theme === 1 ? 'ropeBridge' : theme === 2 ? 'truss' : 'bridge', x: 0, z: mid, w: gap, len: width + 1.2 });
  const carry = VERSUS.units.inf * UNIT.inf.cost + VERSUS.units.tank * UNIT.tank.cost + VERSUS.units.art * UNIT.art.cost;
  const A1 = Math.max(3, Math.round(carry * GATE.add[0])), A2 = Math.max(4, Math.round(carry * GATE.add[1])), S = Math.max(2, Math.round(carry * GATE.sub));
  const PAIRS = [
    [{ op: 'add', v: A1 }, { op: 'mul', v: 2 }],
    [{ op: 'add', v: A2 }, { op: 'sub', v: S }],
    [{ op: 'mul', v: 2 }, { op: 'div', v: 2 }],
    [{ op: 'add', v: A2 }, { op: 'div', v: 2 }],
  ];
  const gz = [-15, -22.5];
  for (const z of gz) {
    const cx = Math.max(xMin + 2.4, Math.min(xMax - 2.4, roadX(stage.road, z)));
    const pair = PAIRS[(rnd() * PAIRS.length) | 0].map((o) => ({ ...o }));
    if (rnd() < 0.5) pair.reverse();
    const opts = [{ ...pair[0], x0: cx - 2.4, x1: cx - 0.08 }, { ...pair[1], x0: cx + 0.08, x1: cx + 2.4 }];
    stage.gates.push({ z, opts });
    stage.gates.push({ z: mir(z), opts: opts.map((o) => ({ ...o })) });
  }
  const bz = [-18.5, -26];
  bz.forEach((z, k) => {
    const side = (k === 0) === (rnd() < 0.5) ? -1 : 1;
    const bx = Math.max(xMin, Math.min(xMax, roadX(stage.road, z) + side * (3.4 + rnd() * 1.2)));
    const units = k === 1 ? ['tank', 'inf', 'inf', 'inf', 'inf'] : ['inf', 'inf', 'inf', 'inf', 'inf', 'inf'];
    stage.blisters.push({ x: bx, z, units });
    stage.blisters.push({ x: bx, z: mir(z), units: units.slice() });
  });
  const inBand = (z, pad = 0) => stage.bands.some((b) => z < b.z0 + pad && z > b.z1 - pad);
  const obs = stage.obstacles;
  const free = (ox, oz, rr) => {
    if (inBand(oz, rr + 0.8)) return false;
    if (distToRoad(stage.road, ox, oz) < rr + 1.9) return false;
    if (stage.gates.some((g) => Math.abs(g.z - oz) < rr + 2 && ox > g.opts[0].x0 - rr - 1 && ox < g.opts[1].x1 + rr + 1)) return false;
    if (stage.blisters.some((b) => hypot(b.x - ox, b.z - oz) < rr + 1.6)) return false;
    if (oz > -12.5 && Math.abs(ox) < 5 + rr) return false;
    return !obs.some((o) => hypot(o.x - ox, o.z - oz) < (o.len ? o.len / 2 + 0.3 : o.r) + rr + 0.4);
  };
  const tryPlace = (kind, r, extra = {}, tries = 30) => {
    for (let t = 0; t < tries; t++) {
      const ox = xMin - 0.5 + rnd() * (xMax - xMin + 1), oz = -2 - rnd() * (-mid - 4);
      const rr = extra.len ? extra.len / 2 + 0.3 : r;
      if (!free(ox, oz, rr)) continue;
      const o = { kind, x: ox, z: oz, r, rot: rnd() * Math.PI * 2, seed: (rnd() * 1e6) | 0, ...extra };
      obs.push(o);
      obs.push({ ...o, z: mir(oz), rot: -o.rot });
      return o;
    }
    return null;
  };
  if (theme === 0) {
    for (let k = 0; k < 8; k++) tryPlace('tree', 0.7);
    for (let k = 0; k < 2; k++) tryPlace('house', 1.4);
    for (let k = 0; k < 2; k++) tryPlace('wall', 0.5, { len: 2.5 + rnd() * 2 });
    tryPlace('fence', 0.4, { len: 2.5 + rnd() * 2 });
  } else if (theme === 1) {
    for (let k = 0; k < 7; k++) tryPlace('rock', 0.9 + rnd() * 0.5);
    for (let k = 0; k < 3; k++) tryPlace('tree', 0.6);
    for (let k = 0; k < 2; k++) tryPlace('sandbag', 0.45, { len: 2.4 + rnd() * 1.5 });
    for (let z = -4; z > mid + 1; z -= 3.2) for (const sd of [-1, 1]) if (rnd() < 0.7) { const p = { kind: 'cliff', x: sd * (W / 2 - 0.4), z, s: 1 + rnd() * 0.8, seed: (rnd() * 1e6) | 0 }; stage.props.push(p, { ...p, z: mir(z) }); }
  } else {
    for (let k = 0; k < 4; k++) tryPlace('crate', 0.6);
    tryPlace('warehouse', 1.8);
    for (let k = 0; k < 2; k++) tryPlace('tree', 0.6);
    tryPlace('sandbag', 0.45, { len: 2.4 + rnd() * 1.5 });
    for (let z = -6; z > mid + 2; z -= 7 + rnd() * 6) { const p = { kind: 'boat', x: stage.sea.side * (W / 2 - 1.2), z, seed: (rnd() * 1e6) | 0 }; stage.props.push(p, { ...p, z: mir(z) }); }
    for (let z = -3; z > mid + 2; z -= 8) stage.props.push({ kind: 'pier', x: stage.sea.side * (W / 2 - 1.3), z }, { kind: 'pier', x: stage.sea.side * (W / 2 - 1.3), z: mir(z) });
  }
  for (let k = 0; k < L * 4.5; k++) {
    const px = -W / 2 + 0.3 + rnd() * (W - 0.6), pz = -0.5 - rnd() * (-mid - 0.5);
    if (inBand(pz, 0.3)) continue;
    if (stage.sea && (stage.sea.side < 0 ? px < stage.sea.x : px > stage.sea.x)) continue;
    if (distToRoad(stage.road, px, pz) < 1.3) continue;
    const p = { kind: 'tuft', x: px, z: pz, s: 0.7 + rnd() * 0.8, c: rnd() };
    stage.props.push(p, { ...p, z: mir(pz) });
  }
  return stage;
}
