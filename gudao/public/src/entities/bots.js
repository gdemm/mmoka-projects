import * as THREE from 'three';
import { GUN_DB } from '../combat/guns.js';

// === 23 个 AI 机器人 ===
// 生命周期：plane(机上隐藏) -> falling(自由落体) -> chute(开伞) -> loot(搜物资) ->
//           roam(游走) / engage(交战) / heal(治疗) / zonerun(跑毒) / flee(无枪逃跑) -> dead
//
// 设计说明（按规格固定）：
// - bot 不捡地面物资：装备在 LOOT 阶段按落点 POI 品质用计时器“搜”出来（loot.js 的地面物品只服务玩家）
// - bot 死亡不掉落任何物品（保持简单）
// - 子弹无限（ammoInf=true），单发命中由 guns.botShot 内部按命中率掷骰（含距离衰减/玩家移动减免）
// - 交战必须可战胜：首见 0.45-0.9s 反应延迟 + 3-7 发点射后 0.6-1.2s 停顿 + 持续侧移走位
// - 双方都距玩家 >250m 的 bot 对枪走统计学结算（每 2-4s 掷骰 12-18% 命中），击杀照常进播报
// - 距玩家 >250m 的 rig 动画混合器降到 1/4 帧率（dt 累积补偿，动画不变慢）
//
// 与 dropphase 的接口：
// - 生成时每个 bot 已带按 POI 品质加权 + 分散上限的默认 bot.poi / bot.dropPoint；
//   drop.assignBots 可覆写 bot.poi（poi 对象或 id 字符串均可）并写 bot.jumpT（沿航线秒数，初始 -1），
//   实际落点在离机瞬间按当时的 bot.poi 重新散布
// - 到跳点时调用 bots.jumpBot(bot, planePos, planeVel)（bot.jumpFromPlane(pos, vel) 等价）
// - 航线结束可调 bots.ejectAll(pos, vel) 一次性弹出所有未离机者
// - 兜底：进入 'playing' 6 秒后（或 drop.planeDone 为真）仍在机上的 bot 自动空投到各自目标点上空

const BOT_NAMES = [
  '夜枭', '毒蛇', '苍狼', '猎鹰', '幽灵', '刀锋', '雪豹', '沙鹰',
  '黑曼巴', '狂狼', '秃鹫', '银狐', '野猪王', '鬼手', '远山', '铁壁',
  '疾风', '枯叶', '红隼', '灰熊', '蝰蛇', '孤鸿', '寒鸦',
];

const MODEL_KEYS = ['swat', 'punk', 'worker'];

// 防弹衣减伤倍率（与玩家一致；毒圈伤害同样吃减伤，保持双方规则对称）
const VEST_MULT = [1, 0.75, 0.6, 0.45];

// LOOT 阶段按品质“搜”装备的概率表
const GEAR_TABLE = {
  1: { guns: ['pistol', 'smg', 'shotgun'], vestTier: 1, vestProb: 0.28, healProb: 0.35 },
  2: { guns: ['smg', 'shotgun', 'rifle', 'rifle'], vestTier: 2, vestProb: 0.36, healProb: 0.42 },
  3: { guns: ['rifle', 'rifle', 'sniper'], vestTier: 3, vestProb: 0.46, healProb: 0.5 },
};

// 交战距离带 [想拉开的最近距离, 想保持的最远距离]
const ENGAGE_BAND = {
  pistol: [8, 32], smg: [6, 26], rifle: [10, 55], shotgun: [4, 14], sniper: [25, 85],
};

// 速度（略低于玩家疾跑 7.6，玩家拉开距离可以逃走）
const SPD_LOOT = 2.6;
const SPD_WALK = 3.4;
const SPD_RUN = 6.4;
const SPD_STRAFE = 4.6;
const SPD_FLEE = 7.0;
const SPD_ZONE = 7.2;

const SCAN_RANGE = 95;
const SCAN_RANGE_LOOT = 50; // 搜物资时只对近身威胁反应，开局对枪不至于乱成一锅粥
const LOSE_SIGHT_SEC = 4;
const FAR_DIST = 250;
const ISLAND_LIMIT = 740;

// 每个 POI 的落点容量上限（保证分散），按品质索引
const DROP_CAP = { 1: 4, 2: 6, 3: 7 };

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _prev = new THREE.Vector3();

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function angLerp(a, b, t) { return a + angDiff(b, a) * t; }

function burstSize() {
  // 按规格统一 3-7 发；慢射速枪（狙/霰弹）由 rpm 节流，实际节奏自然稀疏，
  // 且避免“1 发短点射”绕过 rpm（新点射 shotT=0 立即开火，间隔只剩 0.6-1.2s 停顿）
  return 3 + ((Math.random() * 5) | 0);
}

export class Bots {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.playT = 0;       // 进入 playing 后累计秒数（机上 bot 兜底弹射用）
    this._frame = 0;      // 动画 LOD 帧计数
    this._canopyGeo = null;
    this._canopyMats = null;
    this._lineGeo = null;
    this._lineMat = null;
    this._spawnAll();
  }

  // ---------- 生成 ----------

  _spawnAll() {
    const counts = {};
    for (let i = 0; i < BOT_NAMES.length; i++) this._spawnBot(i, counts);
  }

  _spawnBot(i, counts) {
    const g = this.game;
    const key = MODEL_KEYS[(Math.random() * MODEL_KEYS.length) | 0];
    const rig = g.assets.spawn(key);
    // 色相抖动：乘色接近白色、带轻微色偏，三套模型混出 23 个不同的兵
    const tint = new THREE.Color().setHSL(Math.random(), 0.22 + Math.random() * 0.16, 0.8 + Math.random() * 0.12);
    g.assets.tintRig(rig, tint.getHex());

    const group = new THREE.Group();
    group.name = 'bot_' + BOT_NAMES[i];
    group.add(rig.root);
    group.visible = false;
    group.position.set(0, 400, 0);
    g.scene.add(group);

    const bot = {
      id: i + 1,
      name: BOT_NAMES[i],
      group,
      pos: group.position,
      yaw: Math.random() * Math.PI * 2,
      hp: 100, maxHp: 100,
      alive: true,
      vest: 0,
      gun: null,            // GUN_DB key，LOOT 阶段第一个 tick 必给枪
      ammoInf: true,
      state: 'plane',
      poi: null,            // dropphase 可覆写（对象或 id 字符串）
      jumpT: -1,            // dropphase 写入：沿航线的离机秒数
      gearQ: 1,
      dropPoint: new THREE.Vector3(),
      healsLeft: 0,
      modelKey: key,
      rig,
      mats: [],
      // 空降
      vel: new THREE.Vector3(),
      chuteH: 95 + Math.random() * 45,
      descent: 7.8 + Math.random() * 1.6,
      canopy: null,
      swayT: Math.random() * 10,
      // 搜物资
      lootT: 0, gearT: 0, lootTarget: null, lootPauseT: 0,
      // 游走
      waypoint: null, wpT: 0, roamPauseT: 0,
      // 交战
      engage: null,
      sinceEngage: 99,
      scanT: Math.random() * 0.5,
      firingVis: 0,
      statT: 0,
      // 治疗 / 逃跑
      healT: 0,
      fleeT: 0,
      fleeFrom: new THREE.Vector3(),
      // 动画 / 受击
      animLock: 0, hitGate: 0, flashT: 0, animAcc: 0,
      // 尸体
      deadT: 0, fading: false, removed: false,
    };
    bot.takeDamage = (dmg, killerName, weaponName) => this._takeDamage(bot, dmg, killerName, weaponName);
    bot.jumpFromPlane = (pos, vel) => this._eject(bot, pos, vel);

    this._collectMats(bot);
    group.rotation.y = bot.yaw;
    rig.play('Idle_Gun');
    rig.update(Math.random() * 1.5);

    this._assignDefaultDrop(bot, counts);
    this.list.push(bot);
    return bot;
  }

  // 受击红闪要恢复的材质基准；非蒙皮材质（挂枪）补克隆避免红闪串台
  _collectMats(bot) {
    bot.mats = [];
    bot.rig.root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (!o.isSkinnedMesh && !o.userData.botMatCloned) {
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
        o.userData.botMatCloned = true;
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.emissive) bot.mats.push({ m, e: m.emissive.getHex(), i: m.emissiveIntensity });
      }
    });
  }

  // 默认落点：按品质加权选 POI（带分散上限），15% 野区
  _assignDefaultDrop(bot, counts) {
    const pois = this.game.poi.pois;
    if (Math.random() < 0.15 || !pois || !pois.length) {
      bot.poi = null;
      this._wildDropPoint(bot.dropPoint);
      return;
    }
    let chosen = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      let total = 0;
      for (const p of pois) total += Math.pow(p.quality, 1.6);
      let r = Math.random() * total;
      for (const p of pois) {
        r -= Math.pow(p.quality, 1.6);
        if (r <= 0) { chosen = p; break; }
      }
      if (!chosen) chosen = pois[pois.length - 1];
      const cap = DROP_CAP[chosen.quality] || 5;
      if ((counts[chosen.id] || 0) < cap) break;
      chosen = null;
    }
    if (!chosen) {
      bot.poi = null;
      this._wildDropPoint(bot.dropPoint);
      return;
    }
    counts[chosen.id] = (counts[chosen.id] || 0) + 1;
    bot.poi = chosen;
    this._scatterLanding(chosen, bot.dropPoint);
  }

  _wildDropPoint(out) {
    const island = this.game.island;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 120 + Math.random() * 380;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (island.getHeight(x, z) > 2) { out.set(x, 0, z); return out; }
    }
    out.set(80, 0, 330); // 兜底：小镇
    return out;
  }

  _scatterLanding(poi, out) {
    const island = this.game.island;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (15 + Math.random() * 40) * (1 - i * 0.1); // 失败逐步向中心收
      const x = poi.center.x + Math.cos(a) * r;
      const z = poi.center.z + Math.sin(a) * r;
      if (island.getHeight(x, z) > 1) { out.set(x, 0, z); return out; }
    }
    out.set(poi.center.x, 0, poi.center.z);
    return out;
  }

  _resolvePoi(bot) {
    const p = bot.poi;
    if (!p) return null;
    if (typeof p === 'string') {
      const pois = this.game.poi.pois;
      for (const q of pois) if (q.id === p) return q;
      return null;
    }
    return p.center ? p : null;
  }

  // ---------- 空降接口 ----------

  jumpBot(bot, pos, vel) { this._eject(bot, pos, vel); }

  ejectAll(pos, vel) {
    for (const bot of this.list) {
      if (bot.state === 'plane') this._eject(bot, pos, vel);
    }
  }

  _eject(bot, pos, vel) {
    if (bot.state !== 'plane' || !bot.alive) return;
    const g = this.game;
    // 离机瞬间按当时的 bot.poi（dropphase 可能已覆写）确定真实落点与物资品质
    const poi = this._resolvePoi(bot);
    if (poi) {
      this._scatterLanding(poi, bot.dropPoint);
      bot.gearQ = poi.quality;
      bot.poi = poi;
    } else {
      bot.gearQ = 1;
      if (bot.dropPoint.lengthSq() < 1) this._wildDropPoint(bot.dropPoint);
    }
    if (pos) {
      bot.pos.copy(pos);
      // 抱团跳的轻微错位
      bot.pos.x += (Math.random() - 0.5) * 6;
      bot.pos.z += (Math.random() - 0.5) * 6;
    } else {
      bot.pos.set(bot.dropPoint.x, g.island.getHeight(bot.dropPoint.x, bot.dropPoint.z) + 330, bot.dropPoint.z);
    }
    if (vel) {
      bot.vel.set(vel.x || 0, 0, vel.z || 0);
      const hs = Math.hypot(bot.vel.x, bot.vel.z);
      if (hs > 25) bot.vel.multiplyScalar(25 / hs);
    } else {
      bot.vel.set(0, 0, 0);
    }
    bot.vel.y = Math.min(0, (vel && typeof vel.y === 'number') ? vel.y : 0);
    bot.state = 'falling';
    bot.group.visible = true;
    bot.animLock = 0;
    bot.rig.play('Idle_Neutral', { fade: 0.1 });
  }

  // ---------- 降落伞（程序化：半球伞衣 + 6 根伞绳）----------

  _makeCanopy() {
    if (!this._canopyGeo) {
      this._canopyGeo = new THREE.SphereGeometry(2.55, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
      this._canopyMats = [0xd8743b, 0x3b82d8, 0x3bb273, 0xd8b23b, 0xb05ad0].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
      );
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * 2.45, 5.1, Math.sin(a) * 2.45));
        pts.push(new THREE.Vector3(Math.cos(a) * 0.22, 1.45, Math.sin(a) * 0.22));
      }
      this._lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      this._lineMat = new THREE.LineBasicMaterial({ color: 0xcfcfcf });
    }
    const grp = new THREE.Group();
    const canopy = new THREE.Mesh(this._canopyGeo, this._canopyMats[(Math.random() * this._canopyMats.length) | 0]);
    canopy.scale.set(1, 0.55, 1);
    canopy.position.y = 5.1;
    grp.add(canopy);
    grp.add(new THREE.LineSegments(this._lineGeo, this._lineMat));
    return grp;
  }

  _openChute(bot) {
    bot.state = 'chute';
    bot.canopy = this._makeCanopy();
    bot.group.add(bot.canopy);
    bot.rig.play('Idle_Gun', { fade: 0.3 });
  }

  _removeCanopy(bot) {
    if (bot.canopy) {
      bot.group.remove(bot.canopy);
      bot.canopy = null;
    }
  }

  // ---------- 空降阶段更新 ----------

  _updateFalling(bot, dt) {
    const g = this.game;
    // 水平转向落点，垂直加速到极限 48
    const dx = bot.dropPoint.x - bot.pos.x;
    const dz = bot.dropPoint.z - bot.pos.z;
    const distXZ = Math.hypot(dx, dz);
    if (distXZ > 0.5) {
      const want = Math.min(26, 6 + distXZ * 0.25);
      _v1.set((dx / distXZ) * want, 0, (dz / distXZ) * want);
    } else {
      _v1.set(0, 0, 0);
    }
    const k = 1 - Math.exp(-1.3 * dt);
    bot.vel.x += (_v1.x - bot.vel.x) * k;
    bot.vel.z += (_v1.z - bot.vel.z) * k;
    bot.vel.y = Math.max(-48, bot.vel.y - 30 * dt);
    bot.pos.addScaledVector(bot.vel, dt);
    this._faceVel(bot, dt);

    const ground = g.island.getHeight(bot.pos.x, bot.pos.z);
    const h = bot.pos.y - ground;
    if (h <= bot.chuteH) this._openChute(bot);
    if (h <= 0.3) this._landBot(bot, ground); // 极端地形保护
  }

  _updateChute(bot, dt) {
    const g = this.game;
    const dx = bot.dropPoint.x - bot.pos.x;
    const dz = bot.dropPoint.z - bot.pos.z;
    const distXZ = Math.hypot(dx, dz);
    if (distXZ > 0.5) {
      const want = Math.min(9.5, distXZ * 0.5);
      _v1.set((dx / distXZ) * want, 0, (dz / distXZ) * want);
    } else {
      _v1.set(0, 0, 0);
    }
    const k = 1 - Math.exp(-2 * dt);
    bot.vel.x += (_v1.x - bot.vel.x) * k;
    bot.vel.z += (_v1.z - bot.vel.z) * k;
    bot.vel.y += (-bot.descent - bot.vel.y) * (1 - Math.exp(-3 * dt));
    bot.pos.addScaledVector(bot.vel, dt);
    this._faceVel(bot, dt);

    // 伞衣摆动
    bot.swayT += dt;
    if (bot.canopy) {
      bot.canopy.rotation.x = Math.sin(bot.swayT * 1.7) * 0.07;
      bot.canopy.rotation.z = Math.cos(bot.swayT * 1.3) * 0.07;
    }

    const ground = g.island.getHeight(bot.pos.x, bot.pos.z);
    if (bot.pos.y - ground <= 0.25) this._landBot(bot, ground);
  }

  _faceVel(bot, dt) {
    const hs = Math.hypot(bot.vel.x, bot.vel.z);
    if (hs > 1) {
      bot.yaw = angLerp(bot.yaw, Math.atan2(bot.vel.x, bot.vel.z), 1 - Math.exp(-4 * dt));
      bot.group.rotation.y = bot.yaw;
    }
  }

  _landBot(bot, ground) {
    bot.pos.y = Math.max(ground, -0.3);
    bot.vel.set(0, 0, 0);
    this._removeCanopy(bot);
    bot.state = 'loot';
    bot.lootT = 18 + Math.random() * 22;
    bot.gearT = 2.5 + Math.random() * 2.5;
    bot.lootTarget = null;
    bot.lootPauseT = 0;
    this._once(bot, 'Roll', 0.9); // 落地翻滚
  }

  // ---------- LOOT：按品质计时器“搜”装备 ----------

  _gearTick(bot) {
    const t = GEAR_TABLE[bot.gearQ] || GEAR_TABLE[1];
    if (!bot.gun) {
      // 首个 tick 必给枪
      this._equipGun(bot, t.guns[(Math.random() * t.guns.length) | 0]);
    } else {
      const cand = t.guns[(Math.random() * t.guns.length) | 0];
      const cur = GUN_DB[bot.gun] ? GUN_DB[bot.gun].rarity : 0;
      const next = GUN_DB[cand] ? GUN_DB[cand].rarity : 0;
      if (next > cur && Math.random() < 0.65) this._equipGun(bot, cand);
    }
    if (Math.random() < t.vestProb) bot.vest = Math.max(bot.vest, t.vestTier);
    if (Math.random() < t.healProb) bot.healsLeft = Math.min(2, bot.healsLeft + 1);
  }

  _equipGun(bot, key) {
    if (bot.gun === key || !GUN_DB[key]) return;
    const g = this.game;
    if (bot.gun) g.assets.removeGun(bot.rig);
    g.assets.attachGun(bot.rig, key);
    bot.gun = key;
    this._collectMats(bot); // 新枪材质并入红闪集合（内部已防重复克隆）
  }

  _updateLoot(bot, dt, distP) {
    bot.gearT -= dt;
    if (bot.gearT <= 0) {
      bot.gearT = 5 + Math.random() * 3;
      this._gearTick(bot);
    }
    bot.lootT -= dt;
    if (bot.lootT <= 0) {
      if (!bot.gun) this._gearTick(bot); // 离开前保证有枪
      bot.state = 'roam';
      bot.waypoint = null;
      return;
    }
    // 在落点附近的“物资点”间走走停停
    let speed = 0;
    if (bot.lootPauseT > 0) {
      bot.lootPauseT -= dt;
    } else {
      if (!bot.lootTarget) {
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 22;
        bot.lootTarget = {
          x: bot.dropPoint.x + Math.cos(a) * r,
          z: bot.dropPoint.z + Math.sin(a) * r,
        };
      }
      const remain = this._moveToward(bot, bot.lootTarget.x, bot.lootTarget.z, SPD_LOOT, dt);
      speed = SPD_LOOT;
      if (remain < 1.2) {
        bot.lootTarget = null;
        bot.lootPauseT = 1.5 + Math.random() * 2;
        speed = 0;
      }
    }
    this._locoGround(bot, speed, false);
    this._tryScan(bot, dt, distP);
    this._maybeHeal(bot);
  }

  // ---------- ROAM：65% 偏向毒圈目标中心 ----------

  _pickRoam(bot) {
    const g = this.game;
    let tx = 0, tz = 0, ok = false;
    for (let i = 0; i < 6; i++) {
      if (Math.random() < 0.65 && g.zone) {
        const c = this._zXZ(g.zone.targetCenter || g.zone.currentCenter);
        const r = (g.zone.targetR || g.zone.currentR || 600) * 0.85;
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * r;
        tx = c.x + Math.cos(a) * rr;
        tz = c.z + Math.sin(a) * rr;
      } else {
        const a = Math.random() * Math.PI * 2;
        const rr = 30 + Math.random() * 90;
        tx = bot.pos.x + Math.cos(a) * rr;
        tz = bot.pos.z + Math.sin(a) * rr;
      }
      if (Math.hypot(tx, tz) < 700 && g.island.getHeight(tx, tz) > 1.2) { ok = true; break; }
    }
    if (!ok) { tx = 0; tz = 0; } // 兜底岛心
    bot.waypoint = { x: tx, z: tz };
    bot.wpT = 30;
  }

  _updateRoam(bot, dt, distP) {
    if (bot.roamPauseT > 0) {
      bot.roamPauseT -= dt;
      this._locoGround(bot, 0, false);
      this._tryScan(bot, dt, distP);
      this._maybeHeal(bot);
      return;
    }
    if (!bot.waypoint) this._pickRoam(bot);
    bot.wpT -= dt;
    const wp = bot.waypoint;
    const remain = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);
    const speed = remain > 55 ? SPD_RUN : SPD_WALK;
    this._moveToward(bot, wp.x, wp.z, speed, dt);
    if (remain < 3 || bot.wpT <= 0) {
      bot.waypoint = null;
      bot.roamPauseT = 1 + Math.random() * 2.5;
    }
    this._locoGround(bot, speed, false);
    this._tryScan(bot, dt, distP);
    this._maybeHeal(bot);
  }

  // ---------- 跑毒（最高优先级）----------

  _zXZ(c) {
    if (!c) return { x: 0, z: 0 };
    return {
      x: c.x !== undefined ? c.x : 0,
      z: c.z !== undefined ? c.z : (c.y !== undefined ? c.y : 0),
    };
  }

  _zoneActive() {
    const z = this.game.zone;
    return !!(z && z.mode && z.mode !== 'idle');
  }

  _outsideZone(bot) {
    const z = this.game.zone;
    if (!z || !z.isOutside || !this._zoneActive()) return false;
    return z.isOutside(bot.pos);
  }

  _updateZoneRun(bot, dt, distP) {
    const g = this.game;
    const z = g.zone;
    const c = this._zXZ(z ? z.currentCenter : null);
    const r = z && z.currentR ? z.currentR : 600;
    // 目标：当前圈内 55% 半径处（沿自己与圈心连线）
    const dx = bot.pos.x - c.x;
    const dz = bot.pos.z - c.z;
    const d = Math.hypot(dx, dz) || 1;
    const tx = c.x + (dx / d) * r * 0.55;
    const tz = c.z + (dz / d) * r * 0.55;
    this._moveToward(bot, tx, tz, SPD_ZONE, dt);
    this._locoGround(bot, SPD_ZONE, false);
    if (d < r * 0.85) {
      bot.state = 'roam';
      bot.waypoint = null;
    }
  }

  // ---------- 治疗 ----------

  _maybeHeal(bot) {
    if (bot.hp < 35 && bot.healsLeft > 0 && bot.sinceEngage > 4 && bot.healT <= 0) {
      bot.state = 'heal';
      bot.healT = 2.8;
    }
  }

  _updateHeal(bot, dt) {
    bot.healT -= dt;
    this._locoGround(bot, 0, false);
    if (bot.healT <= 0) {
      bot.healT = 0;
      bot.healsLeft -= 1;
      bot.hp = Math.min(bot.maxHp, bot.hp + 55);
      bot.state = 'roam';
      bot.waypoint = null;
    }
  }

  // ---------- 无枪逃跑 ----------

  _updateFlee(bot, dt, distP) {
    bot.fleeT -= dt;
    // 边逃边摸装备（在自己 POI 附近抱头鼠窜时顺手抓东西）
    bot.gearT -= dt;
    if (bot.gearT <= 0) {
      bot.gearT = 5 + Math.random() * 3;
      this._gearTick(bot);
    }
    const dx = bot.pos.x - bot.fleeFrom.x;
    const dz = bot.pos.z - bot.fleeFrom.z;
    const d = Math.hypot(dx, dz) || 1;
    let tx = bot.pos.x + (dx / d) * 40;
    let tz = bot.pos.z + (dz / d) * 40;
    // 不要逃出岛或逃进海
    if (Math.hypot(tx, tz) > 680 || this.game.island.getHeight(tx, tz) < 1) {
      tx = bot.pos.x - (dx / d) * 30 + (Math.random() - 0.5) * 30;
      tz = bot.pos.z - (dz / d) * 30 + (Math.random() - 0.5) * 30;
    }
    this._moveToward(bot, tx, tz, SPD_FLEE, dt);
    this._locoGround(bot, SPD_FLEE, false);
    if (bot.fleeT <= 0) {
      bot.state = bot.lootT > 0 ? 'loot' : 'roam';
      bot.lootTarget = null;
      bot.waypoint = null;
    }
  }

  // ---------- 交战 ----------

  _targetAlive(target, isPlayer) {
    const g = this.game;
    if (isPlayer) return g.state === 'playing' && g.player && g.player.hp > 0;
    return !!(target && target.alive);
  }

  _targetPos(target, isPlayer) {
    return isPlayer ? this.game.player.pos : target.pos;
  }

  _targetable(b) {
    return b.alive && b.state !== 'plane' && b.state !== 'falling' && b.state !== 'chute';
  }

  // 视线：先建筑 AABB 段测，再地形 3 点采样
  _hasLOS(bot, tp) {
    const g = this.game;
    _v1.set(bot.pos.x, bot.pos.y + 1.55, bot.pos.z);
    _v2.set(tp.x, tp.y + 1.25, tp.z);
    if (g.poi.raycastBlocked(_v1, _v2)) return false;
    for (let i = 1; i <= 3; i++) {
      const t = i * 0.25;
      const x = _v1.x + (_v2.x - _v1.x) * t;
      const y = _v1.y + (_v2.y - _v1.y) * t;
      const z = _v1.z + (_v2.z - _v1.z) * t;
      if (g.island.getHeight(x, z) > y - 0.25) return false;
    }
    return true;
  }

  // 2Hz 扫描（各 bot 错相位）：最近的可见敌人 -> ENGAGE
  _tryScan(bot, dt, distP) {
    if (!bot.gun) return; // 没枪不主动找架打
    bot.scanT -= dt;
    if (bot.scanT > 0) return;
    bot.scanT = 0.5;
    const target = this._findTarget(bot, distP);
    if (target) this._startEngage(bot, target.obj, target.isPlayer);
  }

  _findTarget(bot, distP) {
    const g = this.game;
    const range = bot.state === 'loot' ? SCAN_RANGE_LOOT : SCAN_RANGE;
    const cands = [];
    if (g.state === 'playing' && g.player && g.player.hp > 0 && distP <= range) {
      cands.push({ obj: g.player, isPlayer: true, d: distP });
    }
    for (const other of this.list) {
      if (other === bot || !this._targetable(other)) continue;
      const d = Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z);
      if (d <= range) cands.push({ obj: other, isPlayer: false, d });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.d - b.d);
    const n = Math.min(3, cands.length); // 最多对最近 3 个做视线检测
    for (let i = 0; i < n; i++) {
      const c = cands[i];
      if (this._hasLOS(bot, this._targetPos(c.obj, c.isPlayer))) return c;
    }
    return null;
  }

  _startEngage(bot, targetObj, isPlayer) {
    bot.state = 'engage';
    bot.engage = {
      target: targetObj,
      isPlayer,
      reactT: 0.45 + Math.random() * 0.45, // 首见反应延迟（强制，bot 不许秒枪）
      lostT: 0,
      losT: 0,
      hasLOS: true,
      burstLeft: 0,
      burstPause: 0.15 + Math.random() * 0.3,
      shotT: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeT: 1.2 + Math.random() * 1.3,
      statT: 2 + Math.random() * 2,
    };
    bot.sinceEngage = 0;
  }

  _updateEngage(bot, dt, distP) {
    const g = this.game;
    const e = bot.engage;
    bot.sinceEngage = 0;
    if (!e || !this._targetAlive(e.target, e.isPlayer)) {
      bot.engage = null;
      bot.state = 'roam';
      bot.waypoint = null;
      return;
    }
    const tp = this._targetPos(e.target, e.isPlayer);
    const dx = tp.x - bot.pos.x;
    const dz = tp.z - bot.pos.z;
    const dist = Math.hypot(dx, dz);

    // 周期性重测视线
    e.losT -= dt;
    if (e.losT <= 0) {
      e.losT = 0.4;
      e.hasLOS = dist < 130 && this._hasLOS(bot, tp);
    }
    if (e.hasLOS) {
      e.lostT = 0;
    } else {
      e.lostT += dt;
      if (e.lostT > LOSE_SIGHT_SEC) {
        bot.engage = null;
        bot.state = 'roam';
        bot.waypoint = null;
        return;
      }
    }

    // 面向目标
    bot.yaw = angLerp(bot.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));
    bot.group.rotation.y = bot.yaw;

    // 走位：垂直于目标方向侧移，按距离带前后修正
    const gun = GUN_DB[bot.gun];
    const band = ENGAGE_BAND[bot.gun] || [8, 40];
    e.strafeT -= dt;
    if (e.strafeT <= 0) {
      e.strafeT = 1.2 + Math.random() * 1.3;
      e.strafeDir = -e.strafeDir;
    }
    let fwd = 0;
    if (dist > band[1]) fwd = 1;
    else if (dist < band[0]) fwd = -0.7;
    const fx = dx / (dist || 1), fz = dz / (dist || 1);
    const rx = fz, rz = -fx; // 目标方向的右手垂线
    let mx = fx * fwd + rx * e.strafeDir;
    let mz = fz * fwd + rz * e.strafeDir;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const speed = (fwd === 1 && dist > band[1] * 1.6) ? SPD_RUN : SPD_STRAFE;
    this._moveBy(bot, mx * speed, mz * speed, dt);

    // 开火
    const bothFar = !e.isPlayer && distP > FAR_DIST && this._distToPlayer(tp) > FAR_DIST;
    if (bothFar) {
      // 远处统计学结算：每 2-4s 掷一次，12-18% 命中，命中按 2-4 发伤害结算
      e.statT -= dt;
      if (e.statT <= 0) {
        e.statT = 2 + Math.random() * 2;
        if (g.audio && g.audio.shotAt && distP < 600) g.audio.shotAt(bot.gun, distP);
        if (Math.random() < 0.12 + Math.random() * 0.06 && gun) {
          const dmg = gun.dmg * (2 + Math.random() * 2);
          e.target.takeDamage(dmg, bot.name, gun.name);
        }
      }
    } else if (e.hasLOS && gun) {
      e.reactT -= dt;
      const fireMax = Math.max(25, Math.min(SCAN_RANGE, gun.range * 1.3));
      if (e.reactT <= 0 && dist <= fireMax) {
        if (e.burstLeft > 0) {
          e.shotT -= dt;
          if (e.shotT <= 0) {
            e.shotT += 60 / gun.rpm;
            e.burstLeft -= 1;
            bot.firingVis = 0.3;
            const aim = new THREE.Vector3(tp.x, tp.y + 1.25, tp.z);
            g.guns.botShot(bot, aim, e.target, dist);
            if (e.burstLeft === 0) e.burstPause = 0.6 + Math.random() * 0.6; // 点射间隔（强制）
          }
        } else {
          e.burstPause -= dt;
          if (e.burstPause <= 0) {
            e.burstLeft = burstSize();
            e.shotT = 0;
          }
        }
      }
    }

    // 动画
    this._locoGround(bot, speed, true, e.strafeDir, fwd);
  }

  _distToPlayer(p) {
    const g = this.game;
    if (!g.player || !g.player.pos) return 1e9;
    return Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z);
  }

  // ---------- 移动 ----------

  // 朝点移动，带建筑碰撞与地形贴地；返回移动前剩余距离
  _moveToward(bot, tx, tz, speed, dt) {
    const dx = tx - bot.pos.x;
    const dz = tz - bot.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    bot.yaw = angLerp(bot.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
    bot.group.rotation.y = bot.yaw;
    this._moveBy(bot, (dx / d) * speed, (dz / d) * speed, dt);
    return d;
  }

  _moveBy(bot, vx, vz, dt) {
    const g = this.game;
    _prev.copy(bot.pos);
    bot.pos.x += vx * dt;
    bot.pos.z += vz * dt;
    g.poi.resolveMove(bot.pos, 0.45, _prev);
    // 不出岛
    const r = Math.hypot(bot.pos.x, bot.pos.z);
    if (r > ISLAND_LIMIT) {
      bot.pos.x *= (ISLAND_LIMIT - 2) / r;
      bot.pos.z *= (ISLAND_LIMIT - 2) / r;
    }
    bot.pos.y = Math.max(g.island.getHeight(bot.pos.x, bot.pos.z), -0.3);
  }

  // ---------- 动画 ----------

  _loco(bot, name, timeScale = 1) {
    if (bot.animLock > 0) return;
    bot.rig.play(name, { timeScale });
  }

  _once(bot, name, fitSec = 0) {
    const clip = bot.rig.clips ? bot.rig.clips.get(name) : null;
    const dur = clip ? clip.duration : Math.max(fitSec, 0.5);
    const timeScale = fitSec > 0 ? dur / fitSec : 1;
    bot.rig.play(name, { once: true, timeScale, fade: 0.1 });
    bot.animLock = Math.max(bot.animLock, fitSec > 0 ? fitSec : dur);
  }

  // 地面 locomotion 选择；engaged 时根据侧移方向用 Run_Left/Run_Right
  _locoGround(bot, speed, engaged, strafeDir = 0, fwd = 0) {
    if (bot.animLock > 0) return;
    if (speed > 4) {
      if (engaged && Math.abs(fwd) < 0.5) {
        this._loco(bot, strafeDir > 0 ? 'Run_Right' : 'Run_Left', speed / 5);
      } else if (engaged && fwd < 0) {
        this._loco(bot, 'Run_Back', speed / 5);
      } else {
        this._loco(bot, bot.firingVis > 0 ? 'Run_Shoot' : 'Run', speed / 6.5);
      }
    } else if (speed > 0.3) {
      this._loco(bot, 'Walk', Math.max(0.8, speed / 2.6));
    } else if (engaged) {
      this._loco(bot, bot.firingVis > 0 ? 'Idle_Gun_Shoot' : 'Idle_Gun_Pointing');
    } else {
      this._loco(bot, 'Idle_Gun');
    }
  }

  // ---------- 伤害 / 死亡 ----------

  _takeDamage(bot, dmg, killerName, weaponName) {
    if (!bot.alive || bot.state === 'plane') return false; // 机上无敌（不可见）
    const real = dmg * (VEST_MULT[bot.vest] || 1);
    bot.hp -= real;
    bot.sinceEngage = 0;
    const isZone = killerName === '毒圈';
    if (!isZone || real >= 1.5) {
      bot.flashT = 0.12;
      for (const rec of bot.mats) {
        rec.m.emissive.setHex(0xff3030);
        rec.m.emissiveIntensity = 0.9;
      }
    }
    // 受击硬直动画（不打断开火/已有动作，1.5s 限流）
    if (!isZone && real >= 8 && bot.hitGate <= 0 && bot.animLock <= 0 && bot.firingVis <= 0 &&
        bot.state !== 'falling' && bot.state !== 'chute') {
      bot.hitGate = 1.5;
      this._once(bot, 'HitRecieve');
    }
    if (bot.hp <= 0) {
      bot.hp = 0;
      this._die(bot, killerName, weaponName);
      return true;
    }
    // 还手：取消治疗，转向攻击者（或无枪逃跑）
    if (!isZone && bot.state !== 'falling' && bot.state !== 'chute' && bot.state !== 'dead') {
      if (bot.state === 'heal') { bot.healT = 0; bot.state = 'roam'; } // 治疗被打断（不消耗次数）
      this._reactToAttacker(bot, killerName);
    }
    return false;
  }

  _reactToAttacker(bot, killerName) {
    const g = this.game;
    let obj = null, isPlayer = false;
    if (killerName === '你') {
      if (g.state === 'playing' && g.player && g.player.hp > 0) { obj = g.player; isPlayer = true; }
    } else {
      for (const b of this.list) {
        if (b.name === killerName && b.alive) { obj = b; break; }
      }
    }
    if (!obj) return;
    const tp = isPlayer ? g.player.pos : obj.pos;
    if (!bot.gun) {
      // 无枪：逃离攻击者
      bot.state = 'flee';
      bot.fleeT = 6 + Math.random() * 2;
      bot.fleeFrom.copy(tp);
      return;
    }
    const d = Math.hypot(tp.x - bot.pos.x, tp.z - bot.pos.z);
    if (d > 130) return; // 太远的冷枪：当没看见
    if (bot.state === 'engage' && bot.engage) {
      // 已在交战：只有攻击者明显更近才换目标
      const cur = this._targetPos(bot.engage.target, bot.engage.isPlayer);
      const cd = Math.hypot(cur.x - bot.pos.x, cur.z - bot.pos.z);
      if (d < cd * 0.6) this._startEngage(bot, obj, isPlayer);
    } else {
      this._startEngage(bot, obj, isPlayer);
    }
  }

  _die(bot, killerName, weaponName) {
    const g = this.game;
    bot.alive = false;
    bot.state = 'dead';
    bot.engage = null;
    bot.deadT = 0;
    bot.healT = 0;
    this._removeCanopy(bot);
    bot.animLock = 0;
    this._once(bot, 'Death');
    bot.animLock = 1e9;
    // bot 死亡不掉落物品（设计如此）
    if (g.match && g.match.reportKill) {
      g.match.reportKill(killerName || '毒圈', bot.name, weaponName || '毒圈');
    }
  }

  _updateCorpse(bot, dt) {
    bot.deadT += dt;
    const ground = Math.max(this.game.island.getHeight(bot.pos.x, bot.pos.z), -0.3);
    if (bot.pos.y > ground) bot.pos.y += (ground - bot.pos.y) * Math.min(1, 6 * dt);
    if (bot.deadT > 30) {
      if (!bot.fading) {
        bot.fading = true;
        for (const rec of bot.mats) rec.m.transparent = true;
      }
      const f = (bot.deadT - 30) / 1.2;
      if (f >= 1) {
        this._removeBot(bot);
      } else {
        for (const rec of bot.mats) rec.m.opacity = 1 - f;
      }
    }
  }

  _removeBot(bot) {
    if (bot.rig) bot.rig.mixer.stopAllAction();
    this.game.scene.remove(bot.group);
    for (const rec of bot.mats) rec.m.dispose();
    bot.removed = true;
  }

  // ---------- 主循环 ----------

  aliveCount() {
    let n = 0;
    for (const b of this.list) if (b.alive) n++;
    return n;
  }

  update(dt) {
    const g = this.game;
    this._frame++;
    const pp = g.player && g.player.pos ? g.player.pos : null;
    if (g.state === 'playing') this.playT += dt;
    const planeDone = !!(g.drop && g.drop.planeDone);
    let purge = false;

    for (const bot of this.list) {
      if (bot.removed) { purge = true; continue; }

      // 受击红闪恢复
      if (bot.flashT > 0) {
        bot.flashT -= dt;
        if (bot.flashT <= 0) {
          for (const rec of bot.mats) {
            rec.m.emissive.setHex(rec.e);
            rec.m.emissiveIntensity = rec.i;
          }
        }
      }

      // 机上：隐藏，等 dropphase 调 jumpBot；兜底自动弹射
      // （drop 仍在飞行调度时不抢跳，否则会无视 jumpT 提前空投）
      if (bot.state === 'plane') {
        const dropBusy = g.drop && g.drop.active && !planeDone;
        if (planeDone || (!dropBusy && this.playT > 6)) this._eject(bot, null, null);
        else continue;
      }

      const distP = pp ? Math.hypot(bot.pos.x - pp.x, bot.pos.z - pp.z) : 1e9;

      if (!bot.alive) {
        this._updateCorpse(bot, dt);
        if (!bot.removed) this._lodMixer(bot, dt, distP);
        else purge = true;
        continue;
      }

      bot.sinceEngage += dt;
      if (bot.hitGate > 0) bot.hitGate -= dt;
      if (bot.animLock > 0) bot.animLock -= dt;
      if (bot.firingVis > 0) bot.firingVis -= dt;

      // 跑毒优先级最高（空降/死亡除外）
      if (bot.state !== 'falling' && bot.state !== 'chute' && bot.state !== 'zonerun' &&
          this._outsideZone(bot)) {
        bot.state = 'zonerun';
        bot.engage = null;
      }

      switch (bot.state) {
        case 'falling': this._updateFalling(bot, dt); break;
        case 'chute': this._updateChute(bot, dt); break;
        case 'loot': this._updateLoot(bot, dt, distP); break;
        case 'roam': this._updateRoam(bot, dt, distP); break;
        case 'engage': this._updateEngage(bot, dt, distP); break;
        case 'heal': this._updateHeal(bot, dt); break;
        case 'flee': this._updateFlee(bot, dt, distP); break;
        case 'zonerun': this._updateZoneRun(bot, dt, distP); break;
        default: break;
      }

      this._lodMixer(bot, dt, distP);
    }

    if (purge) this.list = this.list.filter((b) => !b.removed);
  }

  // 动画 LOD：>250m 的 rig 每 4 帧更新一次（dt 累积，动画速度不变）
  _lodMixer(bot, dt, distP) {
    if (distP > FAR_DIST && (this._frame + bot.id) % 4 !== 0) {
      bot.animAcc += dt;
      return;
    }
    bot.rig.update(dt + bot.animAcc);
    bot.animAcc = 0;
  }

  // ---------- 重开一局 ----------

  reset() {
    for (const bot of this.list) {
      if (!bot.removed) this._removeBot(bot);
    }
    this.list = [];
    this.playT = 0;
    this._frame = 0;
    this._spawnAll();
  }
}
