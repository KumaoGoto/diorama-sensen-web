import * as THREE from 'three';
import { matTex } from './tex.js';
import { staticMaterial, paintPotGeo, brushGeo, tweezersGeo, sprueGeo, lampGeo, mugGeo, knifeGeo, paletteGeo, glueGeo } from './models.js';
import { mulberry32 } from '../rng.js';
const POTS = [0xcf4a2e, 0x2f55a4, 0xe8a823, 0x5aa23a, 0x8152b0, 0x3aa6dc, 0xe57fa2, 0x222222, 0xf2f2f2];
export function buildDesk(zNear, zFar, { h = 1.2, halfW = 7, seed = 5 } = {}) {
  const g = new THREE.Group();
  const rnd = mulberry32(seed);
  const len = zNear - zFar + 160;
  const mt = matTex().clone();
  mt.userData = { shared: false };
  mt.needsUpdate = true;
  mt.repeat.set(220 / 16, len / 16);
  const mm = new THREE.MeshStandardMaterial({ map: mt, roughness: 0.82, color: 0xa4b0a8 });
  const cz = (zNear + zFar) / 2, hz = (zNear - zFar) / 2 + 0.6, hx = halfW + 0.6;
  mm.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool;')
      .replace('#include <opaque_fragment>', `vec2 dq = max(abs(vPool - vec2(0.0, ${cz.toFixed(2)})) - vec2(${hx.toFixed(2)}, ${hz.toFixed(2)}), 0.0);
outgoingLight *= mix(1.0, 0.16, smoothstep(2.0, 34.0, length(dq)));
#include <opaque_fragment>`);
  };
  mm.customProgramCacheKey = () => `mat-${cz.toFixed(1)}-${hz.toFixed(1)}-${hx.toFixed(1)}`;
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(220, len), mm);
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0, -h, (zNear + zFar) / 2);
  mat.receiveShadow = true;
  g.add(mat);
  const sm = staticMaterial();
  const put = (geo, x, z, ry = 0, s = 1) => { const m = new THREE.Mesh(geo, sm); m.position.set(x, -h, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  for (let z = zNear + 6; z > zFar - 10; z -= 9 + rnd() * 7) {
    for (const side of [-1, 1]) {
      const x = side * (halfW + 3.5 + rnd() * 6);
      const r = rnd();
      if (r < 0.4) {
        const n = 1 + ((rnd() * 3) | 0);
        for (let i = 0; i < n; i++) put(paintPotGeo(POTS[(rnd() * POTS.length) | 0]), x + (rnd() - 0.5) * 3, z + i * 2.4, rnd() * 6, 0.9 + rnd() * 0.3);
      } else if (r < 0.55) {
        const b = put(brushGeo(rnd() < 0.5 ? 0xb23a2a : 0x2a2a2a), x, z, rnd() * 6);
        b.position.y = -h + 0.12;
      } else if (r < 0.64) {
        const t = put(tweezersGeo(), x, z, rnd() * 6);
        t.position.y = -h + 0.05;
      } else if (r < 0.72) {
        put(knifeGeo(), x, z, rnd() * 6);
      } else if (r < 0.8) {
        put(paletteGeo((rnd() * 1e6) | 0), x + side * 2, z, rnd() * 6, 0.9);
      } else if (r < 0.87) {
        put(glueGeo(), x + side * 1.5, z, rnd() * 6, 0.9);
      } else if (r < 0.94) {
        put(sprueGeo((rnd() * 1e6) | 0), x + side * 3, z, rnd() * 0.6 - 0.3, 0.8);
      } else {
        put(mugGeo(), x + side * 4, z, rnd() * 6);
      }
    }
  }
  put(lampGeo(), -halfW - 14, zFar - 14, 0.6, 1.3);
  return g;
}
