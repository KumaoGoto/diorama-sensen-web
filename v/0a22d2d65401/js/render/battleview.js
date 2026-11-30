import * as THREE from 'three';
import { FIELD_W } from '../config.js';
import { mulberry32 } from '../rng.js';
import { woodTex, groundTex, plateTex, blobTex, ringTex, splatTex, discTex, dashRingTex, flockBumpTex, rippleNormalTex, blisterCardTex, gateSignTex, gateFilmTex, finishTex } from './tex.js';
import * as M from './models.js';
import * as AN from './animals.js';
import { gateLabel } from '../stages.js';
import { buildDesk } from './desk.js';
import { FxPack, Shake } from './fx.js';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color(), _w = new THREE.Color(1, 1, 1), _a = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const GRAY_PAINT = -5, FULL_PAINT = 99;
const _mA = new THREE.Matrix4(), _mB = new THREE.Matrix4(), _mS = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
const _white = new THREE.Color(1, 1, 1);
const INF_SP = ['inu', 'usagi', 'kuma'];
const BOSS_SP = { heavyTank: 'zou', railGun: 'lion', airship: 'usagi' };
const LOOK = { inf: { s: 0.7, base: 0.33 }, tank: { s: 1.3, base: 0.62 }, art: { s: 0.98, base: 0.47 }, leader: { s: 0.98, base: 0.42 }, pack: { s: 0.45, base: 0.22 } };
const BOSS_LOOK = { heavyTank: 3.4, railGun: 3.6, airship: 2.7 };
const PAINT_AT = { gun: 0.46, cap: 1.1, cannon: 0.75 };
const CORK_MAX = 700, CORK_FALL_MAX = 300;
const CORK_COL = [new THREE.Color(0xc99a62), new THREE.Color(0x8e8a84)];
const varK = (id) => 0.95 + (((id * 2654435761) >>> 0) % 1000) / 1000 * 0.1;
const _cv = new THREE.Color();
let SH = null;
function shared() {
  if (SH) return SH;
  SH = {
    base: M.figureBaseGeo(), gun: M.corkGunGeo(), cap: M.officerCapGeo(), cannon: M.backCannonGeo(), balloons: M.balloonsGeo(),
    hq: M.hqGeo(), flag: M.flagGeo(), dome: M.blisterDomeGeo(), tuft: M.tuftGeo(), bush: M.bushGeo(3), flower: M.flowerGeo(), pebble: M.pebbleGeo(),
    card: new THREE.BoxGeometry(1.5, 0.05, 1.7),
    cork: M.corkGeo(),
    gatePost: new THREE.BoxGeometry(0.15, 1.95, 0.15).translate(0, 0.975, 0), gateBeam: new THREE.BoxGeometry(1, 0.17, 0.2),
    gateFoot: new THREE.BoxGeometry(0.34, 0.08, 0.34).translate(0, 0.04, 0), gateFilm: new THREE.PlaneGeometry(1, 1.78).translate(0, 0.94, 0),
    gateSign: new THREE.PlaneGeometry(2.2, 1.1),
    gateWood: new THREE.MeshStandardMaterial({ color: 0x9a6a3e, roughness: 0.55, metalness: 0 }),
    paintMat: M.paintMaterial(), staticMat: M.staticMaterial(),
    cardMat: new THREE.MeshStandardMaterial({ map: blisterCardTex(), roughness: 0.5 }),
    domeMat: new THREE.MeshStandardMaterial({ color: 0xf2f7ff, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, envMapIntensity: 2.6, depthWrite: false }),
    blobMat: new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }),
    ringMat: new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, color: 0xffffff }),
    fillMat: new THREE.MeshBasicMaterial({ map: discTex(), transparent: true, depthWrite: false, color: 0xffffff }),
    dashMat: new THREE.MeshBasicMaterial({ map: dashRingTex(), transparent: true, depthWrite: false, color: 0xffffff, blending: THREE.AdditiveBlending }),
    splatMat: new THREE.MeshBasicMaterial({ map: splatTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    tracerMat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    shellMat: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.35, metalness: 0.7 }),
    corkMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }),
    scorchMat: new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, color: 0x1a1410, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }),
    fxRingMat: new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, color: 0xffffff, blending: THREE.AdditiveBlending }),
  };
  return SH;
}
function own(tex, rx = 1, ry = 1) { const t = tex.clone(); t.userData = { shared: false }; t.repeat.set(rx, ry); t.needsUpdate = true; return t; }
function instancedPlain(geo, mat, n, color = false) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (color) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  im.count = 0; im.frustumCulled = false;
  return im;
}
const PROFILE = [
  [0, -0.05, 0], [0, 0.12, 0], [0.035, 0.16, 1], [0.1, 0.172, 0], [0.29, 0.172, 0],
  [0.345, 0.155, 1], [0.39, 0.105, 1], [0.405, 0.045, 1], [0.39, -0.005, 0], [0.43, -0.05, 0],
  [0.47, -0.075, 0], [0.47, -0.98, 0], [0.51, -1.03, 1], [0.6, -1.05, 0], [0.6, -1.22, 0],
];
function mouldingGeo(W, L) {
  const P = [], N = [], U = [];
  const prof = PROFILE;
  const plen = [0];
  for (let j = 1; j < prof.length; j++) plen.push(plen[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  const segN = (j) => { const dx = prof[j + 1][0] - prof[j][0], dy = prof[j + 1][1] - prof[j][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  const vN = (j, seg) => {
    if (!prof[j][2]) return segN(seg);
    const a = segN(Math.max(0, j - 1)), b = segN(Math.min(prof.length - 2, j));
    const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const sides = [
    { o: [1, 0], t: [0, -1], c: [W / 2, -L / 2], half: L / 2 },
    { o: [-1, 0], t: [0, 1], c: [-W / 2, -L / 2], half: L / 2 },
    { o: [0, 1], t: [1, 0], c: [0, 0], half: W / 2 },
    { o: [0, -1], t: [-1, 0], c: [0, -L], half: W / 2 },
  ];
  for (const sd of sides) {
    const pt = (j, e) => { const [o, y] = prof[j]; const a = e * (sd.half + o); return [sd.c[0] + sd.o[0] * o + sd.t[0] * a, y, sd.c[1] + sd.o[1] * o + sd.t[1] * a]; };
    for (let j = 0; j < prof.length - 1; j++) {
      const n0 = vN(j, j), n1 = vN(j + 1, j);
      const nn = (n) => [sd.o[0] * n[0], n[1], sd.o[1] * n[0]];
      const A = pt(j, -1), B = pt(j, 1), C = pt(j + 1, 1), D = pt(j + 1, -1);
      const uA = (-(sd.half + prof[j][0])) / 7, uB = (sd.half + prof[j][0]) / 7, uC = (sd.half + prof[j + 1][0]) / 7, uD = -uC;
      const v0 = plen[j] / 2.2, v1 = plen[j + 1] / 2.2;
      for (const [q, n, u, v] of [[A, n0, uA, v0], [D, n1, uD, v1], [C, n1, uC, v1], [A, n0, uA, v0], [C, n1, uC, v1], [B, n0, uB, v0]]) { P.push(...q); N.push(...nn(n)); U.push(u, v); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeBoundingSphere();
  return g;
}
export function buildPlinth(W, L, { h = 1.2, name = '', sub = '' } = {}) {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ map: own(woodTex(), 1, 1), roughness: 0.5, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const frame = new THREE.Mesh(mouldingGeo(W, L), wood);
  frame.castShadow = true; frame.receiveShadow = true;
  g.add(frame);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.1, L + 0.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a120a }));
  under.position.set(0, -0.06, -L / 2);
  g.add(under);
  if (name) {
    const pl = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 0.04), [0, 0, 0, 0, 0, 0].map((_, i) => i === 4 ? new THREE.MeshStandardMaterial({ map: plateTex(name, sub), metalness: 0.85, roughness: 0.3 }) : new THREE.MeshStandardMaterial({ color: 0xa9802f, metalness: 0.85, roughness: 0.35 })));
    pl.position.set(0, -0.55, 0.47 + 0.02);
    pl.castShadow = true;
    g.add(pl);
  }
  return g;
}
function roadDist(road, x, z) {
  let best = 1e9;
  for (let k = 1; k < road.length; k++) {
    const a = road[k - 1], b = road[k];
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  }
  return best;
}
export class BattleView {
  constructor(gfx) {
    this.gfx = gfx;
    this.root = null;
    this.camFocus = new THREE.Vector3();
    this.yaw = new Map();
    this.shake = new Shake();
    this.timeScale = 1;
    this.slow = null;
  }
  build(stage, colorHex, vs = null) {
    this.dispose();
    const S = shared();
    const gfx = this.gfx;
    const root = new THREE.Group();
    this.root = root; this.stage = stage;
    this.team = new THREE.Color(colorHex);
    this.vs = vs; this.me = vs?.me ?? 0;
    this.teams = vs ? vs.colors.map((c) => new THREE.Color(c)) : [this.team];
    if (vs) this.team = this.teams[this.me];
    this.troops = this.teams.map((c) => AN.troopColor(c, new THREE.Color()));
    const { W, L, theme } = stage;
    M.BASE_TOP.value.setRGB(...[[0.2, 0.27, 0.1], [0.42, 0.34, 0.22], [0.27, 0.29, 0.22]][theme] || [0.2, 0.27, 0.1]);
    const plate = stage.versus ? stage.themeName : stage.daily ? stage.daily.replace(/-/g, '.') : stage.contest ? '今週のステージ' : `${stage.themeName}  ${stage.i}`;
    root.add(buildPlinth(W, L, { name: stage.name, sub: plate }));
    root.add(buildDesk(0, -L, { halfW: W / 2 + 0.5, seed: stage.seed }));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ map: groundTex(stage, theme), roughness: 0.96, bumpMap: own(flockBumpTex(), W / 2.5, L / 2.5), bumpScale: 1.6 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -L / 2);
    ground.receiveShadow = true;
    root.add(ground);
    this.waters = [];
    const water = (w, d, x, z) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a6f7c, roughness: 0.2, metalness: 0, transparent: true, opacity: 0.84, normalMap: own(rippleNormalTex(), w / 3, d / 3), normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.1 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z);
      m.receiveShadow = true;
      root.add(m);
      this.waters.push(mat);
    };
    for (const b of stage.bands) {
      if (b.kind === 'chasm') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(W, 0.9, b.z0 - b.z1), new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 1 }));
        m.position.set(0, -0.46, (b.z0 + b.z1) / 2);
        m.receiveShadow = true;
        root.add(m);
      } else water(W, b.z0 - b.z1, 0, (b.z0 + b.z1) / 2);
    }
    if (stage.sea) { const sx = stage.sea.x, ex = stage.sea.side * W / 2; water(Math.abs(ex - sx), L, (sx + ex) / 2, -L / 2); }
    const rnd = mulberry32(stage.seed ^ 77);
    const put = (geo, x, z, ry = 0, s = 1, mat = S.staticMat) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = true; root.add(m); return m; };
    for (const o of stage.obstacles) {
      if (o.kind === 'tree') put(M.treeGeo(theme, o.seed), o.x, o.z, o.rot, 1.1);
      else if (o.kind === 'rock') put(M.rockGeo(o.seed, theme === 1 ? 0x9a8468 : 0x8f8a7a, theme !== 1), o.x, o.z, o.rot, o.r * 0.95);
      else if (o.kind === 'house') put(M.houseGeo(theme, o.seed), o.x, o.z, Math.round(o.rot / (Math.PI / 2)) * (Math.PI / 2));
      else if (o.kind === 'wall') put(M.wallGeo(o.len, o.seed), o.x, o.z, o.rot);
      else if (o.kind === 'fence') put(M.fenceGeo(o.len, o.seed), o.x, o.z, o.rot);
      else if (o.kind === 'sandbag') put(M.sandbagGeo(o.len, o.seed), o.x, o.z, o.rot);
      else if (o.kind === 'crate') put(M.crateGeo(o.seed), o.x, o.z, o.rot);
      else if (o.kind === 'warehouse') put(M.warehouseGeo(o.seed), o.x, o.z, Math.round(o.rot / (Math.PI / 2)) * (Math.PI / 2));
    }
    const tufts = stage.props.filter((p) => p.kind === 'tuft');
    const tim = instancedPlain(S.tuft, S.staticMat, Math.max(1, tufts.length), true);
    const tc = theme === 0 ? [0x7fae4a, 0x9cc05a, 0x5f8f35, 0xe8d8a0, 0x6f9a3a] : theme === 1 ? [0xb4a060, 0x8f8a4a, 0xd0b878] : [0x7f9a5a, 0x6b8a4a, 0x9ab070];
    tufts.forEach((p, i) => {
      _m.compose(_p.set(p.x, 0, p.z), _q.setFromEuler(_e.set(0, p.c * 6, 0)), _s.setScalar(p.s));
      tim.setMatrixAt(i, _m);
      tim.setColorAt(i, _c.set(tc[(p.c * tc.length) | 0]));
    });
    tim.count = tufts.length;
    tim.receiveShadow = true;
    root.add(tim);
    this.scatter(stage, rnd);
    this.boats = [];
    for (const p of stage.props) {
      if (p.kind === 'bridge') put(M.bridgeGeo(p.w, p.len), p.x, p.z);
      else if (p.kind === 'ropeBridge') put(M.bridgeGeo(p.w, p.len, 0xc9b483, 0x8a6440), p.x, p.z);
      else if (p.kind === 'truss') put(M.trussGeo(p.w, p.len), p.x, p.z);
      else if (p.kind === 'cliff') { const m = put(M.rockGeo(p.seed, 0x9c8668), p.x, p.z, rnd() * 6, 1.4 * p.s); m.scale.y *= 1.6; }
      else if (p.kind === 'boat') { const m = put(M.boatGeo(p.seed), p.x, p.z, rnd() * 0.4 - 0.2); m.position.y = 0.05; this.boats.push(m); }
      else if (p.kind === 'pier') { const m = put(M.bridgeGeo(1.4, 2.4, 0x5a3e26, 0x8a6440), p.x, p.z, Math.PI / 2); m.position.y = 0.02; }
    }
    const g = stage.goal;
    this.goalFlag = null;
    if (g?.kind === 'flag') {
      const im = M.makeInstanced(S.flag, S.paintMat, 1);
      this.setInst(im, 0, g.x, 0, g.z, 0, 1.3, GRAY_PAINT);
      im.count = 1;
      root.add(im);
      this.goalFlag = im;
      const tex = finishTex();
      const lw = W - 0.3;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(lw, 0.42), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      line.material.map = tex.clone(); line.material.map.userData = {}; line.material.map.repeat.set(lw / 2.2, 1); line.material.map.needsUpdate = true;
      line.rotation.x = -Math.PI / 2; line.position.set(0, 0.018, g.z + 0.6);
      line.receiveShadow = true;
      root.add(line);
    }
    const mk = (geo, n) => { const im = M.makeInstanced(geo, S.paintMat, n); root.add(im); return im; };
    const mkC = (sp, n, lo = true) => { const c = new AN.Crowd(sp, n, { lo }); root.add(c.im); return c; };
    this.mkC = mkC;
    this.crowds = { inu: mkC('inu', 420), usagi: mkC('usagi', 420), kuma: mkC('kuma', 420), zou: mkC('zou', 170), uma: mkC('uma', 170) };
    this.leaderCs = [];
    this.bossC = g?.kind === 'boss' ? mkC(BOSS_SP[g.boss], 1, false) : null;
    this.ims = { base: mk(S.base, 1300), gun: mk(S.gun, 1100), cap: mk(S.cap, 2), cannon: mk(S.cannon, 170), hq: mk(S.hq, 2), flag: mk(S.flag, 1) };
    this.balloons = g?.kind === 'boss' && g.boss === 'airship' ? mk(S.balloons, 1) : null;
    this.anim = new AN.Animator(); this.fireT = new Map(); this.prevCd = new Map(); this.prevX = new Map();
    this.cannonLocal = new THREE.Matrix4().makeTranslation(0, 0.3, -0.04);
    this.gunLocal = new THREE.Matrix4().makeRotationX(-0.3);
    this.troopCol = null;
    this.blobs = instancedPlain(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), S.blobMat, 1600);
    root.add(this.blobs);
    this.cards = stage.blisters.map((b) => {
      const card = new THREE.Mesh(S.card, S.cardMat); card.position.set(b.x, 0.035, b.z); card.receiveShadow = true; root.add(card);
      const dome = new THREE.Mesh(S.dome, S.domeMat); dome.position.set(b.x, 0.06, b.z); dome.renderOrder = 1; root.add(dome);
      return { card, dome, b };
    });
    this.gates = (stage.gates || []).map((g) => ({ g, t: null, parts: g.opts.map((o) => this.makeGate(root, o, g.z, this.me === 1)) }));
    this.tracer = instancedPlain(new THREE.BoxGeometry(1, 1, 1), S.tracerMat, 400, true);
    this.shells = instancedPlain(new THREE.SphereGeometry(0.16, 8, 6), S.shellMat, 120);
    this.shells.castShadow = true;
    this.corks = instancedPlain(S.cork, S.corkMat, CORK_MAX, true);
    this.corks.castShadow = true;
    this.corkList = []; this.corkFall = 0; this.muzzle = new Map(); this.hit = new Map();
    const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.rings = instancedPlain(ringGeo, S.ringMat, 80, true);
    this.fills = instancedPlain(ringGeo, S.fillMat, 60, true);
    this.splats = instancedPlain(ringGeo, S.splatMat, 300, true);
    this.scorch = instancedPlain(ringGeo, S.scorchMat, 120, false);
    this.fxRings = instancedPlain(ringGeo, S.fxRingMat, 40, true);
    this.lring = new THREE.Mesh(ringGeo, S.dashMat);
    this.lring.renderOrder = 2;
    this.fring = vs ? new THREE.Mesh(ringGeo, S.dashMat.clone()) : null;
    if (this.fring) { this.fring.renderOrder = 2; this.fring.material.userData.keep = true; root.add(this.fring); }
    for (const im of [this.tracer, this.shells, this.corks, this.rings, this.fills, this.splats, this.scorch, this.fxRings, this.lring]) root.add(im);
    this.fx = new FxPack();
    root.add(this.fx.group);
    this.parts = []; this.splatList = []; this.scorchList = []; this.yaw.clear(); this.walk = new Map(); this.emitters = [];
    this.time = 0; this._winT = null; this.slow = null; this.timeScale = 1; this.shake.trauma = 0; this.winZoom = 0;
    gfx.scene.add(root);
    const st0 = vs ? stage.starts[this.me] : stage.start;
    this.camFocus.set(st0.x, 0, st0.z + (this.me === 1 ? 3 : -3));
    this.camReady = false; this.camReadyFocus = false;
  }
  scatter(stage, rnd) {
    const S = shared();
    const { W, L, theme } = stage;
    const bad = (x, z, pad) => {
      for (const b of stage.bands) if (z < b.z0 + pad && z > b.z1 - pad) return true;
      if (stage.sea && (stage.sea.side < 0 ? x < stage.sea.x + pad : x > stage.sea.x - pad)) return true;
      for (const o of stage.obstacles) if (Math.hypot(o.x - x, o.z - z) < (o.len ? o.len / 2 : o.r || 0.8) + pad) return true;
      for (const b of stage.blisters) if (Math.hypot(b.x - x, b.z - z) < 1.3) return true;
      return false;
    };
    const place = (geo, n, test, color, sc, shadow) => {
      const list = [];
      for (let i = 0; i < n * 3 && list.length < n; i++) {
        const x = -W / 2 + 0.25 + rnd() * (W - 0.5), z = -0.4 - rnd() * (L - 0.8);
        if (!test(x, z)) continue;
        list.push([x, z]);
      }
      const im = instancedPlain(geo, S.staticMat, Math.max(1, list.length), true);
      list.forEach(([x, z], i) => {
        const s = sc[0] + rnd() * (sc[1] - sc[0]);
        _m.compose(_p.set(x, 0, z), _q.setFromEuler(_e.set(0, rnd() * 6.28, 0)), _s.set(s, s * (0.8 + rnd() * 0.4), s));
        im.setMatrixAt(i, _m);
        im.setColorAt(i, _c.set(color[(rnd() * color.length) | 0]).multiplyScalar(0.85 + rnd() * 0.3));
      });
      im.count = list.length;
      im.castShadow = shadow; im.receiveShadow = true;
      this.root.add(im);
    };
    const road = stage.road;
    const leaf = theme === 0 ? [0x4f8a32, 0x5f9c3a, 0x3f7428, 0x76a845] : theme === 1 ? [0x7d8a3c, 0x96904a, 0x6b7434] : [0x3e6b3a, 0x4d7a45, 0x5a8a4a];
    place(S.bush, Math.round(L * (theme === 1 ? 0.5 : 1.1)), (x, z) => roadDist(road, x, z) > 2.2 && !bad(x, z, 0.5), leaf, [0.7, 1.25], true);
    if (theme !== 1) place(S.flower, Math.round(L * (theme === 0 ? 5 : 2)), (x, z) => roadDist(road, x, z) > 1.7 && !bad(x, z, 0.2), theme === 0 ? [0xffffff, 0xffe066, 0xf4a0b8, 0xffffff, 0xc8a0f0] : [0xffffff, 0xffe066], [0.8, 1.3], false);
    place(S.pebble, Math.round(L * 3), (x, z) => { const d = roadDist(road, x, z); return (d > 1.0 && d < 2.0 || rnd() < 0.15) && !bad(x, z, 0.1); }, theme === 1 ? [0xb89870, 0xa08060, 0xc8b090] : [0x9a958a, 0x8a8478, 0xb0aa9c], [0.7, 1.6], false);
  }
  dispose() {
    if (!this.root) return;
    if (this.fring) { this.fring.material.dispose(); this.fring = null; }
    this.gfx.scene.remove(this.root);
    const S = SH;
    const keepGeo = new Set(S ? [S.base, S.gun, S.cap, S.cannon, S.balloons, S.hq, S.flag, S.card, S.cork, S.gatePost, S.gateBeam, S.gateFoot, S.gateFilm, S.gateSign, S.dome, S.tuft, S.bush, S.flower, S.pebble] : []);
    const keepMat = new Set(S ? Object.values(S).filter((v) => v?.isMaterial) : []);
    this.fx?.dispose();
    this.root.traverse((o) => {
      if (o.geometry && !keepGeo.has(o.geometry)) o.geometry.dispose();
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (keepMat.has(m) || m.userData.keep) continue;
          for (const k of ['map', 'normalMap', 'bumpMap']) if (m[k] && !m[k].userData?.shared) m[k].dispose();
          m.dispose();
        }
      }
    });
    this.root = null; this.fx = null; this.boats = null; this.crowds = null; this.leaderCs = null; this.bossC = null;
    this.timeScale = 1; this.slow = null;
  }
  makeGate(root, o, z, flip = false) {
    const S = shared();
    const good = o.op === 'add' || o.op === 'mul';
    const col = good ? 0x2f8cff : 0xff4a3a;
    const w = o.x1 - o.x0;
    const grp = new THREE.Group();
    grp.position.set((o.x0 + o.x1) / 2, 0, z);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(S.gatePost, S.gateWood); post.position.x = sx * w / 2; post.castShadow = true; grp.add(post);
      const foot = new THREE.Mesh(S.gateFoot, S.gateWood); foot.position.x = sx * w / 2; foot.castShadow = true; grp.add(foot);
    }
    const beam = new THREE.Mesh(S.gateBeam, S.gateWood); beam.scale.x = w + 0.22; beam.position.y = 1.95; beam.castShadow = true; grp.add(beam);
    const film = new THREE.Mesh(S.gateFilm, new THREE.MeshBasicMaterial({ map: gateFilmTex(col), transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    film.scale.x = w - 0.15; film.renderOrder = 1; grp.add(film);
    const sign = new THREE.Mesh(S.gateSign, new THREE.MeshBasicMaterial({ map: gateSignTex(gateLabel(o), col), transparent: true, toneMapped: false }));
    sign.position.set(0, 2.7, flip ? -0.05 : 0.05); sign.rotation.set(-0.5, flip ? Math.PI : 0, 0, 'YXZ'); grp.add(sign);
    root.add(grp);
    return { grp, film, sign, good };
  }
  updateGates(B) {
    for (let i = 0; i < this.gates.length; i++) {
      const G = this.gates[i], bg = B.gates?.[i];
      if (bg?.skip) { for (const p of G.parts) p.grp.visible = false; continue; }
      if (bg?.used && G.t == null) G.t = this.time;
      const k = G.t == null ? -1 : this.time - G.t;
      G.parts.forEach((p, j) => {
        if (k < 0) {
          p.film.material.opacity = 0.66 + Math.sin(this.time * 3 + j * 1.7 + i) * 0.08;
          p.sign.position.y = 2.7 + Math.sin(this.time * 2.2 + j + i * 0.7) * 0.06;
          return;
        }
        const chosen = bg.pick === j;
        if (chosen && k < 0.5) {
          p.film.material.opacity = Math.max(0, 0.95 * (1 - k / 0.5));
          const s = 1 + Math.sin(Math.min(1, k / 0.25) * Math.PI) * 0.18;
          p.sign.scale.setScalar(s);
        }
        const sink = Math.max(0, k - (chosen ? 0.5 : 0.1));
        p.grp.position.y = -Math.min(2.8, sink * sink * 6);
        p.grp.visible = sink < 0.75;
        if (!chosen) p.film.material.opacity = 0.35;
      });
    }
  }
  setInst(im, i, x, y, z, yaw, s, paint, color = this.team, flash = 0, tilt = 0, roll = 0) {
    _e.set(tilt, yaw, roll);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.setScalar(s));
    im.setMatrixAt(i, _m);
    const a = im.geometry.attributes;
    a.iColor.setXYZ(i, color.r, color.g, color.b);
    a.iPaint.setX(i, paint);
    a.iFlash.setX(i, flash);
  }
  setInstM(im, m, paint, color, flash = 0) {
    const i = im.count;
    if (i >= im.instanceMatrix.count) return;
    im.setMatrixAt(i, m);
    const a = im.geometry.attributes;
    a.iColor.setXYZ(i, color.r, color.g, color.b);
    a.iPaint.setX(i, paint);
    a.iFlash.setX(i, flash);
    im.count = i + 1;
  }
  putAnimal(crowd, rows, x, y, z, yaw, tilt, roll, s, baseR, paint, color, flash, tint, baseCol, sq = 0) {
    _q.setFromEuler(_e.set(tilt, yaw, roll));
    _m.compose(_p.set(x, y, z), _q, _one);
    if (baseR > 0) {
      _mS.makeScale(baseR / 0.33, 1, baseR / 0.33);
      _mB.multiplyMatrices(_m, _mS);
      this.setInstM(this.ims.base, _mB, paint, baseCol || color, flash);
    }
    _mS.makeScale(s * (1 + sq * 0.1), s * (1 - sq * 0.17), s * (1 + sq * 0.1)).setPosition(0, baseR > 0 ? 0.075 : 0, 0);
    _mA.multiplyMatrices(_m, _mS);
    crowd.add(_mA, rows, color, paint, flash, tint);
    return _mA;
  }
  putProp(im, A, sock, rows, local, paint, color, flash) {
    AN.socketMatrix(A, sock, rows, _mB);
    _mB.premultiply(_mA);
    if (local) _mB.multiply(local);
    this.setInstM(im, _mB, paint, color, flash);
  }
  setMuzzle(id, m4 = _mB, lx = 0, ly = 0.055, lz = 0.48) {
    _p.set(lx, ly, lz).applyMatrix4(m4);
    let m = this.muzzle.get(id);
    if (!m) this.muzzle.set(id, (m = { x: 0, y: 0, z: 0 }));
    m.x = _p.x; m.y = _p.y; m.z = _p.z;
  }
  hitAge(u) {
    const f = u.flash || 0;
    let h = this.hit.get(u.id);
    if (!h) this.hit.set(u.id, (h = { t: -9, prev: 0 }));
    if (f > h.prev + 0.3 && this.time - h.t > 0.25) h.t = this.time;
    h.prev = f;
    return this.time - h.t;
  }
  flashOf(k) { return k < 0.08 ? 1 - k / 0.08 : 0; }
  squashOf(k) { if (k >= 0.2) return 0; const p = k / 0.2; return Math.sin(p * Math.PI * 2) * (1 - p) * 1.15; }
  animRows(B, u, A, fdt, s) {
    const cdNow = u.type === 'boss' ? u.cdA : u.cd;
    const prev = this.prevCd.get(u.id);
    let fired = false;
    if (prev != null && cdNow != null && cdNow > prev + 0.15) { this.fireT.set(u.id, this.time); fired = true; }
    this.prevCd.set(u.id, cdNow);
    let mv = u.moving || 0;
    if (u.type === 'boss') {
      const px = this.prevX.get(u.id);
      if (px != null && fdt > 0) mv = Math.max(mv, Math.hypot(u.x - px[0], u.z - px[1]) / fdt);
      this.prevX.set(u.id, [u.x, u.z]);
    }
    const k = 0.82 / s;
    let want = 'Idle', rate = 1;
    if (this.pose && u.side === 0) want = this.pose;
    else if (B.status === 'end') want = B.result?.winner === u.side ? 'Win' : B.result?.winner >= 0 ? 'Lose' : 'Idle';
    else if (B.status === 'win' || B.status === 'lose') want = (B.status === 'win') === (u.side === 0) ? 'Win' : 'Lose';
    else if (u.conv > 0) want = 'Win';
    else if (this.time - (this.fireT.get(u.id) ?? -9) < 0.42) want = 'Attack';
    else if (mv > 0.15) {
      if (mv * k > 1.7) { want = 'Run'; rate = Math.min(1.5, Math.max(0.75, mv * k / 3.4 * 1.1)); }
      else { want = 'Walk'; rate = Math.min(1.5, Math.max(0.5, mv * k / 1.3)); }
    }
    rate *= 0.93 + (((u.id * 40503) >>> 0) % 997) / 997 * 0.14;
    return this.anim.step(A, u.id, want, fdt, rate, { restart: fired });
  }
  smoothYaw(id, target, dt, rate = 10) {
    let y = this.yaw.get(id);
    if (y == null) y = target;
    let d = target - y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    y += d * Math.min(1, dt * rate);
    this.yaw.set(id, y);
    return y;
  }
  slowmo(scale, dur) {
    if (this.slow && this.slow.scale < scale && this.slow.left > dur * 0.5) return;
    this.slow = { scale, left: dur, dur };
  }
  update(B, dt) {
    if (!this.root) return;
    this.time += dt;
    if (this.slow) {
      this.slow.left -= dt;
      if (this.slow.left <= 0) { this.slow = null; this.timeScale = 1; }
      else { const k = this.slow.left / this.slow.dur; this.timeScale = k > 0.4 ? this.slow.scale : this.slow.scale + (1 - this.slow.scale) * (1 - k / 0.4); }
    }
    const fdt = dt * this.timeScale;
    M.SHADER_TIME.value = this.time;
    const S = shared();
    const ims = this.ims;
    for (const im of Object.values(ims)) im.count = 0;
    for (const c of Object.values(this.crowds)) c.begin();
    (B.P || [B]).forEach((P, si) => {
      const lsp = P.leaderDef?.animal || 'kuma';
      let c = this.leaderCs[si];
      if (!c || c.sp !== lsp) {
        if (c) { this.root.remove(c.im); c.dispose(); }
        c = this.leaderCs[si] = this.mkC(lsp, 1, false);
        c.col = new THREE.Color(P.leaderDef?.accent ?? 0xe8a823).lerp(_white, 0.12);
      }
      c.begin();
    });
    this.bossC?.begin();
    let nb = 0;
    const blob = (x, z, r) => { if (nb >= 1600) return; _m.compose(_p.set(x, 0.015, z), _q.identity(), _s.set(r * 2.2, 1, r * 2.2)); this.blobs.setMatrixAt(nb++, _m); };
    S.blobMat.opacity = this.gfx.shadows ? 0.6 : 1;
    const team = this.team;
    const troop = this.troopCol || (this.troopCol = AN.troopColor(team, new THREE.Color()));
    const deadRows = (A) => { const r = AN.rowOf(A, 'Lose', 1.0); return [r, r, 0]; };
    const draw = (u, deadT) => {
      const isDead = deadT != null;
      const own = (this.vs || u.side === 0) && !u.grayed;
      const paint = own ? (u.conv > 0 ? (1 - u.conv / (u.convMax || 1)) * 1.9 - 0.15 : FULL_PAINT) : GRAY_PAINT;
      const tc = this.vs ? this.troops[u.side] : troop, tm = this.vs ? this.teams[u.side] : team;
      let tilt = 0, y = 0, yaw, roll = 0;
      if (isDead) {
        const t = B.t - u.deadT;
        const k = Math.min(1, t / 0.28);
        tilt = k * k * 1.45 + (t > 0.28 && t < 0.5 ? Math.sin((t - 0.28) / 0.22 * Math.PI) * 0.12 : 0);
        yaw = u.fallDir + Math.PI;
        y = Math.sin(Math.min(tilt, 1.45)) * 0.3;
      } else if (this.photoLook && u.side === 0 && u.type !== 'flag') {
        const c = this.gfx.camera.position;
        yaw = this.smoothYaw(u.id, Math.atan2(-(c.x - u.x), -(c.z - u.z)), dt, 6);
      } else if (u.type !== 'boss') {
        yaw = this.smoothYaw(u.id, u.target ? u.aim : u.face, dt);
      }
      const hk = isDead ? 9 : this.hitAge(u);
      const fl = this.flashOf(hk), sq = this.squashOf(hk);
      const accP = (h) => (paint > PAINT_AT[h] ? FULL_PAINT : GRAY_PAINT);
      if (u.type === 'inf' || u.type === 'tank' || u.type === 'art') {
        const sp = u.type === 'inf' ? INF_SP[u.id % 3] : u.type === 'tank' ? 'zou' : 'uma';
        const c = this.crowds[sp], A = c.A, L = LOOK[u.type];
        if (u.type === 'tank' && isDead) { tilt *= 0.75; y *= 1.6; }
        const rows = isDead ? deadRows(A) : this.animRows(B, u, A, fdt, L.s);
        if (c.n < c.cap) {
          this.putAnimal(c, rows, u.x, y, u.z, yaw, tilt, roll, L.s, L.base, paint, _cv.copy(tc).multiplyScalar(varK(u.id)), fl, 1, tc, sq);
          if (u.type === 'inf') { this.putProp(ims.gun, A, 'HandSocket', rows, this.gunLocal, accP('gun'), tm, fl); if (!isDead) this.setMuzzle(u.id); }
          else if (u.type === 'art') { this.putProp(ims.cannon, A, 'spine_02', rows, this.cannonLocal, accP('cannon'), tm, fl); if (!isDead) this.setMuzzle(u.id, _mB, 0, 0.21, 0.36); }
          else if (!isDead) this.setMuzzle(u.id, _mA, 0, 0.42, -0.5);
        }
        if (!isDead) blob(u.x, u.z, L.base * 1.05);
      } else if (u.type === 'leader') {
        const inv = !isDead && u.invuln > 0 && Math.sin(this.time * 30) > 0;
        const lc = this.leaderCs[this.vs ? u.side : 0];
        const A = lc.A, L = LOOK.leader;
        const rows = isDead ? deadRows(A) : this.animRows(B, u, A, fdt, L.s);
        this.putAnimal(lc, rows, u.x, y, u.z, yaw, tilt, 0, L.s, L.base, paint, lc.col, inv ? 0.6 : fl, 1, tm, sq);
        this.putProp(ims.cap, A, 'HatSocket', rows, null, FULL_PAINT, tm, inv ? 0.6 : fl);
        this.putProp(ims.gun, A, 'HandSocket', rows, this.gunLocal, FULL_PAINT, tm, inv ? 0.6 : fl);
        if (isDead) return;
        this.setMuzzle(u.id);
        blob(u.x, u.z, 0.5);
      } else if (u.type === 'hq') {
        const k = isDead ? Math.min(1, (B.t - u.deadT) / 1.5) : 0;
        const hi = this.vs ? u.side : 0;
        this.setInst(ims.hq, hi, u.x, -k * 0.3, u.z, this.vs && u.side === 1 ? Math.PI : 0, 1.1, this.vs ? (isDead ? Math.max(GRAY_PAINT, 1 - k * 3) : FULL_PAINT) : isDead ? k * 3.5 - 0.5 : GRAY_PAINT, tm, fl, k * 0.15, 0);
        ims.hq.count = Math.max(ims.hq.count, hi + 1);
      } else if (u.type === 'flag') {
        this.setInst(ims.flag, 0, u.x, 0, u.z, Math.sin(this.time) * 0.2, 1.3, FULL_PAINT, team, fl);
        ims.flag.count = 1;
      } else if (u.type === 'boss' && this.bossC) {
        const k = isDead ? Math.min(1, (B.t - u.deadT) / 2.2) : 0;
        const air = u.kind === 'airship';
        const A = this.bossC.A, s = BOSS_LOOK[u.kind] || 3.4;
        const by = air ? 3.2 + Math.sin(this.time * 1.3) * 0.25 - k * 3.2 : 0;
        const byaw = this.smoothYaw(u.id, u.aim ?? u.face ?? 0, dt, air ? 2 : 3);
        let rows;
        if (isDead) rows = deadRows(A);
        else if (air && this.time - (this.fireT.get(u.id) ?? -9) >= 0.42 && B.status === 'play') { this.animRows(B, u, A, fdt, s); const r = AN.rowOf(A, 'Jump_Loop', this.time); rows = [r, r, 0]; }
        else rows = this.animRows(B, u, A, fdt, s);
        const bpaint = isDead ? k * 7 - 1 : GRAY_PAINT;
        this.putAnimal(this.bossC, rows, u.x, by, u.z, byaw, isDead && !air ? k * 0.12 : 0, air ? Math.sin(this.time * 0.9) * 0.05 : 0, s, air ? 0 : 1.7, bpaint, troop, fl, 1, undefined, sq * 0.5);
        if (!isDead) this.setMuzzle(u.id, _mA, 0, u.kind === 'heavyTank' ? 0.42 : 0.55, -0.5);
        if (this.balloons) {
          _q.setFromEuler(_e.set(0, byaw, Math.sin(this.time * 0.9) * 0.05));
          _m.compose(_p.set(u.x, by + s * 0.98 + k * k * 9, u.z), _q, _s.setScalar(s));
          this.setInstM(this.balloons, _m, isDead ? FULL_PAINT : GRAY_PAINT, team, fl);
        }
        blob(u.x, u.z, air ? 2.2 : 2.6);
        if (isDead && k < 1 && Math.random() < fdt * 14) this.fx.puff(u.x + (Math.random() - 0.5) * 2.5, by + 0.8, u.z + (Math.random() - 0.5) * 2.5, 0.9, 1, 1.6, 0x4a4440, 0xa09890, 1.2);
      }
    };
    for (const u of B.dead) draw(u, u.deadT);
    for (const u of B.units) draw(u, u.alive ? null : u.deadT);
    this.updateGates(B);
    for (const c of this.cards) {
      const b = c.b;
      const bb = B.blisters.find((x) => x.x === b.x && x.z === b.z);
      if (bb && bb.open) {
        const k = Math.min(1, (B.t - bb.t) / 0.6);
        c.dome.position.y = 0.06 + k * 2.4;
        c.dome.rotation.z = k * 1.2;
        c.dome.visible = k < 1;
        c.card.position.y = 0.035 - Math.max(0, (B.t - bb.t - 3) * 0.05);
        c.card.visible = B.t - bb.t < 6;
      } else {
        const n = Math.min(4, b.units.length);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const cr = this.crowds[INF_SP[(((i + Math.round(b.x * 7)) % 3) + 3) % 3]];
          const r0 = AN.rowOf(cr.A, 'Idle', 0.3 + i * 0.4);
          this.putAnimal(cr, [r0, r0, 0], b.x + Math.cos(a) * 0.26, 0.06, b.z + Math.sin(a) * 0.22, Math.PI + a * 0.2, 0, 0, LOOK.pack.s, LOOK.pack.base, GRAY_PAINT, troop, 0, 1);
        }
        c.dome.position.y = 0.06 + Math.abs(Math.sin(this.time * 2.4 + b.x)) * 0.05;
        if (Math.random() < dt * 0.8) this.fx.star.add({ x: b.x + (Math.random() - 0.5) * 0.8, y: 0.5 + Math.random() * 0.5, z: b.z + (Math.random() - 0.5) * 0.8, s0: 0.05, s1: 0.4, T: 0.45, c0: 0xffffff, hdr: 2.2, fadeOut: 2 });
      }
    }
    for (const c of Object.values(this.crowds)) c.end();
    for (const c of this.leaderCs) c?.end();
    this.bossC?.end();
    this.blobs.count = nb;
    this.blobs.instanceMatrix.needsUpdate = true;
    for (const im of [...Object.values(ims), this.balloons].filter(Boolean)) {
      im.instanceMatrix.needsUpdate = true;
      const a = im.geometry.attributes;
      a.iColor.needsUpdate = true; a.iPaint.needsUpdate = true; a.iFlash.needsUpdate = true;
    }
    if (this.goalFlag) {
      const g = this.stage.goal;
      const k = B.status === 'win' ? Math.min(1, (this._winT = this._winT ?? this.time, (this.time - this._winT) / 1.2)) : 0;
      this.setInst(this.goalFlag, 0, g.x, 0, g.z, Math.sin(this.time * 0.8) * 0.15, 1.3, B.status === 'win' ? k * 3 - 0.3 : GRAY_PAINT);
      this.goalFlag.instanceMatrix.needsUpdate = true;
      for (const k2 of ['iColor', 'iPaint', 'iFlash']) this.goalFlag.geometry.attributes[k2].needsUpdate = true;
    }
    for (const w of this.waters) { w.normalMap.offset.x = this.time * 0.02; w.normalMap.offset.y = this.time * 0.013; }
    this.boats.forEach((b, i) => { b.rotation.z = Math.sin(this.time * 1.1 + i) * 0.04; b.position.y = 0.05 + Math.sin(this.time * 1.4 + i * 2) * 0.03; });
    this.events(B);
    this.updateFx(B, fdt, dt);
  }
  corkShot(x0, y0, z0, x1, y1, z1, side, k) {
    if (this.corkList.length >= CORK_MAX) return;
    const d = Math.hypot(x1 - x0, z1 - z0);
    this.corkList.push({ fly: true, x0, y0, z0, x1, y1, z1, t: 0, T: Math.min(0.17, Math.max(0.05, d / 30)), arc: Math.min(0.45, d * 0.045), side, k,
      x: x0, y: y0, z: z0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, wx: 0, wy: 0 });
  }
  updateCorks(dt, nt) {
    const L = this.corkList, im = this.corks, fx = this.fx;
    let n = 0, w = 0;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      c.t += dt;
      if (c.fly) {
        const k = Math.min(1, c.t / c.T);
        const dx = c.x1 - c.x0, dy = c.y1 - c.y0, dz = c.z1 - c.z0;
        c.x = c.x0 + dx * k; c.y = c.y0 + dy * k + 4 * k * (1 - k) * c.arc; c.z = c.z0 + dz * k;
        if (k < 1) {
          const vy = dy + 4 * (1 - 2 * k) * c.arc;
          const len = Math.hypot(dx, vy, dz) || 1;
          _a.set(dx / len, vy / len, dz / len);
          _q.setFromUnitVectors(_z, _a);
          _m.compose(_p.set(c.x, c.y, c.z), _q, _s.setScalar(c.k));
          if (n < CORK_MAX) { im.setMatrixAt(n, _m); im.setColorAt(n++, CORK_COL[!this.vs && c.side ? 1 : 0]); }
          if (nt < 400) {
            const tl = Math.min(0.38 * c.k, Math.hypot(c.x - c.x0, c.z - c.z0)), f = 1 - k * 0.5;
            _m.compose(_p.set(c.x - _a.x * (tl / 2 + 0.05), c.y - _a.y * (tl / 2 + 0.05), c.z - _a.z * (tl / 2 + 0.05)), _q, _s.set(0.014 * c.k, 0.014 * c.k, Math.max(0.01, tl)));
            this.tracer.setMatrixAt(nt, _m);
            this.tracer.setColorAt(nt++, !this.vs && c.side ? _c.setRGB(0.26 * f, 0.26 * f, 0.29 * f) : _c.setRGB(0.42 * f, 0.37 * f, 0.29 * f));
          }
          L[w++] = c;
          continue;
        }
        fx.star.add({ x: c.x, y: c.y, z: c.z, s0: 0.2 * c.k, s1: 0.04, T: 0.07, c0: 0xffffff, hdr: 1.6 });
        if (this.corkFall >= CORK_FALL_MAX) continue;
        this.corkFall++;
        const l = Math.hypot(dx, dz) || 1;
        c.fly = false; c.t = 0; c.T = 0.9 + Math.random() * 0.6;
        c.vx = -dx / l * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 1.8;
        c.vz = -dz / l * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 1.8;
        c.vy = 1.6 + Math.random() * 1.8;
        c.wx = (Math.random() - 0.5) * 30; c.wy = (Math.random() - 0.5) * 30;
        c.rx = Math.random() * 6; c.ry = Math.atan2(dx, dz);
      }
      if (c.t >= c.T) { this.corkFall--; continue; }
      c.vy -= 13 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const fl = 0.035 * c.k;
      if (c.y < fl) {
        c.y = fl;
        if (c.vy < -1) { c.vy = -c.vy * 0.38; c.vx *= 0.6; c.vz *= 0.6; c.wx *= 0.5; c.wy *= 0.5; }
        else { c.vy = 0; c.vx *= 0.82; c.vz *= 0.82; c.wx *= 0.85; c.wy *= 0.85; }
      }
      c.rx += c.wx * dt; c.ry += c.wy * dt * 0.3;
      const q = c.t / c.T, sk = (q > 0.75 ? 1 - (q - 0.75) / 0.25 : 1) * c.k;
      _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.rx, c.ry, 0)), _s.setScalar(Math.max(0.001, sk)));
      if (n < CORK_MAX) { im.setMatrixAt(n, _m); im.setColorAt(n++, CORK_COL[!this.vs && c.side ? 1 : 0]); }
      L[w++] = c;
    }
    L.length = w;
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor.needsUpdate = true;
    return nt;
  }
  splat(x, z, s, color, life = 30) {
    if (this.splatList.length >= 300) this.splatList.shift();
    this.splatList.push({ x, z, s, r: Math.random() * 6, c: new THREE.Color(color), t: 0, T: life });
  }
  ringFx(x, z, r, c, T = 0.6) { this.parts.push({ k: 'ring', x, z, r, c, t: 0, T }); }
  nearCam(x, z, R = 14) { return Math.max(0, 1 - Math.hypot(x - this.camFocus.x, z - this.camFocus.z) / R); }
  explode(x, z, r, big = false) {
    const fx = this.fx;
    fx.flash(x, 0.6, z, r * 0.55, 0.1, 0xffb060, 3);
    fx.fireball(x, 0.4, z, r * 0.62, big ? 7 : 5);
    fx.puff(x, 0.3, z, r * 0.95, big ? 8 : 5, big ? 2.4 : 1.8, 0x7a7268, 0xd6cec2, 1.0);
    fx.puff(x, 0.15, z, r * 0.7, 3, 0.9, 0xc8b89a, null, 0.3);
    fx.chips(x, 0.2, z, big ? 14 : 8, [0x6b5236, 0x7d6040, 0x4f3d28, 0x8a7a5a], 5.5, 0.1);
    fx.sparks(x, 0.4, z, big ? 16 : 8, 6);
    this.ringFx(x, z, r * 1.5, 0xffe2b0, 0.4);
    if (this.scorchList.length >= 120) this.scorchList.shift();
    this.scorchList.push({ x, z, s: r * 0.75, r: Math.random() * 6, t: 0, T: 30 });
    this.shake.add((big ? 0.5 : 0.28) * this.nearCam(x, z));
  }
  events(B) {
    const team = this.team, fx = this.fx;
    for (const e of B.ev) {
      if (e.k === 'shot') {
        const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
        const mz = this.muzzle.get(e.id);
        let sx, sy, sz;
        if (mz) { sx = mz.x; sy = mz.y; sz = mz.z; }
        else { const off = e.boss ? 1.3 : e.tower ? 2.0 : 0.45; sx = e.x + ux * off; sz = e.z + uz * off; sy = e.fromY ?? (e.boss ? 1.7 : e.tower ? 2.1 : e.big ? 0.75 : 0.45); }
        const bo = B.boss;
        const atBoss = bo && bo.alive && Math.hypot(e.tx - bo.x, e.tz - bo.z) < 0.6;
        const ty = atBoss ? 1.3 : 0.42, stop = atBoss ? 1.1 : 0.16;
        const k = e.snipe ? 2 : e.boss ? 2.2 : e.big ? 1.35 : 1;
        this.corkShot(sx, sy, sz, e.tx - ux * stop, ty, e.tz - uz * stop, e.side, k);
        fx.star.add({ x: sx, y: sy, z: sz, s0: 0.17 * k, s1: 0.05, T: 0.05, c0: 0xfff4e0, hdr: 1.8 });
        fx.smoke.add({ x: sx, y: sy, z: sz, vx: ux * 0.7, vz: uz * 0.7, vy: 0.25, drag: 4, s0: 0.05 * k, s1: 0.22 * k, grow: 2, T: 0.34, a: 0.55, c0: 0xf6f2ea });
        if (e.snipe) {
          this.parts.push({ k: 'tracer', x: sx, y: sy, z: sz, tx: e.tx, ty: 0.55, tz: e.tz, t: 0, T: 0.25, c: [2.6, 2.1, 1.1], w: 0.07 });
          fx.flash(e.tx, 0.6, e.tz, 0.25, 0.1, 0xffe0a0, 3); this.shake.add(0.08);
        }
      } else if (e.k === 'cannon') {
        const mz = this.muzzle.get(e.id);
        const x = mz ? mz.x : e.x, y = mz ? mz.y : e.big ? 2.2 : 0.9, z = mz ? mz.z : e.z;
        fx.flash(x, y, z, e.big ? 0.6 : 0.32, 0.1, 0xffb050, 3.5);
        fx.puff(x, y, z, e.big ? 0.9 : 0.45, e.big ? 4 : 3, 1.1, 0xd8d2c6, null, 0.5);
        this.shake.add((e.big ? 0.2 : 0.06) * this.nearCam(e.x, e.z));
      } else if (e.k === 'arty') {
        const mz = this.muzzle.get(e.id);
        const x = mz ? mz.x : e.x, y = mz ? mz.y : 0.95, z = mz ? mz.z : e.z;
        fx.flash(x, y, z, 0.26, 0.1, 0xffb050, 3);
        fx.puff(x, y, z, 0.45, 3, 1.0, 0xd8d2c6, null, 0.5);
      } else if (e.k === 'boom') {
        this.explode(e.x, e.z, e.r || 1.5, e.big);
      } else if (e.k === 'die') {
        const u = e.u;
        const own = this.vs || u.side === 0, uc = this.colOf(u.side);
        const col = own ? [uc.getHex(), 0xfbf8f2, 0x2a2a2a] : [0x8a8a86, 0xfbf8f2, 0x7a7a76];
        if (u.type === 'tank') {
          this.explode(u.x, u.z, 1.8, true);
          fx.chips(u.x, 0.5, u.z, 10, col, 5, 0.12);
          this.emitters.push({ x: u.x, z: u.z, left: 2.5, r: 0.5 });
        } else if (u.type === 'boss' || u.type === 'hq') {
          for (let i = 0; i < 4; i++) this.explode(u.x + (Math.random() - 0.5) * 2.4, u.z + (Math.random() - 0.5) * 2.4, 2.4, true);
          fx.chips(u.x, 1, u.z, 30, [0x8a8a86, 0x9a9a96, 0x6a6a66], 7, 0.16);
          fx.flash(u.x, 1.2, u.z, 2.2, 0.3, 0xffd090, 5);
          this.emitters.push({ x: u.x, z: u.z, left: 4, r: 1.2 });
          this.shake.add(0.9);
          this.slowmo(0.22, 1.3);
          if (this.vs) this.splat(u.x, u.z, 3, this.colOf(1 - u.side), 999);
          else if (u.side === 1) this.splat(u.x, u.z, u.type === 'boss' ? 4 : 3, team, 999);
        } else if (u.type === 'art') {
          this.explode(u.x, u.z, 1.0, false);
          fx.chips(u.x, 0.4, u.z, 6, col, 4, 0.08);
        } else {
          fx.puff(u.x, 0.35, u.z, 0.34, 3, 0.75, 0xfbf8f2, 0xe6e0d6, 0.5);
          fx.chips(u.x, 0.45, u.z, 4, [0xfbf8f2, 0xf2ede4, own && !u.grayed ? uc.getHex() : 0x9a9690], 1.6, 0.05, { g: 3.5, drag: 1.6, flutter: 2.5, T: 1.3 });
        }
      } else if (e.k === 'gate') {
        const tcol = this.colOf(e.side);
        const c = e.n >= 0 ? tcol.getHex() : 0x8a8680;
        this.splat(e.x, e.z + 0.6, e.n >= 0 ? 1.8 : 1.4, e.n >= 0 ? tcol : new THREE.Color(0x7a7670), 40);
        fx.chips(e.x, 1.2, e.z, 16, [c, c, e.n >= 0 ? 0xffffff : 0x5a5650], 4.5, 0.07, { flat: true });
        if (e.n >= 0) for (let i = 0; i < 12; i++) fx.star.add({ x: e.x + (Math.random() - 0.5) * 2.2, y: 0.4 + Math.random() * 1.6, z: e.z + 0.5 + (Math.random() - 0.5) * 1.2, vy: 0.8, s0: 0.1, s1: 0.42, T: 0.55 + Math.random() * 0.3, c0: 0xffffff, c1: c, hdr: 2.4 });
        else fx.puff(e.x, 0.6, e.z + 0.6, 1.0, 5, 1.0, 0x8a8680, 0xb8b2aa, 0.6);
        this.ringFx(e.x, e.z + 0.6, e.n >= 0 ? 2.6 : 2.2, c, 0.5);
        this.shake.add(e.n >= 0 ? 0.1 : 0.22);
      } else if (e.k === 'blister' || e.k === 'reinforce') {
        const team = this.colOf(e.side);
        this.splat(e.x, e.z, 1.6, team, 999);
        fx.puff(e.x, 0.4, e.z, 0.6, 3, 0.7, 0xffffff);
        fx.chips(e.x, 0.6, e.z, 18, [team.getHex(), team.getHex(), 0xffffff], 5, 0.07, { flat: true });
        for (let i = 0; i < 10; i++) fx.star.add({ x: e.x + (Math.random() - 0.5) * 1.6, y: 0.4 + Math.random() * 1.2, z: e.z + (Math.random() - 0.5) * 1.6, vy: 0.8, s0: 0.1, s1: 0.45, T: 0.6 + Math.random() * 0.3, c0: 0xffffff, c1: team.getHex(), hdr: 2.5 });
        this.ringFx(e.x, e.z, 2.6, team.getHex(), 0.55);
        this.shake.add(0.12);
      } else if (e.k === 'leaderUp') {
        fx.puff(e.x, 0.3, e.z, 0.8, 4, 0.8);
        fx.sparks(e.x, 0.6, e.z, 10, 3, 0xfff0c0);
        this.ringFx(e.x, e.z, 2, 0xfff0c0, 0.5);
      } else if (e.k === 'skill') {
        const team = this.colOf(e.side);
        this.ringFx(e.x, e.z, 7, team.getHex(), 0.7);
        for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28; fx.star.add({ x: e.x + Math.cos(a) * 1.2, y: 0.5, z: e.z + Math.sin(a) * 1.2, vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, drag: 2.5, s0: 0.35, s1: 0.1, T: 0.5, c0: 0xffffff, c1: team.getHex(), hdr: 2.5 }); }
        this.slowmo(0.45, 0.3);
        this.shake.add(0.15);
        if (e.id === 'rin') for (let i = 0; i < 24; i++) fx.glow.add({ x: e.x + (Math.random() - 0.5) * 12, y: 0.3, z: e.z + (Math.random() - 0.5) * 12, vy: 1.5, s0: 0.2, s1: 0.05, T: 1, c0: 0x7cf08a, hdr: 2.5 });
        if (e.id === 'goro') this.ringFx(e.x, e.z, 7, 0xc9b483, 1.2);
        if (e.id === 'mio') this.splat(e.x, e.z + 1, 1.8, team, 999);
        if (e.id === 'hachi') fx.puff(e.x, 0.2, e.z, 0.8, 4, 0.6, 0xe8dcc0);
      } else if (e.k === 'bossWake') {
        this.shake.add(0.35);
      } else if (e.k === 'win' || (e.k === 'end' && e.winner === this.me)) {
        this.slowmo(0.35, 1.0);
        this.confetti(B);
      }
    }
  }
  colOf(side = 0) { return this.vs ? this.teams[side] || this.team : this.team; }
  myLeader(B) { return B.P ? B.P[this.me].leader : B.leader; }
  confetti(B) {
    const ML = this.myLeader(B);
    const L = ML.alive ? { x: ML.x, z: ML.z + (this.me === 1 ? 2 : -2) } : this.camFocus;
    const cols = [this.team.getHex(), 0xffd25a, 0xffffff, 0xe8584a, this.team.getHex()];
    for (let i = 0; i < 110; i++) {
      this.fx.debris.add({ x: L.x + (Math.random() - 0.5) * 12, y: 5 + Math.random() * 5, z: L.z + 2 + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 2, vy: -Math.random(), vz: (Math.random() - 0.5) * 2,
        s: [0.16, 0.012, 0.1], c: cols[i % cols.length], T: 4.5, g: 2.2, drag: 1.4, flutter: 7, bounce: 0.05 });
    }
  }
  updateFx(B, dt, realDt) {
    let nt = 0;
    const keep = [];
    for (const em of this.emitters) {
      em.left -= dt;
      if (Math.random() < dt * 9) this.fx.puff(em.x + (Math.random() - 0.5) * em.r, 0.4, em.z + (Math.random() - 0.5) * em.r, 0.35 + em.r * 0.3, 1, 2.2, 0x3a3532, 0x9a928a, 1.3);
      if (Math.random() < dt * 6) this.fx.glow.add({ x: em.x + (Math.random() - 0.5) * em.r, y: 0.3, z: em.z + (Math.random() - 0.5) * em.r, vy: 0.8, s0: 0.3, s1: 0.1, T: 0.4, c0: 0xff9040, hdr: 2.2 });
    }
    this.emitters = this.emitters.filter((em) => em.left > 0);
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.T) continue;
      keep.push(p);
      const k = p.t / p.T;
      if (p.k === 'tracer') {
        if (nt >= 400) continue;
        const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const head = Math.min(1, k * 1.6), tail = Math.max(0, k * 1.6 - 0.5);
        const mx = p.x + dx * (head + tail) / 2, my = p.y + dy * (head + tail) / 2, mz = p.z + dz * (head + tail) / 2;
        const l = Math.max(0.05, len * (head - tail));
        _q.setFromUnitVectors(_z, _a.set(dx / len, dy / len, dz / len));
        _m.compose(_p.set(mx, my, mz), _q, _s.set(p.w, p.w, l));
        this.tracer.setMatrixAt(nt, _m);
        this.tracer.setColorAt(nt++, _c.setRGB(p.c[0], p.c[1], p.c[2]));
      }
    }
    this.parts = keep;
    nt = this.updateCorks(dt, nt);
    this.tracer.count = nt;
    let nsh = 0;
    for (const p of B.proj) {
      if (p.t < 0 || p.kind === 'shell' && p.t > p.T) continue;
      const y = p.y ?? 0.5;
      _m.compose(_p.set(p.x, y, p.z), _q.identity(), _s.setScalar(p.kind === 'shell' ? 0.6 : 1));
      if (nsh < 120) this.shells.setMatrixAt(nsh++, _m);
      this.fx.glow.add({ x: p.x, y, z: p.z, s0: p.kind === 'shell' ? 0.3 : 0.45, s1: 0.05, T: 0.22, c0: 0xffa850, hdr: 2.5, a: 0.8 });
      if (p.kind !== 'shell' && Math.random() < 0.5) this.fx.smoke.add({ x: p.x, y, z: p.z, s0: 0.15, s1: 0.4, T: 0.6, c0: 0xd0cac0, a: 0.5, vy: 0.2 });
    }
    this.shells.count = nsh;
    this.fx.update(dt);
    let nr = 0, nf = 0;
    const ring = (x, z, r, col, a) => {
      if (nr >= 80) return;
      _m.compose(_p.set(x, 0.05 + nr * 0.002, z), _q.identity(), _s.set(r, 1, r));
      this.rings.setMatrixAt(nr, _m);
      this.rings.setColorAt(nr++, _c.set(col).multiplyScalar(a));
    };
    const fill = (x, z, r, col, a) => {
      if (nf >= 60) return;
      _m.compose(_p.set(x, 0.045 + nf * 0.002, z), _q.setFromEuler(_e.set(0, this.time * 0.6, 0)), _s.set(r, 1, r));
      this.fills.setMatrixAt(nf, _m);
      this.fills.setColorAt(nf++, _c.set(col).multiplyScalar(a));
    };
    for (const zn of B.zones) {
      if (zn.t < 0) continue;
      const k = Math.min(1, zn.t / zn.T);
      const pulse = 0.65 + 0.35 * Math.sin(this.time * (10 + k * 16));
      const col = zn.mark ? this.colOf(zn.side).getHex() : 0xff3a22;
      ring(zn.x, zn.z, zn.r, col, zn.mark ? 1 : pulse);
      fill(zn.x, zn.z, zn.r * Math.max(0.05, k), col, 0.55 + k * 0.4);
    }
    let nx = 0;
    for (const p of this.parts) if (p.k === 'ring' && nx < 40) {
      const k = p.t / p.T, r = p.r * (0.25 + (1 - Math.pow(1 - k, 2.5)) * 0.75);
      _m.compose(_p.set(p.x, 0.07 + nx * 0.002, p.z), _q.identity(), _s.set(r, 1, r));
      this.fxRings.setMatrixAt(nx, _m);
      this.fxRings.setColorAt(nx++, _c.set(p.c).lerp(_w, 0.35).multiplyScalar((1 - k) * 1.6));
    }
    this.fxRings.count = nx;
    if (this.aim) { ring(this.aim.x, this.aim.z, this.aim.r, this.team.getHex(), 0.8 + 0.2 * Math.sin(this.time * 10)); fill(this.aim.x, this.aim.z, this.aim.r, this.team.getHex(), 0.5); }
    this.rings.count = nr; this.fills.count = nf;
    const L = this.myLeader(B);
    this.lring.visible = L.alive && !this.photoOn;
    if (L.alive) {
      this.lring.position.set(L.x, 0.06, L.z);
      this.lring.rotation.y = this.time * 0.8;
      const s = 0.95 + Math.sin(this.time * 4) * 0.05;
      this.lring.scale.set(s, 1, s);
      shared().dashMat.color.copy(this.team).lerp(_w, 0.55).multiplyScalar(1.6);
    }
    if (this.fring) {
      const F = B.P[1 - this.me].leader;
      this.fring.visible = F.alive;
      if (F.alive) {
        this.fring.position.set(F.x, 0.06, F.z);
        this.fring.rotation.y = -this.time * 0.8;
        const s = 0.95 + Math.sin(this.time * 4 + 1) * 0.05;
        this.fring.scale.set(s, 1, s);
        this.fring.material.color.copy(this.teams[1 - this.me]).lerp(_w, 0.35).multiplyScalar(1.4);
      }
    }
    let nsp = 0;
    for (const s of this.splatList) {
      s.t += dt;
      const k = Math.min(1, s.t / 0.25);
      const fade = s.T < 900 ? Math.max(0, 1 - Math.max(0, s.t - s.T * 0.7) / (s.T * 0.3)) : 1;
      if (fade <= 0) continue;
      _m.compose(_p.set(s.x, 0.02 + (nsp % 10) * 0.001, s.z), _q.setFromEuler(_e.set(0, s.r, 0)), _s.set(s.s * k, 1, s.s * k));
      this.splats.setMatrixAt(nsp, _m);
      this.splats.setColorAt(nsp++, _c.copy(s.c).multiplyScalar(fade));
    }
    this.splatList = this.splatList.filter((s) => s.T > 900 || s.t < s.T);
    this.splats.count = nsp;
    let nsc = 0;
    for (const s of this.scorchList) {
      s.t += dt;
      const k = Math.min(1, s.t / 0.2), fade = Math.max(0, 1 - Math.max(0, s.t - s.T * 0.7) / (s.T * 0.3));
      if (fade <= 0) continue;
      _m.compose(_p.set(s.x, 0.018, s.z), _q.setFromEuler(_e.set(0, s.r, 0)), _s.set(s.s * k * (0.6 + 0.4 * fade), 1, s.s * k * (0.6 + 0.4 * fade)));
      this.scorch.setMatrixAt(nsc++, _m);
    }
    this.scorchList = this.scorchList.filter((s) => s.t < s.T);
    this.scorch.count = nsc;
    for (const im of [this.tracer, this.shells, this.rings, this.fills, this.splats, this.scorch, this.fxRings]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    this.shake.update(realDt);
  }
  updateCamera(B, dt) {
    const gfx = this.gfx, cam = gfx.camera;
    const L = this.myLeader(B), back = this.me === 1 ? -1 : 1;
    let fx = L.x, fz = L.z;
    if (!L.alive) {
      let n = 0; fx = 0; fz = 0;
      for (const u of B.units) if (u.side === this.me && u.alive && u.type !== 'flag' && u.type !== 'hq') { fx += u.x; fz += u.z; n++; }
      if (n) { fx /= n; fz /= n; } else { fx = L.x; fz = L.z; }
    }
    const aspect = gfx.w / gfx.h;
    const portrait = aspect < 1;
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const want = portrait ? 13.5 : Math.min(30, 16 + aspect * 6);
    if (B.status === 'win') this.winZoom = Math.min(1, this.winZoom + dt * 0.9); else this.winZoom = 0;
    const zoom = 1 - 0.16 * (1 - Math.pow(1 - this.winZoom, 3));
    const dist = Math.max(26, (want / 2) / Math.tan(hfov / 2)) * zoom;
    const pitch = THREE.MathUtils.degToRad(portrait ? 54 : 50);
    const ahead = portrait ? 4.5 : 3;
    const W = FIELD_W;
    const lim = portrait ? Math.max(0, W / 2 - want / 2 + 1) : 0;
    const tx = Math.max(-lim, Math.min(lim, fx * 0.7));
    const tz = back > 0 ? Math.max(-this.stage.L + 6, Math.min(-4, fz - ahead)) : Math.max(-this.stage.L + 4, Math.min(-6, fz + ahead));
    if (!this.camReady) { this.camFocus.set(tx, 0, tz); this.camReady = true; }
    const k = Math.min(1, dt * 3.2);
    this.camFocus.x += (tx - this.camFocus.x) * k;
    this.camFocus.z += (tz - this.camFocus.z) * k;
    const sh = this.shake;
    cam.position.set(this.camFocus.x + sh.x, Math.sin(pitch) * dist + sh.y, this.camFocus.z + back * Math.cos(pitch) * dist + sh.z);
    cam.lookAt(this.camFocus.x + sh.x * 0.4, sh.y * 0.3, this.camFocus.z);
    gfx.fitShadow(this.camFocus.x, this.camFocus.z - back * (portrait ? 5 : 3), portrait ? 19 : 23);
    gfx.focus.lerp(_p.set(fx, 0.6, fz), this.camReadyFocus ? k : 1);
    this.camReadyFocus = true;
  }
  photoCamera(P) {
    const gfx = this.gfx, cam = gfx.camera;
    const ty = 0.42 + P.dist * 0.03, cp = Math.cos(P.pitch);
    cam.position.set(P.x + Math.sin(P.yaw) * cp * P.dist, Math.max(0.16, ty + Math.sin(P.pitch) * P.dist), P.z + Math.cos(P.yaw) * cp * P.dist);
    cam.lookAt(P.x, ty, P.z);
    gfx.fitShadow(P.x, P.z, Math.max(7, P.dist * 2.4));
    gfx.focus.set(P.x, ty, P.z);
  }
  project(x, y, z) {
    const v = _p.set(x, y, z).project(this.gfx.camera);
    if (v.z > 1 || v.z < -1) return null;
    return { x: (v.x * 0.5 + 0.5) * this.gfx.w, y: (-v.y * 0.5 + 0.5) * this.gfx.h };
  }
  pick(cx, cy) {
    const gfx = this.gfx;
    const v = new THREE.Vector3((cx / gfx.w) * 2 - 1, -(cy / gfx.h) * 2 + 1, 0.5).unproject(gfx.camera);
    const o = gfx.camera.position;
    const d = v.sub(o).normalize();
    if (Math.abs(d.y) < 1e-4) return null;
    const t = -o.y / d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
}
