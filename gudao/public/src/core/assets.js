import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const FILES = {
  swat: './assets/models/soldier_swat.glb',
  punk: './assets/models/soldier_punk.glb',
  worker: './assets/models/soldier_worker.glb',
  pistol: './assets/models/gun_pistol.glb',
  smg: './assets/models/gun_smg.glb',
  rifle: './assets/models/gun_rifle.glb',
  shotgun: './assets/models/gun_shotgun.glb',
  sniper: './assets/models/gun_sniper.glb',
  scope: './assets/models/mag_scope.glb',
  crate1: './assets/models/prop_crate_01.glb',
  crate2: './assets/models/prop_crate_02.glb',
  barrel: './assets/models/prop_barrel.glb',
  sandbag: './assets/models/prop_sandbag_wall.glb',
  tower: './assets/models/prop_watchtower.glb',
  plane: './assets/models/plane_an2.glb',
  pine1: './assets/models/env_pine_01.glb',
  pine2: './assets/models/env_pine_02.glb',
  rock1: './assets/models/env_rock_01.glb',
  rock_large: './assets/models/env_rock_large.glb'
};

const SOLDIER_KEYS = new Set(['swat', 'punk', 'worker']);
const SOLDIER_HEIGHT = 1.75;
const CLIP_PREFIX = 'CharacterArmature|';
const GUN_BONE = 'WristR';

// 枪械键集合（含独立瞄具 scope）。只有这些键在 getScene 里走 PBR 精修，
// 绝不波及 soldier / prop / plane / env 材质。
const GUN_KEYS = new Set(['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'scope']);
// 中段枪（rifle/smg）顶部加挂独立瞄具，显得"成套配装"。
const SCOPED_GUN_KEYS = new Set(['rifle', 'smg']);

// 按「材质名」精修所有枪械材质：在 exposure 0.5 / ACES 下拉开金属、聚合物、木托、镜片的层次。
// Quaternius 原始材质是统一 metalness 0.40 / roughness 0.415 的死板灰块，这里逐项重写。
// 颜色统一提亮一档（曝光 0.5 会再压暗），金属件给高 metalness 让其吃到太阳高光。
// envI = envMapIntensity：r160 下环境反射强度的逐材质开关（scene.environment 已在 main 装好）。
// 金属件给高 envI 让其吃到 IBL 反射出真实高光/层次；聚合物/木托给低 envI 保持哑光。
const GUN_MAT_PBR = {
  Metal: { color: 0x9aa0a6, metalness: 0.92, roughness: 0.28, envI: 1.5 },
  DarkMetal: { color: 0x55585e, metalness: 0.88, roughness: 0.36, envI: 1.25 },
  Black: { color: 0x34373b, metalness: 0.3, roughness: 0.5, envI: 0.8 },
  Black2: { color: 0x34373b, metalness: 0.3, roughness: 0.5, envI: 0.8 },
  Grey: { color: 0x6a6e73, metalness: 0.62, roughness: 0.42, envI: 1.1 },
  Green: { color: 0x5a6450, metalness: 0.1, roughness: 0.7, envI: 0.5 },
  Wood: { color: 0x7a5a3c, metalness: 0.0, roughness: 0.58, envI: 0.4 },
  DarkWood: { color: 0x5e4631, metalness: 0.0, roughness: 0.6, envI: 0.4 },
  // 镜片：低糙度 + 微蓝自发光 + 强 env 反射，读起来像通光的光学镜片而非黑塑料块
  Glass: { color: 0x0a1626, metalness: 0.2, roughness: 0.06, emissive: 0x1b3a6b, emissiveIntensity: 0.5, envI: 1.8 }
};

// 逐材质应用 PBR 表；名字缺失就跳过（鲁棒），写入后置 needsUpdate。
function refineGunMaterial(m) {
  if (!m || !m.name) return;
  const spec = GUN_MAT_PBR[m.name];
  if (!spec) return;
  if (m.color && spec.color != null) m.color.setHex(spec.color);
  if (spec.metalness != null && 'metalness' in m) m.metalness = spec.metalness;
  if (spec.roughness != null && 'roughness' in m) m.roughness = spec.roughness;
  if (spec.envI != null && 'envMapIntensity' in m) m.envMapIntensity = spec.envI;
  if (m.emissive) {
    m.emissive.setHex(spec.emissive != null ? spec.emissive : 0x000000);
    if ('emissiveIntensity' in m) m.emissiveIntensity = spec.emissive != null ? spec.emissiveIntensity : 0;
  }
  m.needsUpdate = true;
}

// 枪械挂载调参表（集成时肉眼微调）。
// 实测 WristR 骨骼坐标系（Idle_Gun_Pointing 瞄准姿态下）：+Y 沿手指/瞄准方向，+X 朝下，
// 所以 rot.z=+PI/2 把枪口 +X 转到骨骼 +Y（即角色前方），枪的 +Y 仍朝世界上方。
// pos 单位为米（attachGun 内按骨骼世界缩放换算成骨骼局部单位）；scale 为期望的世界缩放。
export const ATTACH_OFFSETS = {
  pistol: { pos: { x: 0.02, y: 0.05, z: 0 }, rot: { x: 0, y: 0, z: Math.PI / 2 }, scale: 0.13 },
  smg: { pos: { x: 0.02, y: 0.05, z: 0 }, rot: { x: 0, y: 0, z: Math.PI / 2 }, scale: 0.13 },
  rifle: { pos: { x: 0.02, y: 0.05, z: 0 }, rot: { x: 0, y: 0, z: Math.PI / 2 }, scale: 0.13 },
  shotgun: { pos: { x: 0.02, y: 0.05, z: 0 }, rot: { x: 0, y: 0, z: Math.PI / 2 }, scale: 0.13 },
  sniper: { pos: { x: 0.02, y: 0.05, z: 0 }, rot: { x: 0, y: 0, z: Math.PI / 2 }, scale: 0.13 }
};

function cloneMaterials(mesh) {
  if (Array.isArray(mesh.material)) {
    mesh.material = mesh.material.map((m) => m.clone());
  } else if (mesh.material) {
    mesh.material = mesh.material.clone();
  }
}

function forEachMaterial(mesh, fn) {
  if (Array.isArray(mesh.material)) {
    for (const m of mesh.material) fn(m);
  } else if (mesh.material) {
    fn(mesh.material);
  }
}

// root 自身局部坐标系下的几何包围盒（计入子节点的本地变换与 root.scale，
// 但不计入 root 自身的 position/rotation）。用于在被旋转挂载的枪上正确量取本地 +X/+Y 尺寸。
function localBox(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const tmp = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    m.multiplyMatrices(inv, o.matrixWorld);   // mesh -> root 局部
    tmp.copy(o.geometry.boundingBox).applyMatrix4(m);
    box.union(tmp);
  });
  return box;
}

// Quaternius soldier 的怪癖只在「静态几何」上：顶点数据是厘米 Z-up（bbox.z~182），
// 但 cm->m 与转轴修正全部烤在骨架与 inverse bind 矩阵里 —— 蒙皮渲染结果在任意姿态
// （含 rest pose）都是米制 Y-up 直立、脚底 y=0、约 1.82m 高（实测）。
// 因此不要再叠加 rotation.x=-PI/2 / x0.01 缩放（那会得到 1.7cm 的躺平模型）；
// 归一只需按「蒙皮顶点实测世界高度」缩放到 1.75m。
// 这里先把源场景摆到 Idle_Gun 第 0 帧（克隆体首次 play 前即持枪站姿）再采样测高。
// 注意必须用 updateMatrixWorld（走 SkinnedMesh 覆写刷新 bindMatrixInverse），
// updateWorldMatrix 不会刷新它，getVertexPosition 会退回原始厘米几何空间。
function measureSoldier(gltf) {
  const scene = gltf.scene;
  const idle = gltf.animations.find((a) => a.name === CLIP_PREFIX + 'Idle_Gun');
  if (idle) {
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(idle).play();
    mixer.update(0);
  }
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const count = o.geometry.attributes.position.count;
    for (let i = 0; i < count; i += 3) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      box.expandByPoint(v);
    }
  });
  if (box.isEmpty()) return { height: 1, feetY: 0 };
  return { height: Math.max(box.max.y - box.min.y, 0.001), feetY: box.min.y };
}

class Rig {
  constructor(root, model, animations, scale) {
    this.root = root;
    this.model = model;
    this.scale = scale;
    this.gun = null;
    this.gunKey = null;
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = new Map();
    for (const clip of animations) {
      const short = clip.name.includes('|') ? clip.name.slice(clip.name.lastIndexOf('|') + 1) : clip.name;
      this.clips.set(short, clip);
    }
    this._current = null;
    this._currentName = '';
    this._finishListener = null;
    this._warned = new Set();
  }

  get currentName() {
    return this._currentName;
  }

  play(name, opts = {}) {
    const { fade = 0.25, once = false, timeScale = 1, onDone } = opts;
    const clip = this.clips.get(name);
    if (!clip) {
      if (!this._warned.has(name)) {
        this._warned.add(name);
        console.warn(`[assets] 缺少动画片段: ${name}`);
      }
      // 片段缺失也要触发 onDone，否则等回调的调用方会永久卡死
      if (once && onDone) queueMicrotask(onDone);
      return null;
    }

    if (name === this._currentName && !once && this._current) {
      this._current.setEffectiveTimeScale(timeScale);
      return this._current;
    }

    // 被打断的 once 动作不再回调 onDone（淡出中的旧 action 播完仍会派发 finished）
    if (this._finishListener) {
      this.mixer.removeEventListener('finished', this._finishListener);
      this._finishListener = null;
    }

    const action = this.mixer.clipAction(clip);
    const prev = this._current;
    action.reset();
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    if (once) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      if (onDone) {
        const listener = (e) => {
          if (e.action !== action) return;
          this.mixer.removeEventListener('finished', listener);
          if (this._finishListener === listener) this._finishListener = null;
          onDone();
        };
        this._finishListener = listener;
        this.mixer.addEventListener('finished', listener);
      }
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }

    if (prev && prev !== action) prev.fadeOut(fade);
    action.fadeIn(fade);
    action.play();
    this._current = action;
    this._currentName = name;
    return action;
  }

  update(dt) {
    this.mixer.update(dt);
  }
}

export class AssetLib {
  constructor() {
    this._lib = {};
    this._partsCache = new Map();
  }

  async loadAll(onProgress) {
    const loader = new GLTFLoader();
    const entries = Object.entries(FILES);
    const total = entries.length;
    let done = 0;
    await Promise.all(entries.map(async ([key, url]) => {
      const gltf = await loader.loadAsync(url);
      const entry = { gltf };
      if (SOLDIER_KEYS.has(key)) {
        const m = measureSoldier(gltf);
        entry.nativeHeight = m.height;
        entry.feetY = m.feetY;
      }
      this._lib[key] = entry;
      done += 1;
      if (onProgress) onProgress(done, total);
    }));
  }

  _entry(key) {
    const entry = this._lib[key];
    if (!entry) throw new Error(`[assets] 未加载的资源: ${key}`);
    return entry;
  }

  // 仅 soldier：返回 Rig。root 是干净的 Group（位置/朝向由调用方控制），
  // 蒙皮渲染高度归一到 1.75m，脚底落在 root 原点 y=0，角色面朝 +Z。
  spawn(key) {
    const entry = this._entry(key);
    if (!SOLDIER_KEYS.has(key)) throw new Error(`[assets] spawn 仅用于 soldier，收到: ${key}`);

    const model = skeletonClone(entry.gltf.scene);
    const s = SOLDIER_HEIGHT / entry.nativeHeight;
    model.scale.setScalar(s);
    model.position.y = -entry.feetY * s;

    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      // 每实例独立材质：tintRig / 受击闪红不串台
      cloneMaterials(o);
    });

    const root = new THREE.Group();
    root.name = `rig_${key}`;
    root.add(model);
    return new Rig(root, model, entry.gltf.animations, s);
  }

  // 把枪挂到 WristR。骨骼世界缩放 ~100*rigScale（armature 烤了 x100），
  // 局部缩放/位移都按它换算，保证枪的世界尺寸 = ATTACH_OFFSETS.scale。
  attachGun(rig, gunKey) {
    const off = ATTACH_OFFSETS[gunKey];
    if (!off) throw new Error(`[assets] 无挂载配置的枪械: ${gunKey}`);
    this.removeGun(rig);

    const bone = rig.root.getObjectByName(GUN_BONE);
    if (!bone) {
      console.warn(`[assets] rig 缺少挂点骨骼: ${GUN_BONE}`);
      return null;
    }

    rig.root.updateMatrixWorld(true);
    const boneScale = bone.getWorldScale(new THREE.Vector3()).x || 1;
    const rootScale = rig.root.getWorldScale(new THREE.Vector3()).x || 1;
    const rel = boneScale / rootScale || 1;

    const gun = this.getScene(gunKey);
    gun.name = 'attached_gun';
    gun.scale.setScalar(off.scale / rel);
    gun.position.set(off.pos.x / rel, off.pos.y / rel, off.pos.z / rel);
    gun.rotation.set(off.rot.x, off.rot.y, off.rot.z);
    bone.add(gun);
    rig.gun = gun;
    rig.gunKey = gunKey;

    // 中段枪顶部加挂独立瞄具（sniper 自带整体镜，pistol/shotgun 不挂）。
    // 瞄具作为 gun 的子节点，跟枪一起被 removeGun 的子树移除覆盖。
    if (SCOPED_GUN_KEYS.has(gunKey)) this._mountScope(gun, gunKey);

    return gun;
  }

  // 把独立瞄具（key 'scope'）摆到枪机匣顶部导轨。在 gun 的局部模型空间里操作：
  // 枪管沿 +X（枪口约在 local x≈3.2），机匣上方为 +Y。瞄具按枪身原生尺寸缩放贴合，
  // 后镜片处加一颗自发光红点球（MeshBasic），ADS 时呈发光红点。缺 'scope' 资源则跳过。
  // 注意：gun 已挂到 WristR（带 rot.z=PI/2 等旋转），所以包围盒要在「各自局部坐标系」量，
  // 不能用世界系 setFromObject（旋转会让世界 AABB 的轴不对应模型本地 +X/+Y）。
  _mountScope(gun, gunKey) {
    if (!this._lib.scope) return; // 资源缺失保护
    let scope;
    try {
      scope = this.getScene('scope');
    } catch (e) {
      return;
    }
    scope.name = 'attached_scope';

    // 枪身在「gun 子节点空间」（即 getScene 原生模型空间，gun.scale 已被 localBox 剥离）下的包围盒。
    // 瞄具/红点都是 gun 的子节点，position 就用这个空间，无需再乘除 gun.scale。
    const gunBox = localBox(gun);
    const gunSize = gunBox.getSize(new THREE.Vector3());
    const gunLenLocal = gunSize.x || 6;  // 枪身沿本地 +X 的长度
    const gunHeiLocal = gunSize.y || 1.5; // 枪身沿本地 +Y 的高度

    // 瞄具在其自身局部坐标系下的包围盒（此时 scope.scale=1）
    const scBox = localBox(scope);
    const scSize = scBox.getSize(new THREE.Vector3());
    const scCenter = scBox.getCenter(new THREE.Vector3());
    const scLen = Math.max(scSize.x, scSize.y, scSize.z) || 1; // 镜筒方向（最长轴）

    // 瞄具镜筒长度约取枪身长度的 30%
    const scopeScale = (gunLenLocal * 0.3) / scLen;
    scope.scale.setScalar(scopeScale);

    // 先抵消瞄具原生偏心（几何中心移到原点），再平移到机匣中后段顶部
    scope.position.set(-scCenter.x * scopeScale, -scCenter.y * scopeScale, -scCenter.z * scopeScale);
    scope.position.x += gunLenLocal * 0.16;  // +X 略偏前（机匣中段）
    scope.position.y += gunHeiLocal * 0.55;  // +Y 抬到机匣上方
    gun.add(scope);

    // 后镜片红点：MeshBasic + toneMapped:false，不吃光/不被曝光压暗，始终发亮。
    // 目标半径 ~0.015 世界单位，按 gun 世界缩放换算到 gun 局部空间。
    const worldScale = gun.getWorldScale(new THREE.Vector3()).x || 1;
    const dotR = worldScale > 0 ? 0.015 / worldScale : 0.05;
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(dotR, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3322, toneMapped: false })
    );
    dot.name = 'scope_reddot';
    // 放在瞄具后端（射手侧，本地 -X）镜筒中心高度
    const scLenLocal = scLen * scopeScale;
    dot.position.set(scope.position.x - scLenLocal * 0.42, scope.position.y, scope.position.z);
    gun.add(dot);
  }

  removeGun(rig) {
    // 瞄具与红点都是 gun 的子节点，移除 gun 子树即一并移除，无需单独处理
    if (rig.gun && rig.gun.parent) rig.gun.parent.remove(rig.gun);
    rig.gun = null;
    rig.gunKey = null;
  }

  // 乘色给 soldier 身体材质上色（bot 多样性）。只动蒙皮网格，挂着的枪不受影响。
  tintRig(rig, hex) {
    const c = new THREE.Color(hex);
    rig.model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      forEachMaterial(o, (m) => {
        if (m.color) m.color.multiply(c);
      });
    });
  }

  // 道具/飞机等静态模型的独立克隆（材质独立，便于自由改色/做发光）。
  // 若 key 属于枪械（含 scope），克隆后逐材质走 PBR 精修，让金属/聚合物/木托/镜片分层。
  getScene(key) {
    const entry = this._entry(key);
    const scene = entry.gltf.scene.clone(true);
    const refine = GUN_KEYS.has(key);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      cloneMaterials(o);
      if (refine) forEachMaterial(o, refineGunMaterial);
    });
    return scene;
  }

  // 实例化用：{geometry, material, matrix} 列表（共享源几何/材质，勿修改）
  staticParts(key) {
    if (this._partsCache.has(key)) return this._partsCache.get(key);
    const entry = this._entry(key);

    const scene = entry.gltf.scene;
    scene.updateWorldMatrix(true, true);
    const parts = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      parts.push({
        geometry: o.geometry,
        material: o.material,
        matrix: o.matrixWorld.clone()
      });
    });
    this._partsCache.set(key, parts);
    return parts;
  }
}
