import * as THREE from 'three';
export const SPECIES = ['kuma', 'inu', 'usagi', 'zou', 'uma', 'lion'];
export const NAME = { kuma: 'クマ', inu: 'イヌ', usagi: 'ウサギ', zou: 'ゾウ', uma: 'ウマ', lion: 'ライオン' };
export const CLIPS = ['Idle', 'Walk', 'Run', 'Attack', 'Fall', 'Jump_Start', 'Jump_Loop', 'Land', 'Win', 'Lose'];
const LOOP = new Set(['Idle', 'Walk', 'Run', 'Jump_Loop', 'Win', 'Lose']);
const FPS = 60;
const SOCKETS = ['HandSocket', 'HatSocket', 'spine_02', 'head'];
let DIR = 'assets/animals/';
export const setAnimalDir = (d) => { DIR = d; };
export const Y_PAINT = 0.575;
const DB = {};
export const animal = (sp) => DB[sp];
export const animalsReady = () => SPECIES.every((s) => DB[s]);
function parseGLB(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB ではない');
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004e4942) bin = { buf, off: off + 8, len };
    off += 8 + len;
  }
  return { json, bin };
}
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function accessor(g, i) {
  const a = g.json.accessors[i], bv = g.json.bufferViews[a.bufferView];
  const C = COMP[a.componentType], n = NCOMP[a.type], es = C.BYTES_PER_ELEMENT;
  const start = g.bin.off + (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || n * es;
  const out = new C(a.count * n);
  if (stride === n * es) out.set(new C(g.bin.buf.slice(start, start + a.count * n * es)));
  else {
    const src = new Uint8Array(g.bin.buf), dst = new Uint8Array(out.buffer);
    for (let k = 0; k < a.count; k++) dst.set(src.subarray(start + k * stride, start + k * stride + n * es), k * n * es);
  }
  return out;
}
function viewBytes(g, bvi) {
  const bv = g.json.bufferViews[bvi];
  return new Uint8Array(g.bin.buf, g.bin.off + (bv.byteOffset || 0), bv.byteLength);
}
async function loadImage(blobOrUrl) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } finally { if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 0); }
  return img;
}
function makeTex(img, srgb) {
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData = { shared: true };
  t.needsUpdate = true;
  return t;
}
const _ta = new THREE.Vector3(), _tb = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function sampleChannel(ch, t, out) {
  const T = ch.times, n = T.length, w = ch.w;
  let i = 0;
  if (t <= T[0]) i = 0;
  else if (t >= T[n - 1]) i = n - 1;
  else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } i = lo; }
  const V = ch.values;
  if (ch.interp === 'STEP' || i >= n - 1 || t <= T[0]) { for (let k = 0; k < w; k++) out[k] = V[i * w + k]; return; }
  const f = (t - T[i]) / (T[i + 1] - T[i]);
  if (ch.path === 'rotation') {
    _qa.fromArray(V, i * 4); _qb.fromArray(V, (i + 1) * 4); _qa.slerp(_qb, f);
    out[0] = _qa.x; out[1] = _qa.y; out[2] = _qa.z; out[3] = _qa.w;
  } else for (let k = 0; k < w; k++) out[k] = V[i * w + k] * (1 - f) + V[(i + 1) * w + k] * f;
}
function bake(g) {
  const nodes = g.json.nodes, N = nodes.length;
  const skin = g.json.skins[0], joints = skin.joints, J = joints.length;
  const ibm = accessor(g, skin.inverseBindMatrices);
  const IBM = joints.map((_, j) => new THREE.Matrix4().fromArray(ibm, j * 16));
  const order = [];
  const parent = new Int32Array(N).fill(-1);
  const visit = (i) => { order.push(i); for (const c of nodes[i].children || []) { parent[c] = i; visit(c); } };
  for (const r of g.json.scenes[g.json.scene || 0].nodes) visit(r);
  const rest = nodes.map((n) => ({ t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1] }));
  const PRE = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5));
  const UNSHRINK = new THREE.Matrix4().makeScale(2, 2, 2);
  const byName = {};
  nodes.forEach((n, i) => { byName[n.name] = i; });
  const clips = {};
  let rows = 0;
  const anims = g.json.animations.map((a) => {
    const chans = a.channels.map((c) => {
      const s = a.samplers[c.sampler];
      return { node: c.target.node, path: c.target.path, times: accessor(g, s.input), values: accessor(g, s.output), interp: s.interpolation || 'LINEAR', w: c.target.path === 'rotation' ? 4 : 3 };
    });
    let dur = 0;
    for (const c of chans) dur = Math.max(dur, c.times[c.times.length - 1]);
    const loop = LOOP.has(a.name);
    const frames = Math.max(1, Math.round(dur * FPS)) + (loop ? 0 : 1);
    clips[a.name] = { row0: rows, frames, dur, loop };
    rows += frames;
    return { name: a.name, chans, dur, frames };
  });
  const W = J * 3;
  const data = new Float32Array(W * rows * 4);
  const sockets = {};
  for (const s of SOCKETS) sockets[s] = new Float32Array(rows * 16);
  const sockIdx = SOCKETS.map((s) => byName[s]);
  const local = nodes.map(() => new THREE.Matrix4()), world = nodes.map(() => new THREE.Matrix4());
  const T = rest.map((r) => r.t.slice()), R = rest.map((r) => r.r.slice()), S = rest.map((r) => r.s.slice());
  const tmp = [0, 0, 0, 0], m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const a of anims) {
    const c = clips[a.name];
    for (let f = 0; f < a.frames; f++) {
      const t = Math.min(a.dur, f / FPS);
      for (let i = 0; i < N; i++) { T[i] = rest[i].t.slice(); R[i] = rest[i].r.slice(); S[i] = rest[i].s.slice(); }
      for (const ch of a.chans) {
        sampleChannel(ch, t, tmp);
        const dst = ch.path === 'translation' ? T : ch.path === 'rotation' ? R : S;
        dst[ch.node] = tmp.slice(0, ch.w);
      }
      for (const i of order) {
        local[i].compose(p.fromArray(T[i]), q.fromArray(R[i]), sc.fromArray(S[i]));
        if (parent[i] >= 0) world[i].multiplyMatrices(world[parent[i]], local[i]); else world[i].copy(local[i]);
      }
      const row = c.row0 + f;
      for (let j = 0; j < J; j++) {
        m.multiplyMatrices(world[joints[j]], IBM[j]).premultiply(PRE);
        const e = m.elements, o = (row * W + j * 3) * 4;
        data[o] = e[0]; data[o + 1] = e[4]; data[o + 2] = e[8]; data[o + 3] = e[12];
        data[o + 4] = e[1]; data[o + 5] = e[5]; data[o + 6] = e[9]; data[o + 7] = e[13];
        data[o + 8] = e[2]; data[o + 9] = e[6]; data[o + 10] = e[10]; data[o + 11] = e[14];
      }
      SOCKETS.forEach((s, k) => { if (sockIdx[k] != null) m.multiplyMatrices(PRE, world[sockIdx[k]]).multiply(UNSHRINK).toArray(sockets[s], row * 16); });
    }
  }
  const tex = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData = { shared: true };
  return { tex, clips, sockets, rows, J };
}
async function loadOne(sp) {
  const [glb, tintImg, maskImg, lod] = await Promise.all([
    fetch(DIR + sp + '.glb').then((r) => { if (!r.ok) throw new Error(sp + '.glb ' + r.status); return r.arrayBuffer(); }),
    loadImage(DIR + sp + '_tint.jpg'),
    loadImage(DIR + sp + '_mask.jpg'),
    fetch(DIR + sp + '.lod.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
  ]);
  const g = parseGLB(glb);
  const prim = g.json.meshes[0].primitives[0];
  const at = prim.attributes;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(accessor(g, at.POSITION), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(accessor(g, at.NORMAL), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(accessor(g, at.TEXCOORD_0), 2));
  geo.setAttribute('aJoint', new THREE.BufferAttribute(Float32Array.from(accessor(g, at.JOINTS_0)), 4));
  geo.setAttribute('aWeight', new THREE.BufferAttribute(accessor(g, at.WEIGHTS_0), 4));
  const full = accessor(g, prim.indices);
  geo.setIndex(new THREE.BufferAttribute(full, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.2);
  let geoLo = geo;
  if (lod) {
    geoLo = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) geoLo.setAttribute(k, geo.attributes[k]);
    geoLo.setIndex(new THREE.BufferAttribute(new Uint16Array(lod), 1));
    geoLo.boundingSphere = geo.boundingSphere;
  }
  const mat = g.json.materials[prim.material];
  const imgOf = async (ti) => {
    const im = g.json.images[g.json.textures[ti].source];
    return loadImage(new Blob([viewBytes(g, im.bufferView)], { type: im.mimeType }));
  };
  const [col, nrm, orm] = await Promise.all([
    imgOf(mat.pbrMetallicRoughness.baseColorTexture.index),
    imgOf(mat.normalTexture.index),
    imgOf(mat.pbrMetallicRoughness.metallicRoughnessTexture.index),
  ]);
  const sheen = mat.extensions?.KHR_materials_sheen?.sheenColorFactor || [1, 0.95, 0.85];
  const baked = bake(g);
  DB[sp] = {
    id: sp, geo, geoLo, tris: full.length / 3, trisLo: geoLo.index.count / 3,
    col: makeTex(col, true), nrm: makeTex(nrm, false), orm: makeTex(orm, false),
    tint: makeTex(tintImg, true), mask: makeTex(maskImg, false),
    sheen: new THREE.Color().setRGB(sheen[0], sheen[1], sheen[2]),
    ...baked,
  };
}
let loading = null;
export function loadAnimals() {
  if (!loading) loading = Promise.all(SPECIES.map(loadOne));
  return loading;
}
const SKIN_PARS = `
uniform highp sampler2D uBones;
attribute vec4 aJoint; attribute vec4 aWeight; attribute vec3 iAnim;
mat4 dsBone(float j, float row) {
  ivec2 c = ivec2(int(j + 0.5) * 3, int(row + 0.5));
  vec4 a = texelFetch(uBones, c, 0), b = texelFetch(uBones, c + ivec2(1, 0), 0), d = texelFetch(uBones, c + ivec2(2, 0), 0);
  return mat4(vec4(a.x, b.x, d.x, 0.0), vec4(a.y, b.y, d.y, 0.0), vec4(a.z, b.z, d.z, 0.0), vec4(a.w, b.w, d.w, 1.0));
}
mat4 dsSkinAt(float row) {
  return dsBone(aJoint.x, row) * aWeight.x + dsBone(aJoint.y, row) * aWeight.y + dsBone(aJoint.z, row) * aWeight.z + dsBone(aJoint.w, row) * aWeight.w;
}
mat4 dsSkin() {
  mat4 s = dsSkinAt(iAnim.x);
  if (iAnim.z > 0.001) s = s * (1.0 - iAnim.z) + dsSkinAt(iAnim.y) * iAnim.z;
  return s;
}`;
export const SHEEN_K = { value: 0.45 };
export function troopColor(team, out) {
  out.copy(team);
  const h = out.getHSL({ h: 0, s: 0, l: 0 });
  if (h.l < 0.6) out.setHSL(h.h, h.s, Math.min(0.6, h.l + 0.06));
  return out;
}
const MATS = {};
export function animalMaterial(sp) {
  if (MATS[sp]) return MATS[sp];
  const A = DB[sp];
  const m = new THREE.MeshStandardMaterial({
    map: A.col, normalMap: A.nrm, normalScale: new THREE.Vector2(1, -1), roughnessMap: A.orm, aoMap: A.orm, aoMapIntensity: 0.85,
    roughness: 1, metalness: 0, side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBones = { value: A.tex };
    sh.uniforms.uTint = { value: A.tint };
    sh.uniforms.uMask = { value: A.mask };
    sh.uniforms.uSheen = { value: A.sheen };
    sh.uniforms.uSheenK = SHEEN_K;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${SKIN_PARS}
attribute vec3 iColor; attribute float iPaint; attribute float iFlash; attribute float iTint;
varying vec3 vTeam; varying float vPaint; varying float vFlash; varying float vY; varying float vTintK; varying float vFoot;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
mat4 dsS = dsSkin();
objectNormal = normalize(mat3(dsS) * objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed = (dsS * vec4(transformed, 1.0)).xyz;
vY = position.y * ${Y_PAINT}; vTeam = iColor; vPaint = iPaint; vFlash = iFlash; vTintK = iTint; vFoot = transformed.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uTint; uniform sampler2D uMask; uniform vec3 uSheen; uniform float uSheenK;
varying vec3 vTeam; varying float vPaint; varying float vFlash; varying float vY; varying float vTintK; varying float vFoot;`)
      .replace('#include <map_fragment>', `float dsGray = 0.0;
{
  vec3 base = texture2D(map, vMapUv).rgb;
  float mk = texture2D(uMask, vMapUv).r;
  vec3 tl = texture2D(uTint, vMapUv).rgb;
  vec3 col = mix(base, tl * vTeam, mk * vTintK);   // 1 体ずつの色のゆらぎは iColor に入れてある（並びが変わってもちらつかない）
  dsGray = smoothstep(vPaint - 0.04, vPaint + 0.04, vY);
  vec3 gray = tl * vec3(0.34, 0.34, 0.33);
  float wet = (1.0 - abs(dsGray * 2.0 - 1.0)) * step(-1.0, vPaint) * step(vPaint, 50.0);
  col = mix(col, gray, dsGray) + wet * 0.08;
  col = mix(col, vec3(1.0, 0.95, 0.85), vFlash * 0.5);   // 当たった光（0.08 秒だけ・回数も絞ってある。当たりはつぶれでも見せる）
  diffuseColor.rgb *= col;
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.58, dsGray);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * vFlash * 0.35;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float dsFoot = mix(0.62, 1.0, smoothstep(0.0, 0.3, vFoot));
reflectedLight.indirectDiffuse *= dsFoot; reflectedLight.directDiffuse *= mix(0.8, 1.0, dsFoot);`)
      .replace('#include <opaque_fragment>', `
float dsRim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.5);
outgoingLight += uSheen * diffuseColor.rgb * dsRim * uSheenK * (1.0 - dsGray * 0.6);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'animal-v1';
  m.userData.keep = true;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => {
    sh.uniforms.uBones = { value: A.tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${SKIN_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed = (dsSkin() * vec4(transformed, 1.0)).xyz;`);
  };
  d.customProgramCacheKey = () => 'animal-depth-v1';
  MATS[sp] = { mat: m, depth: d };
  return MATS[sp];
}
export class Crowd {
  constructor(sp, cap, { lo = true } = {}) {
    const A = DB[sp];
    const g = new THREE.BufferGeometry();
    const src = lo ? A.geoLo : A.geo;
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index);
    g.boundingSphere = src.boundingSphere;
    const add = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.a = { anim: add('iAnim', 3), color: add('iColor', 3), paint: add('iPaint', 1), flash: add('iFlash', 1), tint: add('iTint', 1) };
    const M = animalMaterial(sp);
    this.im = new THREE.InstancedMesh(g, M.mat, cap);
    this.im.customDepthMaterial = M.depth;
    this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.im.frustumCulled = false;
    this.im.castShadow = true; this.im.receiveShadow = true;
    this.im.count = 0;
    this.sp = sp; this.A = A; this.cap = cap; this.n = 0;
  }
  begin() { this.n = 0; }
  add(m, rows, color, paint, flash = 0, tint = 1) {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.im.setMatrixAt(i, m);
    this.a.anim.setXYZ(i, rows[0], rows[1], rows[2]);
    this.a.color.setXYZ(i, color.r, color.g, color.b);
    this.a.paint.setX(i, paint);
    this.a.flash.setX(i, flash);
    this.a.tint.setX(i, tint);
    return i;
  }
  end() {
    this.im.count = this.n;
    this.im.instanceMatrix.needsUpdate = true;
    for (const k in this.a) this.a[k].needsUpdate = true;
  }
  dispose() { this.im.geometry.dispose(); }
}
const BLEND = 0.16;
export class Animator {
  constructor() { this.st = new Map(); }
  clear() { this.st.clear(); }
  step(A, id, want, dt, rate = 1, { restart = false, phase = null } = {}) {
    let s = this.st.get(id);
    if (!s) { s = { clip: want, t: phase ?? Math.random() * 3, rate, prev: null, pt: 0, prate: 1, bt: 0, sp: A.id }; this.st.set(id, s); }
    if (want !== s.clip || restart) {
      s.prev = s.clip; s.pt = s.t; s.prate = s.rate; s.bt = BLEND;
      s.clip = want;
      const c = A.clips[want];
      s.t = c.loop && !restart ? (phase ?? Math.random() * c.dur) : 0;
    }
    s.rate = rate;
    s.t += dt * rate;
    if (s.bt > 0) { s.bt -= dt; s.pt += dt * s.prate; }
    const rA = rowOf(A, s.clip, s.t);
    if (s.bt > 0 && s.prev) return [rA, rowOf(A, s.prev, s.pt), s.bt / BLEND];
    return [rA, rA, 0];
  }
  get(id) { return this.st.get(id); }
}
export function rowOf(A, clip, t) {
  const c = A.clips[clip];
  let f = Math.floor(t * FPS);
  if (c.loop) f = ((f % c.frames) + c.frames) % c.frames;
  else f = Math.max(0, Math.min(c.frames - 1, f));
  return c.row0 + f;
}
export const clipDone = (A, clip, t) => !A.clips[clip].loop && t >= A.clips[clip].dur;
const _sb = new THREE.Matrix4();
export function socketMatrix(A, name, rows, out) {
  const S = A.sockets[name];
  out.fromArray(S, rows[0] * 16);
  if (rows[2] > 0.001) {
    _sb.fromArray(S, rows[1] * 16);
    const e = out.elements, f = _sb.elements, k = rows[2];
    for (let i = 0; i < 16; i++) e[i] = e[i] * (1 - k) + f[i] * k;
  }
  return out;
}
