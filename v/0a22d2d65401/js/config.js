import { ipow } from './dmath.js';
export const GAME = {
  id: 'diorama-sensen',
  title: 'ジオラマ戦線',
  saveKey: 'dsen.save.v1',
  rulesVer: 1,
};
export const DT = 1 / 60;
export const FIELD_W = 14;
export const SPEED = 3.4;
export const PALETTE = [
  { id: 'ai', name: '藍', hex: 0x2f55a4 },
  { id: 'shu', name: '朱', hex: 0xcf4a2e },
  { id: 'yamabuki', name: '山吹', hex: 0xe8a823 },
  { id: 'wakakusa', name: '若草', hex: 0x5aa23a },
  { id: 'sora', name: '空', hex: 0x3aa6dc },
  { id: 'sakura', name: '桜', hex: 0xe57fa2 },
  { id: 'murasaki', name: '紫', hex: 0x8152b0 },
  { id: 'kogecha', name: '焦茶', hex: 0x8a5a2b },
];
export const GRAY = 0x9b9b98;
export const UNIT = {
  inf: { name: '歩兵', cost: 1, hp: 10, atk: 2, range: 6, minRange: 0, cd: 1.0, speed: 1.0, splash: 0, r: 0.34 },
  tank: { name: 'ゾウ', cost: 5, hp: 60, atk: 12, range: 8, minRange: 0, cd: 2.5, speed: 0.7, splash: 1.2, r: 0.62 },
  art: { name: 'ウマ砲兵', cost: 3, hp: 15, atk: 13, range: 14, minRange: 4, cd: 4.5, speed: 0.6, splash: 2.2, r: 0.5 },
  leader: { name: '隊長', cost: 0, hp: 40, atk: 4, range: 7, minRange: 0, cd: 0.5, speed: 1.0, splash: 0, r: 0.42 },
};
export const TYPES = ['inf', 'tank', 'art'];
export const STRONG = { inf: 'art', art: 'tank', tank: 'inf' };
export function counter(a, b) {
  if (STRONG[a] === b) return 1.5;
  if (STRONG[b] === a) return 0.67;
  return 1;
}
export const levelMult = (lv) => 1 + 0.1 * (lv - 1);
export const HQ_MAX = 15;
const HQ_TIME = [10, 30, 60, 120, 300, 600, 1500, 2700, 4800, 7200, 10800, 18000, 28800, 43200];
const HQ_MEDALS = [0, 3, 6, 10, 15, 20, 26, 32, 40, 48, 56, 64, 72, 80];
const r10 = (x) => (x >= 100 ? Math.round(x / 10) * 10 : Math.round(x));
export function hqCost(to) {
  const p = r10(150 * ipow(1.7, to - 2));
  return { plastic: p, paint: to >= 6 ? r10(p * 0.4) : 0, glue: to >= 10 ? r10(p * 0.1) : 0 };
}
export const hqTime = (to) => HQ_TIME[to - 2] ?? 43200;
export const hqMedals = (to) => HQ_MEDALS[to - 2] ?? 80;
export const BUILDINGS = {
  hq: { name: '司令部', mult: 1, unlock: [1], desc: 'すべての建物の上限。台座の広さ。' },
  barracks: { name: '兵舎', mult: 0.6, unlock: [2], desc: '出撃できる量（出撃コスト）が増える。歩兵のレベル上限。' },
  plasticShop: { name: 'プラ工房', mult: 0.4, unlock: [1, 3, 10], desc: 'プラを作る。10 時間分までたまる。' },
  storage: { name: '倉庫', mult: 0.3, unlock: [3], desc: '資源を持てる量が増える。' },
  tankYard: { name: 'ゾウ小屋', mult: 0.6, unlock: [4], desc: 'ゾウを出せる。ゾウのレベル上限。' },
  paintShelf: { name: '塗料棚', mult: 0.4, unlock: [5, 12], desc: '塗料を作る。10 時間分までたまる。' },
  paintBooth: { name: '塗装ブース', mult: 0.7, unlock: [5], desc: '全員の体力と攻撃が上がる。部隊の色を変えられる。' },
  artPit: { name: '砲兵陣地', mult: 0.6, unlock: [6], desc: 'ウマ砲兵を出せる。ウマ砲兵のレベル上限。' },
  lab: { name: '研究机', mult: 0.5, unlock: [7], desc: '設計図で兵種のレベルを上げる。' },
  glueLab: { name: '接着剤ラボ', mult: 0.5, unlock: [9], desc: '接着剤を作る。10 時間分までたまる。' },
};
export const BUILD_ORDER = ['hq', 'barracks', 'plasticShop', 'storage', 'tankYard', 'paintShelf', 'paintBooth', 'artPit', 'lab', 'glueLab'];
export function buildCost(kind, to) {
  if (kind === 'hq') return hqCost(to);
  const base = to <= 1 ? { plastic: 100, paint: 0, glue: 0 } : hqCost(to);
  const m = BUILDINGS[kind].mult;
  return { plastic: r10(base.plastic * m), paint: r10(base.paint * m), glue: r10(base.glue * m) };
}
export function buildTime(kind, to) {
  if (kind === 'hq') return hqTime(to);
  if (to <= 1) return 10;
  return Math.max(10, Math.round(hqTime(to) * 0.35));
}
export const FREE_FINISH = 300;
export const PROD_HOURS = 10;
export const plasticRate = (lv) => (lv > 0 ? r10(200 * ipow(1.35, lv - 1)) : 0);
export const paintRate = (lv) => r10(plasticRate(lv) * 0.6);
export const glueRate = (lv) => r10(plasticRate(lv) * 0.3);
export const storageCap = (lv) => 1000 + (lv > 0 ? r10(400 * ipow(1.7, lv - 1)) : 0);
export const barracksCap = (lv) => Math.round(10 + (Math.max(1, lv) - 1) * 90 / 14);
export const paintBonus = (lv) => 0.05 * Math.max(0, lv - 1);
export const unitCap = (bLv) => Math.max(1, bLv * 2);
export function researchCost(lv) { const p = r10(100 * ipow(1.25, lv - 1)); return { blueprints: Math.ceil(lv / 3), plastic: p, paint: lv >= 4 ? r10(p * 0.8) : 0 }; }
export function researchTime(lv, labLv) { return Math.max(10, Math.round(hqTime(Math.min(15, lv + 1)) * 0.35 * (1 - 0.03 * labLv))); }
export const STAGES = 36;
export const stagePower = (n, cycle = 0) => Math.round(100 * ipow(1.105, n - 1) * ipow(1.5, cycle));
export const expectedCarry = (n) => Math.min(100, 10 + (n - 1) * 2.6);
export const enemyCost = (n) => Math.round(expectedCarry(n) * 1.5);
export const GATE = {
  add: [0.3, 0.45], sub: 0.2,
  cap: (carry) => Math.max(40, Math.round(carry * 3)),
  enemyMult: 1.12,
};
export function firstReward(n, cycle = 0) {
  const p = stagePower(n, 0) * ipow(1.5, cycle);
  return { plastic: r10(p * 6), paint: n >= 6 ? r10(p * 2.4) : 0, glue: n >= 25 ? r10(p * 0.6) : 0, blueprints: n % 12 === 0 ? 10 : 2 };
}
export const AUTO_PER_DAY = 5;
export const PRESTIGE_POINT_MEDALS = 10;
export const SKILL_ATK = 0.03;
