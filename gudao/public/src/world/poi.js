import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/noise.js';

const HALF_PI = Math.PI / 2;
const WALL_T = 0.3;        // 墙体厚度（米）——足够厚，常规帧速下不会穿隧
const BODY_HEIGHT = 1.75;  // 碰撞胶囊身高：箱体在 [feet+STEP_UP, feet+BODY_HEIGHT] 区间内才阻挡
const STEP_UP = 0.4;       // 低于此高度的台沿（地板、门槛）直接跨过

// —— 墙面开洞描述（墙局部坐标：x 沿墙长，y 自墙底向上）——
function door(cx, w = 1.4, h = 2.2) { return { x0: cx - w / 2, x1: cx + w / 2, y0: 0, y1: h }; }
function win(cx, w = 1.0, h = 1.0, sill = 1.1) { return { x0: cx - w / 2, x1: cx + w / 2, y0: sill, y1: sill + h }; }

// 把一面墙（长 len、高 wallH）按开洞切成实心盒段：洞左右整高段 + 洞下窗台段 + 洞上过梁段
function wallSegments(len, wallH, openings) {
  const segs = [];
  const eps = 0.02;
  const list = (openings || [])
    .map((o) => ({ x0: Math.max(o.x0, -len / 2), x1: Math.min(o.x1, len / 2), y0: o.y0, y1: Math.min(o.y1, wallH) }))
    .filter((o) => o.x1 - o.x0 > 0.05)
    .sort((a, b) => a.x0 - b.x0);
  let cur = -len / 2;
  for (const o of list) {
    const x0 = Math.max(cur, o.x0);
    const x1 = Math.max(x0, o.x1);
    if (x0 - cur > eps) segs.push({ cx: (cur + x0) / 2, w: x0 - cur, y0: 0, h: wallH });
    if (x1 - x0 > eps) {
      if (o.y0 > eps) segs.push({ cx: (x0 + x1) / 2, w: x1 - x0, y0: 0, h: o.y0 });
      if (o.y1 < wallH - eps) segs.push({ cx: (x0 + x1) / 2, w: x1 - x0, y0: o.y1, h: wallH - o.y1 });
    }
    cur = Math.max(cur, x1);
  }
  if (len / 2 - cur > eps) segs.push({ cx: (cur + len / 2) / 2, w: len / 2 - cur, y0: 0, h: wallH });
  return segs;
}

// 四分之一转局部 -> 世界偏移（k * 90° 绕 Y，与 Matrix4.makeRotationY 同向）。
// 建筑只允许直角朝向，保证每块墙段都是严格轴对齐 AABB —— 碰撞与弹道全靠这一点。
function rotXZ(lx, lz, k) {
  switch (k & 3) {
    case 0: return [lx, lz];
    case 1: return [lz, -lx];
    case 2: return [-lx, -lz];
    default: return [-lz, lx];
  }
}

// 线段 vs AABB slab 测试：返回进入参数 t ∈ [0,1]，不相交返回 -1（起点在盒内返回 0）
function segBoxT(fx, fy, fz, dx, dy, dz, box) {
  let tmin = 0;
  let tmax = 1;
  // X
  if (dx > -1e-9 && dx < 1e-9) {
    if (fx < box.min.x || fx > box.max.x) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (box.min.x - fx) * inv;
    let t2 = (box.max.x - fx) * inv;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  // Y
  if (dy > -1e-9 && dy < 1e-9) {
    if (fy < box.min.y || fy > box.max.y) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (box.min.y - fy) * inv;
    let t2 = (box.max.y - fy) * inv;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  // Z
  if (dz > -1e-9 && dz < 1e-9) {
    if (fz < box.min.z || fz > box.max.z) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (box.min.z - fz) * inv;
    let t2 = (box.max.z - fz) * inv;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export class POI {
  constructor(game) {
    this.game = game;
    this.island = game.island;
    this.assets = game.assets;
    this.root = new THREE.Group();
    this.root.name = 'poi';
    game.scene.add(this.root);

    this.pois = [
      { id: 'town', name: '海滨小镇', center: new THREE.Vector3(80, 8, 330), quality: 2 },
      { id: 'base', name: '军事基地', center: new THREE.Vector3(-260, 26, -340), quality: 3 },
      { id: 'farm', name: '农场', center: new THREE.Vector3(-380, 12, 160), quality: 1 },
      { id: 'fish', name: '渔村', center: new THREE.Vector3(430, 4, -60), quality: 1 },
      { id: 'radar', name: '雷达站', center: new THREE.Vector3(60, 42, -180), quality: 3 },
    ];

    // 全量平铺数组（契约）：每块墙段 / 道具 / 塔楼一个 {min,max}
    this.colliders = [];
    // 物资刷新点（契约）：建筑室内地板 + 室外部分木箱顶，共 ~218 个
    this.lootSpawns = [];
    // 最近一次 raycastBlocked/raycastHit 命中的 {t, point, box}，guns 取墙面火花位置用
    this.lastHit = null;

    // 每个 POI 一个碰撞簇：先用簇包围盒粗筛，再精测成员，移动与弹道都走这条路
    this._clusters = [];
    this._cur = null;

    this._buckets = new Map();      // matKey -> BoxGeometry[]，最后按材质合并成单 Mesh
    this._propMats = new Map();     // glb key -> Matrix4[]，最后转 InstancedMesh
    this._propBoxCache = new Map();
    this._partsCache = new Map();

    this._mats = {
      plaster: new THREE.MeshStandardMaterial({ color: 0xc8b9a2, roughness: 0.85, metalness: 0 }),
      terracotta: new THREE.MeshStandardMaterial({ color: 0x9a5f4a, roughness: 0.8, metalness: 0 }),
      metalWall: new THREE.MeshStandardMaterial({ color: 0x6a7268, roughness: 0.72, metalness: 0.2 }),
      metalRoof: new THREE.MeshStandardMaterial({ color: 0x59615a, roughness: 0.8, metalness: 0.15 }),
      barnRed: new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 0.9, metalness: 0 }),
      barnRoof: new THREE.MeshStandardMaterial({ color: 0x6f6053, roughness: 0.95, metalness: 0 }),
      hutWood: new THREE.MeshStandardMaterial({ color: 0x7d6e58, roughness: 0.95, metalness: 0 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x57462f, roughness: 0.9, metalness: 0 }),
      concrete: new THREE.MeshStandardMaterial({ color: 0x8d8c84, roughness: 0.95, metalness: 0 }),
      floor: new THREE.MeshStandardMaterial({ color: 0xa59c8b, roughness: 0.95, metalness: 0 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xaab2b5, roughness: 0.5, metalness: 0.45 }),
      dish: new THREE.MeshStandardMaterial({ color: 0xced3d5, roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }),
    };

    this._buildTown();
    this._buildBase();
    this._buildFarm();
    this._buildFish();
    this._buildRadar();
    this._finalize();
  }

  // ============================================================ 几何与碰撞底层

  _pushGeo(matKey, geo) {
    let arr = this._buckets.get(matKey);
    if (!arr) { arr = []; this._buckets.set(matKey, arr); }
    arr.push(geo);
  }

  _beginCluster() {
    this._cur = {
      min: new THREE.Vector3(Infinity, Infinity, Infinity),
      max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
      boxes: [],
    };
    this._clusters.push(this._cur);
  }

  _addCollider(x0, y0, z0, x1, y1, z1) {
    const box = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) };
    this.colliders.push(box);
    const cl = this._cur;
    cl.boxes.push(box);
    cl.min.min(box.min);
    cl.max.max(box.max);
    return box;
  }

  // 轴对齐盒：建筑局部 (lx, lyCenter, lz) + 尺寸，经 k*90° 转到世界后仍是 AABB
  _alignedBox(matKey, b, lx, lyC, lz, sx, sy, sz, collide) {
    const [ox, oz] = rotXZ(lx, lz, b.k);
    const wx = b.x + ox;
    const wy = b.y + lyC;
    const wz = b.z + oz;
    const odd = (b.k & 1) === 1;
    const wsx = odd ? sz : sx;
    const wsz = odd ? sx : sz;
    const geo = new THREE.BoxGeometry(wsx, sy, wsz);
    geo.translate(wx, wy, wz);
    this._pushGeo(matKey, geo);
    if (collide) this._addCollider(wx - wsx / 2, wy - sy / 2, wz - wsz / 2, wx + wsx / 2, wy + sy / 2, wz + wsz / 2);
  }

  // 自由变换盒（坡屋面等斜置件，纯视觉、无碰撞）
  _freeBox(matKey, sx, sy, sz, m4) {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    geo.applyMatrix4(m4);
    this._pushGeo(matKey, geo);
  }

  _cyl(matKey, wx, wy, wz, rTop, rBot, h, radial) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, radial);
    geo.translate(wx, wy, wz);
    this._pushGeo(matKey, geo);
  }

  // ============================================================ 建筑生成器

  // 可进入建筑：地板 + 四面带门洞/窗洞的分段墙 + 平/坡屋顶。
  // sides: [前(+z), 右(+x), 后(-z), 左(-x)] 四面墙的开洞数组（null/[] = 实墙）
  _building(opts) {
    const {
      x, z, k, w, d, wallH, wallMat, roofMat, sides, lootQ, lootN, rng,
      roof = 'gable', rise = 1.6, T = WALL_T,
      parapet = false, chimney = false, stilts = false, porch,
    } = opts;
    const y = this.island.getHeight(x, z) - 0.05;
    const b = { x, y, z, k, w, d };

    // 地板（无碰撞：顶面 +0.18 在 STEP_UP 内，行走直接跨上）
    this._alignedBox('floor', b, 0, 0.06, 0, w - 0.12, 0.24, d - 0.12, false);

    // 四面墙：每个实心段都登记碰撞 —— 门洞过梁也算，子弹会被它挡
    for (let side = 0; side < 4; side++) {
      const len = (side === 0 || side === 2) ? w : d - 2 * T;
      const segs = wallSegments(len, wallH, sides[side]);
      for (const s of segs) {
        let lx;
        let lz;
        let sx;
        let sz;
        if (side === 0) { lx = s.cx; lz = (d - T) / 2; sx = s.w; sz = T; }
        else if (side === 2) { lx = s.cx; lz = -(d - T) / 2; sx = s.w; sz = T; }
        else if (side === 1) { lx = (w - T) / 2; lz = s.cx; sx = T; sz = s.w; }
        else { lx = -(w - T) / 2; lz = s.cx; sx = T; sz = s.w; }
        this._alignedBox(wallMat, b, lx, s.y0 + s.h / 2, lz, sx, s.h, sz, true);
      }
    }

    // 屋顶（按规格不做碰撞）
    if (roof === 'flat') {
      this._alignedBox(roofMat, b, 0, wallH + 0.11, 0, w + 0.5, 0.22, d + 0.5, false);
      if (parapet) {
        const py = wallH + 0.43;
        this._alignedBox(wallMat, b, 0, py, (d + 0.3) / 2, w + 0.5, 0.42, 0.2, false);
        this._alignedBox(wallMat, b, 0, py, -(d + 0.3) / 2, w + 0.5, 0.42, 0.2, false);
        this._alignedBox(wallMat, b, (w + 0.3) / 2, py, 0, 0.2, 0.42, d + 0.5, false);
        this._alignedBox(wallMat, b, -(w + 0.3) / 2, py, 0, 0.2, 0.42, d + 0.5, false);
      }
    } else {
      const half = d / 2 + 0.45;
      const ang = Math.atan2(rise, half);
      const slen = Math.hypot(half, rise) + 0.3;
      const m = new THREE.Matrix4();
      const t = new THREE.Matrix4();
      for (const s of [1, -1]) {
        m.makeTranslation(b.x, b.y, b.z);
        m.multiply(t.makeRotationY(b.k * HALF_PI));
        m.multiply(t.makeTranslation(0, wallH + rise / 2 + 0.05, (s * half) / 2));
        m.multiply(t.makeRotationX(s * ang));
        this._freeBox(roofMat, w + 0.7, 0.16, slen, m);
      }
      // 山墙端填充：两级阶梯盒，低多边形风格（高于头顶，不参与碰撞）
      for (const s of [1, -1]) {
        this._alignedBox(wallMat, b, (s * (w - T)) / 2, wallH + rise * 0.24, 0, T, rise * 0.5, d * 0.62, false);
        this._alignedBox(wallMat, b, (s * (w - T)) / 2, wallH + rise * 0.6, 0, T, rise * 0.45, d * 0.3, false);
      }
    }

    if (chimney) this._alignedBox(wallMat, b, w * 0.25, wallH + rise * 0.8, 0, 0.55, rise * 1.2, 0.55, false);

    // 渔村吊脚：四角木桩埋入地表 + 门前木台（纯视觉）
    if (stilts) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const [ox, oz] = rotXZ(sx * (w / 2 - 0.2), sz * (d / 2 - 0.2), k);
          this._cyl('woodDark', x + ox, y - 0.55, z + oz, 0.09, 0.11, 1.9, 6);
        }
      }
      if (porch !== undefined) this._alignedBox('woodDark', b, porch, 0, (d + 1.3) / 2, 1.9, 0.14, 1.4, false);
    }

    // 室内物资点：均匀撒在地板上，离墙 >= 1.1m
    for (let i = 0; i < lootN; i++) {
      const lx = (rng() * 2 - 1) * Math.max(0.4, w / 2 - 1.1);
      const lz = (rng() * 2 - 1) * Math.max(0.4, d / 2 - 1.1);
      const [ox, oz] = rotXZ(lx, lz, k);
      this.lootSpawns.push({ pos: new THREE.Vector3(x + ox, y + 0.3, z + oz), quality: lootQ });
    }
    return b;
  }

  // ============================================================ GLB 道具（实例化）

  _parts(key) {
    if (this.assets.staticParts) return this.assets.staticParts(key);
    // 兜底：assets 未提供 staticParts 时从原始克隆拆部件
    let parts = this._partsCache.get(key);
    if (parts) return parts;
    const scene = this.assets.getScene(key);
    scene.updateWorldMatrix(true, true);
    parts = [];
    scene.traverse((o) => {
      if (o.isMesh && o.visible) parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() });
    });
    this._partsCache.set(key, parts);
    return parts;
  }

  _propBBox(key) {
    let bb = this._propBoxCache.get(key);
    if (bb) return bb;
    bb = new THREE.Box3();
    const tmp = new THREE.Box3();
    for (const p of this._parts(key)) {
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
      tmp.copy(p.geometry.boundingBox).applyMatrix4(p.matrix);
      bb.union(tmp);
    }
    this._propBoxCache.set(key, bb);
    return bb;
  }

  // 摆一个道具实例：落地贴合 + 保守 AABB（任意 yaw 取旋转包络），lootQ>0 时在顶面加刷新点
  _prop(key, x, z, yaw, scale, opts = {}) {
    const { collide = true, lootQ = 0, yLift = 0 } = opts;
    const bb = this._propBBox(key);
    const gy = this.island.getHeight(x, z);
    const py = gy + yLift - bb.min.y * scale - 0.02;
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(x, py, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(scale, scale, scale),
    );
    let arr = this._propMats.get(key);
    if (!arr) { arr = []; this._propMats.set(key, arr); }
    arr.push(mat);

    if (collide) {
      const hx = ((bb.max.x - bb.min.x) / 2) * scale;
      const hz = ((bb.max.z - bb.min.z) / 2) * scale;
      const cx0 = ((bb.min.x + bb.max.x) / 2) * scale;
      const cz0 = ((bb.min.z + bb.max.z) / 2) * scale;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const rcx = x + cx0 * c + cz0 * s;
      const rcz = z - cx0 * s + cz0 * c;
      const ex = Math.abs(c) * hx + Math.abs(s) * hz;
      const ez = Math.abs(s) * hx + Math.abs(c) * hz;
      const top = py + bb.max.y * scale;
      this._addCollider(rcx - ex, gy, rcz - ez, rcx + ex, top, rcz + ez);
    }
    if (lootQ > 0) {
      const h = (bb.max.y - bb.min.y) * scale;
      this.lootSpawns.push({ pos: new THREE.Vector3(x, gy + yLift + h + 0.15, z), quality: lootQ });
    }
  }

  // 室内道具：建筑局部坐标摆放，抬到地板面上
  _propLocal(b, key, lx, lz, yaw, scale, opts = {}) {
    const [ox, oz] = rotXZ(lx, lz, b.k);
    this._prop(key, b.x + ox, b.z + oz, yaw + b.k * HALF_PI, scale, { ...opts, yLift: 0.18 });
  }

  // ============================================================ 特殊构筑物

  _silo(x, z) {
    const y = this.island.getHeight(x, z) - 0.1;
    const r = 2.4;
    const h = 8.5;
    this._cyl('metal', x, y + h / 2, z, r, r, h, 14);
    this._cyl('metal', x, y + h + 1.0, z, 0.35, r + 0.2, 2.2, 14);
    this._addCollider(x - r, y, z - r, x + r, y + h + 2.1, z + r);
  }

  _radarDish(x, z) {
    const y = this.island.getHeight(x, z) - 0.1;
    this._cyl('concrete', x, y + 5.0, z, 1.35, 1.7, 10, 12);
    this._cyl('metal', x, y + 10.5, z, 1.0, 1.0, 1.3, 10);
    const dishGeo = new THREE.SphereGeometry(4.4, 18, 9, 0, Math.PI * 2, 0, 1.0);
    const m = new THREE.Matrix4().makeTranslation(x, y + 13.2, z);
    const t = new THREE.Matrix4();
    m.multiply(t.makeRotationY(0.9));
    m.multiply(t.makeRotationZ(0.6));
    m.multiply(t.makeRotationX(Math.PI));
    dishGeo.applyMatrix4(m);
    this._pushGeo('dish', dishGeo);
    this._addCollider(x - 1.7, y, z - 1.7, x + 1.7, y + 11.2, z + 1.7);
  }

  // ============================================================ 五个 POI

  // 海滨小镇：14 栋灰泥红瓦民居，两横一纵街巷，q2
  _buildTown() {
    const c = this.pois[0].center;
    const rng = mulberry32(8801);
    this._beginCluster();
    const slots = [
      [-45, 14, 2], [-27, 15, 2], [-9, 14, 2], [9, 15, 2], [27, 14, 2], [45, 15, 2],
      [-36, -14, 0], [-18, -15, 0], [0, -14, 0], [18, -15, 0], [36, -14, 0],
      [-20, 34, 2], [16, 34, 2], [0, -34, 0],
    ];
    for (let i = 0; i < slots.length; i++) {
      const [dx, dz, k] = slots[i];
      const w = 10 + rng() * 3;
      const d = 8 + rng() * 2;
      const doorCx = (rng() - 0.5) * w * 0.3;
      const winCx = doorCx > 0 ? doorCx - w * 0.32 : doorCx + w * 0.32;
      const sides = [
        [door(doorCx, 1.6, 2.4), win(winCx, 1.3, 1.2)],
        [win(0, 1.3, 1.2)],
        i % 3 === 0 ? [door((rng() - 0.5) * w * 0.3, 1.6, 2.4)] : [win(-w * 0.25, 1.3, 1.2), win(w * 0.25, 1.3, 1.2)],
        [win(0, 1.3, 1.2)],
      ];
      const b = this._building({
        x: c.x + dx + (rng() - 0.5) * 2, z: c.z + dz + (rng() - 0.5) * 2, k, w, d, wallH: 3.3,
        wallMat: 'plaster', roofMat: 'terracotta', roof: 'gable', rise: 2.0 + rng() * 0.5,
        sides, lootQ: 2, lootN: 6, rng, chimney: i % 2 === 0,
      });
      if (i % 3 === 1) this._propLocal(b, 'crate1', w / 2 - 1.0, -d / 2 + 1.0, rng() * Math.PI, 1);
    }
    const crates = [[-40, 0], [-22, 2], [-4, -2], [14, 1], [32, -1], [46, 2], [52, 8], [-52, -4]];
    for (const [dx, dz] of crates) this._prop(rng() < 0.5 ? 'crate1' : 'crate2', c.x + dx, c.z + dz, rng() * Math.PI, 1, { lootQ: 2 });
    this._prop('crate2', c.x - 50, c.z + 10, rng() * Math.PI, 1);
    this._prop('crate1', c.x + 40, c.z - 8, rng() * Math.PI, 1);
    const barrels = [
      [-42, 6.5], [-24, 6.5], [-6, 6.5], [12, 6.5], [30, 6.5], [48, 6.5],
      [-33, -6.5], [-15, -6.5], [3, -6.5], [21, -6.5], [39, -6.5],
    ];
    for (const [dx, dz] of barrels) this._prop('barrel', c.x + dx, c.z + dz, rng() * Math.PI, 1);
  }

  // 军事基地：6 座大库房（大门洞 + 侧人行门 + 高窗）+ 3 哨塔 + 沙袋阵，q3
  _buildBase() {
    const c = this.pois[1].center;
    const rng = mulberry32(8802);
    this._beginCluster();
    const slots = [[-34, -21, 0], [0, -21, 0], [34, -21, 0], [-34, 21, 2], [0, 21, 2], [34, 21, 2]];
    for (let i = 0; i < slots.length; i++) {
      const [dx, dz, k] = slots[i];
      const w = 20;
      const d = 14;
      const sides = [
        [door(0, 4.6, 4.2)],
        [door(3.4, 1.6, 2.4)],
        [],
        [win(-3.2, 2.2, 1.0, 3.6), win(3.2, 2.2, 1.0, 3.6)],
      ];
      const b = this._building({
        x: c.x + dx, z: c.z + dz, k, w, d, wallH: 5.6,
        wallMat: 'metalWall', roofMat: 'metalRoof', roof: 'flat', parapet: true,
        sides, lootQ: 3, lootN: 10, rng,
      });
      this._propLocal(b, 'crate2', -w / 2 + 1.4, -d / 2 + 1.4, rng() * Math.PI, 1);
      this._propLocal(b, 'crate1', -w / 2 + 1.3, d / 2 - 1.5, rng() * Math.PI, 1);
      this._propLocal(b, 'barrel', w / 2 - 1.4, d / 2 - 1.5, rng() * Math.PI, 1);
    }
    const towers = [[-52, 0], [52, 0], [0, -52]];
    for (const [dx, dz] of towers) this._prop('tower', c.x + dx, c.z + dz, rng() * Math.PI, 1.8);
    const bags = [[-7, -10, 0], [7, -10, 0], [-7, 10, 0], [7, 10, 0], [-18, 0, 1], [18, 0, 1]];
    for (const [dx, dz, q] of bags) this._prop('sandbag', c.x + dx, c.z + dz, q * HALF_PI + (rng() - 0.5) * 0.1, 1);
    const crates = [
      [-10, -3, 1], [-7.5, -3, 0], [-10, 0, 1], [8, 2, 0], [10.6, 2, 1],
      [8, -1, 0], [14, 6, 0], [-16, 8, 1], [18, -8, 0], [-3, 4, 1],
    ];
    for (let i = 0; i < crates.length; i++) {
      const [dx, dz] = crates[i];
      this._prop(rng() < 0.5 ? 'crate1' : 'crate2', c.x + dx, c.z + dz, rng() * Math.PI, 1, { lootQ: i % 2 === 0 ? 3 : 0 });
    }
    const barrels = [[-13, -6], [-11.5, -8], [20, 4], [21.5, 6.2], [2, 11], [4, 12.5]];
    for (const [dx, dz] of barrels) this._prop('barrel', c.x + dx, c.z + dz, rng() * Math.PI, 1);
  }

  // 农场：5 座红仓房 + 金属筒仓，q1
  _buildFarm() {
    const c = this.pois[2].center;
    const rng = mulberry32(8803);
    this._beginCluster();
    const slots = [[-24, -14, 0], [6, -22, 0], [28, 2, 3], [-22, 16, 2], [8, 24, 2]];
    for (let i = 0; i < slots.length; i++) {
      const [dx, dz, k] = slots[i];
      const w = 14 + rng() * 3;
      const d = 11 + rng() * 2;
      const sides = [
        [door(0, 3.4, 3.4)],
        [win(0, 1.4, 0.9, 2.0)],
        [door(0, 1.6, 2.4)],
        [win(0, 1.4, 0.9, 2.0)],
      ];
      const b = this._building({
        x: c.x + dx, z: c.z + dz, k, w, d, wallH: 4.0,
        wallMat: 'barnRed', roofMat: 'barnRoof', roof: 'gable', rise: 2.7 + rng() * 0.5,
        sides, lootQ: 1, lootN: 6, rng,
      });
      this._propLocal(b, 'crate1', w / 2 - 1.0, d / 2 - 1.1, rng() * Math.PI, 1);
    }
    this._silo(c.x + 22, c.z - 12);
    const siloLoot = [[3.4, 0], [-2.4, 2.4], [0, -3.4]];
    for (const [dx, dz] of siloLoot) {
      const x = c.x + 22 + dx;
      const z = c.z - 12 + dz;
      this.lootSpawns.push({ pos: new THREE.Vector3(x, this.island.getHeight(x, z) + 0.3, z), quality: 1 });
    }
    const crates = [[-10, -2], [-2, -8], [16, 10], [-12, 8], [2, 12], [14, -18]];
    for (let i = 0; i < crates.length; i++) {
      const [dx, dz] = crates[i];
      this._prop(rng() < 0.5 ? 'crate1' : 'crate2', c.x + dx, c.z + dz, rng() * Math.PI, 1, { lootQ: i < 5 ? 1 : 0 });
    }
    const barrels = [[24, -6], [26, -8.5], [-28, -8], [-30, 4], [18, 18]];
    for (const [dx, dz] of barrels) this._prop('barrel', c.x + dx, c.z + dz, rng() * Math.PI, 1);
  }

  // 渔村：7 座吊脚木屋，朝海一侧排开，q1
  _buildFish() {
    const c = this.pois[3].center;
    const rng = mulberry32(8804);
    this._beginCluster();
    const slots = [
      [22, -24, 1], [26, -8, 1], [24, 8, 1], [16, 22, 1],
      [-8, 20, 0], [-14, -4, 1], [-10, -24, 2],
    ];
    for (let i = 0; i < slots.length; i++) {
      const [dx, dz, k] = slots[i];
      const w = 7 + rng() * 1.5;
      const d = 6.5 + rng() * 1.2;
      const doorCx = (rng() - 0.5) * 1.4;
      const sides = [
        [door(doorCx, 1.5, 2.2)],
        [win(0, 1.1, 1.0, 1.1)],
        [win(0, 1.1, 1.0, 1.1)],
        [],
      ];
      this._building({
        x: c.x + dx, z: c.z + dz, k, w, d, wallH: 2.9,
        wallMat: 'hutWood', roofMat: 'woodDark', roof: 'gable', rise: 1.3 + rng() * 0.4,
        sides, lootQ: 1, lootN: 5, rng, stilts: true, porch: doorCx,
      });
    }
    const crates = [[8, -16], [10, 0], [6, 12], [-2, -12], [30, -16]];
    for (let i = 0; i < crates.length; i++) {
      const [dx, dz] = crates[i];
      this._prop(rng() < 0.5 ? 'crate1' : 'crate2', c.x + dx, c.z + dz, rng() * Math.PI, 1, { lootQ: i < 4 ? 1 : 0 });
    }
    const barrels = [[12, -26], [14, 16], [-16, 8], [-14, -14]];
    for (const [dx, dz] of barrels) this._prop('barrel', c.x + dx, c.z + dz, rng() * Math.PI, 1);
  }

  // 雷达站：山顶 2 座混凝土掩体 + 雷达塔碟 + 沙袋圈，q3
  _buildRadar() {
    const c = this.pois[4].center;
    const rng = mulberry32(8805);
    this._beginCluster();
    const slots = [[-13, -8, 1], [11, 10, 3]];
    for (let i = 0; i < slots.length; i++) {
      const [dx, dz, k] = slots[i];
      const w = 15;
      const d = 11;
      const sides = [
        [door(-2.2, 1.6, 2.4), win(3.6, 1.6, 0.7, 2.2)],
        [win(0, 1.6, 0.7, 2.2)],
        [win(-2.7, 1.6, 0.7, 2.2), win(2.7, 1.6, 0.7, 2.2)],
        [],
      ];
      const b = this._building({
        x: c.x + dx, z: c.z + dz, k, w, d, wallH: 3.9,
        wallMat: 'concrete', roofMat: 'concrete', roof: 'flat',
        sides, lootQ: 3, lootN: 8, rng,
      });
      this._propLocal(b, 'crate2', -w / 2 + 1.3, -d / 2 + 1.2, rng() * Math.PI, 1);
      this._propLocal(b, 'crate1', w / 2 - 1.2, -d / 2 + 1.2, rng() * Math.PI, 1);
    }
    this._radarDish(c.x + 2, c.z + 3);
    const dishLoot = [[5.2, 3], [2, 6.2], [-1.2, 3], [2, -0.2]];
    for (const [dx, dz] of dishLoot) {
      const x = c.x + dx;
      const z = c.z + dz;
      this.lootSpawns.push({ pos: new THREE.Vector3(x, this.island.getHeight(x, z) + 0.3, z), quality: 3 });
    }
    const bags = [[-18, -2, 1], [18, -4, 1], [-2, -19, 0], [-12, 14, 0], [14, -14, 1], [-2, 17, 0]];
    for (const [dx, dz, q] of bags) this._prop('sandbag', c.x + dx, c.z + dz, q * HALF_PI + (rng() - 0.5) * 0.1, 1);
    const crates = [[-5, -14], [-3, -11.4], [6, -5], [-8, 6], [4, 16], [12, -2]];
    for (let i = 0; i < crates.length; i++) {
      const [dx, dz] = crates[i];
      this._prop(rng() < 0.5 ? 'crate1' : 'crate2', c.x + dx, c.z + dz, rng() * Math.PI, 1, { lootQ: i < 4 ? 3 : 0 });
    }
    const barrels = [[-16, -10], [8, -18]];
    for (const [dx, dz] of barrels) this._prop('barrel', c.x + dx, c.z + dz, rng() * Math.PI, 1);
  }

  // ============================================================ 收尾：合并 + 实例化

  _finalize() {
    // 程序化几何按材质合并：全图建筑 ~12 个 draw call
    for (const [key, geos] of this._buckets) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, this._mats[key]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
    }
    this._buckets.clear();

    // GLB 道具实例化：实例矩阵 = 摆放 TRS × 部件根相对矩阵（与 tianjie scatter 同约定）
    const m = new THREE.Matrix4();
    for (const [key, mats] of this._propMats) {
      for (const part of this._parts(key)) {
        if (part.material && !part.material.fog) {
          part.material.fog = true;
          part.material.needsUpdate = true;
        }
        const im = new THREE.InstancedMesh(part.geometry, part.material, mats.length);
        im.castShadow = true;
        im.receiveShadow = true;
        for (let i = 0; i < mats.length; i++) {
          m.multiplyMatrices(mats[i], part.matrix);
          im.setMatrixAt(i, m);
        }
        im.instanceMatrix.needsUpdate = true;
        this.root.add(im);
      }
    }
    this._propMats.clear();
  }

  // ============================================================ 碰撞查询（全游戏的承重 API）

  // XZ 圆柱（半径 radius、脚底 pos.y）vs AABB 滑动消解：直接修改 pos。
  // 低于 STEP_UP 的台沿跨过、高于头顶的过梁穿过；圆心陷入盒内时按穿透最浅面推出（偏向来路一侧）。
  resolveMove(pos, radius, prevPos) {
    const r = radius > 0 ? radius : 0.45;
    const feet = pos.y;
    const head = pos.y + BODY_HEIGHT;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let ci = 0; ci < this._clusters.length; ci++) {
        const cl = this._clusters[ci];
        if (pos.x < cl.min.x - r - 1 || pos.x > cl.max.x + r + 1
          || pos.z < cl.min.z - r - 1 || pos.z > cl.max.z + r + 1) continue;
        const boxes = cl.boxes;
        for (let i = 0; i < boxes.length; i++) {
          const box = boxes[i];
          if (box.max.y <= feet + STEP_UP) continue;
          if (box.min.y >= head) continue;
          const nx = pos.x < box.min.x ? box.min.x : (pos.x > box.max.x ? box.max.x : pos.x);
          const nz = pos.z < box.min.z ? box.min.z : (pos.z > box.max.z ? box.max.z : pos.z);
          const dx = pos.x - nx;
          const dz = pos.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) {
            const dist = Math.sqrt(d2);
            const push = (r - dist) / dist;
            pos.x += dx * push;
            pos.z += dz * push;
          } else {
            const px = prevPos ? prevPos.x : pos.x;
            const pz = prevPos ? prevPos.z : pos.z;
            let bestScore = Infinity;
            let axis = 0;
            let side = -1;
            const dXm = pos.x - (box.min.x - r);
            const dXp = (box.max.x + r) - pos.x;
            const dZm = pos.z - (box.min.z - r);
            const dZp = (box.max.z + r) - pos.z;
            let sc = dXm * (px < pos.x ? 0.5 : 1);
            if (sc < bestScore) { bestScore = sc; axis = 0; side = -1; }
            sc = dXp * (px > pos.x ? 0.5 : 1);
            if (sc < bestScore) { bestScore = sc; axis = 0; side = 1; }
            sc = dZm * (pz < pos.z ? 0.5 : 1);
            if (sc < bestScore) { bestScore = sc; axis = 1; side = -1; }
            sc = dZp * (pz > pos.z ? 0.5 : 1);
            if (sc < bestScore) { bestScore = sc; axis = 1; side = 1; }
            if (axis === 0) pos.x = side < 0 ? box.min.x - r : box.max.x + r;
            else pos.z = side < 0 ? box.min.z - r : box.max.z + r;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  // 线段最近命中：先簇包围盒粗筛再精测成员，返回 {t, point, box} 或 null；结果同时存 this.lastHit
  raycastHit(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    let best = Infinity;
    let bestBox = null;
    for (let ci = 0; ci < this._clusters.length; ci++) {
      const cl = this._clusters[ci];
      if (cl.boxes.length === 0) continue;
      if (segBoxT(from.x, from.y, from.z, dx, dy, dz, cl) < 0) continue;
      const boxes = cl.boxes;
      for (let i = 0; i < boxes.length; i++) {
        const t = segBoxT(from.x, from.y, from.z, dx, dy, dz, boxes[i]);
        if (t >= 0 && t < best) {
          best = t;
          bestBox = boxes[i];
        }
      }
    }
    if (bestBox === null) {
      this.lastHit = null;
      return null;
    }
    this.lastHit = {
      t: best,
      point: new THREE.Vector3(from.x + dx * best, from.y + dy * best, from.z + dz * best),
      box: bestBox,
    };
    return this.lastHit;
  }

  // 子弹弹道 / 机器人视线遮挡（契约：boolean）。命中细节读 this.lastHit 或直接用 raycastHit。
  raycastBlocked(from, to) {
    return this.raycastHit(from, to) !== null;
  }

  // 设计取舍（已在规格中确认）：树木不挡子弹与移动（见 flora.js）；建筑屋顶无碰撞；
  // 道具实例任意朝向时取旋转包络的保守 AABB；机器人不捡地面物资（按计时器配装备）。
  update(dt) {}
}
