import * as THREE from 'three';
import * as M from './models.js';
import * as AN from './animals.js';
import { buildPlinth } from './battleview.js';
import { buildDesk } from './desk.js';
import { groundTex, flockBumpTex, plotTex, kitBoxTex, blobTex } from './tex.js';
import { FxPack } from './fx.js';
import { mulberry32 } from '../rng.js';
import { BUILDINGS } from '../config.js';
const W = 16, L1 = 15.5, L2 = 22;
export const SLOTS = {
  'barracks.0': [-5, -2.8], 'glueLab.0': [0, -2.9], 'plasticShop.0': [5, -2.8],
  'storage.0': [-5, -6.6], 'hq.0': [0, -7.8], 'plasticShop.1': [5, -6.6],
  'tankYard.0': [-5, -10.2], 'paintShelf.0': [5, -10.3],
  'artPit.0': [-5, -13.6], 'paintBooth.0': [0, -13.4], 'lab.0': [5, -13.6],
  'plasticShop.2': [-4.5, -18.6], 'paintShelf.1': [4.5, -18.6],
};
const TIER2 = new Set(['plasticShop.2', 'paintShelf.1']);
function freeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) {
      if (m.userData.keep) continue;
      for (const k of ['map', 'normalMap', 'bumpMap']) if (m[k] && !m[k].userData?.shared) m[k].dispose();
      m.dispose();
    }
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c2 = new THREE.Color();
const own = (tex, rx, ry) => { const t = tex.clone(); t.userData = { shared: false }; t.repeat.set(rx, ry); t.needsUpdate = true; return t; };
function kitBox(name) {
  const g = new THREE.Group();
  const side = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.55 });
  const band = new THREE.MeshStandardMaterial({ color: 0x2f55a4, roughness: 0.5 });
  const top = new THREE.MeshStandardMaterial({ map: kitBoxTex(name), roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 1.3), side);
  body.position.y = 0.21;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.14, 1.34), [band, band, top, band, band, band]);
  lid.position.y = 0.46;
  for (const m of [body, lid]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const sp = new THREE.Mesh(M.sprueGeo(7), M.staticMaterial());
  sp.scale.setScalar(0.09); sp.position.set(1.25, 0.02, 0.2); sp.rotation.y = 0.5;
  sp.castShadow = true;
  g.add(sp);
  return g;
}
export class BaseView {
  constructor(gfx) {
    this.gfx = gfx; this.root = null;
    this.focus = new THREE.Vector3(0, 0, -8);
    this.zoom = 1; this.orbit = 0; this.titleMode = false;
    this.meshes = new Map();
    this.walkers = [];
    this.time = 0;
  }
  build(state, colorHex) {
    this.dispose();
    const root = new THREE.Group();
    this.root = root;
    this.tier2 = state.b.hq[0] >= 10;
    this.team = new THREE.Color(colorHex);
    const L = this.tier2 ? L2 : L1;
    this.L = L;
    root.add(buildPlinth(W, L, { name: 'わが台座', sub: state.cycle ? `${state.cycle + 1} 台目` : '' }));
    root.add(buildDesk(4, -L - 4, { halfW: W / 2 + 0.5, seed: 9 }));
    const stage = { W, L, seed: 4242 + (this.tier2 ? 1 : 0), road: [{ x: 0, z: -0.2 }, { x: 0, z: -4.8 }, { x: 0, z: -10.5 }, { x: 0, z: -L + 0.5 }], bands: [] };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ map: groundTex(stage, 0), roughness: 0.96, bumpMap: own(flockBumpTex(), W / 2.5, L / 2.5), bumpScale: 1.6 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -L / 2);
    ground.receiveShadow = true;
    root.add(ground);
    if (this.tier2) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, L2 - L1), new THREE.MeshStandardMaterial({ color: 0x5e3a1f, roughness: 0.3 }));
      step.position.set(0, 0.25, -(L1 + L2) / 2);
      step.castShadow = true; step.receiveShadow = true;
      root.add(step);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, L2 - L1 - 0.2), new THREE.MeshStandardMaterial({ color: 0x6f8f45, roughness: 0.96, bumpMap: own(flockBumpTex(), W / 2.5, 2.6), bumpScale: 1.6 }));
      top.rotation.x = -Math.PI / 2; top.position.set(0, 0.51, -(L1 + L2) / 2);
      top.receiveShadow = true;
      root.add(top);
    }
    const sm = M.staticMaterial();
    const rnd = mulberry32(7);
    const deco = [[-7.2, -1], [7.2, -1.2], [-7.1, -5], [7.2, -9], [-7.2, -12], [7.1, -14.6], [0, -16.2]];
    for (const [x, z] of deco) {
      if (!this.tier2 && z < -L1 + 1) continue;
      const t = new THREE.Mesh(M.treeGeo(0, (rnd() * 1e6) | 0), sm);
      t.position.set(x, 0, z); t.scale.setScalar(0.9); t.castShadow = true; t.receiveShadow = true;
      root.add(t);
    }
    const bush = M.bushGeo(5);
    const bushes = [[-7.3, -3.2], [7.3, -3.4], [-7.4, -8.4], [7.3, -12.2], [-2.6, -0.9], [2.6, -0.9], [-7.2, -14.4], [3.1, -15.0]];
    const bim = new THREE.InstancedMesh(bush, sm, bushes.length);
    bim.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bushes.length * 3), 3);
    const leaf = [0x4f8a32, 0x5f9c3a, 0x3f7428, 0x76a845];
    bushes.forEach(([x, z], i) => {
      _m.compose(_p.set(x, 0, z), _q.setFromEuler(_e.set(0, rnd() * 6, 0)), _s.setScalar(0.8 + rnd() * 0.4));
      bim.setMatrixAt(i, _m); bim.setColorAt(i, new THREE.Color(leaf[i % 4]));
    });
    bim.castShadow = true; bim.receiveShadow = true;
    root.add(bim);
    for (const x of [-2.6, 2.6]) { const f = new THREE.Mesh(M.fenceGeo(5, x > 0 ? 3 : 4), sm); f.position.set(x, 0, -0.6); f.castShadow = true; root.add(f); }
    this.walkC = {};
    for (const sp of ['inu', 'usagi', 'kuma', 'zou', 'uma']) { const c = new AN.Crowd(sp, 6, { lo: false }); root.add(c.im); this.walkC[sp] = c; }
    this.walkBase = M.makeInstanced(M.figureBaseGeo(), M.paintMaterial(), 16);
    root.add(this.walkBase);
    this.walkAnim = new AN.Animator();
    this.walkers = [];
    const SP = ['inu', 'usagi', 'kuma', 'inu', 'zou', 'usagi', 'kuma', 'uma', 'inu', 'usagi'];
    for (let i = 0; i < 10; i++) this.walkers.push({ sp: SP[i], x: (rnd() - 0.5) * 8, z: -2 - rnd() * 10, tx: 0, tz: -4, t: rnd() * 3, ph: rnd() * 6, yaw: 0 });
    this.blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false });
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.blobMat, 16);
    root.add(this.blobs);
    this.fx = new FxPack({ smoke: 200, glow: 200, star: 80, debris: 260 });
    root.add(this.fx.group);
    this.meshes.clear();
    this.gfx.scene.add(root);
    this.sync(state, Date.now(), true);
  }
  dispose() {
    if (!this.root) return;
    this.gfx.scene.remove(this.root);
    this.fx?.dispose();
    freeTree(this.root);
    this.root = null; this.fx = null;
    this.meshes.clear();
  }
  slotPos(key) { const p = SLOTS[key]; return p ? new THREE.Vector3(p[0], TIER2.has(key) ? 0.5 : 0, p[1]) : null; }
  sync(state, now, force = false) {
    if (!this.root) return;
    if ((state.b.hq[0] >= 10) !== this.tier2) { this.build(state, this.team.getHex()); return; }
    for (const key of Object.keys(SLOTS)) {
      const [kind, slotS] = key.split('.');
      const slot = +slotS;
      if (!state.b[kind]) continue;
      const lv = state.b[kind][slot] | 0;
      const building = state.build && state.build.kind === kind && state.build.slot === slot;
      const unlockAt = BUILDINGS[kind].unlock[slot];
      const open = state.b.hq[0] >= unlockAt;
      if (TIER2.has(key) && !this.tier2) continue;
      const st = building ? `b${state.build.to}` : lv > 0 ? `l${lv}` : open ? 'kit' : 'lock';
      const cur = this.meshes.get(key);
      if (cur && cur.st === st && !force) continue;
      const finished = cur && !force && cur.st[0] === 'b' && st[0] === 'l';
      if (cur) { this.root.remove(cur.group); freeTree(cur.group); }
      const g = new THREE.Group();
      const pos = this.slotPos(key);
      g.position.copy(pos);
      g.rotation.y = Math.PI;
      const sm = M.staticMaterial();
      let main = null;
      const shade = (o) => o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      if (st === 'lock') {
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: plotTex(), transparent: true, depthWrite: false }));
        pad.position.y = 0.02; g.add(pad); main = pad;
        const stakes = new THREE.Mesh(M.stakesGeo(2.2, 2.2), sm); shade(stakes); g.add(stakes);
      } else if (st === 'kit') {
        main = kitBox(BUILDINGS[kind].name); g.add(main);
      } else {
        const showLv = building ? state.build.to : lv;
        main = new THREE.Mesh(M.buildingGeo(kind, showLv, slot + 1), sm);
        shade(main);
        g.add(main);
        if (building) {
          const sc = new THREE.Mesh(M.scaffoldGeo(2.8, 2.4, 2.2), sm);
          shade(sc); g.add(sc);
          const kit = kitBox(BUILDINGS[kind].name);
          kit.position.set(1.7, 0, 1.3); kit.scale.setScalar(0.5); kit.rotation.y = 0.5;
          g.add(kit);
          g.userData.building = main;
          g.userData.scaffold = sc;
        }
      }
      g.traverse((o) => { o.userData.key = key; });
      this.root.add(g);
      this.meshes.set(key, { group: g, st, main });
      if (finished) this.celebrate(pos);
    }
  }
  celebrate(pos) {
    const fx = this.fx;
    if (!fx) return;
    const cols = [this.team.getHex(), 0xffd25a, 0xffffff, 0xe8584a];
    for (let i = 0; i < 60; i++) fx.debris.add({ x: pos.x + (Math.random() - 0.5) * 2, y: pos.y + 2.5 + Math.random() * 2, z: pos.z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, s: [0.14, 0.012, 0.09], c: cols[i % cols.length], T: 3.5, g: 3, drag: 1.4, flutter: 6, bounce: 0.05, floor: pos.y + 0.02 });
    for (let i = 0; i < 14; i++) fx.star.add({ x: pos.x + (Math.random() - 0.5) * 2.6, y: pos.y + 0.5 + Math.random() * 2, z: pos.z + (Math.random() - 0.5) * 2.6, vy: 0.6, s0: 0.1, s1: 0.6, T: 0.7 + Math.random() * 0.4, c0: 0xffffff, c1: 0xffd25a, hdr: 2.5 });
    fx.puff(pos.x, pos.y + 0.2, pos.z, 1.2, 8, 1.2, 0xf4efe6, null, 0.5);
  }
  update(state, now, dt) {
    if (!this.root) return;
    this.time += dt;
    M.SHADER_TIME.value = this.time;
    M.BASE_TOP.value.setRGB(0.2, 0.27, 0.1);
    if (state.build) {
      const key = `${state.build.kind}.${state.build.slot}`;
      const m = this.meshes.get(key);
      const b = m?.group.userData.building;
      if (b) {
        const k = Math.min(1, Math.max(0, (now - state.build.start) / Math.max(1, state.build.dur)));
        b.scale.set(1, 0.25 + 0.75 * k, 1);
        b.position.y = Math.sin(this.time * 6) * 0.02;
        const p = m.group.position;
        if (Math.random() < dt * 3) this.fx.sparks(p.x + (Math.random() - 0.5) * 2, p.y + 0.5 + Math.random() * 1.2, p.z - 1.1, 4, 2.5, 0xffd890);
        if (Math.random() < dt * 1.2) this.fx.puff(p.x + (Math.random() - 0.5) * 2, p.y + 0.1, p.z + (Math.random() - 0.5) * 2, 0.4, 1, 1.0, 0xe8e0d0, null, 0.3);
      }
    }
    const shop = this.meshes.get('plasticShop.0');
    if (shop && shop.st[0] === 'l' && Math.random() < dt * 2.2) {
      const p = shop.group.position, sc = 1 + Math.min(+shop.st.slice(1), 15) * 0.025;
      this.fx.puff(p.x + 0.65 * sc, p.y + 2.85 * sc, p.z + 0.45 * sc, 0.3, 1, 2.6, 0xe8e4dc, 0xb8b4ac, 0.7);
    }
    if (this.titleMode && Math.random() < dt * 6) this.fx.glow.add({ x: (Math.random() - 0.5) * 22, y: 1 + Math.random() * 6, z: -this.L / 2 + (Math.random() - 0.5) * 20, vx: 0.15, vy: 0.05, s0: 0.05, s1: 0.08, T: 5, fadeIn: 0.3, c0: 0xffe8c0, hdr: 1.6, a: 0.6 });
    let n = 0;
    for (const c of Object.values(this.walkC)) c.begin();
    const troop = AN.troopColor(this.team, _c2);
    const ba = this.walkBase.geometry.attributes;
    this.walkers.forEach((w, i) => {
      w.t -= dt;
      if (w.t <= 0) { w.tx = (Math.random() - 0.5) * 9; w.tz = -1.5 - Math.random() * 11; w.t = 3 + Math.random() * 5; }
      const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
      const big = w.sp === 'zou' ? 1.35 : w.sp === 'uma' ? 1.05 : 0.82;
      let moving = false;
      if (d > 0.2 && w.t < 2.6) { const sp = Math.min(d, 1.1 * dt); w.x += (dx / d) * sp; w.z += (dz / d) * sp; w.yaw = Math.atan2(-dx, -dz); moving = true; }
      const c = this.walkC[w.sp];
      const rows = this.walkAnim.step(c.A, i, moving ? 'Walk' : 'Idle', dt, moving ? 0.9 / big : 1);
      const br = big * 0.45;
      _q.setFromEuler(_e.set(0, w.yaw, 0));
      _m.compose(_p.set(w.x, 0, w.z), _q, _s.set(br / 0.33, 1, br / 0.33));
      this.walkBase.setMatrixAt(n, _m);
      ba.iColor.setXYZ(n, this.team.r, this.team.g, this.team.b); ba.iPaint.setX(n, 99); ba.iFlash.setX(n, 0);
      _m.compose(_p.set(w.x, 0.075, w.z), _q, _s.setScalar(big));
      c.add(_m, rows, troop, 99, 0, 1);
      _m.compose(_p.set(w.x, 0.02, w.z), _q.identity(), _s.set(br * 2.4, 1, br * 2.4));
      this.blobs.setMatrixAt(n, _m);
      n++;
    });
    for (const c of Object.values(this.walkC)) c.end();
    this.blobMat.opacity = this.gfx.shadows ? 0.55 : 1;
    this.walkBase.count = n; this.blobs.count = n;
    this.walkBase.instanceMatrix.needsUpdate = true; this.blobs.instanceMatrix.needsUpdate = true;
    for (const k of ['iColor', 'iPaint', 'iFlash']) ba[k].needsUpdate = true;
    this.fx.update(dt);
    this.updateCamera(dt);
  }
  updateCamera(dt) {
    const gfx = this.gfx, cam = gfx.camera;
    const aspect = gfx.w / gfx.h;
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const want = aspect < 1 ? W + 0.6 : Math.max(W + 14, this.L * 1.6);
    let dist = (want / 2) / Math.tan(hfov / 2);
    dist = Math.max(aspect < 1 ? 26 : 28, dist) / this.zoom;
    const fz = Math.max(-this.L + 4, Math.min(-3, this.focus.z));
    this.focus.z = fz;
    gfx.fitShadow(0, -this.L / 2, Math.max(W, this.L) * 0.62 + 2);
    if (this.titleMode) {
      this.orbit += dt * 0.08;
      const pitch = 0.62;
      const r = dist * 0.9;
      cam.position.set(Math.sin(this.orbit) * r * Math.cos(pitch), Math.sin(pitch) * r, -this.L / 2 + Math.cos(this.orbit) * r * Math.cos(pitch));
      cam.lookAt(0, 0, -this.L / 2);
      gfx.focus.set(0, 0.5, -this.L / 2);
      return;
    }
    const pitch = THREE.MathUtils.degToRad(aspect < 1 ? 56 : 52);
    cam.position.set(this.focus.x, Math.sin(pitch) * dist, fz + Math.cos(pitch) * dist);
    cam.lookAt(this.focus.x, 0, fz);
    gfx.focus.set(this.focus.x, 0.5, fz);
  }
  pan(dyCss) {
    const k = 0.045 / this.zoom;
    this.focus.z += dyCss * k;
  }
  zoomBy(f) { this.zoom = Math.max(0.75, Math.min(2.2, this.zoom * f)); }
  pick(cx, cy) {
    if (!this.root) return null;
    const gfx = this.gfx;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx / gfx.w) * 2 - 1, -(cy / gfx.h) * 2 + 1), gfx.camera);
    const list = [];
    for (const m of this.meshes.values()) list.push(m.group);
    const hit = ray.intersectObjects(list, true)[0];
    if (hit) return hit.object.userData.key || null;
    const p = new THREE.Vector3();
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p);
    let best = null, bd = 2.2;
    for (const [k] of this.meshes) { const s = this.slotPos(k); const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  screenOf(key, y = 2.6) {
    const s = this.slotPos(key);
    if (!s) return null;
    const v = new THREE.Vector3(s.x, s.y + y, s.z).project(this.gfx.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.gfx.w, y: (-v.y * 0.5 + 0.5) * this.gfx.h };
  }
}
