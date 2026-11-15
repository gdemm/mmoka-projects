// 场景：渲染器、天空/环境光、太阳、地形、红石镇、碰撞
import * as THREE from 'three';
import { A, T, fit, instanced, merged } from './assets.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { planRoads, buildRoads, buildForest, buildGrass, roadDist } from './nature.js';
export { setNatureQuality } from './nature.js';

export const TOWN = new THREE.Vector3(0, 0, 0);
// 落点（地面在这些地方压平）
export const POIS = [
  { name: '军事基地', x: 0, z: 0, r: 46, kind: 'base' },
  { name: '学校镇', x: -170, z: 120, r: 38, kind: 'town' },
  { name: '农场', x: 170, z: -120, r: 30, kind: 'farm' },
  { name: '港口仓库', x: 30, z: -200, r: 34, kind: 'port' },
  { name: '山顶村', x: 165, z: 150, r: 32, kind: 'town' },
  { name: '电厂', x: -175, z: -130, r: 30, kind: 'base' },
];
// 天空图太阳方位（u=0.605, 仰角约 53°），阴影光稍微压低一点更有立体感
export const SUN_DIR = new THREE.Vector3(0.52, 0.72, 0.42).normalize();
export const SKY_SUN_DIR = new THREE.Vector3(0.471, 0.803, 0.365).normalize();

function noise(x, z) {
  return Math.sin(x * .021 + 1.3) * Math.cos(z * .017) * 2.2 + Math.sin(x * .053 + z * .041) * 1.1 + Math.sin(z * .09 - x * .03) * .5;
}
export function terrainH(x, z) {
  let k = 1;
  for (const p of POIS) k = Math.min(k, THREE.MathUtils.smoothstep(Math.hypot(x - p.x, z - p.z), p.r, p.r + 40));
  const hills = Math.sin(x * .009 + .7) * Math.cos(z * .011) * 9 + Math.sin(x * .004 - z * .006) * 7 + 7;
  return (noise(x, z) * 1.2 + hills) * k;
}

export const boxes = [];        // {minX,maxX,minZ,maxZ,minY,maxY,b}
export const floors = [];
export const solidMeshes = [];
export const tumbleweeds = [];

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xb8c4cc, 0.0026);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 650);

  const hemi = new THREE.HemisphereLight(0xcfdcec, 0x6a7050, 0.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.0);
  sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035; sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  return { renderer, scene, camera, sun, hemi };
}

// 天空背景 + 由天空图生成的环境光照；太阳光晕 sprite（触发泛光）
export function setupSky(renderer, scene) {
  if (T.sky) {
    T.sky.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = T.sky; scene.backgroundIntensity = 0.95;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(T.sky).texture; pm.dispose();
    scene.environmentIntensity = 0.6;
  } else scene.background = new THREE.Color(0xe9b98a);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,240,210,.9)'); r.addColorStop(.35, 'rgba(255,240,220,.2)'); r.addColorStop(1, 'rgba(255,240,220,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: new THREE.Color(3, 2.9, 2.7), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  glow.scale.setScalar(160); glow.renderOrder = -1;
  scene.add(glow);
  return glow;
}

export function buildTerrain(scene) {
  const geo = new THREE.PlaneGeometry(1200, 1200, 200, 200); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  planRoads(POIS);
  const a = new THREE.Color(0.56, 0.74, 0.44), b = new THREE.Color(0.50, 0.62, 0.36), dry = new THREE.Color(0.80, 0.74, 0.60);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = terrainH(x, z);
    pos.setY(i, y);
    const n = (Math.sin(x * .031) * Math.sin(z * .027) + Math.sin(x * .007 + z * .011)) * .25 + .5;
    c.copy(a).lerp(b, n);
    let flat = 1; for (const p of POIS) flat = Math.min(flat, THREE.MathUtils.smoothstep(Math.hypot(x - p.x, z - p.z), p.r * .9, p.r + 10));
    c.lerp(dry, (1 - flat) * .55 + (1 - THREE.MathUtils.smoothstep(roadDist(x, z), 0, 4)) * .35);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const rep = 1200 / 9;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: T.grass || null, normalMap: T.grassN || null, normalScale: new THREE.Vector2(1, 1), envMapIntensity: 0.5 });
  for (const t of [T.grass, T.grassN]) if (t) t.repeat.set(rep, rep);
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float d = distance(vWp, cameraPosition);
          vec4 far = texture2D(map, vMapUv * 0.07);
          diffuseColor.rgb = mix(diffuseColor.rgb, far.rgb * vColor.rgb * 1.05, smoothstep(25.0, 90.0, d) * 0.7); }`);
  };
  const ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = true; scene.add(ground);
}

// ---------------- 碰撞 ----------------
function addBox(b) {
  const h = b.max.y - b.min.y, w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  if (b.min.y > 1.7) return;
  if (w * d > 160) return;
  if (h < 0.65 && b.max.y < 0.7) { floors.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, y: b.max.y }); return; }
  boxes.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, minY: b.min.y, maxY: b.max.y, b: b.clone() });
}
export function floorAt(x, z) {
  let y = terrainH(x, z);
  for (const f of floors) if (x > f.minX && x < f.maxX && z > f.minZ && z < f.maxZ && f.y > y) y = f.y;
  return y;
}
export function collide(p, r, feetY) {
  for (const b of boxes) {
    if (feetY + 0.35 > b.maxY || feetY + 1.7 < b.minY) continue;
    const cx = Math.max(b.minX, Math.min(p.x, b.maxX)), cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const ex = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z], m = Math.min(...ex), i = ex.indexOf(m);
        if (i === 0) p.x = b.minX - r; else if (i === 1) p.x = b.maxX + r; else if (i === 2) p.z = b.minZ - r; else p.z = b.maxZ + r;
      }
    }
  }
  const lim = 290; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim + TOWN.z, Math.min(lim + TOWN.z, p.z));
}
const _ray = new THREE.Ray(), _hit = new THREE.Vector3();
export function boxRayDist(o, d, maxD) {
  _ray.origin.copy(o); _ray.direction.copy(d); let best = maxD;
  for (const b of boxes) if (_ray.intersectBox(b.b, _hit)) { const t = _hit.distanceTo(o); if (t < best) best = t; }
  return best;
}
const raycaster = new THREE.Raycaster();
export function worldRay(o, d, maxD) {
  raycaster.set(o, d); raycaster.far = maxD;
  const h = raycaster.intersectObjects(solidMeshes, false);
  return h.length ? h[0] : null;
}
export function worldRayDist(o, d, maxD) { const h = worldRay(o, d, maxD); return h ? h.distance : maxD; }
// 地面射线（打到沙地也要扬尘）
export function groundRayDist(o, d, maxD) {
  if (d.y >= -1e-4) return maxD;
  let t = 0, step = 2;
  for (let i = 0; i < 120 && t < maxD; i++) {
    const y = o.y + d.y * t, gy = terrainH(o.x + d.x * t, o.z + d.z * t);
    if (y < gy) { let a = t - step, b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; (o.y + d.y * m < terrainH(o.x + d.x * m, o.z + d.z * m)) ? b = m : a = m; } return b; }
    t += step;
  }
  return maxD;
}

// ---------------- 建筑：程序生成（墙体用 Poly Haven CC0 贴图）----------------
const MATS = {};
function texMat(key, color, rep = 1, rough = .95) {
  const k = key + color + rep; if (MATS[k]) return MATS[k];
  let map = T[key] ? T[key].clone() : null, nor = T[key + 'N'] ? T[key + 'N'].clone() : null;
  for (const t of [map, nor]) if (t) { t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nor, color, roughness: rough, metalness: key === 'iron' ? .35 : 0, envMapIntensity: .7 });
  m.userData.rep = rep; MATS[k] = m; return m;
}
const _wallGeos = new Map();   // 按材质收集几何，最后合并（每种材质 1 个 draw call）
function pushGeo(mat, g) { if (!_wallGeos.has(mat)) _wallGeos.set(mat, []); _wallGeos.get(mat).push(g.index ? g.toNonIndexed() : g); }
// 盒子：按世界尺寸设 uv，让贴图密度一致
function boxGeo(w, h, d, x, y, z, ry = 0, tex = 2.5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
    if (ay > .5) uv.setXY(i, X / tex, Z / tex); else if (ax > .5) uv.setXY(i, Z / tex, Y / tex); else uv.setXY(i, X / tex, Y / tex);
  }
  g.rotateY(ry); g.translate(x, y, z); return g;
}
function solidBox(mat, w, h, d, x, y, z, ry = 0, tex = 2.5, collide = true) {
  const g = boxGeo(w, h, d, x, y, z, ry, tex); pushGeo(mat, g);
  if (collide) { g.computeBoundingBox(); const b = g.boundingBox; boxes.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, minY: b.min.y, maxY: b.max.y, b: b.clone() }); }
}
// 一栋平顶房：四面墙，正面留门，侧面开窗洞；ry 只取 0 / 90°
function house(x, z, w, d, h, ry, wallMat, roofMat) {
  const t = .25, rot = Math.abs(Math.sin(ry)) > .5;
  const W = rot ? d : w, D = rot ? w : d;          // 世界轴向的尺寸
  const front = rot ? (Math.sin(ry) > 0 ? 'x+' : 'x-') : (Math.cos(ry) > 0 ? 'z+' : 'z-');
  const wall = (side, len) => {
    // 沿墙长度方向切成：左段 + 门 + 右段（门 1.3 宽 2.2 高），其余墙整面
    const door = side === front, segs = [];
    if (door) { const a = (len - 1.4) / 2; segs.push([-len / 2 + a / 2, a, 0, h], [len / 2 - a / 2, a, 0, h], [0, 1.4, 2.25, h - 2.25]); }
    else { const a = (len - 1.4) / 2; segs.push([-len / 2 + a / 2, a, 0, h], [len / 2 - a / 2, a, 0, h], [0, 1.4, 0, 1.0], [0, 1.4, 2.1, h - 2.1]); }
    for (const [o, l, y0, hh] of segs) {
      if (hh <= .01 || l <= .01) continue;
      if (side === 'z+') solidBox(wallMat, l, hh, t, x + o, y0 + hh / 2, z + D / 2);
      if (side === 'z-') solidBox(wallMat, l, hh, t, x + o, y0 + hh / 2, z - D / 2);
      if (side === 'x+') solidBox(wallMat, t, hh, l, x + W / 2, y0 + hh / 2, z + o);
      if (side === 'x-') solidBox(wallMat, t, hh, l, x - W / 2, y0 + hh / 2, z + o);
    }
  };
  wall('z+', W); wall('z-', W); wall('x+', D - t); wall('x-', D - t);
  solidBox(roofMat.flat || roofMat, W + .3, .22, D + .3, x, h + .11, z, 0, 3, false);
  if (roofMat.gable) gable(x, z, W, D, h + .22, roofMat.gable, wallMat);
  // 屋顶挡射线
  const rb = new THREE.Box3(new THREE.Vector3(x - W / 2, h, z - D / 2), new THREE.Vector3(x + W / 2, h + .22, z + D / 2));
  boxes.push({ minX: rb.min.x, maxX: rb.max.x, minZ: rb.min.z, maxZ: rb.max.z, minY: rb.min.y, maxY: rb.max.y, b: rb });
  // 室内地面
  solidBox(texMat('concrete', 0x9a958c), W - .1, .06, D - .1, x, .03, z, 0, 2, false);
}
// 坡屋顶：屋脊沿长边，两片斜屋面 + 两端山墙
function gable(x, z, W, D, y0, roofMat, wallMat) {
  const alongX = W >= D, span = alongX ? D : W, len = (alongX ? W : D) + .7, rh = span * .36;
  const half = span / 2 + .35, slope = Math.atan2(rh, span / 2), sl = Math.hypot(half, rh * half / (span / 2));
  for (const sd of [-1, 1]) {
    const g = new THREE.BoxGeometry(alongX ? len : sl, .14, alongX ? sl : len);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (alongX ? p.getX(i) : p.getZ(i)) / 2.2, (alongX ? p.getZ(i) : p.getX(i)) / 2.2);
    if (alongX) g.rotateX(sd * slope); else g.rotateZ(-sd * slope);
    g.translate(alongX ? x : x + sd * sl * Math.cos(slope) / 2, y0 + rh / 2 - .05, alongX ? z + sd * sl * Math.cos(slope) / 2 : z);
    pushGeo(roofMat, g.toNonIndexed());
  }
  for (const sd of [-1, 1]) {   // 山墙三角
    const sh = new THREE.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rh); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: .25, bevelEnabled: false });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.5, uv.getY(i) / 2.5);
    g.translate(0, 0, -.125); if (alongX) g.rotateY(Math.PI / 2);
    const L = (alongX ? W : D) / 2 - .125;
    g.translate(alongX ? x + sd * L : x, y0, alongX ? z : z + sd * L);
    pushGeo(wallMat, g.toNonIndexed());
  }
}
// 集装箱：不可进入的实心箱
function container(x, z, ry, color, y = 0) {
  const rot = Math.abs(Math.sin(ry)) > .5, L = 6.1, Wd = 2.44, H = 2.6;
  const m = texMat('iron', color, 1, .6);
  solidBox(m, rot ? Wd : L, H, rot ? L : Wd, x, y + H / 2, z, 0, 1.6);
}
// 仓库：大棚，长边两侧开大门
function warehouse(x, z, w, d, h) {
  const m = texMat('iron', 0x8a8f94, 1, .6), roof = texMat('iron', 0x6a6e72, 1, .6), t = .3;
  solidBox(m, w, h, t, x, h / 2, z - d / 2, 0, 1.6); solidBox(m, w, h, t, x, h / 2, z + d / 2, 0, 1.6);
  const seg = (d - 4) / 2;
  for (const sx of [-1, 1]) {
    solidBox(m, t, h, seg, x + sx * w / 2, h / 2, z - d / 2 + seg / 2, 0, 1.6);
    solidBox(m, t, h, seg, x + sx * w / 2, h / 2, z + d / 2 - seg / 2, 0, 1.6);
    solidBox(m, t, h - 3.4, 4, x + sx * w / 2, 3.4 + (h - 3.4) / 2, z, 0, 1.6);
  }
  solidBox(roof, w + .6, .2, d + .6, x, h + .1, z, 0, 1.6, false);
  const rb = new THREE.Box3(new THREE.Vector3(x - w / 2, h, z - d / 2), new THREE.Vector3(x + w / 2, h + .2, z + d / 2));
  boxes.push({ minX: rb.min.x, maxX: rb.max.x, minZ: rb.min.z, maxZ: rb.max.z, minY: rb.min.y, maxY: rb.max.y, b: rb });
}
// 沙袋 / 矮墙掩体
function lowWall(x, z, len, ry) { const rot = Math.abs(Math.sin(ry)) > .5; solidBox(texMat('concrete', 0xb0aba0), rot ? .5 : len, 1.1, rot ? len : .5, x, .55, z, 0, 2); }

export function buildWorld(scene, q = 1) {
  const R = (a, b) => a + Math.random() * (b - a);
  const plaster = [texMat('plaster', 0xe8e0d0), texMat('plaster', 0xd8c8b0), texMat('plaster', 0xc8d0d4), texMat('concrete', 0xc0bab0)];
  const flatRoof = texMat('concrete', 0x7a756e);
  const tile = c => ({ flat: flatRoof, gable: texMat('roof', c, 1, .85) });
  const roofs = [tile(0xb06a50), tile(0x8a5a48), tile(0x6a6a70)];
  const brick = [texMat('brick', 0xd8c8c0), texMat('brick', 0xc0a090), texMat('plaster', 0xe0d8c8)];
  const CCOL = [0x9a3a2a, 0x2a5a8a, 0x3a6a3a, 0xa08030, 0x6a6a6a, 0xc06020];
  for (const p of POIS) {
    const { x, z } = p;
    if (p.kind === 'base') {
      warehouse(x - 14, z - 10, 18, 12, 7);
      warehouse(x + 16, z + 12, 14, 10, 6);
      for (let i = 0; i < 6; i++) container(x + R(-p.r * .7, p.r * .7), z + R(-p.r * .7, p.r * .7), Math.random() < .5 ? 0 : Math.PI / 2, CCOL[i % CCOL.length]);
      container(x + 22, z - 18, 0, CCOL[1]); container(x + 22, z - 18, 0, CCOL[3], 2.6);
      house(x - 18, z + 18, 8, 6, 3.2, 0, plaster[3], flatRoof);
      for (let i = 0; i < 5; i++) lowWall(x + R(-p.r * .8, p.r * .8), z + R(-p.r * .8, p.r * .8), R(2.5, 4.5), Math.random() < .5 ? 0 : Math.PI / 2);
    } else if (p.kind === 'town') {
      const n = p.r > 35 ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const row = i % 2 ? 1 : -1, col = (i >> 1) - (n / 4 - .5);
        house(x + col * 15 + R(-1.5, 1.5), z + row * 11, R(7, 10), R(6, 8), R(3, 3.4), row > 0 ? Math.PI : 0, brick[i % 3], roofs[i % 3]);
      }
      for (let i = 0; i < 3; i++) lowWall(x + R(-p.r * .7, p.r * .7), z + R(-3, 3), R(2.5, 4), 0);
    } else if (p.kind === 'farm') {
      house(x - 8, z - 6, 9, 7, 3.2, 0, brick[0], roofs[1]);
      house(x + 10, z + 8, 7, 6, 3, Math.PI, brick[2], roofs[0]);
      warehouse(x + 12, z - 12, 12, 9, 5.5);
      for (let i = 0; i < 4; i++) lowWall(x + R(-p.r, p.r), z + R(-p.r, p.r), R(3, 5), Math.random() < .5 ? 0 : Math.PI / 2);
    } else if (p.kind === 'port') {
      warehouse(x - 10, z, 20, 12, 7.5);
      for (let i = 0; i < 9; i++) { const cx = x + 10 + (i % 3) * 7, cz = z - 12 + (i / 3 | 0) * 10; container(cx, cz, Math.PI / 2, CCOL[i % CCOL.length]); if (i % 4 === 0) container(cx, cz, Math.PI / 2, CCOL[(i + 2) % CCOL.length], 2.6); }
      house(x - 14, z + 16, 8, 6, 3.2, Math.PI, plaster[3], roofs[2]);
    }
  }
  for (const [mat, geos] of _wallGeos) {
    const g = mergeGeometries(geos, false); if (!g) continue;
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); solidMeshes.push(m);
  }
  _wallGeos.clear();

  // 植被：写实风云杉/白桦林（程序贴图）+ 跟镜头走的草；道路
  const scatter = (n, avoid = 8) => {
    const out = [];
    let guard = 0;
    while (out.length < n && guard++ < n * 20) {
      const x = R(-285, 285), z = R(-285, 285);
      if (POIS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + avoid) || roadDist(x, z) < 2) continue;
      out.push({ x, z, y: terrainH(x, z) - .05, r: Math.random() * 6.28 });
    }
    return out;
  };
  const ns = { shadow: false };
  buildRoads(scene, terrainH);
  buildForest(scene, { POIS, terrainH, boxes, solidMeshes, q });
  buildGrass(scene, { POIS, terrainH, q });
  instanced('rock_large', scatter(50).map(t => ({ ...t, s: R(.8, 2.2) })), 1.3, scene, ns);
  instanced('rock_mossy', scatter(50).map(t => ({ ...t, s: R(.8, 1.6) })), .85, scene, ns);
}
