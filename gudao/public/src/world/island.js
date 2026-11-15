import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 孤岛地形：解析高度场（种子 4242）+ 分块网格流式加载。
// waterY = 0，可玩岛屿半径 ~700，世界 1600。
// 海平面水体由 water.js 负责，这里只有陆地/海床网格。
// ---------------------------------------------------------------------------

const CHUNK = 200;            // 区块边长（米）
const RES = 80;               // 每区块细分段数
const VIEW_RADIUS = 3;        // 以相机所在区块为中心的加载半径（BR 视野更大）
const BUILD_PER_FRAME = 3;    // 每帧最多构建区块数
const SEED = 4242;

// 岛屿遮罩：r<FALL_START 完整陆地，FALL_END 处高度精确压到 -DEEP_Y。
// 配合 base 振幅（fbm*26+14），海岸线（h=0）落在 r≈640-700 的沙滩带，
// r>=720 全部低于海面（验证脚本实测确认）。
const FALL_START = 540;
const FALL_END = 780;
const DEEP_Y = 8;             // r=780 处海床深度（h = -8）
const DEEP_SLOPE = 0.025;     // 780 以外继续缓降

// 中央山脊：r<RIDGE_FULL 全强度，RIDGE_FADE 内淡出为 0
const RIDGE_FULL = 280;
const RIDGE_FADE = 200;

// POI 平整地块（精确坐标/高度，供 poi.js 建筑落位）
const FLATTEN_SPOTS = [
  { id: 'town',  x: 80,   z: 330,  r: 120, y: 8 },   // 海滨小镇
  { id: 'base',  x: -260, z: -340, r: 110, y: 26 },  // 军事基地
  { id: 'farm',  x: -380, z: 160,  r: 90,  y: 12 },  // 农场
  { id: 'fish',  x: 430,  z: -60,  r: 70,  y: 4 },   // 渔村
  { id: 'radar', x: 60,   z: -180, r: 55,  y: 42 },  // 雷达站
];

function smooth01(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 确定性 2D 值噪声，输出 [-1, 1]
function makeNoise2D(seed) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = base[i]; base[i] = base[j]; base[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];

  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) vals[i] = rand() * 2 - 1;

  function smooth(t) { return t * t * (3 - 2 * t); }

  return function noise2D(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = xi & 255, y0 = yi & 255;
    const v00 = vals[perm[perm[x0] + y0]];
    const v10 = vals[perm[perm[(x0 + 1) & 255] + y0]];
    const v01 = vals[perm[perm[x0] + ((y0 + 1) & 255)]];
    const v11 = vals[perm[perm[(x0 + 1) & 255] + ((y0 + 1) & 255)]];
    const u = smooth(xf), v = smooth(yf);
    const a = v00 + (v10 - v00) * u;
    const b = v01 + (v11 - v01) * u;
    return a + (b - a) * v;
  };
}

function fbm(noise2D, x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

export class Island {
  constructor(game) {
    this.game = game;
    this.waterY = 0;
    this.islandRadius = 700;   // 可玩岛屿半径（信息量，毒圈初始圈也是 700）
    this.worldSize = 1600;
    this.noise = makeNoise2D(SEED);
    this.chunks = new Map();

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    });

    // 夏日海岛配色（无雪）
    this._cGrass = new THREE.Color(0x5d8048);     // 葱绿
    this._cDry = new THREE.Color(0x8a9050);       // 干草斑块
    this._cRockA = new THREE.Color(0x7a766d);     // 岩石
    this._cRockB = new THREE.Color(0x6a665e);     // 岩石暗层
    this._cSand = new THREE.Color(0xcfc398);      // 沙滩
    this._cWet = new THREE.Color(0xa89970);       // 水线湿沙
    this._cSub = new THREE.Color(0x5e7261);       // 水下海床
    this._tmpColor = new THREE.Color();

    this.update(0);
  }

  // 纯解析高度：仅依赖坐标与固定种子，与区块加载状态无关。
  getHeight(x, z) {
    const n = this.noise;
    let h = fbm(n, x * 0.0018, z * 0.0018, 5) * 26 + 14;

    const r = Math.sqrt(x * x + z * z);

    // 中央山脊：仅在岛屿内陆生效
    const im = 1 - smooth01((r - RIDGE_FULL) / RIDGE_FADE);
    if (im > 0) {
      const ridge = 1 - Math.abs(fbm(n, x * 0.004 + 7, z * 0.004 + 13, 4));
      h += im * ridge * ridge * 38;
    }

    // 岛屿遮罩：smoothstep 衰减，r=780 处恰好压到 -8，之后继续缓降。
    const t = smooth01((r - FALL_START) / (FALL_END - FALL_START));
    if (t > 0) {
      let deep = -DEEP_Y;
      if (r > FALL_END) deep -= (r - FALL_END) * DEEP_SLOPE;
      h = h * (1 - t) + deep * t;
    }

    // POI 平整地块（在遮罩之后，保证地块高度精确等于 s.y）
    for (let i = 0; i < FLATTEN_SPOTS.length; i++) {
      const s = FLATTEN_SPOTS[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < s.r) {
        const f = smooth01((d - s.r * 0.55) / (s.r * 0.45));
        h = s.y + (h - s.y) * f;
      }
    }
    return h;
  }

  getSlope(x, z) {
    const e = 1.5;
    const gx = (this.getHeight(x + e, z) - this.getHeight(x - e, z)) / (2 * e);
    const gz = (this.getHeight(x, z + e) - this.getHeight(x, z - e)) / (2 * e);
    return Math.sqrt(gx * gx + gz * gz);
  }

  _vertexColor(wx, wz, y, slope) {
    const c = this._tmpColor;
    const n = this.noise;

    // 葱绿草地 + 宏观明暗变化
    const macro = n(wx * 0.002 + 311, wz * 0.002 + 157) * 0.5 + 0.5;
    c.copy(this._cGrass).multiplyScalar(0.88 + macro * 0.24);

    // 干草斑块
    const dn = n(wx * 0.012 + 811, wz * 0.012 + 277);
    const dryT = smooth01((dn - 0.18) / 0.34) * 0.85;
    if (dryT > 0) c.lerp(this._cDry, dryT);

    // 细碎噪点
    const speckle = n(wx * 0.15 + 87, wz * 0.15 + 43);
    c.multiplyScalar(1 + speckle * 0.06);

    // 陡坡岩石（含地层条带，避免水平直线）
    const rockT = smooth01((slope - 1.0) / 0.35);
    if (rockT > 0) {
      const strat = n(wx * 0.05 + 641, wz * 0.05 + 733) * 1.5;
      const band = ((Math.floor(y * 0.8 + strat) % 2) + 2) % 2;
      c.lerp(band === 0 ? this._cRockA : this._cRockB, rockT);
    }

    // 沙滩：y < 2.5 渐入
    const sandT = smooth01((2.5 - y) / 1.4);
    if (sandT > 0) c.lerp(this._cSand, sandT);

    // 水线湿沙带
    const wetT = smooth01((0.7 - y) / 1.1) * 0.8;
    if (wetT > 0) c.lerp(this._cWet, wetT);

    // 水下海床
    const subT = smooth01((this.waterY - 0.4 - y) / 3.0);
    if (subT > 0) c.lerp(this._cSub, subT);

    return c;
  }

  _buildChunk(cx, cz) {
    const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, RES, RES);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const ox = (cx + 0.5) * CHUNK;
    const oz = (cz + 0.5) * CHUNK;
    const half = CHUNK / 2;
    const step = CHUNK / RES;

    // 预采样高度网格（带 1 格边距），坡度用中心差分，省 4/5 的 getHeight 调用
    const N = RES + 3;
    const grid = new Float32Array(N * N);
    for (let iz = 0; iz < N; iz++) {
      const wz = oz - half + (iz - 1) * step;
      for (let ix = 0; ix < N; ix++) {
        grid[iz * N + ix] = this.getHeight(ox - half + (ix - 1) * step, wz);
      }
    }

    for (let i = 0; i < count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const ix = Math.round((lx + half) / step) + 1;
      const iz = Math.round((lz + half) / step) + 1;
      const y = grid[iz * N + ix];
      pos.setY(i, y);

      const gx = (grid[iz * N + ix + 1] - grid[iz * N + ix - 1]) / (2 * step);
      const gz = (grid[(iz + 1) * N + ix] - grid[(iz - 1) * N + ix]) / (2 * step);
      const slope = Math.sqrt(gx * gx + gz * gz);

      const c = this._vertexColor(ox + lx, oz + lz, y, slope);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    mesh.userData.cx = cx;
    mesh.userData.cz = cz;
    if (this.game.scene) this.game.scene.add(mesh);
    this.chunks.set(cx + ',' + cz, mesh);
  }

  // 区块流式加载：以相机 x/z 为中心（跳伞/飞机阶段玩家在高空，跟相机走）
  update(dt) {
    const cam = this.game.camera;
    const px = cam ? cam.position.x : 0;
    const pz = cam ? cam.position.z : 0;
    const ccx = Math.floor(px / CHUNK);
    const ccz = Math.floor(pz / CHUNK);

    let built = 0;
    for (let ring = 0; ring <= VIEW_RADIUS && built < BUILD_PER_FRAME; ring++) {
      for (let cx = ccx - ring; cx <= ccx + ring && built < BUILD_PER_FRAME; cx++) {
        for (let cz = ccz - ring; cz <= ccz + ring && built < BUILD_PER_FRAME; cz++) {
          if (Math.max(Math.abs(cx - ccx), Math.abs(cz - ccz)) !== ring) continue;
          if (!this.chunks.has(cx + ',' + cz)) {
            this._buildChunk(cx, cz);
            built++;
          }
        }
      }
    }

    for (const [key, mesh] of this.chunks) {
      const dx = Math.abs(mesh.userData.cx - ccx);
      const dz = Math.abs(mesh.userData.cz - ccz);
      if (Math.max(dx, dz) > VIEW_RADIUS + 1) {
        if (this.game.scene) this.game.scene.remove(mesh);
        mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }
}
