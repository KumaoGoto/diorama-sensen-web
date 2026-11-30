import * as C from './config.js';
import { LEADERS } from './leaders.js';
import { mulberry32, hashStr } from './rng.js';
export const RES = ['plastic', 'paint', 'glue'];
export const RES_NAMES = { plastic: 'プラ', paint: '塗料', glue: '接着剤', blueprints: '設計図' };
const HOUR = 3600e3;
export function newState(now) {
  const b = {};
  for (const k of C.BUILD_ORDER) b[k] = C.BUILDINGS[k].unlock.map(() => 0);
  b.hq[0] = 1;
  b.plasticShop[0] = 1;
  return {
    v: 1, created: now, lastSeen: now,
    color: 'ai',
    res: { plastic: 300, paint: 0, glue: 0, blueprints: 0 },
    b, prod: { 'plasticShop.0': now },
    build: null, research: null,
    lv: { inf: 1, tank: 1, art: 1 },
    stages: {}, cycle: 0,
    prestige: { points: 0, shelf: [] },
    leaders: ['hachi'], leader: 'hachi',
    squad: { inf: 10, tank: 0, art: 0 }, formation: 'tight',
    daily: null, contest: null,
    today: null, streak: { n: 0, last: null, best: 0 },
    vsStats: { win: 0, lose: 0, draw: 0 },
    settings: { sound: true, music: true, haptics: true, quality: 'auto' },
    stats: { played: 0, wins: 0, rescued: 0, kills: 0 },
    flags: {},
  };
}
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const int = (v, d = 0) => Math.trunc(num(v, d));
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayOr = (v, d = null) => (typeof v === 'string' && DAY_RE.test(v) ? v : d);
const colorOr = (v, d) => (C.PALETTE.some((p) => p.id === v) ? v : d);
export function migrate(s, now) {
  const base = newState(now);
  if (!s || typeof s !== 'object') return base;
  const out = { ...base };
  out.created = num(s.created, now);
  out.lastSeen = num(s.lastSeen, now);
  out.color = colorOr(s.color, base.color);
  for (const k of Object.keys(base.res)) out.res[k] = Math.max(0, num(s.res?.[k], base.res[k]));
  out.b = { ...base.b };
  for (const k of C.BUILD_ORDER) {
    const want = C.BUILDINGS[k].unlock.length;
    const src = (s.b && Array.isArray(s.b[k]) && s.b[k]) || [];
    out.b[k] = Array.from({ length: want }, (_, i) => Math.max(0, Math.min(C.HQ_MAX, src[i] | 0)));
  }
  if (out.b.hq[0] < 1) out.b.hq[0] = 1;
  out.prod = {};
  for (const [k, v] of Object.entries(s.prod || {})) if (/^[a-zA-Z]+\.\d$/.test(k) && Number.isFinite(v)) out.prod[k] = v;
  const bd = s.build;
  out.build = bd && C.BUILDINGS[bd.kind] && Object.prototype.hasOwnProperty.call(C.BUILDINGS, bd.kind)
    ? { kind: bd.kind, slot: Math.max(0, int(bd.slot)), to: Math.max(1, Math.min(C.HQ_MAX, int(bd.to, 1))), start: num(bd.start, now), dur: Math.max(0, num(bd.dur)) } : null;
  const rs = s.research;
  out.research = rs && C.TYPES.includes(rs.type) ? { type: rs.type, to: Math.max(2, int(rs.to, 2)), start: num(rs.start, now), dur: Math.max(0, num(rs.dur)) } : null;
  for (const t of C.TYPES) out.lv[t] = Math.max(1, int(s.lv?.[t], 1));
  out.stages = {};
  for (const [k, r] of Object.entries(s.stages || {})) {
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= C.STAGES && r && typeof r === 'object') out.stages[n] = { m: [0, 1, 2].map((i) => !!r.m?.[i]), clears: Math.max(0, int(r.clears)) };
  }
  out.cycle = Math.max(0, int(s.cycle));
  const shelf = Array.isArray(s.prestige?.shelf) ? s.prestige.shelf : [];
  out.prestige = {
    points: Math.max(0, int(s.prestige?.points)),
    shelf: shelf.slice(0, 200).filter((x) => x && typeof x === 'object').map((x) => ({ cycle: Math.max(0, int(x.cycle)), date: dayOr(x.date, ''), color: colorOr(x.color, base.color), medals: Math.max(0, int(x.medals)) })),
  };
  out.leaders = (Array.isArray(s.leaders) ? s.leaders : []).filter((id, i, a) => LEADERS.some((l) => l.id === id) && a.indexOf(id) === i);
  if (!out.leaders.length) out.leaders = ['hachi'];
  out.leader = LEADERS.some((l) => l.id === s.leader) ? s.leader : 'hachi';
  for (const t of C.TYPES) out.squad[t] = Math.max(0, int(s.squad?.[t], base.squad[t]));
  out.formation = s.formation === 'spread' ? 'spread' : 'tight';
  const dl = s.daily;
  out.daily = dl && dayOr(dl.date) ? {
    date: dl.date, auto: Math.max(0, int(dl.auto)),
    tasks: (Array.isArray(dl.tasks) ? dl.tasks : []).slice(0, 3).filter((t) => t && TASKS.some((d) => d.kind === t.kind))
      .map((t) => ({ kind: t.kind, need: Math.max(1, int(t.need, 1)), have: Math.max(0, int(t.have)), claimed: !!t.claimed })),
  } : null;
  const ct = s.contest;
  out.contest = ct && dayOr(ct.week) ? { week: ct.week, best: ct.best ? { time: Math.max(0, num(ct.best.time)), survival: int(ct.best.survival) } : null, claimed: !!ct.claimed } : null;
  const td = s.today;
  out.today = td && dayOr(td.day) ? {
    day: td.day,
    best: td.best ? { alive: Math.max(0, int(td.best.alive)), peak: Math.max(0, int(td.best.peak)), t10: Math.max(0, int(td.best.t10)) } : null,
    tries: Math.max(0, int(td.tries)), claimed: !!td.claimed,
  } : null;
  out.streak = { n: Math.max(0, int(s.streak?.n)), last: dayOr(s.streak?.last), best: Math.max(0, int(s.streak?.best)) };
  out.vsStats = { win: Math.max(0, int(s.vsStats?.win)), lose: Math.max(0, int(s.vsStats?.lose)), draw: Math.max(0, int(s.vsStats?.draw)) };
  for (const k of ['sound', 'music', 'haptics']) out.settings[k] = typeof s.settings?.[k] === 'boolean' ? s.settings[k] : base.settings[k];
  out.settings.quality = ['auto', 'high', 'low'].includes(s.settings?.quality) ? s.settings.quality : 'auto';
  for (const k of Object.keys(base.stats)) out.stats[k] = Math.max(0, int(s.stats?.[k]));
  out.flags = {};
  for (const [k, v] of Object.entries(s.flags || {})) if (/^[a-zA-Z]{1,24}$/.test(k)) out.flags[k] = !!v;
  return out;
}
export const hqLv = (s) => s.b.hq[0];
export const level = (s, kind, slot = 0) => s.b[kind][slot] | 0;
export const maxLevel = (s, kind) => Math.max(...s.b[kind]);
export const effNow = (s, now) => Math.max(now, s.lastSeen || 0);
export function storageCap(s) { return C.storageCap(level(s, 'storage')); }
export function squadCap(s) { return C.barracksCap(level(s, 'barracks')); }
export function paintBonus(s) { return C.paintBonus(level(s, 'paintBooth')); }
export function unitUnlocked(s, t) { return t === 'inf' ? true : t === 'tank' ? level(s, 'tankYard') > 0 : level(s, 'artPit') > 0; }
export function unitLvCap(s, t) {
  const b = t === 'inf' ? Math.max(1, level(s, 'barracks')) : t === 'tank' ? level(s, 'tankYard') : level(s, 'artPit');
  return C.unitCap(b);
}
export function skillAtk(s) { return (s.prestige.points || 0) * C.SKILL_ATK; }
export function squadCost(sq) { return (sq.inf || 0) * 1 + (sq.tank || 0) * 5 + (sq.art || 0) * 3; }
export function power(s, sq = s.squad) {
  let p = 0;
  for (const t of C.TYPES) p += (sq[t] || 0) * C.UNIT[t].cost * C.levelMult(s.lv[t]);
  return Math.round(p * (1 + paintBonus(s)) * (1 + skillAtk(s)) * 10);
}
export function totalMedals(s) {
  let n = 0;
  for (const k in s.stages) n += (s.stages[k].m || []).filter(Boolean).length;
  return n;
}
export function stageCleared(s, n) { return !!s.stages[n]?.m?.[0]; }
export function stageOpen(s, n) { return n === 1 || stageCleared(s, n - 1); }
export function maxCleared(s) { let m = 0; for (let n = 1; n <= C.STAGES; n++) if (stageCleared(s, n)) m = n; return m; }
export function colorHex(s) { return (C.PALETTE.find((p) => p.id === s.color) || C.PALETTE[0]).hex; }
export function fixSquad(s) {
  const cap = squadCap(s);
  const sq = s.squad;
  for (const t of C.TYPES) { if (!unitUnlocked(s, t)) sq[t] = 0; sq[t] = Math.max(0, sq[t] | 0); }
  while (squadCost(sq) > cap) {
    if (sq.inf > 0) sq.inf--; else if (sq.art > 0) sq.art--; else if (sq.tank > 0) sq.tank--; else break;
  }
  if (!s.flags.squadEdited) sq.inf += cap - squadCost(sq);
  return sq;
}
export function producers(s) {
  const out = [];
  const add = (kind, res, rateFn) => s.b[kind].forEach((lv, slot) => { if (lv > 0) out.push({ kind, slot, lv, res, rate: rateFn(lv), key: `${kind}.${slot}` }); });
  add('plasticShop', 'plastic', C.plasticRate);
  add('paintShelf', 'paint', C.paintRate);
  add('glueLab', 'glue', C.glueRate);
  return out;
}
export function stored(s, p, now) {
  const t0 = s.prod[p.key] ?? now;
  const h = Math.max(0, (effNow(s, now) - t0) / HOUR);
  return Math.floor(Math.min(C.PROD_HOURS, h) * p.rate);
}
export function pendingAll(s, now) {
  const r = { plastic: 0, paint: 0, glue: 0 };
  for (const p of producers(s)) r[p.res] += stored(s, p, now);
  return r;
}
export function collectAll(s, now) {
  const cap = storageCap(s);
  const got = { plastic: 0, paint: 0, glue: 0 };
  const t = effNow(s, now);
  for (const p of producers(s)) {
    const have = stored(s, p, now);
    if (have <= 0) continue;
    const room = Math.max(0, cap - s.res[p.res]);
    const take = Math.min(room, have);
    if (take <= 0) continue;
    s.res[p.res] += take;
    got[p.res] += take;
    if (take >= have) s.prod[p.key] = t;
    else {
      const restH = (have - take) / p.rate;
      s.prod[p.key] = t - Math.min(C.PROD_HOURS, restH) * HOUR;
    }
  }
  if (got.plastic + got.paint + got.glue > 0) dailyEvent(s, 'collect', 1, now);
  return got;
}
export function buildInfo(s, kind, slot = 0) {
  const cur = level(s, kind, slot);
  const to = cur + 1;
  const def = C.BUILDINGS[kind];
  const hq = hqLv(s);
  const info = { kind, slot, cur, to, max: kind === 'hq' ? C.HQ_MAX : hq, cost: null, time: 0, ok: false, reason: '', medals: 0 };
  if (cur === 0 && hq < def.unlock[slot]) { info.reason = `司令部 Lv${def.unlock[slot]} で建てられる`; return info; }
  if (kind === 'hq' ? to > C.HQ_MAX : to > hq) { info.reason = kind === 'hq' ? 'これ以上は上げられない' : '司令部より上には上げられない'; return info; }
  info.cost = C.buildCost(kind, to);
  info.time = Math.round(C.buildTime(kind, to) * speedMult(s));
  if (kind === 'hq') {
    info.medals = C.hqMedals(to);
    if (totalMedals(s) < info.medals) { info.reason = `勲章が ${info.medals} 個いる（いま ${totalMedals(s)}）`; return info; }
  }
  if (s.build) { info.reason = '組み立て中のものがある'; info.busy = true; }
  for (const r of RES) if (s.res[r] < info.cost[r]) { info.reason = info.reason || `${RES_NAMES[r]}が足りない`; info.short = true; }
  info.ok = !info.reason;
  return info;
}
export function startBuild(s, kind, slot, now) {
  const i = buildInfo(s, kind, slot);
  if (!i.ok) return i;
  for (const r of RES) s.res[r] -= i.cost[r];
  s.build = { kind, slot, to: i.to, start: effNow(s, now), dur: i.time * 1000 };
  return i;
}
export function buildLeft(s, now) { return s.build ? Math.max(0, s.build.start + s.build.dur - effNow(s, now)) / 1000 : 0; }
export function canFreeFinish(s, now) { return s.build && buildLeft(s, now) <= C.FREE_FINISH; }
export function freeFinish(s, now) { if (canFreeFinish(s, now)) s.build.dur = effNow(s, now) - s.build.start; return tick(s, now); }
export function researchInfo(s, t) {
  const cur = s.lv[t];
  const info = { type: t, cur, to: cur + 1, ok: false, reason: '', cost: C.researchCost(cur), time: C.researchTime(cur, level(s, 'lab')) };
  if (level(s, 'lab') < 1) { info.reason = '研究机がいる'; return info; }
  if (!unitUnlocked(s, t)) { info.reason = 'まだ出せない兵種'; return info; }
  if (cur >= unitLvCap(s, t)) { info.reason = `上限（${C.BUILDINGS[t === 'inf' ? 'barracks' : t === 'tank' ? 'tankYard' : 'artPit'].name}のレベル×2）`; return info; }
  if (s.research) { info.reason = '研究中のものがある'; info.busy = true; }
  if (s.res.blueprints < info.cost.blueprints) info.reason = info.reason || '設計図が足りない';
  if (s.res.plastic < info.cost.plastic) info.reason = info.reason || 'プラが足りない';
  if (s.res.paint < info.cost.paint) info.reason = info.reason || '塗料が足りない';
  info.ok = !info.reason;
  return info;
}
export function startResearch(s, t, now) {
  const i = researchInfo(s, t);
  if (!i.ok) return i;
  s.res.blueprints -= i.cost.blueprints; s.res.plastic -= i.cost.plastic; s.res.paint -= i.cost.paint;
  s.research = { type: t, to: i.to, start: effNow(s, now), dur: i.time * 1000 };
  return i;
}
export function researchLeft(s, now) { return s.research ? Math.max(0, s.research.start + s.research.dur - effNow(s, now)) / 1000 : 0; }
export function researchFreeFinish(s, now) { if (s.research && researchLeft(s, now) <= C.FREE_FINISH) s.research.dur = effNow(s, now) - s.research.start; return tick(s, now); }
export function tick(s, now) {
  const done = [];
  const t = effNow(s, now);
  if (s.build && t >= s.build.start + s.build.dur) {
    const { kind, slot, to } = s.build;
    s.b[kind][slot] = to;
    const rateFn = { plasticShop: C.plasticRate, paintShelf: C.paintRate, glueLab: C.glueRate }[kind];
    const key = `${kind}.${slot}`;
    if (rateFn && to === 1) s.prod[key] = t;
    else if (rateFn && s.prod[key] != null) {
      const h = Math.min(C.PROD_HOURS, Math.max(0, (t - s.prod[key]) / HOUR));
      const amount = h * rateFn(to - 1);
      s.prod[key] = t - (amount / rateFn(to)) * HOUR;
    }
    s.build = null;
    done.push({ k: 'build', kind, slot, to });
    dailyEvent(s, 'upgrade', 1, now);
    fixSquad(s);
  }
  if (s.research && t >= s.research.start + s.research.dur) {
    s.lv[s.research.type] = s.research.to;
    done.push({ k: 'research', type: s.research.type, to: s.research.to });
    s.research = null;
  }
  ensureDaily(s, now);
  s.lastSeen = t;
  return done;
}
export function dayKey(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n).getTime());
}
export const DAILY_EPOCH = '2026-11-30';
export function dailyNo(key) {
  const [y, m, d] = key.split('-').map(Number);
  const [y0, m0, d0] = DAILY_EPOCH.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y0, m0 - 1, d0)) / 864e5) + 1;
}
export function weekKey(now) {
  const d = new Date(now);
  const day = (d.getDay() + 6) % 7;
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  return dayKey(m.getTime());
}
const TASKS = [
  { kind: 'clear', text: (n) => `ステージを ${n} 回クリア`, n: 3 },
  { kind: 'kill_inf', text: (n) => `灰色の歩兵を ${n} 体倒す`, n: 30 },
  { kind: 'kill_tank', text: (n) => `灰色のゾウを ${n} 頭倒す`, n: 4, minStage: 6 },
  { kind: 'kill_art', text: (n) => `灰色のウマ砲兵を ${n} 頭倒す`, n: 4, minStage: 10 },
  { kind: 'upgrade', text: (n) => `建物を ${n} 回強化する`, n: 2 },
  { kind: 'collect', text: (n) => `資源を ${n} 回受け取る`, n: 2 },
  { kind: 'rescue', text: (n) => `灰色のどうぶつを ${n} 体塗る`, n: 15 },
  { kind: 'medal', text: (n) => `勲章を ${n} 個取る`, n: 4 },
  { kind: 'skill', text: (n) => `隊長のスキルを ${n} 回使う`, n: 3 },
];
export function taskText(t) { const d = TASKS.find((x) => x.kind === t.kind); return d ? d.text(t.need) : t.kind; }
export function ensureDaily(s, now) {
  const key = dayKey(now);
  if (s.daily && s.daily.date === key) return false;
  const rnd = mulberry32(hashStr('daily:' + key) ^ (s.created & 0xffff));
  const mc = maxCleared(s);
  const pool = TASKS.filter((t) => !t.minStage || mc >= t.minStage);
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice((rnd() * pool.length) | 0, 1)[0]);
  s.daily = { date: key, auto: C.AUTO_PER_DAY, tasks: picks.map((t) => ({ kind: t.kind, need: t.n, have: 0, claimed: false })) };
  return true;
}
export function dailyEvent(s, kind, n = 1, now = Date.now(), dateKey = null) {
  if (!s.daily) return;
  if (dateKey && dateKey !== s.daily.date) return;
  for (const t of s.daily.tasks) if (t.kind === kind && !t.claimed) t.have = Math.min(t.need, t.have + n);
}
export function dailyReward(s) {
  const n = Math.max(1, maxCleared(s));
  const p = C.stagePower(n, 0);
  return hqLv(s) >= 5 ? { blueprints: 2, paint: Math.round(p * 5 / 10) * 10 } : { blueprints: 2, plastic: Math.round(p * 6 / 10) * 10 };
}
export function claimTask(s, i) {
  const t = s.daily?.tasks[i];
  if (!t || t.claimed || t.have < t.need) return null;
  t.claimed = true;
  const r = dailyReward(s);
  give(s, r);
  return r;
}
function give(s, r) { for (const k of Object.keys(r)) s.res[k] = (s.res[k] || 0) + r[k]; }
export function stageReward(n, cycle, first) {
  const r = C.firstReward(n, cycle);
  if (first) return r;
  const k = 0.2;
  return { plastic: Math.round(r.plastic * k / 10) * 10, paint: Math.round(r.paint * k / 10) * 10, glue: Math.round(r.glue * k / 10) * 10, blueprints: 0 };
}
export function applyResult(s, stage, res, now, dateKey) {
  const out = { rewards: null, newMedals: 0, first: false, leader: null, contest: false };
  s.stats.played++;
  const st = res.stats;
  dailyEvent(s, 'kill_inf', st.kills.inf, now, dateKey);
  dailyEvent(s, 'kill_tank', st.kills.tank, now, dateKey);
  dailyEvent(s, 'kill_art', st.kills.art, now, dateKey);
  dailyEvent(s, 'rescue', st.rescued, now, dateKey);
  dailyEvent(s, 'skill', st.skills, now, dateKey);
  s.stats.rescued += st.rescued;
  s.stats.kills += st.kills.inf + st.kills.tank + st.kills.art + st.kills.boss;
  if (!res.won) return stage.daily ? todayResult(s, stage, res, out, dateKey || dayKey(now)) : out;
  s.stats.wins++;
  dailyEvent(s, 'clear', 1, now, dateKey);
  dailyEvent(s, 'medal', res.medals.filter(Boolean).length, now, dateKey);
  if (stage.daily) return todayResult(s, stage, res, out, dateKey || dayKey(now));
  if (stage.contest) {
    out.contest = true;
    const c = s.contest && s.contest.week === stage.contest ? s.contest : (s.contest = { week: stage.contest, best: null, claimed: false });
    const score = Math.round(res.time * 10) / 10;
    if (!c.best || score < c.best.time) c.best = { time: score, survival: Math.round(res.survival * 100) };
    if (!c.claimed) {
      c.claimed = true;
      out.rewards = { blueprints: 15, ...((r) => ({ plastic: r.plastic, paint: r.paint }))(C.firstReward(Math.max(1, maxCleared(s)), 0)) };
      give(s, out.rewards);
    } else out.rewards = {};
    return out;
  }
  const rec = s.stages[stage.n] || (s.stages[stage.n] = { m: [false, false, false], clears: 0 });
  out.first = !rec.m[0];
  rec.clears++;
  for (let i = 0; i < 3; i++) if (res.medals[i] && !rec.m[i]) { rec.m[i] = true; out.newMedals++; }
  out.rewards = stageReward(stage.n, s.cycle, out.first);
  give(s, out.rewards);
  if (out.first) {
    const l = LEADERS.find((x) => x.unlock === stage.n);
    if (l && !s.leaders.includes(l.id)) { s.leaders.push(l.id); out.leader = l; }
  }
  return out;
}
export const runOf = (res) => ({ alive: res.alive, peak: res.peak, t10: Math.round(res.time * 10) });
export function betterRun(a, b) { return !b || a.alive > b.alive || (a.alive === b.alive && a.t10 < b.t10); }
export function streakNow(s, today) {
  const st = s.streak;
  return st && (st.last === today || st.last === addDays(today, -1)) ? st.n : 0;
}
export function todayReward(s) { return { ...dailyReward(s), blueprints: 3 }; }
function todayResult(s, stage, res, out, today) {
  out.daily = true;
  if (stage.daily !== today) return out;
  if ((s.streak.last && today < s.streak.last) || (s.today && today < s.today.day)) return out;
  const d = s.today && s.today.day === today ? s.today : (s.today = { day: today, best: null, tries: 0, claimed: false });
  d.tries++;
  if (!res.won) return out;
  const run = runOf(res);
  if (betterRun(run, d.best)) { out.todayBest = !!d.best; d.best = run; }
  if (!d.claimed) {
    d.claimed = true;
    const st = s.streak;
    st.n = st.last === addDays(today, -1) ? st.n + 1 : st.last === today ? st.n : 1;
    st.last = today;
    st.best = Math.max(st.best || 0, st.n);
    out.rewards = todayReward(s);
    give(s, out.rewards);
  } else out.rewards = {};
  return out;
}
export function autoRun(s, n, now) {
  ensureDaily(s, now);
  const rec = s.stages[n];
  if (!rec || !rec.m.every(Boolean)) return { ok: false, reason: '勲章を 3 つ取ったステージだけ' };
  if (s.daily.auto <= 0) return { ok: false, reason: 'おまかせは今日はもう使えない' };
  s.daily.auto--;
  rec.clears++;
  const r = stageReward(n, s.cycle, false);
  give(s, r);
  dailyEvent(s, 'clear', 1, now);
  return { ok: true, rewards: r };
}
export function canPrestige(s) { return hqLv(s) >= C.HQ_MAX && stageCleared(s, C.STAGES); }
export function prestigePoints(s) { return Math.min(10, Math.floor(totalMedals(s) / C.PRESTIGE_POINT_MEDALS)); }
export function doPrestige(s, now) {
  if (!canPrestige(s)) return null;
  const pts = prestigePoints(s);
  const oldPts = s.prestige?.points || 0;
  const keep = { color: s.color, leaders: s.leaders, leader: s.leader, settings: s.settings, stats: s.stats, flags: s.flags, created: s.created, contest: s.contest, daily: s.daily, today: s.today, streak: s.streak, vsStats: s.vsStats };
  const shelf = [...s.prestige.shelf, { cycle: s.cycle + 1, date: dayKey(now), color: s.color, medals: totalMedals(s) }];
  const cycle = s.cycle + 1;
  const fresh = newState(now);
  Object.assign(s, fresh, keep);
  s.cycle = cycle;
  s.prestige = { points: oldPts + pts, shelf };
  s.res.plastic = 300 * (1 + cycle);
  return { points: pts };
}
export function speedMult(s) { return s.cycle > 0 ? 0.5 : 1; }
