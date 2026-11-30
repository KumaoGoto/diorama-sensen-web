import * as THREE from 'three';
import { puffTex, glowTex, starTex } from './tex.js';
const SPRITE_VS = `
attribute vec3 iPos; attribute vec2 iSize; attribute vec4 iCol; attribute float iRot;
varying vec2 vUv; varying vec4 vCol;
void main(){
  vUv = uv; vCol = iCol;
  vec2 p = position.xy * iSize;
  float c = cos(iRot), s = sin(iRot);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  vec4 mv = viewMatrix * modelMatrix * vec4(iPos, 1.0);
  mv.xy += p;
  gl_Position = projectionMatrix * mv;
}`;
const SPRITE_FS = `
uniform sampler2D map; uniform float additive;
varying vec2 vUv; varying vec4 vCol;
void main(){
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * mix(t.rgb, vec3(1.0), additive), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const _c0 = new THREE.Color(), _c1 = new THREE.Color();
export class Sprites {
  constructor(max, { tex, additive = false, order = 0 } = {}) {
    this.max = max;
    const plane = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position);
    g.setAttribute('uv', plane.attributes.uv);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aPos = at(3); this.aSize = at(2); this.aCol = at(4); this.aRot = at(1);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iSize', this.aSize); g.setAttribute('iCol', this.aCol); g.setAttribute('iRot', this.aRot);
    g.instanceCount = 0;
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SPRITE_VS, fragmentShader: SPRITE_FS,
      uniforms: { map: { value: tex }, additive: { value: additive ? 1 : 0 } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.list = [];
  }
  add(p) {
    if (this.list.length >= this.max) return null;
    p.t = p.t || 0; p.vx = p.vx || 0; p.vy = p.vy || 0; p.vz = p.vz || 0;
    p.rot = p.rot ?? Math.random() * 6.28; p.vr = p.vr || 0; p.a = p.a ?? 1;
    p.c0 = p.c0 ?? 0xffffff; p.c1 = p.c1 ?? p.c0;
    this.list.push(p);
    return p;
  }
  update(dt) {
    const L = this.list;
    let n = 0;
    const P = this.aPos.array, S = this.aSize.array, C = this.aCol.array, R = this.aRot.array;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.T) continue;
      L[n] = p;
      const k = p.t / p.T;
      if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
      if (p.g) p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.vr * dt;
      const e = p.grow ? 1 - Math.pow(1 - k, p.grow) : k;
      const s = p.s0 + (p.s1 - p.s0) * e;
      const fin = p.fadeIn ? Math.min(1, k / p.fadeIn) : 1;
      const a = p.a * fin * (1 - k) * (p.fadeOut === 2 ? (1 - k) : 1);
      _c0.set(p.c0);
      if (p.c1 !== p.c0) { _c1.set(p.c1); _c0.lerp(_c1, Math.min(1, k * (p.cs || 1))); }
      const m = p.hdr || 1;
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      S[n * 2] = s; S[n * 2 + 1] = s * (p.sy || 1);
      C[n * 4] = _c0.r * m; C[n * 4 + 1] = _c0.g * m; C[n * 4 + 2] = _c0.b * m; C[n * 4 + 3] = a;
      R[n] = p.rot;
      n++;
    }
    L.length = n;
    this.geo.instanceCount = n;
    for (const a of [this.aPos, this.aSize, this.aCol, this.aRot]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * a.itemSize); }
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export class Debris {
  constructor(max) {
    this.max = max;
    const g = new THREE.BoxGeometry(1, 1, 1);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 });
    const im = new THREE.InstancedMesh(g, this.mat, max);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.frustumCulled = false; im.castShadow = false;
    this.mesh = im;
    this.list = [];
  }
  add(p) {
    if (this.list.length >= this.max) return;
    p.t = 0; p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = 0;
    p.wx = (Math.random() - 0.5) * 14; p.wy = (Math.random() - 0.5) * 14;
    p.g = p.g ?? 16; p.bounce = p.bounce ?? 0.32; p.T = p.T ?? 2.2;
    this.list.push(p);
  }
  update(dt) {
    const L = this.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.T) continue;
      L[n] = p;
      if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; if (p.flutter) p.vy *= d; }
      p.vy -= p.g * dt;
      if (p.flutter) { p.vx += Math.sin(p.t * 7 + p.rx) * p.flutter * dt; p.vz += Math.cos(p.t * 6 + p.ry) * p.flutter * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const floor = p.floor ?? 0.02;
      if (p.y < floor) {
        p.y = floor;
        if (Math.abs(p.vy) > 1.2) { p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.wx *= 0.5; p.wy *= 0.5; }
        else { p.vy = 0; p.vx *= 0.85; p.vz *= 0.85; p.wx *= 0.8; p.wy *= 0.8; }
      }
      p.rx += p.wx * dt; p.ry += p.wy * dt;
      const k = p.t / p.T;
      const sk = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
      const s = p.s;
      _e.set(p.rx, p.ry, 0);
      if (typeof s === 'number') _s.set(s * sk, s * sk * (p.flat || 1), s * sk); else _s.set(s[0] * sk, s[1] * sk, s[2] * sk);
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e), _s);
      this.mesh.setMatrixAt(n, _m);
      _c0.set(p.c);
      this.mesh.setColorAt(n, _c0);
      n++;
    }
    L.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
export class Shake {
  constructor() { this.trauma = 0; this.t = 0; this.x = 0; this.y = 0; this.z = 0; }
  add(a) { this.trauma = Math.min(1, this.trauma + a); }
  update(dt, amp = 0.5) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma * amp;
    const t = this.t;
    this.x = s * (Math.sin(t * 37.1) * 0.6 + Math.sin(t * 61.7 + 1.3) * 0.4);
    this.y = s * (Math.sin(t * 43.3 + 2.1) * 0.6 + Math.sin(t * 71.9) * 0.4);
    this.z = s * (Math.sin(t * 29.3 + 4.2) * 0.6 + Math.sin(t * 53.1 + 0.7) * 0.4);
  }
}
export class FxPack {
  constructor({ smoke = 700, glow = 500, star = 200, debris = 400 } = {}) {
    this.smoke = new Sprites(smoke, { tex: puffTex(), order: 2 });
    this.glow = new Sprites(glow, { tex: glowTex(), additive: true, order: 3 });
    this.star = new Sprites(star, { tex: starTex(), additive: true, order: 4 });
    this.debris = new Debris(debris);
    this.group = new THREE.Group();
    for (const o of [this.debris.mesh, this.smoke.mesh, this.glow.mesh, this.star.mesh]) this.group.add(o);
  }
  update(dt) { this.smoke.update(dt); this.glow.update(dt); this.star.update(dt); this.debris.update(dt); }
  clear() { this.smoke.clear(); this.glow.clear(); this.star.clear(); this.debris.clear(); }
  dispose() { this.smoke.dispose(); this.glow.dispose(); this.star.dispose(); this.debris.dispose(); }
  puff(x, y, z, r, n = 5, life = 1.4, c = 0xe8e4dc, c1 = null, vy = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.45;
      this.smoke.add({ x: x + Math.cos(a) * d, y: y + Math.random() * r * 0.3, z: z + Math.sin(a) * d, vx: Math.cos(a) * r * 0.5, vy: vy * (0.6 + Math.random() * 0.8), vz: Math.sin(a) * r * 0.5, drag: 1.8,
        s0: r * (0.5 + Math.random() * 0.3), s1: r * (1.2 + Math.random() * 0.6), grow: 2.5, T: life * (0.7 + Math.random() * 0.6), a: 0.85, fadeIn: 0.08, c0: c, c1: c1 ?? c, vr: (Math.random() - 0.5) * 1.2 });
    }
  }
  flash(x, y, z, s, T = 0.12, c = 0xffb050, hdr = 3) {
    this.glow.add({ x, y, z, s0: s * 2.2, s1: s * 3.0, T: T * 1.6, c0: c, hdr: hdr * 0.6, a: 0.9 });
    this.star.add({ x, y, z, s0: s * 1.3, s1: s * 1.9, T, c0: 0xfff2d0, hdr, a: 1 });
  }
  fireball(x, y, z, r, n = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.4;
      this.glow.add({ x: x + Math.cos(a) * d, y: y + Math.random() * r * 0.3, z: z + Math.sin(a) * d, vx: Math.cos(a) * r, vy: 1 + Math.random() * 1.5, vz: Math.sin(a) * r, drag: 3,
        s0: r * 0.7, s1: r * 1.8, grow: 2, T: 0.36 + Math.random() * 0.22, c0: 0xffa040, c1: 0xa02808, cs: 1.5, hdr: 1.7, a: 1 });
    }
  }
  sparks(x, y, z, n = 8, sp = 4, c = 0xffc070) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.glow.add({ x, y, z, vx: Math.cos(a) * sp * (0.4 + u), vy: sp * (0.5 + Math.random()), vz: Math.sin(a) * sp * (0.4 + u), g: 14, drag: 1.2,
        s0: 0.09, s1: 0.03, T: 0.35 + Math.random() * 0.35, c0: c, hdr: 3, a: 1 });
    }
  }
  chips(x, y, z, n, c, sp = 4, sz = 0.07, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = 0.4 + Math.random() * 0.8;
      const s = sz * (0.6 + Math.random() * 0.8);
      this.debris.add({ x: x + (Math.random() - 0.5) * 0.2, y, z: z + (Math.random() - 0.5) * 0.2, vx: Math.cos(a) * sp * u * 0.6, vy: sp * (0.6 + Math.random() * 0.7), vz: Math.sin(a) * sp * u * 0.6, s: [s, s * (o.flat ? 0.25 : 0.7), s * 1.2], c: Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c, T: o.T ?? 1.8 + Math.random(), g: o.g, drag: o.drag, flutter: o.flutter, bounce: o.bounce });
    }
  }
}
