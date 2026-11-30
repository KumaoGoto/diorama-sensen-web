import { GAME } from './config.js';
import { migrate } from './meta.js';
export function canStore() {
  try { const k = GAME.saveKey + '.probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; }
}
export function load(now) {
  try {
    const raw = localStorage.getItem(GAME.saveKey);
    if (!raw) return null;
    return migrate(JSON.parse(raw), now);
  } catch (e) { console.error('load', e); return null; }
}
export function save(s) {
  try { localStorage.setItem(GAME.saveKey, JSON.stringify(s)); return true; } catch (e) { return false; }
}
export function wipe() { try { localStorage.removeItem(GAME.saveKey); } catch (e) {   } }
export function askPersist() {
  try {
    if (/firefox/i.test(navigator.userAgent)) return;
    navigator.storage?.persist?.();
  } catch (e) {   }
}
const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
export async function exportCode(s) {
  const json = new TextEncoder().encode(JSON.stringify(s));
  if (typeof CompressionStream === 'function') return 'DS1-' + b64u(await pipe(json, new CompressionStream('deflate-raw')));
  return 'DS0-' + b64u(json);
}
export async function importCode(code, now) {
  const c = (code || '').trim().replace(/\s+/g, '');
  let bytes;
  if (c.startsWith('DS1-')) {
    if (typeof DecompressionStream !== 'function') throw new Error('このブラウザでは読めないコード');
    bytes = await pipe(unb64u(c.slice(4)), new DecompressionStream('deflate-raw'));
  } else if (c.startsWith('DS0-')) bytes = unb64u(c.slice(4));
  else throw new Error('引き継ぎコードの形ではない');
  const obj = JSON.parse(new TextDecoder().decode(bytes));
  if (!obj || obj.v !== 1 || !obj.b || !obj.res) throw new Error('中身が読めない');
  return migrate(obj, now);
}
