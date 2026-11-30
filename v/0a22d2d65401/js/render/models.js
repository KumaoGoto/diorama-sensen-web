import * as THREE from 'three';
import { mulberry32 } from '../rng.js';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export class Kit {
  constructor() { this.pos = []; this.nrm = []; this.part = []; this.col = []; }
  add(g, o = {}) {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    const s = o.s == null ? 1 : o.s;
    const q = o.q || _q.setFromEuler(_e.set(...(o.r || [0, 0, 0])));
    _m.compose(_v.set(...(o.p || [0, 0, 0])), q, typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    geo.applyMatrix4(_m);
    if (o.flat) geo.computeVertexNormals();
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    const AO = geo.attributes.aoc?.array;
    _c.set(o.color ?? 0xffffff);
    const rnd = o.jitter ? mulberry32(o.seed || 1) : null;
    for (let i = 0, j = 0; i < P.length; i += 3, j++) {
      this.pos.push(P[i], P[i + 1], P[i + 2]);
      this.nrm.push(N[i], N[i + 1], N[i + 2]);
      this.part.push(o.part ?? 0);
      const k = (rnd ? 1 + (rnd() - 0.5) * o.jitter : 1) * (AO ? AO[j] : 1);
      this.col.push(_c.r * k, _c.g * k, _c.b * k);
    }
    geo.dispose();
    return this;
  }
  limb(a, b, r, o = {}) { const t = span(a, b); return this.add(new THREE.CapsuleGeometry(r, Math.max(0.001, t.len), o.cap || 1, o.n || 6), { ...o, p: t.p, q: t.q }); }
  rod(a, b, r, o = {}) { const t = span(a, b); return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, t.len, o.n || 8), { ...o, p: t.p, q: t.q }); }
  bar(a, b, w, d, o = {}) { const t = span(a, b); return this.add(new THREE.BoxGeometry(w, t.len, d), { ...o, p: t.p, q: t.q }); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
function span(a, b) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length();
  _d.divideScalar(len || 1);
  return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: new THREE.Quaternion().setFromUnitVectors(_up, _d), len };
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, n = 10, ...rest) => new THREE.CylinderGeometry(rt, rb, h, n, ...rest);
const sph = (r, ws = 8, hs = 6, tl = Math.PI) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, tl);
function prism(w, h, d) {
  const a = [-w / 2, 0], b = [w / 2, 0], c = [0, h];
  const z0 = -d / 2, z1 = d / 2;
  const P = [];
  const tri = (p, q, r) => P.push(...p, ...q, ...r);
  const v = (pt, z) => [pt[0], pt[1], z];
  tri(v(a, z1), v(b, z1), v(c, z1)); tri(v(b, z0), v(a, z0), v(c, z0));
  tri(v(a, z0), v(a, z1), v(c, z1)); tri(v(a, z0), v(c, z1), v(c, z0));
  tri(v(b, z1), v(b, z0), v(c, z0)); tri(v(b, z1), v(c, z0), v(c, z1));
  tri(v(a, z0), v(b, z0), v(b, z1)); tri(v(a, z0), v(b, z1), v(a, z1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}
const halfDisc = (r, t, n = 16) => cyl(r, r, t, n, 1, false, Math.PI / 2, Math.PI);
function hash3(x, y, z) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function clump(r, seed, seg = 10, squash = 0.86) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7)));
  const p = g.attributes.position;
  const ao = new Float32Array(p.count);
  const o = seed * 1.37;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = vnoise(x * 2.1 + o, y * 2.1 + o * 0.7, z * 2.1) * 0.62 + vnoise(x * 4.6 + o, y * 4.6, z * 4.6 + o) * 0.38;
    let d = 0.74 + n * 0.5;
    if (y < -0.35) d *= 0.88;
    p.setXYZ(i, x * d * r, y * d * r * squash, z * d * r);
    ao[i] = Math.min(1.08, (0.55 + Math.max(0, Math.min(1, (n - 0.28) / 0.45)) * 0.45) * (0.8 + 0.28 * (y * 0.5 + 0.5)));
  }
  g.computeVertexNormals();
  g.setAttribute('aoc', new THREE.Float32BufferAttribute(ao, 1));
  return g;
}
export const SHADER_TIME = { value: 0 };
export const BASE_TOP = { value: new THREE.Color(0.2, 0.27, 0.1) };
const SHADE_FRAG_TOP = `
varying float vPart; varying float vY; varying float vAo;`;
function shadeInject(sh, frag) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = sRough;`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = sMetal;`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += sGlow;`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= mix(1.0, vAo, 0.7);`)
    .replace('#include <opaque_fragment>', `
float rimK = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
outgoingLight += diffuseColor.rgb * rimK * 0.28 * vAo;
#include <opaque_fragment>`)
    .replace('vec4 diffuseColor = vec4( diffuse, opacity );', frag);
}
export function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float part; attribute vec3 iColor; attribute float iPaint; attribute float iFlash;
uniform float uTime;
varying float vPart; varying float vY; varying vec3 vTeam; varying float vPaint; varying float vFlash; varying float vAo;
varying float vVar; varying float vUp; varying vec2 vLoc;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = part; vY = position.y; vTeam = iColor; vPaint = iPaint; vFlash = iFlash;
vAo = part < 0.5 ? 0.82 : mix(0.58, 1.0, smoothstep(0.04, 0.62, position.y));
vVar = fract(sin(float(gl_InstanceID) * 12.9898 + 4.1) * 43758.5453);
vUp = normal.y; vLoc = position.xz;
if (part > 10.5) {
  float ph = 0.0;
  #ifdef USE_INSTANCING
  ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z;
  #endif
  float d = max(position.z - 0.02, 0.0);
  transformed.x += (sin(position.z * 9.0 - uTime * 7.0 + ph) * 0.045 + sin(position.z * 15.0 - uTime * 11.0 + ph) * 0.015) * d * 2.0;
  transformed.y += sin(position.z * 6.0 - uTime * 5.0 + ph) * 0.02 * d;
}`);
    sh.uniforms.uTime = SHADER_TIME; sh.uniforms.uBaseTop = BASE_TOP;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTeam; varying float vPaint; varying float vFlash; varying float vVar; varying float vUp; varying vec2 vLoc;
uniform vec3 uBaseTop;${SHADE_FRAG_TOP}`);
    shadeInject(sh, `
vec3 pc; float p = floor(vPart + 0.5);
float sRough = 0.45, sMetal = 0.0; vec3 sGlow = vec3(0.0);
float hv = 0.95 + vVar * 0.1;   // 1 体ずつの塗りのむら
if (p < 0.5) {
  pc = vec3(0.13, 0.105, 0.075); sRough = 0.55;
  if (vUp > 0.9) {   // 台座の上は地面に合わせた粉（フロック）
    float n = fract(sin(dot(floor(vLoc * 70.0), vec2(12.9898, 78.233))) * 43758.5453);
    pc = uBaseTop * (0.75 + n * 0.5); sRough = 0.95;
  }
}
else if (p < 1.5 || (p > 10.5 && p < 11.5)) { pc = vTeam * hv; sRough = 0.4; }
else if (p > 11.5) { pc = mix(vTeam, vec3(1.0, 0.92, 0.7), 0.55); sRough = 0.4; }
else if (p < 2.5) { pc = mix(vec3(0.86, 0.6, 0.43), vec3(0.78, 0.52, 0.36), vVar); sRough = 0.52; }
else if (p < 3.5) { pc = (vTeam * 0.42 + vec3(0.025, 0.02, 0.012)) * hv; sRough = 0.55; }
else if (p < 4.5) { pc = vec3(0.09, 0.09, 0.095); sRough = 0.32; sMetal = 0.75; }
else if (p < 5.5) { pc = mix(vTeam, vec3(1.0, 0.92, 0.7), 0.55); sRough = 0.35; }
else if (p < 6.5) { pc = vec3(0.3, 0.155, 0.065); sRough = 0.5; }
else if (p < 7.5) { pc = vec3(0.82, 0.8, 0.74); sRough = 0.45; }
else if (p < 8.5) { pc = vec3(0.045, 0.035, 0.03); sRough = 0.38; }
else if (p < 9.5) { pc = vec3(1.0, 0.85, 0.55); sGlow = vec3(2.6, 1.9, 1.0); }
else if (p < 10.5) { pc = vec3(0.95, 0.68, 0.28); sRough = 0.28; sMetal = 0.9; }
float gy = smoothstep(vPaint - 0.04, vPaint + 0.04, vY);
vec3 gray = vec3(0.33, 0.33, 0.32) * (p < 0.5 ? 0.82 : 1.0);
float wet = (1.0 - abs(gy * 2.0 - 1.0)) * step(-1.0, vPaint) * step(vPaint, 50.0);
pc = mix(pc, gray, gy) + wet * 0.08;
sRough = mix(sRough, 0.72, gy); sMetal = mix(sMetal, 0.0, gy); sGlow *= 1.0 - gy;
pc = mix(pc, vec3(1.0, 0.95, 0.85), vFlash * 0.5);   // どうぶつの光（animals.js）と同じくらいに
sGlow += vec3(1.0, 0.85, 0.6) * vFlash * 0.4;
vec4 diffuseColor = vec4(pc, opacity);`);
  };
  m.customProgramCacheKey = () => 'paint-v3';
  return m;
}
export function staticMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float part;
uniform float uTime;
varying float vPart; varying float vY; varying float vAo;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = part; vY = position.y;
vAo = mix(0.55, 1.0, smoothstep(0.0, 0.7, position.y));
if (part > 1.5 && part < 2.5) {   // 葉と草は風で少しゆれる
  vec3 wp = modelMatrix[3].xyz;
  #ifdef USE_INSTANCING
  wp += instanceMatrix[3].xyz;
  #endif
  float h = max(position.y, 0.0);
  float ph = uTime * 1.5 + wp.x * 0.35 + wp.z * 0.27;
  float sw = (sin(ph) * 0.65 + sin(ph * 2.3 + 1.7) * 0.25) * (0.014 * h * h + 0.03 * h);
  transformed.x += sw; transformed.z += sw * 0.55;
}`);
    sh.uniforms.uTime = SHADER_TIME;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${SHADE_FRAG_TOP}`);
    shadeInject(sh, `
float p = floor(vPart + 0.5);
float sRough = roughness, sMetal = metalness; vec3 sGlow = vec3(0.0);
if (p > 0.5 && p < 1.5) sRough = 0.5;
else if (p > 7.5 && p < 8.5) sRough = 0.22;
else if (p > 8.5 && p < 9.5) { sRough = 0.4; sMetal = 0.5; }
else if (p > 9.5 && p < 10.5) { sRough = 0.3; sGlow = vec3(1.0); }
else if (p > 10.5) { sRough = 0.06; sMetal = 0.3; }
vec4 diffuseColor = vec4( diffuse, opacity );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
sGlow *= diffuseColor.rgb * 2.3;`);
  };
  m.customProgramCacheKey = () => 'static-v3';
  return m;
}
export function makeInstanced(geo, mat, count) {
  const g = geo.clone();
  g.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('iPaint', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  g.setAttribute('iFlash', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  const im = new THREE.InstancedMesh(g, mat, count);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (const k of ['iColor', 'iPaint', 'iFlash']) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}
export function figureBaseGeo() {
  const k = new Kit();
  k.add(cyl(0.33, 0.345, 0.05, 20, 1, true), { part: 0, p: [0, 0.025, 0] });
  k.add(cyl(0.3, 0.33, 0.025, 20, 1, false), { part: 0, p: [0, 0.0625, 0] });
  k.add(new THREE.CircleGeometry(0.345, 20).rotateX(Math.PI / 2), { part: 5, p: [0, 0.001, 0] });
  return k.build();
}
export function corkGunGeo() {
  const k = new Kit();
  k.bar([0, -0.03, -0.23], [0, 0.015, -0.02], 0.062, 0.1, { part: 6 });
  k.bar([0, 0.012, -0.03], [0, 0.03, 0.24], 0.05, 0.062, { part: 6 });
  k.rod([0, 0.055, 0.0], [0, 0.055, 0.42], 0.027, { part: 4, n: 10 });
  k.add(box(0.04, 0.06, 0.09), { part: 4, p: [0, 0.04, 0.0] });
  k.add(cyl(0.035, 0.035, 0.026, 10), { part: 10, p: [0, 0.055, 0.405], r: [Math.PI / 2, 0, 0] });
  k.add(cyl(0.03, 0.036, 0.055, 10), { part: 2, p: [0, 0.055, 0.448], r: [Math.PI / 2, 0, 0] });
  k.rod([0, 0.03, 0.44], [0, 0.012, 0.22], 0.005, { part: 7, n: 4 });
  k.add(box(0.012, 0.035, 0.04), { part: 4, p: [0, -0.01, 0.04] });
  return k.build();
}
export function corkGeo() {
  return new THREE.CylinderGeometry(0.036, 0.046, 0.1, 10).rotateX(Math.PI / 2);
}
export function officerCapGeo() {
  const k = new Kit();
  k.add(cyl(0.15, 0.135, 0.09, 16), { part: 1, p: [0, 0.03, 0] });
  k.add(cyl(0.17, 0.165, 0.035, 16), { part: 3, p: [0, 0.085, 0.01], r: [0.08, 0, 0] });
  k.add(cyl(0.14, 0.14, 0.014, 16, 1, false, -Math.PI * 0.5, Math.PI), { part: 8, p: [0, -0.005, 0.05], r: [-0.25, 0, 0] });
  k.add(box(0.04, 0.035, 0.012), { part: 10, p: [0, 0.045, 0.148] });
  k.add(box(0.3, 0.016, 0.01), { part: 10, p: [0, 0.0, 0.142] });
  return k.build();
}
export function backCannonGeo() {
  const k = new Kit();
  k.add(box(0.46, 0.03, 0.42), { part: 1, p: [0, 0, 0] });
  for (const x of [-0.23, 0.23]) k.add(box(0.012, 0.12, 0.42), { part: 5, p: [x, -0.055, 0] });
  k.add(box(0.2, 0.08, 0.32), { part: 6, p: [0, 0.055, -0.02] });
  k.rod([0, 0.13, -0.18], [0, 0.21, 0.34], 0.062, { part: 4, n: 12, r2: 0.05 });
  k.add(cyl(0.07, 0.07, 0.03, 12), { part: 10, p: [0, 0.205, 0.31], r: [Math.PI / 2 - 0.15, 0, 0] });
  k.add(sph(0.07, 10, 7), { part: 4, p: [0, 0.125, -0.2] });
  for (const x of [-0.12, 0.12]) k.add(cyl(0.09, 0.09, 0.03, 12), { part: 6, p: [x, 0.08, -0.05], r: [0, 0, Math.PI / 2] });
  return k.build();
}
export function balloonsGeo() {
  const k = new Kit();
  const B = [[0, 1.55, 0, 0.36, 1], [-0.42, 1.38, 0.12, 0.3, 12], [0.4, 1.4, -0.1, 0.32, 5], [0.12, 1.3, 0.42, 0.28, 7],
    [-0.15, 1.35, -0.42, 0.3, 12], [0.3, 1.88, 0.18, 0.27, 5], [-0.3, 1.86, -0.12, 0.28, 1]];
  for (const [x, y, z, r, part] of B) {
    k.add(new THREE.SphereGeometry(r, 14, 10), { part, p: [x, y, z], s: [1, 1.15, 1] });
    k.add(cyl(0.03, 0.05, 0.06, 8), { part, p: [x, y - r * 1.12, z] });
    k.limb([x, y - r * 1.1, z], [0, 0.0, 0], 0.006, { part: 7, n: 4 });
  }
  return k.build();
}
export function hqGeo() {
  const k = new Kit();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.add(new THREE.CapsuleGeometry(0.13, 0.3, 2, 6), { part: 7, p: [Math.cos(a) * 1.85, 0.13, Math.sin(a) * 1.85], r: [0, -a, Math.PI / 2], s: [1, 1, 0.75] });
    k.add(new THREE.CapsuleGeometry(0.12, 0.28, 2, 6), { part: 7, p: [Math.cos(a + 0.2) * 1.85, 0.36, Math.sin(a + 0.2) * 1.85], r: [0, -a - 0.2, Math.PI / 2], s: [1, 1, 0.75] });
  }
  k.add(box(1.5, 0.06, 1.5), { part: 0, p: [0, 0.03, 0] });
  k.add(cyl(0.02, 1.25, 1.35, 4, 1, true), { part: 1, p: [0, 0.72, 0], r: [0, Math.PI / 4, 0] });
  k.add(box(0.5, 0.7, 0.04), { part: 8, p: [0, 0.38, -0.66], r: [-0.2, 0, 0] });
  k.add(box(0.9, 0.5, 0.6), { part: 6, p: [-0.7, 0.25, 0.6] });
  k.add(box(0.5, 0.4, 0.5), { part: 3, p: [0.7, 0.2, 0.7], r: [0, 0.4, 0] });
  k.add(cyl(0.03, 0.03, 2.6, 6), { part: 4, p: [0.95, 1.3, 0.95] });
  k.add(box(0.02, 0.45, 0.75), { part: 5, p: [0.95, 2.35, 1.32] });
  k.rod([-0.9, 0.3, -0.9], [-0.95, 2.2, -0.95], 0.015, { part: 4, n: 4 });
  return k.build();
}
export function flagGeo() {
  const k = new Kit();
  k.add(cyl(0.5, 0.6, 0.12, 18), { part: 0, p: [0, 0.06, 0] });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.add(new THREE.CapsuleGeometry(0.1, 0.18, 2, 6), { part: 7, p: [Math.cos(a) * 0.68, 0.18, Math.sin(a) * 0.68], r: [0, -a, Math.PI / 2], s: [1, 1, 0.75] });
  }
  k.add(cyl(0.035, 0.04, 2.4, 8), { part: 4, p: [0, 1.32, 0] });
  const fl = new THREE.PlaneGeometry(0.85, 0.52, 10, 3);
  const fp = fl.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.42) * 6) * 0.07 * (fp.getX(i) + 0.45));
  fl.computeVertexNormals();
  k.add(fl, { part: 11, p: [0, 2.22, 0.44], r: [0, Math.PI / 2, 0] });
  k.add(fl.clone().rotateY(Math.PI), { part: 11, p: [-0.004, 2.22, 0.44], r: [0, Math.PI / 2, 0] });
  k.add(sph(0.07, 10, 8), { part: 10, p: [0, 2.56, 0] });
  return k.build();
}
export function blisterDomeGeo() {
  const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(0.62, 0.75, 0.72);
  return g;
}
const LEAF = [[0x4f8a32, 0x5f9c3a, 0x3f7428, 0x76a845, 0x6a9a3a], [0x7d8a3c, 0x96904a, 0x6b7434, 0x8a8a40], [0x3e6b3a, 0x4d7a45, 0x2f5a35, 0x5a8a4a]];
export function treeGeo(theme, seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const trunk = theme === 1 ? 0x6b4d32 : 0x5b3d24;
  const leafs = LEAF[theme] || LEAF[0];
  if (theme === 2) {
    k.rod([0, 0, 0], [0, 1.6, 0], 0.1, { color: trunk, r2: 0.05, n: 7 });
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const r = 0.95 - i * 0.2, h = 0.75;
      const g = new THREE.ConeGeometry(r, h, 14, 2);
      const p = g.attributes.position;
      const ao = new Float32Array(p.count);
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
        const a = Math.atan2(z, x), rr = Math.hypot(x, z);
        const f = 1 + (Math.sin(a * 7 + i) * 0.5 + 0.5) * 0.22 * (rr / r);
        p.setX(j, x * f); p.setZ(j, z * f);
        if (y < -h / 2 + 0.01) p.setY(j, y - (Math.sin(a * 5 + seed) * 0.5 + 0.5) * 0.12);
        ao[j] = 0.6 + 0.4 * ((y + h / 2) / h);
      }
      g.computeVertexNormals();
      g.setAttribute('aoc', new THREE.Float32BufferAttribute(ao, 1));
      k.add(g, { color: leafs[i % leafs.length], p: [0, 0.75 + i * 0.48, 0], r: [0, rnd() * 3, 0], jitter: 0.12, seed: seed + i, part: 2 });
    }
  } else if (theme === 1 && rnd() < 0.5) {
    k.rod([0, 0, 0], [0.05, 1.45, 0], 0.13, { color: trunk, r2: 0.05, n: 7 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.7 + rnd(), y = 0.7 + i * 0.16, l = 0.45 + rnd() * 0.3;
      const tip = [Math.cos(a) * l, y + 0.3 + rnd() * 0.2, Math.sin(a) * l];
      k.rod([0, y, 0], tip, 0.045 - i * 0.004, { color: trunk, r2: 0.015, n: 5 });
      if (rnd() < 0.6) k.add(clump(0.18 + rnd() * 0.1, seed + i, 7), { color: leafs[(rnd() * leafs.length) | 0], p: tip, jitter: 0.15, seed: seed + i, part: 2 });
    }
  } else {
    k.rod([0, 0, 0], [0, 1.15, 0], 0.13, { color: trunk, r2: 0.07, n: 7 });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd(); k.rod([0, 0.8 + i * 0.12, 0], [Math.cos(a) * 0.35, 1.2 + i * 0.12, Math.sin(a) * 0.35], 0.04, { color: trunk, r2: 0.02, n: 5 }); }
    const n = 5 + ((rnd() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = rnd() * Math.PI * 2, rr = (1 - t) * 0.42 + rnd() * 0.12;
      const r = 0.5 - t * 0.18 + rnd() * 0.16;
      k.add(clump(r, seed + i * 7, i < 3 ? 11 : 9), { color: leafs[(rnd() * leafs.length) | 0], p: [Math.cos(a) * rr, 1.05 + t * 0.95 + rnd() * 0.15, Math.sin(a) * rr], r: [rnd() * 3, rnd() * 3, 0], jitter: 0.08, seed: seed + i * 7, part: 2 });
    }
  }
  return k.build();
}
export function bushGeo(seed = 3) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  for (let i = 0; i < 4; i++) k.add(clump(0.22 + rnd() * 0.14, seed + i * 5, 8, 0.8), { color: 0xffffff, p: [(rnd() - 0.5) * 0.5, 0.14 + rnd() * 0.08, (rnd() - 0.5) * 0.4], part: 2 });
  return k.build();
}
export function rockGeo(seed, color = 0x8f6a44, moss = false) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const make = (r, sy, o) => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    const nn = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = vnoise(x * 1.7 + o, y * 1.7, z * 1.7 + o) * 0.7 + vnoise(x * 4.3 + o, y * 4.3, z * 4.3) * 0.3;
      nn[i] = n;
      const d = 0.72 + n * 0.5;
      p.setXYZ(i, x * d * r, Math.max(-0.2, y * d * r * sy), z * d * r);
    }
    g.computeVertexNormals();
    const N = g.attributes.normal;
    const ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) ao[i] = (0.62 + 0.42 * Math.max(0, Math.min(1, (nn[i] - 0.3) / 0.4))) * (0.85 + 0.2 * Math.max(0, N.getY(i))) * (0.94 + 0.08 * Math.sin(p.getY(i) * 9 / r));
    g.setAttribute('aoc', new THREE.Float32BufferAttribute(ao, 1));
    return g;
  };
  k.add(make(1, 0.62, seed * 0.3), { color, p: [0, 0.3, 0], jitter: 0.25, seed, flat: true });
  k.add(make(0.45, 0.7, seed * 0.7), { color, p: [0.62, 0.15, 0.32], r: [1, 2, 0], jitter: 0.25, seed: seed + 1, flat: true });
  if (rnd() < 0.6) k.add(make(0.28, 0.8, seed), { color, p: [-0.55, 0.08, 0.45], jitter: 0.25, seed: seed + 2, flat: true });
  if (moss) k.add(clump(0.36, seed, 8, 0.45), { color: 0x5f8a35, p: [0.05, 0.62, -0.05], jitter: 0.15, seed });
  return k.build();
}
function windowOn(k, x, y, z, { lit = false, shutter = null, w = 0.32, h = 0.38, ry = 0 } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
  const at = (dx, dy, dz) => { const v = new THREE.Vector3(dx, dy, dz).applyQuaternion(q); return [x + v.x, y + v.y, z + v.z]; };
  k.add(box(w + 0.06, h + 0.06, 0.04), { color: 0xe8e2d0, p: at(0, 0, -0.012), q, part: 1 });
  k.add(box(w, h, 0.05), { color: lit ? 0xffc46a : 0x1d2733, p: at(0, 0, -0.02), q, part: lit ? 10 : 11 });
  k.add(box(0.025, h, 0.06), { color: 0xe8e2d0, p: at(0, 0, -0.025), q, part: 1 });
  k.add(box(w, 0.025, 0.06), { color: 0xe8e2d0, p: at(0, 0, -0.025), q, part: 1 });
  k.add(box(w + 0.12, 0.04, 0.1), { color: 0xcfc6b2, p: at(0, -h / 2 - 0.04, -0.04), q });
  if (shutter != null) for (const s of [-1, 1]) k.add(box(w * 0.5, h + 0.04, 0.025), { color: shutter, p: at(s * (w * 0.78 + 0.03), 0, -0.02), q, part: 1 });
}
function roofRows(k, w, h, d, y0, color, seed, rows = 5) {
  const sl = Math.hypot(w / 2, h), ang = Math.atan2(h, w / 2);
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows;
    k.add(box(sl / rows * 1.08, 0.035, d + 0.02), { color, p: [s * (w / 2) * (1 - t), y0 + h * t + 0.02, 0], r: [0, 0, s * -ang], jitter: 0.12, seed: seed + i * 3 + (s > 0 ? 50 : 0), part: 1 });
  }
}
export function houseGeo(theme, seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const wall = [0xeee0c4, 0xe8d6b0, 0xd9cdb5, 0xf2e8d8][(rnd() * 4) | 0];
  const roof = theme === 2 ? [0x5b6f7a, 0x7a5040, 0x4a5560][(rnd() * 3) | 0] : theme === 1 ? [0xb06a3f, 0xa0603a][(rnd() * 2) | 0] : [0xa8452f, 0x8e4a35, 0x5b6f7a, 0x9a3a2a][(rnd() * 4) | 0];
  const shut = [0x3f6e4a, 0x3a5a8a, 0x8a3a2a, 0x6a5a40][(rnd() * 4) | 0];
  const timber = theme === 0 && rnd() < 0.6;
  const w = 1.9 + rnd() * 0.7, d = 1.6 + rnd() * 0.5, h = 1.25 + rnd() * 0.4;
  k.add(box(w + 0.1, 0.2, d + 0.1), { color: 0x8a8070, p: [0, 0.1, 0], jitter: 0.1, seed });
  k.add(box(w, h - 0.2, d), { color: wall, p: [0, 0.2 + (h - 0.2) / 2, 0] });
  if (timber) {
    const tc = 0x4a3020;
    for (const zz of [-d / 2 - 0.012, d / 2 + 0.012]) {
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05, -w / 6, w / 6]) k.add(box(0.07, h - 0.2, 0.025), { color: tc, p: [x, 0.2 + (h - 0.2) / 2, zz] });
      k.add(box(w, 0.07, 0.025), { color: tc, p: [0, 0.2 + (h - 0.2) * 0.52, zz] });
      k.add(box(w, 0.07, 0.025), { color: tc, p: [0, h - 0.035, zz] });
      k.bar([-w / 2 + 0.05, 0.25, zz], [-w / 6, 0.2 + (h - 0.2) * 0.5, zz], 0.05, 0.025, { color: tc });
      k.bar([w / 2 - 0.05, 0.25, zz], [w / 6, 0.2 + (h - 0.2) * 0.5, zz], 0.05, 0.025, { color: tc });
    }
  }
  const rw = w * 1.16, rh = 0.62 + rnd() * 0.25, rd = d * 1.14;
  k.add(prism(rw, rh, rd), { color: roof, p: [0, h, 0], part: 1 });
  k.add(prism(w * 0.98, rh * 0.84, d + 0.02), { color: wall, p: [0, h, 0] });
  roofRows(k, rw, rh, rd, h, roof, seed);
  k.add(box(0.1, 0.07, rd + 0.04), { color: 0x5a3a2a, p: [0, h + rh + 0.01, 0] });
  const lit = rnd() < 0.7;
  k.add(box(0.46, 0.72, 0.05), { color: 0xe8e2d0, p: [0, 0.2 + 0.36, -d / 2 - 0.012], part: 1 });
  k.add(box(0.36, 0.64, 0.06), { color: [0x5a3a22, 0x3a4a6a, 0x6a2a22][(rnd() * 3) | 0], p: [0, 0.2 + 0.32, -d / 2 - 0.02], part: 1 });
  k.add(sph(0.02, 5, 4), { color: 0xd4ac55, p: [0.12, 0.52, -d / 2 - 0.06], part: 9 });
  k.add(box(0.56, 0.08, 0.22), { color: 0x9a9080, p: [0, 0.04, -d / 2 - 0.1] });
  for (const x of [-w / 3.2, w / 3.2]) windowOn(k, x, 0.2 + (h - 0.2) * 0.6, -d / 2, { lit: lit && rnd() < 0.7, shutter: shut });
  for (const x of [-w / 3.5, w / 3.5]) windowOn(k, x, 0.2 + (h - 0.2) * 0.6, d / 2, { lit: lit && rnd() < 0.5, shutter: shut, ry: Math.PI });
  if (w > 2.1) for (const s of [-1, 1]) windowOn(k, s * w / 2, 0.2 + (h - 0.2) * 0.6, 0, { lit: lit && rnd() < 0.5, ry: s * -Math.PI / 2 });
  const cx = (rnd() < 0.5 ? -1 : 1) * w / 4;
  k.add(box(0.28, 0.9, 0.28), { color: 0x9a7a62, p: [cx, h + rh * 0.55, d / 5], jitter: 0.1, seed });
  k.add(box(0.36, 0.06, 0.36), { color: 0x6a5a4a, p: [cx, h + rh * 0.55 + 0.46, d / 5] });
  if (rnd() < 0.6) k.add(clump(0.18, seed, 7, 0.8), { color: 0x4f8a32, p: [w / 2 - 0.2, 0.18, -d / 2 - 0.25] });
  if (rnd() < 0.5) { k.add(cyl(0.15, 0.13, 0.36, 10), { color: 0x7a5530, p: [-w / 2 - 0.2, 0.18, -d / 4], part: 1 }); k.add(cyl(0.155, 0.155, 0.03, 10), { color: 0x333333, p: [-w / 2 - 0.2, 0.3, -d / 4], part: 9 }); }
  return k.build();
}
export function wallGeo(len, seed, color = 0xb9ad96) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const n = Math.max(2, Math.round(len / 0.42));
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n) + (j % 2 ? len / n / 2 : 0);
    if (x > len / 2) continue;
    k.add(box(0.4, 0.17, 0.34), { color, p: [x, 0.085 + j * 0.17, (rnd() - 0.5) * 0.05], r: [0, (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.05], s: [0.96 + rnd() * 0.08, 0.95, 0.95], jitter: 0.3, seed: seed + i * 3 + j });
  }
  k.add(box(len + 0.05, 0.07, 0.4), { color: 0xa89c86, p: [0, 0.545, 0], jitter: 0.15, seed });
  if (rnd() < 0.7) k.add(clump(0.22, seed, 7, 0.6), { color: 0x5f8a35, p: [len * (rnd() - 0.5) * 0.6, 0.62, 0], jitter: 0.2, seed });
  return k.build();
}
export function sandbagGeo(len, seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const n = Math.max(2, Math.round(len / 0.48));
  for (let j = 0; j < 3; j++) for (let i = 0; i < n - (j === 2 ? 1 : 0); i++) {
    const x = -len / 2 + (i + 0.5) * (len / n) + (j % 2 ? len / n / 2 : 0);
    k.add(new THREE.CapsuleGeometry(0.12, 0.26, 3, 7), { color: [0xc9b483, 0xbfa977, 0xd2bf90][(rnd() * 3) | 0], p: [x, 0.1 + j * 0.17, (rnd() - 0.5) * 0.04], r: [0, (rnd() - 0.5) * 0.15, Math.PI / 2], s: [1, 1, 0.68], jitter: 0.12, seed: seed + i * 2 + j });
  }
  return k.build();
}
export function crateGeo(seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const n = 1 + ((rnd() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const px = (rnd() - 0.5) * 0.8, pz = (rnd() - 0.5) * 0.8, ry = rnd() * 1.5;
    if (rnd() < 0.35 && i < 2) {
      const c = [0x5a6a4a, 0x8a3a2a, 0x3a4a5a][(rnd() * 3) | 0];
      k.add(cyl(0.22, 0.22, 0.62, 14), { color: c, p: [px, 0.31, pz], part: 1 });
      for (const y of [0.18, 0.44]) k.add(cyl(0.228, 0.228, 0.03, 14), { color: c, p: [px, y, pz], part: 1 });
      k.add(cyl(0.2, 0.2, 0.01, 14), { color: 0x333333, p: [px, 0.625, pz], part: 9 });
      continue;
    }
    const s = 0.55 + rnd() * 0.25, y = s / 2 + (i === 2 ? 0.62 : 0);
    const c = [0xa57a45, 0x8d6a3c, 0x9a7a4a][(rnd() * 3) | 0];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
    k.add(box(s, s, s), { color: c, p: [px, y, pz], q, jitter: 0.12, seed: seed + i });
    const e = 0.05;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const v = new THREE.Vector3(dx * (s / 2 - e / 2 + 0.01), 0, dz * (s / 2 - e / 2 + 0.01)).applyQuaternion(q);
      k.add(box(e, s + 0.01, e), { color: 0x6a4a28, p: [px + v.x, y, pz + v.z], q });
    }
    for (const yy of [-1, 1]) k.add(box(s + 0.02, e, s + 0.02), { color: 0x6a4a28, p: [px, y + yy * (s / 2 - e / 2), pz], q });
  }
  return k.build();
}
export function warehouseGeo(seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const w = 3 + rnd(), d = 2.2 + rnd() * 0.6, h = 1.6;
  const c = [0x9a5a42, 0x7d8a8f, 0xb08a5a, 0x6a7a6a][(rnd() * 4) | 0];
  k.add(box(w, h, d), { color: c, p: [0, h / 2, 0] });
  for (const zz of [-d / 2 - 0.012, d / 2 + 0.012]) for (let x = -w / 2 + 0.12; x < w / 2; x += 0.2) k.add(box(0.05, h - 0.1, 0.025), { color: c, p: [x, h / 2, zz], jitter: 0.08, seed: (x * 100) | 0 });
  k.add(prism(w * 1.08, 0.62, d * 1.08), { color: 0x6a7884, p: [0, h, 0], part: 1 });
  k.add(box(w * 0.4, 0.12, 0.5), { color: 0x7a8a92, p: [0, h + 0.62, 0], part: 1 });
  k.add(box(1.24, 1.24, 0.05), { color: 0xd8d0bc, p: [0, 0.62, -d / 2 - 0.02], part: 1 });
  k.add(box(1.1, 1.1, 0.06), { color: 0x3a3a3a, p: [0, 0.57, -d / 2 - 0.03], part: 9 });
  for (let i = 0; i < 5; i++) k.add(box(1.1, 0.02, 0.07), { color: 0x2a2a2a, p: [0, 0.15 + i * 0.22, -d / 2 - 0.035], part: 9 });
  for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) windowOn(k, x, h * 0.66, -d / 2, { lit: rnd() < 0.5, w: 0.4, h: 0.3 });
  k.add(box(0.8, 0.24, 0.04), { color: 0xe8d8b0, p: [w / 2 - 0.7, h - 0.2, -d / 2 - 0.03], part: 1 });
  k.add(box(0.12, 0.06, 0.2), { color: 0x333333, p: [0, 1.32, -d / 2 - 0.12], part: 9 });
  k.add(sph(0.05, 6, 4), { color: 0xffd080, p: [0, 1.27, -d / 2 - 0.2], part: 10 });
  return k.build();
}
export function bridgeGeo(width, len, rail = 0x6b4a2a, deck = 0x9a7048) {
  const k = new Kit();
  const n = Math.round(len / 0.26);
  for (let i = 0; i < n; i++) k.add(box(width, 0.07, 0.22), { color: deck, p: [0, 0.12, -len / 2 + (i + 0.5) * (len / n)], r: [0, 0, (i % 3 - 1) * 0.01], jitter: 0.25, seed: i + 5 });
  for (const x of [-width / 2 + 0.15, width / 2 - 0.15]) k.add(box(0.12, 0.1, len), { color: rail, p: [x, 0.04, 0] });
  for (const x of [-width / 2, width / 2]) {
    k.add(box(0.08, 0.07, len), { color: rail, p: [x, 0.5, 0] });
    k.add(box(0.06, 0.05, len), { color: rail, p: [x, 0.3, 0] });
    for (let i = 0; i <= 4; i++) {
      k.add(box(0.09, 0.5, 0.09), { color: rail, p: [x, 0.27, -len / 2 + (i * len) / 4] });
      k.add(cyl(0.07, 0.08, 0.9, 7), { color: 0x4a3420, p: [x, -0.4, -len / 2 + (i * len) / 4] });
    }
  }
  return k.build();
}
export function trussGeo(width, len) {
  const k = new Kit();
  const red = 0x8a3a2a;
  k.add(box(width, 0.12, len), { color: 0x5a5a5a, p: [0, 0.14, 0], part: 1 });
  for (const x of [-width / 2, width / 2]) {
    k.add(box(0.12, 0.12, len), { color: red, p: [x, 1.3, 0], part: 1 });
    k.add(box(0.12, 0.1, len), { color: red, p: [x, 0.22, 0], part: 1 });
    const n = 5;
    for (let i = 0; i <= n; i++) k.add(box(0.1, 1.2, 0.1), { color: red, p: [x, 0.75, -len / 2 + (i * len) / n], part: 1 });
    for (let i = 0; i < n; i++) k.add(box(0.07, 1.55, 0.07), { color: red, p: [x, 0.75, -len / 2 + ((i + 0.5) * len) / n], r: [(i % 2 ? 1 : -1) * 0.62, 0, 0], part: 1 });
    for (let i = 0; i <= n; i++) k.add(box(0.16, 0.16, 0.03), { color: 0x6a2a20, p: [x, 1.3, -len / 2 + (i * len) / n], part: 1 });
  }
  for (let i = 0; i <= 5; i++) k.add(box(width, 0.08, 0.08), { color: red, p: [0, 1.32, -len / 2 + (i * len) / 5], part: 1 });
  for (let i = 0; i < 5; i++) k.bar([-width / 2, 1.32, -len / 2 + (i * len) / 5], [width / 2, 1.32, -len / 2 + ((i + 1) * len) / 5], 0.05, 0.05, { color: red, part: 1 });
  return k.build();
}
export function fenceGeo(len, seed = 1) {
  const rnd = mulberry32(seed + 9);
  const k = new Kit();
  const n = Math.max(2, Math.round(len / 0.7));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (i * len) / n;
    k.add(box(0.07, 0.5, 0.07), { color: 0x7a5a3a, p: [x, 0.25, 0], r: [(rnd() - 0.5) * 0.08, 0, (rnd() - 0.5) * 0.08], jitter: 0.2, seed: i });
    k.add(new THREE.ConeGeometry(0.05, 0.08, 4), { color: 0x7a5a3a, p: [x, 0.54, 0], r: [0, Math.PI / 4, 0] });
  }
  for (const y of [0.18, 0.38]) k.add(box(len, 0.05, 0.035), { color: 0x8a6a44, p: [0, y, 0.04], jitter: 0.15, seed: (y * 100) | 0 });
  return k.build();
}
export function tuftGeo() {
  const k = new Kit();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + i;
    const h = 0.2 + (i % 3) * 0.05;
    k.add(new THREE.ConeGeometry(0.03, h, 3), { color: 0xffffff, p: [Math.cos(a) * 0.05, h / 2 - 0.01, Math.sin(a) * 0.05], r: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], part: 2 });
  }
  return k.build();
}
export function flowerGeo() {
  const k = new Kit();
  k.add(new THREE.ConeGeometry(0.015, 0.14, 3), { color: 0x6a9a3a, p: [0, 0.07, 0], part: 2 });
  k.add(sph(0.04, 6, 4), { color: 0xffffff, p: [0, 0.15, 0], s: [1, 0.6, 1], part: 2 });
  return k.build();
}
export function pebbleGeo() {
  const g = new THREE.DodecahedronGeometry(0.07, 0);
  g.scale(1, 0.6, 0.85);
  const k = new Kit();
  k.add(g, { color: 0xffffff, p: [0, 0.03, 0], flat: true });
  return k.build();
}
export function boatGeo(seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const hc = [0xc8462f, 0x2f55a4, 0xe8e0c8, 0x3a6a4a][(rnd() * 4) | 0];
  k.add(box(0.9, 0.38, 1.7), { color: hc, p: [0, 0.12, 0.2], part: 1 });
  k.add(cyl(0.45, 0.45, 0.38, 3, 1, false, 0, Math.PI), { color: hc, p: [0, 0.12, -0.65], r: [0, Math.PI, 0], s: [1, 1, 0.9], part: 1 });
  k.add(box(0.94, 0.05, 1.74), { color: 0x6b4a2a, p: [0, 0.32, 0.2], part: 1 });
  k.add(box(0.92, 0.07, 1.72), { color: 0xe8e0c8, p: [0, -0.02, 0.2], part: 1 });
  k.add(box(0.58, 0.42, 0.66), { color: 0xeeeeee, p: [0, 0.54, 0.4], part: 1 });
  k.add(box(0.64, 0.05, 0.72), { color: 0x8a3a2a, p: [0, 0.77, 0.4], part: 1 });
  for (const x of [-0.295, 0.295]) for (const z of [0.25, 0.55]) { const on = rnd() < 0.5; k.add(box(0.02, 0.14, 0.14), { color: on ? 0xffc46a : 0x1d2733, p: [x, 0.58, z], part: on ? 10 : 11 }); }
  k.add(cyl(0.025, 0.03, 1.3, 6), { color: 0x6b4a2a, p: [0, 0.95, -0.25] });
  k.add(cyl(0.05, 0.05, 0.2, 8), { color: 0x333333, p: [0, 0.88, 0.6], part: 9 });
  k.add(new THREE.TorusGeometry(0.12, 0.035, 6, 12), { color: 0xe86a3a, p: [0.47, 0.25, 0.2], r: [0, Math.PI / 2, 0], part: 1 });
  return k.build();
}
export function paintPotGeo(color, seed = 1) {
  const k = new Kit();
  k.add(cyl(0.9, 0.9, 1.6, 22), { color: 0xf1f0ea, p: [0, 0.8, 0], part: 8 });
  k.add(cyl(0.92, 0.92, 0.7, 22), { color: 0xe2ded4, p: [0, 0.7, 0], part: 8 });
  k.add(cyl(0.7, 0.7, 0.18, 22), { color: 0xd8d2c4, p: [0, 1.7, 0], part: 8 });
  k.add(cyl(0.95, 0.95, 0.55, 22), { color, p: [0, 2.05, 0], part: 8 });
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; k.add(box(0.06, 0.5, 0.06), { color, p: [Math.cos(a) * 0.96, 2.05, Math.sin(a) * 0.96], part: 8 }); }
  k.add(cyl(0.6, 0.6, 0.12, 14), { color, p: [0, 1.0, -0.6], s: [1, 1, 0.2], part: 8 });
  return k.build();
}
export function brushGeo(color) {
  const k = new Kit();
  k.add(cyl(0.12, 0.08, 6, 10), { color, p: [0, 0, 0], r: [0, 0, Math.PI / 2], part: 8 });
  k.add(cyl(0.13, 0.13, 0.9, 10), { color: 0xc8c8c0, p: [-3.4, 0, 0], r: [0, 0, Math.PI / 2], part: 9 });
  k.add(new THREE.ConeGeometry(0.12, 0.7, 8), { color: 0x3a2a1a, p: [-4.2, 0, 0], r: [0, 0, Math.PI / 2] });
  return k.build();
}
export function tweezersGeo() {
  const k = new Kit();
  k.add(box(7, 0.08, 0.3), { color: 0xb8bcc0, p: [0, 0, 0.25], r: [0, 0.05, 0], part: 9 });
  k.add(box(7, 0.08, 0.3), { color: 0xb8bcc0, p: [0, 0, -0.25], r: [0, -0.05, 0], part: 9 });
  return k.build();
}
export function knifeGeo() {
  const k = new Kit();
  k.add(cyl(0.22, 0.22, 5, 8), { color: 0x2f55a4, p: [0, 0.22, 0], r: [0, 0, Math.PI / 2], part: 8 });
  k.add(cyl(0.24, 0.24, 0.6, 8), { color: 0xb8bcc0, p: [-2.7, 0.22, 0], r: [0, 0, Math.PI / 2], part: 9 });
  k.add(box(1.0, 0.03, 0.3), { color: 0xd8dce0, p: [-3.4, 0.22, 0.05], r: [0, 0.2, 0], part: 9 });
  return k.build();
}
export function paletteGeo(seed = 1) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  k.add(cyl(3, 3, 0.15, 24), { color: 0xf4f2ec, p: [0, 0.075, 0], part: 8 });
  const cols = [0xcf4a2e, 0x2f55a4, 0xe8a823, 0x5aa23a, 0xf2f2f2, 0x6a4a2a];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.add(sph(0.45 + rnd() * 0.2, 12, 6, Math.PI / 2), { color: cols[i], p: [Math.cos(a) * 1.9, 0.12, Math.sin(a) * 1.9], s: [1, 0.35, 1], part: 8 }); }
  return k.build();
}
export function glueGeo() {
  const k = new Kit();
  k.add(cyl(0.7, 0.8, 2.6, 16), { color: 0xf4f0e6, p: [0, 1.3, 0], part: 8 });
  k.add(cyl(0.45, 0.6, 0.5, 16), { color: 0xe8a823, p: [0, 2.85, 0], part: 8 });
  k.add(cyl(0.08, 0.2, 0.9, 10), { color: 0xe8a823, p: [0, 3.55, 0], part: 8 });
  k.add(box(1.2, 1.0, 0.02), { color: 0xcf4a2e, p: [0, 1.3, -0.76], part: 1 });
  return k.build();
}
export function sprueGeo(seed) {
  const rnd = mulberry32(seed);
  const k = new Kit();
  const col = 0x9b9b98;
  k.add(box(12, 0.25, 0.3), { color: col, p: [0, 0.12, -4], part: 1 });
  k.add(box(12, 0.25, 0.3), { color: col, p: [0, 0.12, 4], part: 1 });
  k.add(box(0.3, 0.25, 8), { color: col, p: [-6, 0.12, 0], part: 1 });
  k.add(box(0.3, 0.25, 8), { color: col, p: [6, 0.12, 0], part: 1 });
  k.add(box(12, 0.2, 0.2), { color: col, p: [0, 0.1, 0], part: 1 });
  for (let i = 0; i < 9; i++) {
    const x = -5 + (i % 3) * 5 + (rnd() - 0.5), z = -2.5 + Math.floor(i / 3) * 2.5;
    const g = i % 3 === 0 ? sph(0.55) : i % 3 === 1 ? box(1.6, 0.3, 0.8) : cyl(0.3, 0.3, 1.6, 8);
    k.add(g, { color: col, p: [x, 0.3, z], r: [0, rnd() * 2, i % 3 === 2 ? Math.PI / 2 : 0], part: 1 });
    k.add(box(0.1, 0.1, 1.2), { color: col, p: [x, 0.12, z + 0.8], part: 1 });
  }
  return k.build();
}
export function lampGeo() {
  const k = new Kit();
  k.add(cyl(3, 3.4, 0.8, 24), { color: 0x2a2a2a, p: [0, 0.4, 0], part: 9 });
  k.add(cyl(0.3, 0.3, 14, 10), { color: 0x3a3a3a, p: [0, 7.5, 2], r: [0.3, 0, 0], part: 9 });
  k.add(cyl(0.3, 0.3, 12, 10), { color: 0x3a3a3a, p: [0, 16, -1.5], r: [-1.0, 0, 0], part: 9 });
  k.add(new THREE.ConeGeometry(3, 4, 24, 1, true), { color: 0x2f4a3a, p: [0, 18.5, -7.5], r: [-2.4, 0, 0], part: 9 });
  k.add(sph(1.3, 14, 10), { color: 0xfff0d0, p: [0, 17.6, -6.4], part: 10 });
  return k.build();
}
export function mugGeo() {
  const k = new Kit();
  k.add(cyl(2, 1.9, 4.5, 24), { color: 0xe9e2d0, p: [0, 2.25, 0], part: 8 });
  k.add(cyl(1.85, 1.85, 0.1, 24), { color: 0x3a2412, p: [0, 4.2, 0], part: 8 });
  k.add(new THREE.TorusGeometry(1.0, 0.25, 8, 14, Math.PI), { color: 0xe9e2d0, p: [2.0, 2.3, 0], r: [0, 0, -Math.PI / 2], part: 8 });
  return k.build();
}
export function buildingGeo(kind, level, seed = 1) {
  const k = new Kit();
  const rnd = mulberry32(seed + level * 31);
  const lv = Math.max(1, level);
  const sc = 1 + Math.min(lv, 15) * 0.025;
  const wood = 0x8a6440, roofR = 0xa8452f, cream = 0xeee0c4, metal = 0x5b6066, canvas = 0x8f8a5a, olive = 0x5f6b3a;
  const pad = (w, d) => {
    k.add(box(w, 0.08, d), { color: 0x8f7a5a, p: [0, 0.04, 0], jitter: 0.08, seed });
    k.add(box(w + 0.08, 0.04, d + 0.08), { color: 0x6f5e44, p: [0, 0.02, 0] });
  };
  const bags = (r, n, y0 = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.add(new THREE.CapsuleGeometry(0.11, 0.24, 2, 6), { color: 0xc9b483, p: [Math.cos(a) * r, y0 + 0.1, Math.sin(a) * r], r: [0, -a, Math.PI / 2], s: [1, 1, 0.7], jitter: 0.12, seed: i }); } };
  switch (kind) {
    case 'hq': {
      pad(3.4, 3.0);
      k.add(box(2.5, 0.2, 1.9), { color: 0x8a8070, p: [0, 0.18, 0], jitter: 0.1, seed });
      k.add(box(2.4, 1.15, 1.8), { color: cream, p: [0, 0.85, 0] });
      k.add(prism(2.8, 0.9, 2.1), { color: roofR, p: [0, 1.42, 0], part: 1 });
      roofRows(k, 2.8, 0.9, 2.1, 1.42, roofR, seed);
      k.add(box(0.1, 0.07, 2.14), { color: 0x5a3a2a, p: [0, 2.33, 0] });
      k.add(box(0.56, 0.78, 0.05), { color: 0xe8e2d0, p: [0, 0.62, -0.91], part: 1 });
      k.add(box(0.46, 0.7, 0.06), { color: 0x2f4a7a, p: [0, 0.6, -0.92], part: 1 });
      k.add(box(0.7, 0.06, 0.4), { color: 0x6a4a2a, p: [0, 1.05, -1.05] });
      for (const x of [-0.8, 0.8]) windowOn(k, x, 0.95, -0.9, { lit: true, shutter: 0x2f4a7a });
      for (const x of [-0.7, 0.7]) windowOn(k, x, 0.95, 0.9, { lit: true, ry: Math.PI });
      k.add(box(0.9, 0.22, 0.04), { color: 0xd4ac55, p: [0, 1.25, -0.93], part: 9 });
      k.add(cyl(0.04, 0.05, 3.2 + lv * 0.08, 8), { color: 0x888888, p: [1.35, 1.7, -0.85], part: 9 });
      k.add(sph(0.07, 8, 6), { color: 0xd4ac55, p: [1.35, 3.3 + lv * 0.08, -0.85], part: 9 });
      k.add(box(0.02, 0.5, 0.8), { color: 0xcf4a2e, p: [1.35, 3.0 + lv * 0.08, -0.43], part: 1 });
      if (lv >= 3) for (const x of [-1.5, 1.5]) k.add(box(0.5, 0.36, 0.3), { color: 0xc9b483, p: [x, 0.26, -1.25], jitter: 0.15, seed: (x * 10) | 0 });
      if (lv >= 5) { k.add(box(1.0, 0.75, 1.0), { color: cream, p: [-1.0, 1.85, 0.3] }); k.add(prism(1.15, 0.45, 1.1), { color: roofR, p: [-1.0, 2.22, 0.3], part: 1 }); windowOn(k, -1.0, 1.9, -0.2, { lit: true }); }
      if (lv >= 8) { k.rod([0.6, 2.2, 0.5], [0.6, 3.6, 0.5], 0.03, { color: 0x666666, part: 9 }); for (let i = 0; i < 3; i++) k.rod([0.35 + i * 0.25, 3.0 + i * 0.15, 0.5], [0.85 - i * 0.25, 3.0 + i * 0.15, 0.5], 0.012, { color: 0x666666, part: 9 }); }
      if (lv >= 10) { k.add(cyl(0.25, 0.25, 1.2, 10), { color: metal, p: [0.8, 2.1, 0.4], part: 9 }); k.add(sph(0.3, 12, 8), { color: metal, p: [0.8, 2.8, 0.4], part: 9 }); }
      break;
    }
    case 'barracks': {
      pad(3.2, 2.0);
      k.add(box(2.8, 0.22, 1.5), { color: 0x8a8070, p: [0, 0.18, 0] });
      k.add(cyl(0.78, 0.78, 2.8, 16, 1, false, 0, Math.PI), { color: canvas, p: [0, 0.29, 0], r: [0, 0, Math.PI / 2], part: 1 });
      for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.79, 0.025, 4, 16, Math.PI), { color: olive, p: [-1.3 + i * 0.52, 0.29, 0], r: [0, Math.PI / 2, 0], part: 1 });
      for (const s of [-1, 1]) {
        k.add(cyl(0.76, 0.76, 0.05, 16, 1, false, 0, Math.PI), { color: olive, p: [s * 1.41, 0.29, 0], r: [0, 0, Math.PI / 2], part: 1 });
        k.add(box(0.06, 0.48, 0.34), { color: 0x4a3a22, p: [s * 1.44, 0.53, 0], part: 1 });
      }
      for (let i = 0; i < 3; i++) windowOn(k, -0.9 + i * 0.9, 0.62, -0.62, { lit: rnd() < 0.6, w: 0.26, h: 0.2 });
      for (let i = 0; i < Math.min(5, 1 + (lv >> 2)); i++) k.add(cyl(0.025, 0.025, 0.4, 5), { color: 0x3a3a3a, p: [-1.2 + i * 0.3, 0.3, -0.95], part: 9 });
      if (lv >= 4) k.add(box(0.9, 0.06, 0.6), { color: 0x6a4a2a, p: [0.6, 0.48, -1.05] });
      break;
    }
    case 'plasticShop': {
      pad(2.4, 2.2);
      k.add(box(2.0, 1.1, 1.7), { color: 0x7f97a8, p: [0, 0.63, 0], part: 1 });
      for (let i = 0; i < 3; i++) k.add(prism(0.68, 0.4, 1.74), { color: 0x8a9aa6, p: [-0.66 + i * 0.66, 1.18, 0], part: 1 });
      for (let i = 0; i < 3; i++) windowOn(k, -0.66 + i * 0.66, 0.85, -0.86, { lit: i !== 1, w: 0.36, h: 0.3 });
      k.add(cyl(0.16, 0.22, 1.6, 10), { color: 0x9a5a42, p: [0.65, 1.95, 0.45], jitter: 0.1, seed });
      k.add(cyl(0.2, 0.2, 0.08, 10), { color: 0x5a3a2a, p: [0.65, 2.77, 0.45] });
      k.add(box(0.9, 0.5, 0.5), { color: 0x9b9b98, p: [-0.5, 0.35, -1.0], part: 1 });
      k.add(box(0.7, 0.6, 0.05), { color: 0x3a3a3a, p: [0.45, 0.4, -0.86], part: 9 });
      for (let i = 0; i < 2; i++) k.add(box(0.5, 0.12, 0.3), { color: 0x9b9b98, p: [-0.5, 0.66 + i * 0.13, -1.0], r: [0, i * 0.3, 0], part: 1 });
      break;
    }
    case 'storage': {
      pad(2.6, 2.2);
      k.add(box(2.2, 0.08, 1.8), { color: 0x8a6440, p: [0, 0.12, 0] });
      const nb = Math.min(9, 2 + (lv >> 1));
      for (let i = 0; i < nb; i++) {
        const s = 0.6, x = -0.75 + (i % 3) * 0.72, z = -0.4 + ((i * 7) % 3) * 0.38, y = 0.16 + s / 2 + Math.floor(i / 3) * s;
        k.add(box(s, s, s), { color: [0xa57a45, 0x8d6a3c, 0x6f7a8a][i % 3], p: [x, y, z], jitter: 0.15, seed: i });
        for (const yy of [-1, 1]) k.add(box(s + 0.02, 0.05, s + 0.02), { color: 0x5a3a20, p: [x, y + yy * 0.27, z] });
      }
      if (lv >= 6) k.add(box(1.3, 0.04, 1.2), { color: 0x5a6a4a, p: [0.6, 0.16 + 0.6 * Math.ceil(nb / 3) + 0.02, 0], r: [0.05, 0, 0.06], part: 1 });
      break;
    }
    case 'tankYard': {
      pad(3.4, 2.6);
      k.add(cyl(1.25, 1.25, 2.6, 18, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), { color: 0x8a9488, p: [0, 0.1, 0], s: [1.15, 1, 1], part: 1 });
      for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(1.26, 0.03, 4, 18, Math.PI), { color: 0x4a4f55, p: [0, 0.1, -1.25 + i * 0.5], s: [1.15, 1, 1], part: 9 });
      for (const z of [1.3, -1.28]) k.add(halfDisc(1.24, 0.04, 18).rotateX(Math.PI / 2), { color: z > 0 ? 0x7a827a : 0x5a625a, p: [0, 0.1, z], s: [1.15, 1, 1], part: 1 });
      k.add(box(1.3, 1.05, 0.06), { color: 0x2a2a2a, p: [0, 0.6, -1.3], part: 9 });
      k.add(box(1.5, 0.08, 0.1), { color: 0xe8b830, p: [0, 1.17, -1.32], part: 1 });
      for (let i = 0; i < 6; i++) k.add(box(0.2, 0.08, 0.05), { color: i % 2 ? 0x2a2a2a : 0xe8b830, p: [-0.5 + i * 0.2, 1.17, -1.38], part: 1 });
      break;
    }
    case 'paintShelf': {
      pad(2.2, 1.4);
      k.add(box(2.0, 1.7, 0.08), { color: wood, p: [0, 0.93, 0.42], part: 1 });
      for (const x of [-0.98, 0.98]) k.add(box(0.06, 1.7, 0.6), { color: wood, p: [x, 0.93, 0.15], part: 1 });
      for (let j = 0; j < 3; j++) k.add(box(2.0, 0.05, 0.6), { color: wood, p: [0, 0.25 + j * 0.6, 0.15], part: 1 });
      const cols = [0xcf4a2e, 0x2f55a4, 0xe8a823, 0x5aa23a, 0xe57fa2, 0x8152b0, 0xf2f2f2, 0x222222, 0x3aa6dc];
      const n = Math.min(18, 6 + lv);
      for (let i = 0; i < n; i++) {
        const x = -0.78 + (i % 6) * 0.31, y = 0.28 + Math.floor(i / 6) * 0.6;
        k.add(cyl(0.11, 0.11, 0.22, 12), { color: 0xf1f0ea, p: [x, y + 0.11, -0.02], part: 8 });
        k.add(cyl(0.115, 0.115, 0.09, 12), { color: cols[i % cols.length], p: [x, y + 0.26, -0.02], part: 8 });
      }
      break;
    }
    case 'paintBooth': {
      pad(2.4, 2.2);
      k.add(box(2.0, 1.4, 0.12), { color: 0xd8d4c8, p: [0, 0.78, 0.8], part: 1 });
      k.add(box(0.12, 1.4, 1.6), { color: 0xd8d4c8, p: [-1.0, 0.78, 0], part: 1 });
      k.add(box(0.12, 1.4, 1.6), { color: 0xd8d4c8, p: [1.0, 0.78, 0], part: 1 });
      k.add(box(2.15, 0.12, 1.75), { color: 0xb8b4a8, p: [0, 1.5, 0.05], part: 1 });
      k.add(cyl(0.38, 0.38, 0.06, 16), { color: 0x777777, p: [0, 0.9, 0.73], r: [Math.PI / 2, 0, 0], part: 9 });
      for (let i = 0; i < 4; i++) k.add(box(0.06, 0.6, 0.02), { color: 0x555555, p: [0, 0.9, 0.7], r: [0, 0, (i / 4) * Math.PI], part: 9 });
      k.add(cyl(0.28, 0.32, 0.1, 14), { color: 0x777777, p: [0, 0.2, 0], part: 9 });
      k.add(box(0.5, 0.25, 0.35), { color: [0xcf4a2e, 0x2f55a4, 0xe8a823][lv % 3], p: [0, 0.38, 0], part: 8 });
      k.rod([0.6, 0.5, -0.3], [0.35, 0.55, -0.1], 0.04, { color: 0x3a3a3a, part: 9 });
      k.rod([0.6, 0.5, -0.3], [0.9, 0.2, 0.5], 0.015, { color: 0x222222 });
      break;
    }
    case 'artPit': {
      pad(2.6, 2.6);
      bags(1.05, 14);
      bags(1.08, 12, 0.17);
      k.rod([0, 0.42, 0.2], [0, 0.85, -1.0], 0.07, { color: metal, r2: 0.05, n: 10, part: 9 });
      k.add(box(0.7, 0.35, 0.04), { color: 0x6a7a4a, p: [0, 0.45, -0.25], part: 1 });
      for (const x of [-0.32, 0.32]) k.add(new THREE.TorusGeometry(0.2, 0.035, 6, 14), { color: 0x2a2a2a, p: [x, 0.25, 0], r: [0, Math.PI / 2, 0] });
      for (let i = 0; i < 3; i++) k.add(cyl(0.05, 0.05, 0.3, 8), { color: 0xd4ac55, p: [-0.6 + i * 0.12, 0.23, 0.6], part: 9 });
      break;
    }
    case 'lab': {
      pad(2.4, 1.8);
      k.add(box(2.0, 0.08, 1.2), { color: wood, p: [0, 0.82, 0], part: 1 });
      for (const x of [-0.9, 0.9]) for (const z of [-0.5, 0.5]) k.add(box(0.08, 0.8, 0.08), { color: wood, p: [x, 0.4, z], part: 1 });
      k.add(box(1.2, 0.015, 0.8), { color: 0x4f7fc0, p: [-0.2, 0.87, 0], r: [0, 0.2, 0], part: 1 });
      for (let i = 0; i < 4; i++) k.add(box(1.0 - i * 0.2, 0.004, 0.01), { color: 0xe8f0ff, p: [-0.2, 0.88, -0.25 + i * 0.15], r: [0, 0.2, 0], part: 1 });
      k.rod([0.7, 0.86, 0.3], [0.75, 1.3, 0.35], 0.03, { color: 0x3a3a3a, part: 9 });
      k.rod([0.75, 1.3, 0.35], [0.6, 1.55, 0.15], 0.03, { color: 0x3a3a3a, part: 9 });
      k.add(new THREE.ConeGeometry(0.18, 0.22, 12, 1, true), { color: 0xe8a823, p: [0.58, 1.5, 0.12], r: [Math.PI + 0.3, 0, 0], part: 8 });
      k.add(sph(0.06, 8, 6), { color: 0xfff0c0, p: [0.58, 1.43, 0.1], part: 10 });
      k.add(cyl(0.12, 0.1, 0.18, 10), { color: 0xf1f0ea, p: [-0.75, 0.95, 0.35], part: 8 });
      for (let i = 0; i < 4; i++) k.rod([-0.75, 0.98, 0.35], [-0.75 + (i - 1.5) * 0.04, 1.2, 0.35 + (i % 2) * 0.04], 0.008, { color: [0xcf4a2e, 0x2f55a4, 0xe8a823, 0x222222][i], n: 4 });
      k.add(box(0.5, 0.06, 0.4), { color: 0xe8e2d0, p: [0.5, 0.88, -0.25], r: [0, -0.3, 0] });
      break;
    }
    case 'glueLab': {
      pad(2.2, 1.8);
      k.add(box(1.9, 0.9, 1.3), { color: 0xe4e8ea, p: [0, 0.53, 0], part: 1 });
      for (let i = 0; i < 4; i++) {
        k.add(cyl(0.16, 0.18, 0.5, 12), { color: 0xf5f2ea, p: [-0.6 + i * 0.4, 1.23, 0], part: 8 });
        k.add(cyl(0.06, 0.1, 0.18, 10), { color: 0xe8a823, p: [-0.6 + i * 0.4, 1.56, 0], part: 8 });
      }
      k.rod([-0.6, 1.1, 0.4], [0.6, 1.1, 0.4], 0.04, { color: 0x8a8f94, part: 9 });
      for (let i = 0; i < 3; i++) k.rod([-0.6 + i * 0.6, 0.98, 0.4], [-0.6 + i * 0.6, 1.1, 0.4], 0.04, { color: 0x8a8f94, part: 9 });
      k.add(cyl(0.3, 0.3, 0.6, 14), { color: 0xc8ccd0, p: [1.25, 0.38, 0.3], part: 9 });
      k.add(box(0.5, 0.3, 0.04), { color: 0xe8a823, p: [0, 0.6, -0.67], part: 1 });
      break;
    }
    default: pad(2, 2);
  }
  const g = k.build();
  g.scale(sc, sc, sc);
  return g;
}
export function scaffoldGeo(w = 2.6, d = 2.2, h = 2.0) {
  const k = new Kit();
  const c = 0xa8a8a0;
  const xs = [-w / 2, 0, w / 2], zs = [-d / 2, d / 2];
  for (const x of xs) for (const z of zs) k.add(cyl(0.025, 0.025, h, 5), { color: c, p: [x, h / 2, z], part: 9 });
  for (let y = 0.5; y < h; y += 0.6) {
    for (const z of zs) k.add(cyl(0.02, 0.02, w, 5), { color: c, p: [0, y, z], r: [0, 0, Math.PI / 2], part: 9 });
    for (const x of [-w / 2, w / 2]) k.add(cyl(0.02, 0.02, d, 5), { color: c, p: [x, y, 0], r: [Math.PI / 2, 0, 0], part: 9 });
    k.add(box(w, 0.03, 0.25), { color: 0x9a7048, p: [0, y + 0.02, -d / 2 - 0.12] });
  }
  for (const z of zs) k.bar([-w / 2, 0.1, z], [0, h - 0.2, z], 0.02, 0.02, { color: c, part: 9 });
  return k.build();
}
export function stakesGeo(w = 2.2, d = 2.2) {
  const k = new Kit();
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  for (const [x, z] of pts) {
    k.add(box(0.06, 0.36, 0.06), { color: 0xc8b088, p: [x, 0.18, z] });
    k.add(box(0.065, 0.08, 0.065), { color: 0xe86a2a, p: [x, 0.33, z], part: 1 });
  }
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % 4];
    k.rod([x0, 0.26, z0], [x1, 0.26, z1], 0.008, { color: 0xf0e8d0, n: 4 });
  }
  return k.build();
}
