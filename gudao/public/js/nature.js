// 写实风植被与道路：程序画的针叶/树叶贴图（无第三方素材）+ Poly Haven CC0 树皮/路面
import * as THREE from 'three';
import { T } from './assets.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';

const R = (a, b) => a + Math.random() * (b - a);
// 画质切换时调整：树影、草的数量和范围
const NQ = { trees: [], grass: null, U: null };
export function setNatureQuality(q) {
  for (const m of NQ.trees) m.castShadow = q >= 2;
  if (NQ.grass) { NQ.grass.count = q >= 2 ? 9000 : q >= 1 ? 5500 : 2600; NQ.grass.receiveShadow = q >= 2; NQ.U.uField.value = q >= 2 ? 56 : q >= 1 ? 44 : 32; }
}
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---------------- 程序贴图 ----------------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); draw(g, w, h);
  // 透明像素的颜色填成不透明像素的平均色，避免 mipmap 把黑边混进来（叶子/草发黑）
  const src = g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4);
  let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < src.length; i += 4) if (src[i + 3] > 128) { r += src[i]; gg += src[i + 1]; b += src[i + 2]; n++; }
  r /= n || 1; gg /= n || 1; b /= n || 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, d = ((h - 1 - y) * w + x) * 4, a = src[s + 3];
    if (a > 0) { out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; } else { out[d] = r; out[d + 1] = gg; out[d + 2] = b; }
    out[d + 3] = a;
  }
  const t = new THREE.DataTexture(out, w, h); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// 云杉枝：一根主枝 + 两侧密密的针叶，左右下垂
function spruceTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rnd(7);
    const greens = ['#1f3a22', '#27462a', '#2f5230', '#36592f', '#1a3020', '#3d6236'];
    for (let pass = 0; pass < 2; pass++) {
      for (let b = 0; b < 3; b++) {             // 三根小枝并排，填满卡片
        const cx = w * (.25 + b * .25), top = h * (.04 + r() * .08);
        g.strokeStyle = '#3a2a1c'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, h); g.lineTo(cx + (r() - .5) * 20, top); g.stroke();
        for (let i = 0; i < 260; i++) {
          const t = r(), y = h - t * (h - top), x = cx + (r() - .5) * 8;
          const len = (1 - t * .55) * w * (.10 + r() * .08), side = r() < .5 ? -1 : 1;
          const ang = side * (0.75 + r() * .5) - Math.PI / 2;
          g.strokeStyle = greens[(r() * greens.length) | 0]; g.globalAlpha = pass ? 1 : .55; g.lineWidth = pass ? 1.6 : 3;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len * .55 + len * .25); g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
  });
}
// 树叶团：一堆小椭圆叶子
function leafTex(base) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rnd(base === 'birch' ? 11 : 23);
    const cols = base === 'birch' ? ['#4f7a2c', '#5e8a34', '#3f6626', '#6f9a3c', '#355a22'] : ['#3c6226', '#4a7230', '#2e5020', '#5a8236', '#26421a'];
    g.strokeStyle = '#4a3a24'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w / 2, h); g.quadraticCurveTo(w * r(), h * .6, w * (.1 + r() * .8), h * (.1 + r() * .5)); g.stroke(); }
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w * .46;
      const x = w / 2 + Math.cos(a) * d, y = h * .48 + Math.sin(a) * d * .9;
      g.fillStyle = cols[(r() * cols.length) | 0];
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.beginPath(); g.ellipse(0, 0, 7 + r() * 5, 3.5 + r() * 2, 0, 0, 7); g.fill(); g.restore();
    }
  });
}
// 白桦树皮
function birchBarkTex() {
  return canvasTex(64, 256, (g, w, h) => {
    const r = rnd(5);
    g.fillStyle = '#e6e2d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = r() < .7 ? '#2a2622' : '#9a948a'; g.fillRect(r() * w, r() * h, 6 + r() * 20, 1.5 + r() * 3); }
  });
}
// 草叶
function grassTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const r = rnd(3);
    const cols = ['#5e7434', '#6c7e3c', '#52682e', '#7a8444', '#8a8a50', '#5a6c30'];
    for (let i = 0; i < 70; i++) {
      const x = w * (.05 + r() * .9), top = h * (.05 + r() * .45), bend = (r() - .5) * 26;
      g.strokeStyle = cols[(r() * cols.length) | 0]; g.lineWidth = 1.5 + r() * 2;
      g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + bend * .3, (h + top) / 2, x + bend, top); g.stroke();
    }
  });
}

// ---------------- 树的几何 ----------------
function cylinder(r0, r1, h, seg = 7) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, true); g.translate(0, h / 2, 0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h / 2);
  return g;
}
function quad(w, h) { const g = new THREE.PlaneGeometry(w, h); return g; }
// 云杉：一层层向外下垂的枝卡片
function spruceGeo(H = 14) {
  const trunk = cylinder(.32, .06, H * .95, 7);
  const cards = [];
  const tiers = 11, base = H * .18;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = base + t * (H * .95 - base);
    const rad = (1 - t) * H * .24 + .5, n = Math.max(4, Math.round(7 - t * 3));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * .7;
      const g = quad(rad * 1.05, rad * 1.15);
      g.translate(0, rad * .575, 0);          // 卡片底边在树干上
      g.rotateX(-Math.PI / 2 + .38 + t * .25); // 往外伸，稍下垂
      g.rotateY(a); g.translate(0, y + rad * .18, 0);
      cards.push(g);
    }
  }
  // 顶尖：两张交叉竖卡
  for (let k = 0; k < 2; k++) { const g = quad(1.4, 2.6); g.translate(0, H * .95 + .6, 0); g.rotateY(k * Math.PI / 2); cards.push(g); }
  return { trunk, crown: mergeGeometries(cards.map(g => g.toNonIndexed()), false), trunkR: .35 };
}
// 阔叶（白桦/杨）：细干 + 树冠里散一团团交叉叶卡
function broadGeo(H = 11, seed = 1) {
  const r = rnd(seed * 997 + 1);
  const trunk = cylinder(.2, .08, H * .9, 6);
  const parts = [];
  const cy = H * .62, crR = H * .22;
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * crR, y = cy + (r() - .4) * H * .42;
    const s = 1.8 + r() * 1.4;
    for (let k = 0; k < 2; k++) {
      const g = quad(s, s); g.rotateY(k * Math.PI / 2 + r() * 1.5); g.rotateX((r() - .5) * .5);
      g.translate(Math.cos(a) * d, y, Math.sin(a) * d); parts.push(g);
    }
  }
  return { trunk, crown: mergeGeometries(parts.map(g => g.toNonIndexed()), false), trunkR: .25 };
}

function foliageMat(map) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, roughness: .9, metalness: 0, envMapIntensity: .5 });
  // 叶子法线朝上偏一点，避免背光面发黑
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(normal) * .35 + vec3(0.0, 1.0, 0.0));');
  };
  return m;
}

// 实例化放树；返回碰撞盒
function plant(scene, geo, mats, list, boxes, solidMeshes) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [g, mat] of [[geo.trunk, mats.bark], [geo.crown, mats.leaf]]) {
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((t, i) => { q.setFromAxisAngle(up, t.r); s.setScalar(t.s); p.set(t.x, t.y, t.z); m4.compose(p, q, s); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); NQ.trees.push(im);
    scene.add(im); solidMeshes.push(im);
  }
  for (const t of list) {
    const tr = geo.trunkR * t.s;
    boxes.push({ minX: t.x - tr, maxX: t.x + tr, minZ: t.z - tr, maxZ: t.z + tr, minY: t.y, maxY: t.y + 6, b: new THREE.Box3(new THREE.Vector3(t.x - tr, t.y, t.z - tr), new THREE.Vector3(t.x + tr, t.y + 6, t.z + tr)) });
  }
}

// ---------------- 道路 ----------------
export const ROADS = [];   // {ax,az,bx,bz,w}
export function roadDist(x, z) {
  let d = 1e9, w = 0;
  for (const r of ROADS) {
    const dx = r.bx - r.ax, dz = r.bz - r.az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - r.ax) * dx + (z - r.az) * dz) / L2));
    const e = Math.hypot(x - r.ax - dx * t, z - r.az - dz * t) - r.w / 2;
    if (e < d) { d = e; w = r.w; }
  }
  return d;
}
export function planRoads(POIS) {
  ROADS.length = 0;
  const base = POIS[0];
  const add = (ax, az, bx, bz, w, kind) => ROADS.push({ ax, az, bx, bz, w, kind });
  // 主干道：基地 → 各落点（中间拐一下，不走死直线）
  for (const p of POIS.slice(1)) {
    const mx = (base.x + p.x) / 2 + (p.z - base.z) * .12, mz = (base.z + p.z) / 2 - (p.x - base.x) * .12;
    add(base.x, base.z, mx, mz, 7, 'asphalt'); add(mx, mz, p.x, p.z, 7, 'asphalt');
  }
  // 乡间土路：相邻落点之间
  const ring = POIS.slice(1).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; add(a.x, a.z, b.x, b.z, 4, 'dirt'); }
  // 镇子里的主街
  for (const p of POIS) if (p.kind === 'town') add(p.x - p.r - 6, p.z, p.x + p.r + 6, p.z, 6, 'asphalt');
}
export function buildRoads(scene, terrainH) {
  const mats = {
    asphalt: new THREE.MeshStandardMaterial({ map: T.asphalt || null, normalMap: T.asphaltN || null, color: 0x9a9894, roughness: .92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    dirt: new THREE.MeshStandardMaterial({ map: T.dirt || null, normalMap: T.dirtN || null, color: 0xb0a088, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  };
  const byKind = { asphalt: [], dirt: [] };
  for (const r of ROADS) {
    const dx = r.bx - r.ax, dz = r.bz - r.az, L = Math.hypot(dx, dz), n = Math.ceil(L / 3);
    const nx = -dz / L, nz = dx / L, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, cx = r.ax + dx * t, cz = r.az + dz * t;
      for (const sd of [-1, 1]) {
        const x = cx + nx * sd * r.w / 2, z = cz + nz * sd * r.w / 2;
        pos.push(x, Math.max(terrainH(x, z), terrainH(cx, cz)) + .07, z); uv.push(sd < 0 ? 0 : r.w / 6, t * L / 6);
      }
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); byKind[r.kind].push(g.toNonIndexed());
  }
  for (const k of Object.keys(byKind)) if (byKind[k].length) {
    const m = new THREE.Mesh(mergeGeometries(byKind[k], false), mats[k]); m.receiveShadow = true; m.renderOrder = 1; scene.add(m);
  }
}

// ---------------- 森林 ----------------
export function buildForest(scene, { POIS, terrainH, boxes, solidMeshes, q = 1 }) {
  const mats = {
    spruce: { bark: new THREE.MeshStandardMaterial({ map: T.bark || null, normalMap: T.barkN || null, color: 0x8a7a6a, roughness: 1 }), leaf: foliageMat(spruceTex()) },
    birch: { bark: new THREE.MeshStandardMaterial({ map: birchBarkTex(), roughness: .9 }), leaf: foliageMat(leafTex('birch')) },
    oak: { bark: new THREE.MeshStandardMaterial({ map: T.bark || null, normalMap: T.barkN || null, color: 0x6a5e52, roughness: 1 }), leaf: foliageMat(leafTex('oak')) },
  };
  const ok = (x, z, pad) => !POIS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + pad) && roadDist(x, z) > 3;
  // 成片的林子 + 零星散树
  const groves = [];
  for (let i = 0; i < 26; i++) { const x = R(-280, 280), z = R(-280, 280); if (ok(x, z, 20)) groves.push({ x, z, r: R(18, 45) }); }
  const lists = { spruceA: [], spruceB: [], birch: [], oak: [] };
  const put = (x, z, kind) => { if (!ok(x, z, 6)) return; lists[kind].push({ x, z, y: terrainH(x, z) - .1, r: R(0, 6.28), s: R(.8, 1.25) }); };
  const dens = q >= 2 ? 1 : q >= 1 ? .8 : .6;
  for (const g of groves) {
    const n = Math.round(g.r * g.r * .045 * dens);
    for (let i = 0; i < n; i++) {
      const a = R(0, 6.28), d = Math.sqrt(Math.random()) * g.r;
      put(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d, Math.random() < .75 ? (Math.random() < .5 ? 'spruceA' : 'spruceB') : 'birch');
    }
  }
  for (let i = 0; i < 160 * dens; i++) put(R(-290, 290), R(-290, 290), ['birch', 'oak', 'oak', 'spruceA'][(Math.random() * 4) | 0]);
  plant(scene, spruceGeo(15), mats.spruce, lists.spruceA, boxes, solidMeshes);
  plant(scene, spruceGeo(10), mats.spruce, lists.spruceB, boxes, solidMeshes);
  plant(scene, broadGeo(12, 1), mats.birch, lists.birch, boxes, solidMeshes);
  plant(scene, broadGeo(9, 2), mats.oak, lists.oak, boxes, solidMeshes);
  return Object.values(lists).reduce((a, b) => a + b.length, 0);
}

// ---------------- 跟着镜头走的草 ----------------
export function buildGrass(scene, { POIS, terrainH, q = 1 }) {
  const N = 201, SIZE = 1200, data = new Float32Array(N * N * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -SIZE / 2 + i * SIZE / (N - 1), z = -SIZE / 2 + j * SIZE / (N - 1);
    let m = 1; for (const p of POIS) m = Math.min(m, THREE.MathUtils.smoothstep(Math.hypot(x - p.x, z - p.z), p.r * .8, p.r + 6));
    m = Math.min(m, THREE.MathUtils.smoothstep(roadDist(x, z), 0, 2.5));
    data[(j * N + i) * 2] = terrainH(x, z); data[(j * N + i) * 2 + 1] = m;
  }
  const hm = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.FloatType); hm.needsUpdate = true;
  const count = 9000, FIELD = 56;
  const blade = [];
  for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(1.1, .55); g.translate(0, .275, 0); g.rotateY(k * Math.PI / 3); blade.push(g.toNonIndexed()); }
  const geo = mergeGeometries(blade, false);
  const off = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) off.set([Math.random() * FIELD, Math.random() * FIELD, Math.random()], i * 3);
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  const mat = new THREE.MeshStandardMaterial({ map: grassTex(), alphaTest: .5, side: THREE.DoubleSide, roughness: 1 });
  const U = { uHM: { value: hm }, uTime: { value: 0 }, uField: { value: FIELD } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aOff; uniform sampler2D uHM; uniform float uTime, uField;
      vec2 hmAt(vec2 xz){ vec2 g = (xz + 600.0) / 1200.0 * 200.0; vec2 f = fract(g); ivec2 c = ivec2(floor(g));
        vec2 a = texelFetch(uHM, c, 0).rg, b = texelFetch(uHM, c + ivec2(1,0), 0).rg, d = texelFetch(uHM, c + ivec2(0,1), 0).rg, e = texelFetch(uHM, c + ivec2(1,1), 0).rg;
        return mix(mix(a, b, f.x), mix(d, e, f.x), f.y); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec2 cam = cameraPosition.xz;
        vec2 wp = aOff.xy + uField * floor((cam - aOff.xy) / uField + 0.5);
        vec2 hm = hmAt(wp);
        float dist = length(wp - cam) / (uField * 0.5);
        float sc = hm.y * (0.55 + aOff.z * 0.6) * (1.0 - smoothstep(0.65, 1.0, dist));
        float ca = cos(aOff.z * 6.28), sa = sin(aOff.z * 6.28);
        vec3 transformed = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * sc;
        transformed.xz += (sin(uTime * 1.7 + wp.x * .3 + wp.y * .2) * .12) * position.y;
        transformed += vec3(wp.x, hm.x - 0.03, wp.y);`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
  };
  const im = new THREE.InstancedMesh(geo, mat, count);
  const I = new THREE.Matrix4(); for (let i = 0; i < count; i++) im.setMatrixAt(i, I);
  im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
  im.onBeforeRender = () => { U.uTime.value = performance.now() / 1000; };
  scene.add(im);
  NQ.grass = im; NQ.U = U; setNatureQuality(q);
  return im;
}
