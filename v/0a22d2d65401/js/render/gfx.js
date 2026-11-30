import * as THREE from 'three';
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH_PARS = `
#include <packing>
uniform sampler2D tDepth; uniform float cNear; uniform float cFar;
uniform float focusZ; uniform float band; uniform float ramp; uniform float nearMul; uniform float maxR;
float cocN(vec2 uv){
  float z = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cNear, cFar);
  float rel = (z - focusZ) / focusZ;
  float a = abs(rel) * (rel < 0.0 ? nearMul : 1.0);
  float k = clamp((a - band) / ramp, 0.0, 1.0);
  return k * k;
}`;
const DOF_LOOP = `
  vec3 sum = c0.rgb; float ws = 1.0;
  if (r > 0.3) {
    float st = r / 5.0;
    for (int i = 1; i <= 5; i++) {
      float g = i == 1 ? 0.92 : i == 2 ? 0.75 : i == 3 ? 0.53 : i == 4 ? 0.32 : 0.16;
      for (int s = -1; s <= 1; s += 2) {
        vec2 uv2 = vUv + dir * texel * st * float(i * s);
        vec4 t = TAP(uv2);
        float w = g * clamp(t.a * maxR - st * float(i) + 1.0, 0.0, 1.0);
        sum += t.rgb * w; ws += w;
      }
    }
  }
  vec3 c = sum / ws;
`;
const DOF1_FS = `uniform sampler2D tMap; uniform sampler2D tAO; uniform float aoOn; uniform vec2 texel; uniform vec2 dir;
varying vec2 vUv;
${DEPTH_PARS}
uniform sampler2D tZ;
float cocZ(vec2 uv){ float z = texture2D(tZ, uv).r; float rel = (z - focusZ) / focusZ; float a = abs(rel) * (rel < 0.0 ? nearMul : 1.0); float k = clamp((a - band) / ramp, 0.0, 1.0); return k * k; }
uniform float useZ;   // 浮動小数の的が無い端末では半分の距離の絵を使えないので、元の深さを読む
#define TAP(uv) vec4(texture2D(tMap, uv).rgb * mix(1.0, texture2D(tAO, uv).r, aoOn), useZ > 0.5 ? cocZ(uv) : cocN(uv))
void main(){ vec4 c0 = TAP(vUv); float r = c0.a * maxR; ${DOF_LOOP} gl_FragColor = vec4(c, c0.a); }`;
const DOF2_FS = `uniform sampler2D tMap; uniform vec2 texel; uniform vec2 dir; uniform float maxR;
varying vec2 vUv;
#define TAP(uv) texture2D(tMap, uv)
void main(){ vec4 c0 = TAP(vUv); float r = c0.a * maxR; ${DOF_LOOP} gl_FragColor = vec4(c, c0.a); }`;
const FINAL_FS = `uniform sampler2D tMap; uniform sampler2D tAO; uniform float aoOn; uniform sampler2D tDof;
uniform sampler2D tBloom; uniform float bloom; uniform float vignette; uniform float time;
varying vec2 vUv;
${DEPTH_PARS}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 sharp = texture2D(tMap, vUv).rgb * mix(1.0, texture2D(tAO, vUv).r, aoOn);
  vec4 bl = texture2D(tDof, vUv);
  float r = max(cocN(vUv), bl.a) * maxR;
  vec3 c = mix(sharp, bl.rgb, smoothstep(0.5, 2.2, r));
  vec3 col = c + texture2D(tBloom, vUv).rgb * bloom;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  col = gl_FragColor.rgb;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, 1.08);
  col = (col - 0.5) * 1.05 + 0.5;
  col += vec3(0.012, 0.006, -0.004) * (1.0 - l);            // 暗い所を少し暖かく持ち上げる（写真の焼き）
  col *= vec3(1.015, 1.0, 0.98);
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * vignette;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(vUv * 731.0 + time) - 0.5) / 255.0;
}`;
const LINZ_FS = `
#include <packing>
uniform sampler2D tDepth; uniform float cNear; uniform float cFar;
varying vec2 vUv;
void main(){ float d = texture2D(tDepth, vUv).x; gl_FragColor = vec4(d >= 0.99999 ? 1e4 : -perspectiveDepthToViewZ(d, cNear, cFar), 0.0, 0.0, 1.0); }`;
const AO_N = 10;
const AO_FS = `
uniform sampler2D tZ; uniform mat4 proj; uniform vec2 texel; uniform float radius; uniform float intensity;
uniform vec3 kernel[${AO_N}];
varying vec2 vUv;
vec3 vpos(vec2 uv){ float z = texture2D(tZ, uv).r; return vec3((uv * 2.0 - 1.0) * z / vec2(proj[0][0], proj[1][1]), -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  if (texture2D(tZ, vUv).r > 5e3) { gl_FragColor = vec4(1.0); return; }
  vec3 p = vpos(vUv);
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  float a = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 rv = vec3(cos(a), sin(a), 0.0);
  vec3 t = normalize(rv - n * dot(rv, n)); vec3 b = cross(n, t);
  mat3 tbn = mat3(t, b, n);
  float occ = 0.0;
  for (int i = 0; i < ${AO_N}; i++) {
    vec3 s = p + tbn * kernel[i] * radius;
    vec4 o = proj * vec4(s, 1.0);
    vec2 suv = o.xy / o.w * 0.5 + 0.5;
    float sz = vpos(suv).z;
    float range = smoothstep(0.0, 1.0, radius / max(abs(p.z - sz), 1e-4));
    occ += step(s.z + 0.015, sz) * range;
  }
  float ao = clamp(1.0 - occ / float(${AO_N}) * intensity, 0.0, 1.0);
  gl_FragColor = vec4(vec3(ao), 1.0);
}`;
const AOBLUR_FS = `
uniform sampler2D tAO; uniform sampler2D tZ; uniform vec2 dir;
varying vec2 vUv;
float vd(vec2 uv){ return texture2D(tZ, uv).r; }
void main(){
  float z0 = vd(vUv);
  float s = texture2D(tAO, vUv).r, w = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 uv = vUv + dir * float(i);
    float wi = (1.0 - abs(float(i)) / 4.0) * max(0.0, 1.0 - abs(vd(uv) - z0) / (0.02 * z0 + 0.05));
    s += texture2D(tAO, uv).r * wi; w += wi;
  }
  gl_FragColor = vec4(vec3(s / w), 1.0);
}`;
const BRIGHT_FS = `uniform sampler2D tMap; uniform vec2 texel; uniform float thr; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0, -1.0)).rgb
         + texture2D(tMap, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);   // 1 つの壊れた点が光のにじみで広がらないように
  float m = max(c.r, max(c.g, c.b));
  float k = clamp((m - thr) / max(m, 1e-4), 0.0, 1.0);
  gl_FragColor = vec4(min(c * k, vec3(24.0)), 1.0);
}`;
const GLOW_FS = `uniform sampler2D tMap; uniform vec2 texel; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec2 st = dir * texel * 1.6;
  vec3 c = texture2D(tMap, vUv).rgb * 0.2270270270;
  c += (texture2D(tMap, vUv + st).rgb + texture2D(tMap, vUv - st).rgb) * 0.1945945946;
  c += (texture2D(tMap, vUv + st * 2.0).rgb + texture2D(tMap, vUv - st * 2.0).rgb) * 0.1216216216;
  c += (texture2D(tMap, vUv + st * 3.0).rgb + texture2D(tMap, vUv - st * 3.0).rgb) * 0.0540540541;
  c += (texture2D(tMap, vUv + st * 4.0).rgb + texture2D(tMap, vUv - st * 4.0).rgb) * 0.0162162162;
  gl_FragColor = vec4(c, 1.0);
}`;
const PCSS = `
const vec2 dsDisk[16] = vec2[](
  vec2(-0.94201624, -0.39906216), vec2(0.94558609, -0.76890725), vec2(-0.09418410, -0.92938870), vec2(0.34495938, 0.29387760),
  vec2(-0.91588581, 0.45771432), vec2(-0.81544232, -0.87912464), vec2(-0.38277543, 0.27676845), vec2(0.97484398, 0.75648379),
  vec2(0.44323325, -0.97511554), vec2(0.53742981, -0.47373420), vec2(-0.26496911, -0.41893023), vec2(0.79197514, 0.19090188),
  vec2(-0.24188840, 0.99706507), vec2(-0.81409955, 0.91437590), vec2(0.19984126, 0.78641367), vec2(0.14383161, -0.14100790));
float dsPCSS(sampler2D sm, vec3 c, vec2 size) {
  float an = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  mat2 R = mat2(cos(an), sin(an), -sin(an), cos(an));
  float bs = 0.0, bn = 0.0;
  for (int i = 0; i < 16; i++) {
    float d = unpackRGBAToDepth(texture2D(sm, c.xy + R * dsDisk[i] * 0.011));
    if (d < c.z) { bs += d; bn += 1.0; }
  }
  if (bn < 0.5) return 1.0;
  float pen = clamp((c.z - bs / bn) * 0.5, 1.3 / size.x, 0.011);
  float s = 0.0;
  for (int i = 0; i < 16; i++) s += step(c.z, unpackRGBAToDepth(texture2D(sm, c.xy + R * dsDisk[i] * pen)));
  return s / 16.0;
}
`;
let pcssOn = false;
function enablePCSS() {
  if (pcssOn) return;
  const ch = THREE.ShaderChunk;
  const src = ch.shadowmap_pars_fragment;
  const a = '\tfloat getShadow( sampler2D shadowMap,';
  const b = 'if ( frustumTest ) {\n\t\t#if defined( SHADOWMAP_TYPE_PCF )';
  if (!src.includes(a) || !src.includes(b)) return;
  ch.shadowmap_pars_fragment = src.replace(a, PCSS + a).replace(b, 'if ( frustumTest ) {\n\t\t#if defined( SHADOWMAP_TYPE_PCF_SOFT ) && NUM_DIR_LIGHT_SHADOWS > 0\n\t\t\tshadow = dsPCSS( shadowMap, shadowCoord.xyz, shadowMapSize );\n\t\t#elif defined( SHADOWMAP_TYPE_PCF )');
  pcssOn = true;
}
export const KEY_DIR = new THREE.Vector3(-14, 30, 10).normalize();
export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
    if ((!coarse && (window.devicePixelRatio || 1) >= 1.5 && !/[?&]pcss=0\b/.test(location.search)) || /[?&]pcss=1\b/.test(location.search)) enablePCSS();
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    r.setClearColor(0x1d1a17, 1);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    this.maxAniso = r.capabilities.getMaxAnisotropy();
    this.hdr = !!(r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x221d19);
    this.scene.fog = new THREE.Fog(0x221d19, 75, 170);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x3a3228, 0.5);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe6c6, 2.7);
    key.position.copy(KEY_DIR).multiplyScalar(60);
    key.castShadow = true;
    const sh = key.shadow;
    sh.mapSize.set(2048, 2048);
    sh.bias = -0.0004;
    sh.normalBias = 0.035;
    const sc = sh.camera;
    sc.near = 1; sc.far = 150;
    this.scene.add(key);
    this.scene.add(key.target);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    fill.position.set(20, 12, -20);
    this.scene.add(fill);
    this.key = key; this.hemi = hemi;
    this._shadowR = 0;
    this._lm = new THREE.Matrix4().lookAt(KEY_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    this._lmi = this._lm.clone().invert();
    this.makeEnvironment();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.postScene = new THREE.Scene();
    this.postScene.add(this.quad);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sm = (fs, u, tone = false) => { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }); m.toneMapped = tone; return m; };
    const dofU = () => ({
      tMap: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2() }, dir: { value: new THREE.Vector2(1, 0) },
      cNear: { value: 0.5 }, cFar: { value: 400 }, focusZ: { value: 30 }, band: { value: 0.04 }, ramp: { value: 0.2 }, nearMul: { value: 1.45 }, maxR: { value: 9 },
    });
    this.dof1 = sm(DOF1_FS, Object.assign(dofU(), { tAO: { value: null }, aoOn: { value: 0 }, tZ: { value: null }, useZ: { value: 1 } }));
    this.dof2 = sm(DOF2_FS, { tMap: { value: null }, texel: { value: new THREE.Vector2() }, dir: { value: new THREE.Vector2(0, 1) }, maxR: { value: 4 } });
    this.finalMat = sm(FINAL_FS, Object.assign(dofU(), { tAO: { value: null }, aoOn: { value: 0 }, tDof: { value: null }, tBloom: { value: null }, bloom: { value: 0 }, vignette: { value: 0.6 }, time: { value: 0 } }), true);
    const kernel = [];
    for (let i = 0; i < AO_N; i++) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 0.85 + 0.15).normalize();
      const t = (i + 1) / AO_N;
      v.multiplyScalar(0.12 + 0.88 * t * t);
      kernel.push(v);
    }
    this.linZ = sm(LINZ_FS, { tDepth: { value: null }, cNear: { value: 0.5 }, cFar: { value: 400 } });
    this.aoMat = sm(AO_FS, { tZ: { value: null }, proj: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() }, radius: { value: 0.55 }, intensity: { value: 1.15 }, kernel: { value: kernel } });
    this.aoBlur = sm(AOBLUR_FS, { tAO: { value: null }, tZ: { value: null }, dir: { value: new THREE.Vector2() } });
    this.brightMat = sm(BRIGHT_FS, { tMap: { value: null }, texel: { value: new THREE.Vector2() }, thr: { value: 1.0 } });
    this.glowMat = sm(GLOW_FS, { tMap: { value: null }, texel: { value: new THREE.Vector2() }, dir: { value: new THREE.Vector2(1, 0) } });
    this.rtA = null; this.rtQ1 = null; this.rtQ2 = null; this.rtH1 = null; this.rtH2 = null; this.rtD1 = null; this.rtD2 = null;
    this.focus = new THREE.Vector3(0, 0, -8);
    this.focusY = 0.5;
    this.tilt = 1;
    this.bloomStrength = 0.9;
    this.frame = 0;
    this.levels = [
      { dpr: 2, post: true, shadow: 2048, bloom: true, ao: true },
      { dpr: 1.6, post: true, shadow: 2048, bloom: true, ao: true },
      { dpr: 1.3, post: true, shadow: 1024, bloom: true, ao: false },
      { dpr: 1, post: true, shadow: 1024, bloom: false, ao: false },
      { dpr: 1, post: false, shadow: 1024, bloom: false, ao: false },
      { dpr: 0.8, post: false, shadow: 0, bloom: false, ao: false },
    ];
    const dpr0 = Math.min(window.devicePixelRatio || 1, 2);
    this.level = this.levels.findIndex((l) => l.dpr <= dpr0 + 0.01);
    if (this.level < 0) this.level = 3;
    if (coarse) this.level = Math.max(this.level, 1);
    this.autoQuality = true;
    this._ft = []; this._base = null; this._cool = 0;
    this.w = 1; this.h = 1;
    this.applyShadowQuality();
    this.resize();
  }
  get q() { return this.levels[this.level]; }
  get shadows() { return !!this.q.shadow; }
  get pcss() { return pcssOn; }
  makeEnvironment() {
    const r = this.renderer;
    const env = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 32, 16);
    const col = [];
    const p = geo.attributes.position;
    const top = new THREE.Color(0.07, 0.055, 0.045), mid = new THREE.Color(0.16, 0.13, 0.1), low = new THREE.Color(0.05, 0.09, 0.07);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 50;
      if (y > 0) c.copy(mid).lerp(top, Math.min(1, y * 1.4)); else c.copy(mid).lerp(low, Math.min(1, -y * 3));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const panel = (w, h, color, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.copy(pos); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(14, 10, new THREE.Color(9, 7.2, 5), KEY_DIR.clone().multiplyScalar(40));
    panel(26, 16, new THREE.Color(0.3, 0.42, 0.7), new THREE.Vector3(30, 14, -30).normalize().multiplyScalar(45));
    panel(40, 40, new THREE.Color(0.55, 0.48, 0.4), new THREE.Vector3(0, 45, 0));
    const pm = new THREE.PMREMGenerator(r);
    const rt = pm.fromScene(env, 0.02);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.85;
    pm.dispose();
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  applyShadowQuality() {
    const sz = this.q.shadow;
    const k = this.key;
    if (!sz) { k.castShadow = false; return; }
    k.castShadow = true;
    if (k.shadow.mapSize.x !== sz) {
      k.shadow.mapSize.set(sz, sz);
      k.shadow.map?.dispose(); k.shadow.map = null;
    }
  }
  fitShadow(cx, cz, r) {
    const k = this.key, sc = k.shadow.camera;
    if (r !== this._shadowR) {
      this._shadowR = r;
      sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
      sc.updateProjectionMatrix();
    }
    const ts = (2 * r) / k.shadow.mapSize.x;
    const v = new THREE.Vector3(cx, 0, cz).applyMatrix4(this._lmi);
    v.x = Math.round(v.x / ts) * ts; v.y = Math.round(v.y / ts) * ts;
    v.applyMatrix4(this._lm);
    k.target.position.copy(v);
    k.position.copy(v).addScaledVector(KEY_DIR, 60);
    k.target.updateMatrixWorld();
  }
  makeTargets(pw, ph) {
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const qw = Math.max(1, pw >> 2), qh = Math.max(1, ph >> 2), hw = Math.max(1, pw >> 1), hh = Math.max(1, ph >> 1);
    if (!this.rtA) {
      const dt = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
      this.rtA = new THREE.WebGLRenderTarget(pw, ph, { samples: 4, depthBuffer: true, depthTexture: dt, type });
      this.rtD1 = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false, type });
      this.rtD2 = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false, type });
      this.rtQ1 = new THREE.WebGLRenderTarget(qw, qh, { depthBuffer: false, type });
      this.rtQ2 = new THREE.WebGLRenderTarget(qw, qh, { depthBuffer: false, type });
      this.rtZ = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false, type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.rtH1 = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
      this.rtH2 = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    } else {
      this.rtA.setSize(pw, ph); this.rtD1.setSize(hw, hh); this.rtD2.setSize(hw, hh);
      this.rtQ1.setSize(qw, qh); this.rtQ2.setSize(qw, qh);
      this.rtH1.setSize(hw, hh); this.rtH2.setSize(hw, hh); this.rtZ.setSize(hw, hh);
    }
    this.brightMat.uniforms.texel.value.set(1 / pw, 1 / ph);
    this.glowMat.uniforms.texel.value.set(1 / qw, 1 / qh);
    this.aoMat.uniforms.texel.value.set(1 / hw, 1 / hh);
    this._hTexel = [1 / hw, 1 / hh];
  }
  resize() {
    const w = Math.max(1, this.canvas.clientWidth | 0), h = Math.max(1, this.canvas.clientHeight | 0);
    this.w = w; this.h = h;
    const r = this.renderer;
    r.setPixelRatio(this.q.dpr);
    r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pw = Math.max(1, Math.round(w * this.q.dpr)), ph = Math.max(1, Math.round(h * this.q.dpr));
    if (this.q.post) {
      this.makeTargets(pw, ph);
      for (const m of [this.dof1, this.dof2]) m.uniforms.texel.value.set(this._hTexel[0], this._hTexel[1]);
    }
  }
  setQualityLevel(i) {
    i = Math.max(0, Math.min(this.levels.length - 1, i));
    if (i === this.level) return;
    this.level = i;
    this.applyShadowQuality();
    this.resize();
  }
  watch(dtMs) {
    if (!this.autoQuality || document.hidden) return;
    if (dtMs > 250) return;
    this._ft.push(dtMs);
    if (this._ft.length < 90) return;
    const s = this._ft.slice().sort((a, b) => a - b);
    this._ft.length = 0;
    const med = s[s.length >> 1], low = s[(s.length * 0.1) | 0];
    if (this._base == null || low < this._base) this._base = Math.max(low, 6.9);
    if (this._cool > 0) { this._cool--; return; }
    if (med > Math.max(this._base * 1.45, 18.5) && this.level < this.levels.length - 1) { this.setQualityLevel(this.level + 1); this._cool = 2; }
  }
  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.postScene, this.postCam);
  }
  snapshot() {
    this.render();
    const src = this.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  render() {
    const r = this.renderer, cam = this.camera;
    this.frame++;
    if (!this.q.post) {
      r.setRenderTarget(null);
      r.render(this.scene, cam);
      return;
    }
    r.setRenderTarget(this.rtA);
    r.render(this.scene, cam);
    const depth = this.rtA.depthTexture;
    cam.updateMatrixWorld();
    const fz = Math.max(1, -this.focus.clone().applyMatrix4(cam.matrixWorldInverse).z);
    const maxR = Math.min(this.rtA.width, this.rtA.height) * 0.017 * this.tilt;
    for (const m of [this.dof1, this.finalMat]) {
      const u = m.uniforms;
      u.tDepth.value = depth; u.cNear.value = cam.near; u.cFar.value = cam.far; u.focusZ.value = fz;
    }
    this.dof1.uniforms.maxR.value = maxR * 0.5; this.dof2.uniforms.maxR.value = maxR * 0.5; this.finalMat.uniforms.maxR.value = maxR;
    const lz = this.linZ.uniforms;
    lz.tDepth.value = depth; lz.cNear.value = cam.near; lz.cFar.value = cam.far;
    this.pass(this.linZ, this.rtZ);
    this.dof1.uniforms.tZ.value = this.rtZ.texture; this.dof1.uniforms.useZ.value = this.hdr ? 1 : 0;
    const ao = this.q.ao && this.hdr;
    if (ao) {
      const u = this.aoMat.uniforms;
      u.tZ.value = this.rtZ.texture; u.proj.value.copy(cam.projectionMatrix);
      this.pass(this.aoMat, this.rtH1);
      const bu = this.aoBlur.uniforms;
      bu.tZ.value = this.rtZ.texture;
      bu.tAO.value = this.rtH1.texture; bu.dir.value.set(this._hTexel[0], 0);
      this.pass(this.aoBlur, this.rtH2);
      bu.tAO.value = this.rtH2.texture; bu.dir.value.set(0, this._hTexel[1]);
      this.pass(this.aoBlur, this.rtH1);
    }
    const fu = this.finalMat.uniforms;
    if (this.q.bloom && this.hdr) {
      this.brightMat.uniforms.tMap.value = this.rtA.texture;
      this.pass(this.brightMat, this.rtQ1);
      for (let i = 0; i < 2; i++) {
        this.glowMat.uniforms.tMap.value = this.rtQ1.texture; this.glowMat.uniforms.dir.value.set(1 + i, 0);
        this.pass(this.glowMat, this.rtQ2);
        this.glowMat.uniforms.tMap.value = this.rtQ2.texture; this.glowMat.uniforms.dir.value.set(0, 1 + i);
        this.pass(this.glowMat, this.rtQ1);
      }
      fu.tBloom.value = this.rtQ1.texture; fu.bloom.value = this.bloomStrength;
    } else { fu.tBloom.value = this.rtQ1.texture; fu.bloom.value = 0; }
    const d1 = this.dof1.uniforms;
    d1.tMap.value = this.rtA.texture; d1.tAO.value = this.rtH1.texture; d1.aoOn.value = ao ? 1 : 0;
    this.pass(this.dof1, this.rtD1);
    this.dof2.uniforms.tMap.value = this.rtD1.texture;
    this.pass(this.dof2, this.rtD2);
    fu.tMap.value = this.rtA.texture; fu.tAO.value = this.rtH1.texture; fu.aoOn.value = ao ? 1 : 0; fu.tDof.value = this.rtD2.texture;
    fu.time.value = (this.frame % 64) * 1.37;
    this.pass(this.finalMat, null);
  }
  screenY(v) {
    const p = v.clone().project(this.camera);
    return p.y * 0.5 + 0.5;
  }
}
