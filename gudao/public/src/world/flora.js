import * as THREE from 'three';
import { makeNoise2D, mulberry32, fbm } from '../core/noise.js';

// 植被散布：实例化松树 + 岩石（适配自 tianjie scatter，本作无草模块——性能预算让给 24 个骨骼角色）。
// 注意：树木与岩石【不做碰撞体】——不挡移动、不挡子弹（设计取舍，保持简单；掩体由 POI 建筑/道具承担）。

const REGION = 700;            // 可玩岛屿半径
const PINE_TARGET = 1800;
const ROCK_TARGET = 400;
const ROCK_LARGE_TARGET = 10;

// POI 排除圈：中心与 island.js 压平点一致，半径按规格（town 130 / base 120 / farm 100 / fish 80 / radar 65）
const POI_EXCLUSIONS = [
  { x: 80, z: 330, r: 130 },     // 海滨小镇
  { x: -260, z: -340, r: 120 },  // 军事基地
  { x: -380, z: 160, r: 100 },   // 农场
  { x: 430, z: -60, r: 80 },     // 渔村
  { x: 60, z: -180, r: 65 }      // 雷达站
];

function outsidePOIs(x, z, margin = 0) {
  for (let i = 0; i < POI_EXCLUSIONS.length; i++) {
    const e = POI_EXCLUSIONS[i];
    const dx = x - e.x;
    const dz = z - e.z;
    const rr = e.r + margin;
    if (dx * dx + dz * dz < rr * rr) return false;
  }
  return true;
}

export class Flora {
  constructor(game) {
    this.game = game;
    this.meshes = [];
    this.forestNoise = makeNoise2D(4243);
    this.rand = mulberry32(4244);
    this.buildPines();
    this.buildRocks();
    for (const m of this.meshes) game.scene.add(m);
  }

  // 每个 GLB 部件一个 InstancedMesh；实例矩阵 = 摆放 TRS × 部件相对根矩阵（rock GLB 内嵌 100x 节点缩放由 part.matrix 吸收）。
  buildInstancedParts(key, trsList) {
    const parts = this.game.assets.staticParts(key);
    const m = new THREE.Matrix4();
    for (const part of parts) {
      this._prepMaterial(part.material);
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, trsList.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      for (let i = 0; i < trsList.length; i++) {
        m.multiplyMatrices(trsList[i], part.matrix);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.meshes.push(mesh);
    }
  }

  // 嵌入贴图整体偏暗，色乘提亮一次（>1 合法）；按材质名区分叶/皮/石（材质被 staticParts 缓存共享，userData 防重复乘）。
  _prepMaterial(mat) {
    if (!mat.fog) {
      mat.fog = true;
      mat.needsUpdate = true;
    }
    if (mat.userData.tinted) return;
    mat.userData.tinted = true;
    if (mat.name === 'Leaves_Pine') mat.color.setRGB(1.45, 1.52, 1.3);        // 夏日岛屿：松针偏暖亮绿
    else if (mat.name === 'Bark_NormalTree') mat.color.setRGB(1.3, 1.3, 1.3);
    else if (mat.name === 'Stone') mat.color.multiplyScalar(1.2);             // env_rock_01 纯色 #888880
    else if (mat.name === 'Atlas') mat.color.multiplyScalar(1.15);            // env_rock_large 贴图
  }

  buildPines() {
    const island = this.game.island;
    const rand = this.rand;
    const variants = { pine1: [], pine2: [] };
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();

    let kept = 0;
    // 每轮固定抽 5 个随机数再拒绝，保证序列确定性（同种子同布局）
    for (let i = 0; i < 60000 && kept < PINE_TARGET; i++) {
      const x = (rand() * 2 - 1) * REGION;
      const z = (rand() * 2 - 1) * REGION;
      const s01 = rand();
      const yaw = rand() * Math.PI * 2;
      const v = rand();
      if (x * x + z * z > REGION * REGION) continue;
      // 森林噪声掩膜：成片簇生而非均匀撒点
      if (fbm(this.forestNoise, x * 0.002, z * 0.002, 3) <= 0.12) continue;
      if (!outsidePOIs(x, z)) continue;
      const y = island.getHeight(x, z);
      if (y <= 2.5 || y >= 50) continue;
      if (island.getSlope(x, z) >= 0.9) continue;
      kept++;
      const scale = 0.85 + s01 * 0.5;   // 原生 8.7/7.4m 高 → 7-12m 树
      e.set(0, yaw, 0);
      q.setFromEuler(e);
      p.set(x, y - 0.25, z);            // 略下沉防斜坡处露根
      sc.set(scale, scale, scale);
      variants[v < 0.5 ? 'pine1' : 'pine2'].push(new THREE.Matrix4().compose(p, q, sc));
    }

    for (const key of Object.keys(variants)) {
      if (variants[key].length) this.buildInstancedParts(key, variants[key]);
    }
  }

  buildRocks() {
    const island = this.game.island;
    const rand = this.rand;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();

    // 小石：env_rock_01 原生仅 0.6u，按规格放大 2-4x，整圆随机翻滚 + 按尺寸下沉埋地
    const small = [];
    let kept = 0;
    for (let i = 0; i < 30000 && kept < ROCK_TARGET; i++) {
      const x = (rand() * 2 - 1) * REGION;
      const z = (rand() * 2 - 1) * REGION;
      const s01 = rand();
      const rx = rand() * Math.PI * 2;
      const ry = rand() * Math.PI * 2;
      const rz = rand() * Math.PI * 2;
      const jx = 0.75 + rand() * 0.5;
      const jy = 0.75 + rand() * 0.5;
      const jz = 0.75 + rand() * 0.5;
      if (x * x + z * z > REGION * REGION) continue;
      if (!outsidePOIs(x, z)) continue;
      const y = island.getHeight(x, z);
      if (y <= -0.4 || y >= 55) continue;   // 允许少量礁石压在湿沙带
      kept++;
      const s = 2 + s01 * 2;
      e.set(rx, ry, rz);
      q.setFromEuler(e);
      p.set(x, y - 0.12 * s, z);
      sc.set(s * jx, s * jy, s * jz);
      small.push(new THREE.Matrix4().compose(p, q, sc));
    }
    this.buildInstancedParts('rock1', small);

    // 地标巨石：env_rock_large 原生 7.7u 宽，只绕 Y 转并下沉，彼此至少隔 90m 散开
    const larges = [];
    kept = 0;
    for (let i = 0; i < 20000 && kept < ROCK_LARGE_TARGET; i++) {
      const x = (rand() * 2 - 1) * REGION;
      const z = (rand() * 2 - 1) * REGION;
      const yaw = rand() * Math.PI * 2;
      const s01 = rand();
      const jx = 0.85 + rand() * 0.3;
      const jz = 0.85 + rand() * 0.3;
      if (x * x + z * z > (REGION - 40) * (REGION - 40)) continue;
      if (!outsidePOIs(x, z, 15)) continue;
      const y = island.getHeight(x, z);
      if (y <= 2 || y >= 45) continue;
      if (island.getSlope(x, z) >= 0.7) continue;
      let crowded = false;
      for (const o of larges) {
        const dx = x - o.x;
        const dz = z - o.z;
        if (dx * dx + dz * dz < 90 * 90) { crowded = true; break; }
      }
      if (crowded) continue;
      kept++;
      const base = 0.8 + s01 * 0.7;
      e.set(0, yaw, 0);
      q.setFromEuler(e);
      p.set(x, y - 0.4, z);
      sc.set(base * jx, base, base * jz);
      larges.push({ x, z, trs: new THREE.Matrix4().compose(p, q, sc) });
    }

    // 巨石数量少，逐块摆个体 Mesh
    const parts = this.game.assets.staticParts('rock_large');
    for (const lg of larges) {
      for (const part of parts) {
        this._prepMaterial(part.material);
        const mesh = new THREE.Mesh(part.geometry, part.material);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(lg.trs).multiply(part.matrix);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.meshes.push(mesh);
      }
    }
  }

  // 植被全静态（无草、无风场顶点动画），逐帧零开销；接口按约定保留。
  update(dt) {}
}
