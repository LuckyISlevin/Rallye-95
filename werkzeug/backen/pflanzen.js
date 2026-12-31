/* Rendert Bäume, Büsche, Felsen und Gras aus 3D-Modellen zu Bildtafeln mit Farbe (mal Umgebungsschatten) und Normalen */
import * as THREE from 'three';
import { Tree } from 'ez-tree';
import { GLTFLoader } from 'jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'jsm/loaders/DRACOLoader.js';

const R = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.outputColorSpace = THREE.SRGBColorSpace;
const rng = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const tex = u => new Promise((ok, no) => new THREE.TextureLoader().load(u, t => ((t.colorSpace = THREE.SRGBColorSpace), (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.anisotropy = 8), ok(t)), 0, no));
const draco = new DRACOLoader().setDecoderPath('/three/package/examples/jsm/libs/draco/gltf/');
const glb = u => new Promise((ok, no) => new GLTFLoader().setDRACOLoader(draco).load(u, g => ok(g.scene), 0, no));
const EZ = '/ez-tree-1.1.0/package/src/', PA = '/env/package/asset/';
const pine = await (await fetch(EZ + 'lib/presets/pine_medium.json')).json(),
  aspen = await (await fetch(EZ + 'lib/presets/aspen_medium.json')).json(),
  ash = await (await fetch(EZ + 'lib/presets/ash_medium.json')).json(),
  oak = await (await fetch(EZ + 'lib/presets/oak_medium.json')).json(),
  bush = await (await fetch(EZ + 'lib/presets/bush_1.json')).json();
const mix = (a, b) => { const o = structuredClone(a); const go = (t, s) => { for (const k in s) s[k] && typeof s[k] === 'object' ? go((t[k] ||= {}), s[k]) : (t[k] = s[k]); }; go(o, b); return o; };
const ez = (preset, over = {}) => { const t = new Tree(); t.loadFromJson(mix(preset, over)); return t; };
const tx = {
  rinde: await tex(PA + 'bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg'),
  gras: await tex(EZ + 'app/public/grass.jpg'),
};

/* Palme: gebogener Stamm, Wedel aus einzelnen Fiederblättern */
function palme(seed) {
  const r = rng(seed), g = new THREE.Group(), H = 9 + r() * 2, lean = 0.8 + r();
  const at = t => new THREE.Vector3(lean * t * t, H * t, 0);
  const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(at));
  const st = new THREE.TubeGeometry(curve, 90, 0.2, 14), p = st.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const c = curve.getPoint(st.attributes.uv.getX(i)), k = 1.15 - st.attributes.uv.getX(i) * 0.45 + ((i / 15 | 0) % 3 === 0 ? 0.13 : 0) + (st.attributes.uv.getX(i) < 0.05 ? 0.4 : 0);
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
  }
  st.computeVertexNormals();
  tx.rinde.repeat.set(1, 1);
  g.add(new THREE.Mesh(st, new THREE.MeshLambertMaterial({ map: tx.rinde, color: 0xd8c4a8 })));
  const pos = [], col = [], top = at(1);
  for (let f = 0; f < 46; f++) {
    const a = f * 2.4 + r() * 0.4, age = f / 46, up = 1.25 - age * 1.75, L = 3.4 + r() * 0.9, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-d.z, 0, d.x);
    const at2 = t => top.clone().addScaledVector(d, L * t * Math.cos(up * (1 - t * 0.3))).add(new THREE.Vector3(0, L * (Math.sin(up) * t - t * t * (0.75 + age * 0.25)), 0));
    for (let k = 3; k < 60; k++) for (const s of [-1, 1]) {
      const t = k / 60, c = at2(t), len = 0.75 * Math.sin(Math.min(1, t * 1.6 + 0.2) * 2.2) + 0.1, w = 0.028;
      const e = c.clone().addScaledVector(side, s * len * 0.8).addScaledVector(d, len * 0.45).add(new THREE.Vector3(0, -len * (0.35 + age * 0.5) + r() * 0.05, 0)), f1 = at2(t + w / 1.4);
      const m = c.clone().lerp(e, 0.5).add(new THREE.Vector3(0, 0.05, 0));
      pos.push(...c, ...m, ...f1, ...f1, ...m, ...e);
      const b = age > 0.86 ? [0.36, 0.27, 0.12] : [0.12 + r() * 0.06 + (1 - age) * 0.05, 0.23 + r() * 0.07 + (1 - age) * 0.07, 0.055];
      for (let q = 0; q < 6; q++) col.push(...b);
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  lg.computeVertexNormals();
  g.add(new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  return g;
}
/* Saguaro: gerippte Säulen mit Dornen */
function kaktus(seed) {
  const r = rng(seed), g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const arm = (pts, rad) => {
    const c = new THREE.CatmullRomCurve3(pts), n = 150, m = 120, geo = new THREE.TubeGeometry(c, n, rad, m), p = geo.attributes.position, uv = geo.attributes.uv, col = [];
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = uv.getY(i), q = c.getPoint(u), end = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.965) / 0.035) ** 2))), rib = Math.pow(Math.abs(Math.sin(v * Math.PI * 15)), 0.7), k = (0.8 + rib * 0.24) * end * (0.86 + 0.16 * Math.sin(Math.min(1, u * 1.4) * 2.4));
      p.setXYZ(i, q.x + (p.getX(i) - q.x) * k, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k);
      const dorn = rib > 0.985 && (i / 121 | 0) % 3 === 0 ? 1 : 0, w = r() * 0.03, old = Math.max(0, 0.16 - u) * 2.2;
      col.push(0.13 + w + dorn * 0.5 + old + rib * 0.04, 0.2 + w + dorn * 0.45 + old * 0.6 + rib * 0.06, 0.085 + dorn * 0.3 + old * 0.3);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat));
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), H = 4.6 + r() * 1.6;
  arm([V(0, 0, 0), V(0.03, H * 0.5, 0), V(0, H, 0)], 0.3);
  const n = 2 + (r() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI + (r() - 0.5) * 1.1, y = H * (0.32 + r() * 0.25), o = 0.75 + r() * 0.25, h = H * (0.2 + r() * 0.3), x = Math.cos(a), z = Math.sin(a);
    arm([V(0, y, 0), V(x * o * 0.7, y + 0.02, z * o * 0.7), V(x * o, y + 0.4, z * o), V(x * o, y + h, z * o)], 0.19);
  }
  return g;
}
/* Gras: gebogene Halme mit Farbverlauf */
function gras(seed, o) {
  const r = rng(seed), pos = [], col = [];
  for (let i = 0; i < o.n; i++) {
    const a = r() * 6.28, rr = Math.sqrt(r()) * o.rad, x = Math.cos(a) * rr, z = Math.sin(a) * rr * 0.5, h = o.h * (0.45 + r() * 0.75) * (1 - rr / o.rad * 0.45), b = r() * 6.28, bend = h * (0.15 + r() * 0.55), w = o.w * (0.6 + r() * 0.6);
    const dry = r() < o.dry, base = dry ? o.c2 : o.c1, tint = 0.75 + r() * 0.5, fx = Math.cos(b), fz = Math.sin(b), S = 5;
    const P = t => [x + fx * bend * t * t, h * t * (1 - 0.18 * t * bend / h), z + fz * bend * t * t], W = t => w * (1 - t) ** 0.7;
    for (let s = 0; s < S; s++) {
      const t0 = s / S, t1 = (s + 1) / S, p = P(t0), q = P(t1), w0 = W(t0), w1 = W(t1), sx = Math.cos(b + 1.3), sz = Math.sin(b + 1.3);
      pos.push(p[0] - sx * w0, p[1], p[2] - sz * w0, p[0] + sx * w0, p[1], p[2] + sz * w0, q[0] + sx * w1, q[1], q[2] + sz * w1, p[0] - sx * w0, p[1], p[2] - sz * w0, q[0] + sx * w1, q[1], q[2] + sz * w1, q[0] - sx * w1, q[1], q[2] - sz * w1);
      for (const t of [t0, t0, t1, t0, t1, t1]) { const k = tint * (0.55 + t * 0.6); col.push(base[0] * k, base[1] * k, base[2] * k); }
    }
    if (o.ear && r() < o.ear) { const e = P(1); for (let q = 0; q < 16; q++) { const y = e[1] - 0.09 + q * 0.007, u = 0.007, dx = (r() - 0.5) * 0.014; pos.push(e[0] + dx - u, y, e[2], e[0] + dx + u, y, e[2], e[0] + dx, y + 0.035, e[2]); for (let m = 0; m < 3; m++) col.push(0.5, 0.36, 0.17); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
/* Schnee: Flächen, die nach oben zeigen, werden weiß */
const schnee = (m, a = 0.05, b = 0.5, c = 0.28) => { m.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wN;varying vec3 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwN=normalize(mat3(modelMatrix)*normal);wP=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wN;varying vec3 wP;').replace('#include <color_fragment>', `#include <color_fragment>\nfloat sn=smoothstep(${a.toFixed(2)},${b.toFixed(2)},abs(wN.y)+${c.toFixed(2)}*sin(wP.x*9.+wP.y*7.)*sin(wP.z*8.-wP.y*5.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),sn);`);
}; m.customProgramCacheKey = () => 'schnee' + a + b + c; m.needsUpdate = true; };
/* Fichten kommen aus demselben Baukasten wie im Spiel (js/baum.js), damit die Tafel in der Ferne zum Modell in der Nähe passt */
const zweig = await new Promise(ok => { const b = [new Image(), new Image()]; let n = 0; b.forEach((i, k) => ((i.onload = () => { if (++n < 2) return;
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), x = c.getContext('2d', { willReadFrequently: true }), px = q => (x.clearRect(0, 0, 1024, 1024), x.drawImage(q, 0, 0), x.getImageData(0, 0, 1024, 1024));
  const f = px(b[0]), a = px(b[1]); for (let i = 3; i < f.data.length; i += 4) f.data[i] = a.data[i - 1];
  const t = new THREE.DataTexture(new Uint8Array(f.data.buffer), 1024, 1024); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; ok(t); }), (i.src = '/bilder/zweig' + (k ? '-a' : '') + '.webp'))); });
const nadelbaum = (name, weiss) => {
  let d = baumNetz(...BAUMART[name]);
  /* Dreiecke von hinten nach vorn ordnen, die Tiefenprüfung greift im Bildspeicher mit Gleitkomma nicht verlässlich */
  const dr = []; for (let i = 0; i < d.length; i += 33) dr.push(d.slice(i, i + 33));
  d = dr.sort((a, b) => a[2] + a[13] + a[24] - b[2] - b[13] - b[24]).flat();
  const g = new THREE.BufferGeometry(), n = d.length / 11, P = [], N = [], T = [];
  for (let i = 0; i < n; i++) { const o = i * 11; P.push(d[o] * 40, d[o + 1] * 40, d[o + 2] * 40); T.push(d[o + 3], d[o + 4] * 0.5); N.push(d[o + 5], d[o + 6], d[o + 7]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: zweig, alphaTest: 0.45, side: THREE.DoubleSide })), o = new THREE.Group();
  /* Schnee liegt nur auf der Oberseite der Zweige */
  if (weiss) { m.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'diffuseColor*=texture2D(map,vMapUv+vec2(0.,(cross(dFdx(vViewPosition),dFdy(vViewPosition)).y>0.||vMapUv.x>.88)?.5:0.));'); }; m.material.customProgramCacheKey = () => 'weiss'; }
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: zweig, alphaTest: 0.45 });
  o.add(m); return o;
};
const DEF = {
  fichte1: () => nadelbaum('fichte1'), fichte2: () => nadelbaum('fichte2'), fichte3: () => nadelbaum('fichte3'),
  schneefichte1: () => nadelbaum('schneefichte1', 1), schneefichte2: () => nadelbaum('schneefichte2', 1), schneefichte3: () => nadelbaum('schneefichte3', 1),
  kiefer1: () => ez(pine, { seed: 511, branch: { levels: 2, children: { 0: 15, 1: 7 }, start: { 1: 0.66, 2: 0.3 }, angle: { 1: 62, 2: 48 }, length: { 0: 34, 1: 15, 2: 6 }, radius: { 0: 1.2 }, force: { strength: 0.012 } }, leaves: { count: 16, size: 2.5, tint: 0xa0b080 } }),
  kiefer2: () => ez(pine, { seed: 1213, branch: { levels: 2, children: { 0: 17, 1: 7 }, start: { 1: 0.7, 2: 0.3 }, angle: { 1: 70, 2: 50 }, length: { 0: 30, 1: 16, 2: 6 }, radius: { 0: 1.3 }, force: { strength: 0.012 } }, leaves: { count: 16, size: 2.5, tint: 0xa8b484 } }),
  birke1: () => ez(aspen, { seed: 18020, branch: { children: { 0: 26, 1: 5 }, start: { 1: 0.3 }, length: { 0: 46, 1: 11, 2: 8 }, angle: { 1: 55 } }, leaves: { type: 'ash', count: 13, size: 2.6, tint: 0xc8d88c } }),
  birke2: () => ez(aspen, { seed: 611, branch: { children: { 0: 24, 1: 5 }, start: { 1: 0.36 }, length: { 0: 50, 1: 12, 2: 8 }, angle: { 1: 60 } }, leaves: { type: 'aspen', count: 14, size: 2.6, tint: 0xffe8b0 } }),
  laub1: () => ez(oak, { seed: 4411, leaves: { tint: 0xb8c490 } }), laub2: () => ez(ash, { seed: 902, leaves: { tint: 0xb4c48c } }),
  zypresse1: () => ez(pine, { seed: 33, branch: { children: { 0: 170 }, angle: { 1: 28 }, start: { 1: 0.02 }, length: { 0: 46, 1: 11 }, radius: { 0: 0.8 } }, leaves: { count: 30, size: 1.25, tint: 0x8a9a6c } }),
  zypresse2: () => ez(pine, { seed: 83, branch: { children: { 0: 160 }, angle: { 1: 30 }, start: { 1: 0.04 }, length: { 0: 42, 1: 12.5 }, radius: { 0: 0.8 } }, leaves: { count: 30, size: 1.25, tint: 0x94a272 } }),
  akazie1: () => ez(ash, { seed: 71, branch: { levels: 3, children: { 0: 9, 1: 6, 2: 5 }, start: { 1: 0.72, 2: 0.4, 3: 0.2 }, angle: { 1: 66, 2: 40, 3: 40 }, length: { 0: 20, 1: 19, 2: 9, 3: 5 }, radius: { 0: 1.1 }, force: { strength: 0.03 }, gnarliness: { 0: 0.12 } }, leaves: { count: 12, size: 1.7, tint: 0xc4c080 } }),
  akazie2: () => ez(ash, { seed: 1771, branch: { levels: 3, children: { 0: 8, 1: 6, 2: 5 }, start: { 1: 0.62, 2: 0.4, 3: 0.2 }, angle: { 1: 70, 2: 42, 3: 40 }, length: { 0: 19, 1: 21, 2: 9, 3: 5 }, radius: { 0: 1.1 }, force: { strength: 0.03 }, gnarliness: { 0: 0.16 } }, leaves: { count: 12, size: 1.7, tint: 0xc8bc80 } }),
  palme1: () => palme(7), palme2: () => palme(5551), kaktus1: () => kaktus(12), kaktus2: () => kaktus(4242), kaktus3: () => kaktus(99),
  busch1: () => ez(bush, { seed: 5, leaves: { tint: 0xa8b080 } }), busch2: () => ez(bush, { seed: 77, leaves: { type: 'ash', tint: 0xb0b488 } }), dorn1: () => ez(bush, { seed: 15, leaves: { type: 'ash', tint: 0xd0b070, count: 3 } }),
  schneebusch1: [() => ez(bush, { seed: 8, leaves: { type: 'pine', tint: 0x88987c } }), schnee],
  fels1: () => glb(EZ + 'app/public/rock1.glb'), fels2: () => glb(EZ + 'app/public/rock2.glb'), fels3: () => glb(EZ + 'app/public/rock3.glb'),
  gras1: () => gras(1, { n: 330, rad: 0.62, h: 0.62, w: 0.008, dry: 0.12, c1: [0.16, 0.25, 0.05], c2: [0.42, 0.36, 0.16] }), gras2: () => gras(22, { n: 260, rad: 0.62, h: 0.85, w: 0.007, dry: 0.3, ear: 0.05, c1: [0.18, 0.25, 0.06], c2: [0.46, 0.38, 0.18] }),
  halme1: () => gras(3, { n: 240, rad: 0.55, h: 0.8, w: 0.006, dry: 0.85, ear: 0.05, c1: [0.3, 0.27, 0.1], c2: [0.55, 0.42, 0.2] }), halme2: () => gras(9, { n: 200, rad: 0.6, h: 0.55, w: 0.006, dry: 0.7, c1: [0.26, 0.26, 0.1], c2: [0.55, 0.42, 0.2] }),
  schneegras1: () => gras(5, { n: 110, rad: 0.5, h: 0.5, w: 0.006, dry: 1, c1: [0.4, 0.36, 0.28], c2: [0.45, 0.38, 0.27] }),
};
DEF.schneefels1 = [DEF.fels1, m => schnee(m, 0.35, 0.75, 0.05)];
DEF.schneefels2 = [DEF.fels2, m => schnee(m, 0.35, 0.75, 0.05)];
window.liste = Object.keys(DEF);

const cv = document.createElement('canvas'), W0 = 1024;
const read = (rt, w, h) => { const d = new Float32Array(w * h * 4); R.readRenderTargetPixels(rt, 0, 0, w, h, d); return d; };
window.backe = async name => {
  const d = DEF[name], o = await (Array.isArray(d) ? d[0]() : d()), white = new THREE.Scene(), scene = new THREE.Scene();
  if (o.update) { try { o.update(0); } catch {} }
  await new Promise(r => setTimeout(r, 60));
  scene.add(o);
  const mats = new Set();
  o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; mats.add(m.material); } });
  if (name.startsWith('fels') || name.startsWith('schneefels')) o.scale.set(1, 1, 1);
  if (Array.isArray(d)) for (const m of mats) d[1](m);
  /* Texturen von ez-tree laden im Hintergrund */
  for (let i = 0; i < 100 && [...mats].some(m => m.map && !m.map.image?.width && !m.map.image?.data); i++) await new Promise(r => setTimeout(r, 100));
  const box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), half = Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) * 1.01, w = half * 2, h = (box.max.y - Math.max(box.min.y, name.includes('fels') ? box.min.y + s.y * 0.18 : 0)) * 1.01, y0 = box.max.y * 1.005 - h;
  const H = 2048, W = Math.min(3072, Math.round((H * w) / h / 16) * 16), HH = Math.round((W * h) / w);
  const cam = new THREE.OrthographicCamera(-half, half, y0 + h, y0, -500, 500);
  cam.position.set(0, 0, 100); cam.near = 0; cam.far = 400;
  const cy = Math.sin(0.1); cam.position.set(0, cy * 100, 100); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(W, HH, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const rad = s.length() / 2, dir = new THREE.DirectionalLight(0xffffff, 1);
  dir.castShadow = true; dir.shadow.mapSize.set(1024, 1024); Object.assign(dir.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 0.1, far: rad * 4 }); dir.shadow.bias = -0.002; dir.shadow.normalBias = rad * 0.004;
  scene.add(dir, dir.target); dir.target.position.copy(c);
  R.setClearColor(0, 0);
  const shot = () => { R.setRenderTarget(rt); R.clear(); R.render(scene, cam); return read(rt, W, HH); };
  const amb = new THREE.AmbientLight(0xffffff, Math.PI); scene.add(amb); dir.intensity = 0;
  const alb = shot(); amb.intensity = 0;
  /* Umgebungsschatten: Licht aus vielen Richtungen der oberen Halbkugel mitteln */
  const N = 22, sum = new Float32Array(W * HH), maps = new Map();
  for (let i = 0; i < N; i++) {
    const yy = 1 - (i + 0.5) / N * 1.12, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = i * 2.39996;
    dir.position.set(c.x + Math.cos(a) * rr * rad * 2, c.y + yy * rad * 2, c.z + Math.sin(a) * rr * rad * 2 + 0.01); dir.intensity = Math.PI;
    const q = shot();
    for (let k = 0; k < sum.length; k++) sum[k] += (q[k * 4] + q[k * 4 + 1] + q[k * 4 + 2]) / N;
  }
  const nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const keep = []; o.traverse(m => { if (m.isMesh) { keep.push([m, m.material]); const n = nm.clone(); if (m.material.map && m.material.alphaTest) { n.onBeforeCompile = s2 => { s2.uniforms.am = { value: m.material.map }; s2.vertexShader = s2.vertexShader.replace('void main() {', 'varying vec2 aU;void main() {aU=uv;'); s2.fragmentShader = s2.fragmentShader.replace('void main() {', 'uniform sampler2D am;varying vec2 aU;void main() {if(texture2D(am,aU).a<.4)discard;'); }; n.customProgramCacheKey = () => 'a'; } m.material = n; } });
  const nor = shot();
  R.setRenderTarget(null);
  /* zusammenrechnen, auf Zielgröße verkleinern */
  const sc = Math.min(1, W0 / Math.max(W, HH) * (name.match(/fichte|zypresse|birke|kiefer|laub|akazie|palme/) ? 1 : 0.5)), ow = Math.max(8, Math.round(W * sc)), oh = Math.max(8, Math.round(HH * sc));
  const out = [new Uint8ClampedArray(ow * oh * 4), new Uint8ClampedArray(ow * oh * 4)], leafy = !name.includes('fels') && !name.includes('kaktus');
  const srgb = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - 0.055);
  for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
    const x0 = Math.floor(i / sc), x1 = Math.max(x0 + 1, Math.floor((i + 1) / sc)), ya = Math.floor(j / sc), yb = Math.max(ya + 1, Math.floor((j + 1) / sc));
    let r = 0, g = 0, b = 0, a = 0, n = 0, nx = 0, ny = 0, nz = 0;
    for (let y = ya; y < yb && y < HH; y++) for (let x = x0; x < x1 && x < W; x++) {
      const k = ((HH - 1 - y) * W + x), q = k * 4; n++;
      if (alb[q + 3] < 0.5) continue; a++;
      const l = alb[q] + alb[q + 1] + alb[q + 2] || 1e-3, ao = Math.min(1.2, (sum[k] / l) * 2.1), f = 0.22 + 0.78 * Math.min(1, ao);
      r += alb[q] * f; g += alb[q + 1] * f; b += alb[q + 2] * f; nx += nor[q] * 2 - 1; ny += nor[q + 1] * 2 - 1; nz += Math.abs(nor[q + 2] * 2 - 1);
    }
    const o4 = (j * ow + i) * 4; if (!a) continue;
    out[0][o4] = srgb(r / a); out[0][o4 + 1] = srgb(g / a); out[0][o4 + 2] = srgb(b / a); out[0][o4 + 3] = (255 * a) / n;
    let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (leafy) { const u = (i / ow) * 2 - 1, v = 1 - (j / oh) * 1.6, bz = Math.sqrt(Math.max(0.1, 1 - u * u * 0.9 - v * v * 0.5)); nx = nx * 0.45 + u * 0.8; ny = ny * 0.45 + v * 0.6 + 0.15; nz = nz * 0.45 + bz * 0.6; l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
    out[1][o4] = nx * 127 + 128; out[1][o4 + 1] = ny * 127 + 128; out[1][o4 + 2] = nz * 127 + 128; out[1][o4 + 3] = 255;
  }
  const url = d8 => { cv.width = ow; cv.height = oh; cv.getContext('2d').putImageData(new ImageData(d8, ow, oh), 0, 0); return cv.toDataURL('image/png'); };
  rt.dispose(); dir.shadow.map?.dispose();
  return { farbe: url(out[0]), normale: url(out[1]), w: w, h: h };
};
