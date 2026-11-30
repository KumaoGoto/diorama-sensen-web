import { DAILY } from './stages.js';
import { dayKey, addDays, DAILY_EPOCH } from './meta.js';
const W = 1080, H = 1350;
const FONT = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const sec1 = (t) => (Math.round(t * 10) / 10).toFixed(1);
function mix(a, b, k) {
  const pa = [a >> 16, (a >> 8) & 255, a & 255], pb = [b >> 16, (b >> 8) & 255, b & 255];
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
function drawShot(g, shot, h, fy) {
  const s = Math.max(W / shot.width, h / shot.height);
  const sw = W / s, sh = h / s;
  const sx = (shot.width - sw) / 2;
  const sy = Math.max(0, Math.min(shot.height - sh, shot.height * fy - sh / 2));
  g.drawImage(shot, sx, sy, sw, sh, 0, 0, W, h);
}
function medal(g, x, y, r, on) {
  g.save();
  g.fillStyle = on ? '#f3c14a' : 'rgba(255,255,255,0.12)';
  g.strokeStyle = on ? '#8a5a12' : 'rgba(255,255,255,0.25)'; g.lineWidth = 4;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = on ? '#fff6d0' : 'rgba(255,255,255,0.25)';
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.28 : r * 0.62; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
  g.restore();
}
export function makeCard(shot, info) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const team = info.team ?? 0x2f55a4;
  const band = info.photo ? 150 : 300;
  const ih = H - band + 36;
  g.fillStyle = '#1d1712'; g.fillRect(0, 0, W, H);
  if (shot) drawShot(g, shot, ih, shot.height > shot.width ? 0.56 : 0.5);
  const fade = g.createLinearGradient(0, ih - 260, 0, ih);
  fade.addColorStop(0, 'rgba(29,23,18,0)'); fade.addColorStop(1, 'rgba(29,23,18,0.92)');
  g.fillStyle = fade; g.fillRect(0, ih - 260, W, 260);
  const by = H - band;
  const bg = g.createLinearGradient(0, by, 0, H);
  bg.addColorStop(0, '#2a2119'); bg.addColorStop(1, '#17120d');
  g.fillStyle = bg; rr(g, 0, by, W, band + 40, 36); g.fill();
  g.fillStyle = hex(team); g.fillRect(0, by - 2, W, 8);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff'; g.font = `900 58px ${FONT}`; g.textAlign = 'left';
  g.fillText('ジオラマ戦線', 52, by + (info.photo ? 82 : 86));
  g.fillStyle = '#cdbb98'; g.font = `700 26px ${FONT}`;
  g.fillText('どうぶつ小隊で、台座を塗り戻せ', 54, by + (info.photo ? 122 : 128));
  if (!info.photo) {
    g.textAlign = 'right';
    g.font = `900 104px ${FONT}`;
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = info.won ? mix(team, 0x000000, 0.45) : '#3a3631';
    const V = info.vs;
    const head = V ? (V.won ? '勝ち！' : V.draw ? '引き分け' : '負け…') : info.contest ? `${sec1(info.time)}秒` : info.won ? '勝利！' : '撤退…';
    g.strokeText(head, W - 50, by + 112);
    g.fillStyle = info.won ? '#ffe27a' : '#cfc8bd'; g.fillText(head, W - 50, by + 112);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `900 40px ${FONT}`;
    const D = info.daily;
    const name = V ? `オンライン対戦・${V.theme}` : info.contest ? '今週の模型コンテスト' : D ? `${info.stage}${D.streak >= 2 ? `・${D.streak}日連続` : ''}` : info.stage;
    g.fillText(name, 52, by + 196, W - 360);
    g.font = `700 32px ${FONT}`; g.fillStyle = '#e8dcc6';
    g.fillText(V ? `司令部 ${V.my}% 対 ${V.foe}%・部隊 ${V.myAlive} 対 ${V.foeAlive} 体` : `どうぶつ小隊 最大 ${info.peak} 体 → 残り ${info.alive} 体・${sec1(info.time)} 秒`, 54, by + 252, W - 330);
    if (!info.contest && !V) for (let i = 0; i < 3; i++) medal(g, W - 214 + i * 82, by + 222, 30, !!info.medals?.[i]);
  }
  if (info.hashtag) {
    g.textAlign = 'right'; g.font = `700 26px ${FONT}`; g.fillStyle = '#a8977a';
    g.fillText(info.hashtag, W - 52, info.photo ? by + 122 : H - 22);
  }
  return c;
}
function bar(alive, peak) {
  const n = peak ? Math.round((alive / peak) * 10) : 0;
  return '🟦'.repeat(n) + '⬜'.repeat(10 - n);
}
export function shareText(info) {
  if (info.photo) return 'ジオラマ戦線のどうぶつ小隊を撮った';
  if (info.vs) {
    const V = info.vs;
    return `ジオラマ戦線のオンライン対戦で${V.won ? '勝った！' : V.draw ? '引き分け' : '負けた…'}\n司令部 ${V.my}% 対 ${V.foe}%・残った部隊 ${V.myAlive} 対 ${V.foeAlive} 体\n相手の隊長：${V.foeLeader}`;
  }
  if (info.daily) {
    const D = info.daily;
    const out = [`ジオラマ戦線 ${info.stage}${D.no > 0 ? ` 第${D.no}回` : ''} ${info.won ? '勝利！' : '撤退…'}`];
    out.push(info.won ? `どうぶつ小隊 最大${info.peak}体→残り${info.alive}体・${sec1(info.time)}秒` : `どうぶつ小隊 最大${info.peak}体`);
    const extra = [D.marks ? `ゲート ${D.marks}` : '', D.streak >= 2 ? `🔥${D.streak}日連続` : ''].filter(Boolean).join(' ');
    if (extra) out.push(extra);
    out.push(bar(info.alive, info.peak));
    if (D.chal) out.push(D.beat ? `挑戦に勝った！（相手は残り${D.chal.alive}体）` : `挑戦は届かなかった…（相手は残り${D.chal.alive}体）`);
    if (info.won) out.push('この記録、こえられる？');
    return out.join('\n');
  }
  const head = info.contest
    ? `今週の模型コンテスト ${sec1(info.time)} 秒`
    : `「${info.stage}」${info.won ? 'に勝った！' : 'で撤退…'}`;
  const medals = info.contest ? '' : ' ' + '🏅'.repeat(info.medals.filter(Boolean).length);
  return `ジオラマ戦線 ${head}\nどうぶつ小隊 最大${info.peak}体→残り${info.alive}体${medals}\n${bar(info.alive, info.peak)}`;
}
export function toJpeg(c, q = 0.9) {
  return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', q));
}
export function challengeQuery(day, run) {
  return `c=${DAILY.ver}.${day.replace(/-/g, '')}.${run.alive | 0}.${run.t10 | 0}`;
}
export function parseChallenge(search, today) {
  const m = /(?:^\?|&)c=(\d+)\.(\d{4})(\d{2})(\d{2})\.(\d{1,4})\.(\d{1,5})(?:&|$)/.exec(String(search || ''));
  if (!m || +m[1] !== DAILY.ver) return null;
  const day = `${m[2]}-${m[3]}-${m[4]}`;
  if (dayKey(new Date(+m[2], +m[3] - 1, +m[4]).getTime()) !== day) return null;
  if (day < DAILY_EPOCH || day > addDays(today, 1)) return null;
  const t10 = +m[6];
  if (t10 < 1) return null;
  return { day, alive: +m[5], t10 };
}
export function parseInvite(search) {
  const m = /(?:^\?|&)r=(\d{6})(?:&|$)/.exec(String(search || ''));
  return m ? m[1] : null;
}
