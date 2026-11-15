import * as THREE from 'three';
import { GUN_DB } from '../combat/guns.js';

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpV4 = new THREE.Vector3();

// ---------------- 调参常量 ----------------
const WATER_Y = 0;
const SENS = 0.0023;            // 鼠标灵敏度
const WALK_SPEED = 5.2;
const SPRINT_SPEED = 7.6;
const SWIM_SPEED = 2.8;
const JUMP_VEL = 8.2;
const GRAVITY = 24;
const PLAYER_RADIUS = 0.45;     // 胶囊半径，poi.resolveMove 用

const FREEFALL_TERMINAL = 48;   // 自由落体终端速度
const FREEFALL_STEER = 14;      // 空中 WASD 水平加速度
const FREEFALL_HMAX = 22;       // 自由落体水平限速
const CHUTE_DESCENT = 8.5;      // 开伞下降速度
const CHUTE_STEER = 9;          // 开伞水平速度
const CHUTE_AUTO_HEIGHT = 120;  // 离地高度低于此值自动开伞

const CAM_UP = 1.6;             // 肩部相机高度
const CAM_RIGHT = 0.75;         // 右肩偏移
const CAM_BACK = 3.0;
const CAM_BACK_ADS = 1.4;       // 开镜时贴近武器线（原 1.6，更像沿瞄具看）
const CAM_RIGHT_ADS = 0.32;     // 开镜时几乎对齐武器中线（原 0.75 右肩）
const CAM_UP_ADS = 1.5;         // 开镜时相机略降到瞄具高度
const CAM_BACK_AIR = 6.5;       // 跳伞阶段拉远
const CAM_UP_AIR = 2.3;
const FOV_BASE = 70;
const FOV_ADS = 46;             // 普通开镜更明显的变焦（原 52）
const FOV_SNIPER = 15;          // 狙击镜强变焦（原 24）
const FOV_SNIPER_BREATH = 13;   // 屏息时再深一档
const ADS_EASE = 14;            // adsAmount 缓动速率 /s

// 镜头晃动（仅作用于 HUD 光学叠层，不动真实相机/弹道）
const SWAY_AMP = 0.012;         // 正常呼吸晃动幅度（归一化屏幕单位）
const SWAY_AMP_BREATH = 0.002;  // 屏息时残留微晃
const SWAY_FX = 0.45;           // Lissajous 频率（横）Hz·2π 前系数
const SWAY_FY = 0.31;           // Lissajous 频率（纵）

const PITCH_MIN = -1.25;
const PITCH_MAX = 1.45;
const RECOIL_RECOVER = 6;       // 后坐力回中速率（指数衰减 /s）

const SWIM_DEPTH = 1.05;        // 地形低于 waterY-该值 视为深水（游泳）
const SWIM_BODY_SINK = 1.18;    // 游泳时身体下沉量（头部贴水面）

const VEST_MULT = [1, 0.75, 0.6, 0.45]; // 防弹衣 0/I/II/III 受伤倍率

// 兵模默认面朝 +Z；相机 yaw=0 时前方为 -Z，故模型偏移 π。
// 注意：该偏移只能加在 this.group 一处（_faceYaw / reset），rigRoot 不再额外转 π ——
// 双重偏移会相互抵消，导致角色面朝相机、举枪指向身后（集成实测修复）。
const MODEL_YAW_OFFSET = Math.PI;

const HEAL_DEFS = {
  bandage: { key: 'bandages', heal: 20, time: 1.5, name: '绷带' },
  medkit: { key: 'medkits', heal: 75, time: 3.0, name: '急救包' }
};

export class Player {
  constructor(game) {
    this.game = game;
    this.height = 1.75;
    this.headHeight = 1.62;
    this.maxHp = 100;
    this.hp = 100;
    this.alive = true;

    // 'plane' | 'freefall' | 'chute' | 'ground'
    this.mode = 'plane';

    this.yaw = 0;
    this.pitch = -0.1;
    this.recoilOffset = 0;      // 后坐力累积（加在 pitch 上，自动回中）
    this.vel = new THREE.Vector3();
    this.onGround = false;

    // 给 guns/bots 读的状态快照（每帧刷新）
    this.moving = false;
    this.airborne = false;
    this.ads = false;
    this.swimming = false;
    this.sprinting = false;

    // ---- 开镜 / 瞄准镜公开状态（HUD 光学叠层每帧读） ----
    this.scoped = false;          // 镜像 _scopeOn（仅狙击）
    this.adsAmount = 0;           // 0..1 开镜过渡量（缓动）
    this.holdingBreath = false;   // 屏息中（仅镜内 + Shift + 静止）
    this.zoomMag = 1;             // 当前放大倍率（FOV_BASE/fov，给 HUD 文本）
    this.scopeSway = { x: 0, y: 0 }; // 镜内晃动，归一化屏幕单位 ≈ -1..1
    this._swayT = 0;              // 晃动相位累积

    this.t = 0;
    this.lastShot = -10;
    this.firingUntil = -10;     // 射击动画窗口
    this.hitGateUntil = -10;    // HitRecieve 节流（1.5s）
    this.hitAnimUntil = -10;    // HitRecieve 播放窗口（不被基础动画打断）
    this._hurtSfxGate = -10;    // 受击音节流

    // 治疗吟唱：{ def, t } 或 null
    this.healCast = null;

    this._landed = false;
    this._gunKey = null;        // 当前挂在手上的枪 GUN_DB key
    this._gunObj = null;        // attachGun 返回的枪模型（算枪口用）
    this._scopeOn = false;
    this._swimPrompt = false;
    this._wasSwimming = false;
    this._bodyYaw = 0;
    this._animName = '';

    // 相机平滑量
    this._camBack = CAM_BACK;
    this._camShoulder = CAM_RIGHT;
    this._camUp = CAM_UP;
    this._fov = FOV_BASE;
    this._nearCols = [];
    this._colScanT = 0;

    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.rig = game.assets.spawn('swat');
    this.rigRoot = this.rig.root || this.rig.group;
    this.group.add(this.rigRoot);
    this.group.position.set(0, 200, 0);
    this.group.visible = false; // 'plane' 模式隐藏
    game.scene.add(this.group);

    this._buildCanopy();
    this.rig.play('Idle_Gun');
  }

  get pos() { return this.group.position; }

  // ---------------- 程序化降落伞 ----------------
  _buildCanopy() {
    const g = new THREE.Group();
    const CANOPY_Y = 4.4;
    const R = 2.9;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(R, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xe06a3a, roughness: 0.85, side: THREE.DoubleSide })
    );
    dome.scale.y = 0.5;
    dome.position.y = CANOPY_Y;
    dome.castShadow = true;
    g.add(dome);

    // 6 根伞绳：伞缘 -> 双肩
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const shoulder = _tmpV1.set(i < 3 ? 0.28 : -0.28, 1.5, 0);
      pts.push(Math.cos(a) * R * 0.92, CANOPY_Y + 0.05, Math.sin(a) * R * 0.92);
      pts.push(shoulder.x, shoulder.y, shoulder.z);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xddddd0 })));

    g.visible = false;
    this.canopy = g;
    this._canopyPop = 0;
    this.group.add(g);
  }

  // ---------------- 跳伞流程（drop 调用） ----------------
  enterPlane() {
    this.alive = true;
    this.mode = 'plane';
    this.group.visible = false;
  }

  jumpFromPlane(pos, vel) {
    this.group.position.copy(pos);
    this.vel.copy(vel);
    this.mode = 'freefall';
    this.group.visible = true;
    this.canopy.visible = false;
    this.onGround = false;
    const hv = Math.hypot(vel.x, vel.z);
    if (hv > 0.5) this.yaw = Math.atan2(-vel.x, -vel.z);
    this.pitch = -0.5;
    this._bodyYaw = this.yaw;
    this._camBack = CAM_BACK_AIR;
    this._camUp = CAM_UP_AIR;
    this._setAnim('Idle_Neutral', { fade: 0.2 });
    const a = this.game.audio;
    if (a && a.setWind) a.setWind('freefall');
  }

  _deployChute() {
    if (this.mode !== 'freefall') return;
    this.mode = 'chute';
    this.canopy.visible = true;
    this._canopyPop = 0;
    this._sfx('chute');
    const a = this.game.audio;
    if (a && a.setWind) a.setWind('chute');
  }

  _land(groundH) {
    this.mode = 'ground';
    this.onGround = true;
    this.vel.set(0, 0, 0);
    this.canopy.visible = false;
    this.group.rotation.x = 0;
    this.group.rotation.z = 0;
    const a = this.game.audio;
    if (a && a.setWind) a.setWind('off');
    if (groundH < WATER_Y - SWIM_DEPTH) {
      this.group.position.y = WATER_Y - SWIM_BODY_SINK;
      const w = this.game.water;
      if (w && w.splash) w.splash(_tmpV1.set(this.pos.x, WATER_Y + 0.05, this.pos.z), 0.9);
      this._sfx('splash');
      this._wasSwimming = true; // 避免落水当帧再触发一次入水水花
    } else {
      this.group.position.y = groundH;
      this._sfx('land');
    }
    this._setAnim('Idle_Gun', { fade: 0.15 });
    if (!this._landed) {
      this._landed = true;
      const m = this.game.match;
      if (m && m.onPlayerLanded) m.onPlayerLanded();
    }
  }

  // ---------------- 武器外观（loot 在拾取/切枪时调用） ----------------
  refreshGunModel() {
    const gun = this._activeGun();
    const key = gun ? gun.id : null;
    if (key === this._gunKey) return;
    const assets = this.game.assets;
    if (this._gunKey !== null && assets.removeGun) assets.removeGun(this.rig);
    this._gunKey = key;
    this._gunObj = null;
    if (key && assets.attachGun) {
      this._gunObj = assets.attachGun(this.rig, key) || null;
    }
  }

  _activeGun() {
    const loot = this.game.loot;
    if (!loot) return null;
    if (loot.getActiveGun) return loot.getActiveGun();
    const gear = loot.playerGear;
    return gear ? gear.slots[gear.active] : null;
  }

  // ---------------- 射击接口（guns 调用） ----------------
  canFire() {
    return this.alive && this.mode === 'ground' && !this.swimming && !this.healCast;
  }

  // 每发子弹：竖直踢 + 水平抖动；同时作为射击动画触发器
  applyRecoil(pitchKick, yawJitter) {
    this.recoilOffset = Math.min(0.28, this.recoilOffset + (pitchKick || 0));
    if (yawJitter) this.yaw += (Math.random() - 0.5) * 2 * yawJitter;
    this.lastShot = this.t;
    this.firingUntil = this.t + 0.32;
    // 站立射击用 Gun_Shoot 单发覆盖（高射速下反复 reset 即连发抖动）；移动射击由动画机切 Run_Shoot
    if (this.mode === 'ground' && !this.moving && !this.swimming) {
      this._animName = 'Gun_Shoot';
      this.rig.play('Gun_Shoot', { once: true, fade: 0.05 });
    }
  }

  getAimDir(out) {
    const v = out || new THREE.Vector3();
    this.game.camera.getWorldDirection(v);
    return v;
  }

  // 枪口世界坐标（曳光弹起点）；没枪时退化为肩部
  getMuzzleWorldPos(out) {
    const v = out || new THREE.Vector3();
    if (this._gunObj) {
      this._gunObj.updateWorldMatrix(true, false);
      v.set(3.2, 0.25, 0); // 枪管 +X，模型坐标（缩放由 localToWorld 处理）
      this._gunObj.localToWorld(v);
      return v;
    }
    v.copy(this.pos);
    v.y += 1.4;
    this.getAimDir(_tmpV4);
    v.addScaledVector(_tmpV4, 0.6);
    return v;
  }

  // ---------------- 伤害 / 死亡 ----------------
  damage(amount, src) {
    if (!this.alive || amount <= 0) return;
    const gear = this.game.loot ? this.game.loot.playerGear : null;
    const tier = gear ? (gear.vest | 0) : 0;
    this.hp -= amount * (VEST_MULT[tier] || 1);
    const hud = this.game.hud;
    if (hud && hud.damageFlash) hud.damageFlash();
    // 受击闷哼：子弹级伤害才响（毒圈每帧 tick 不响），0.45s 节流
    if (amount >= 5 && this.t > this._hurtSfxGate) {
      this._hurtSfxGate = this.t + 0.45;
      this._sfx('hurt');
    }
    if (this.hp <= 0) {
      this.die(src);
      return;
    }
    // 受击动画：1.5s 节流，射击中不打断
    if (this.mode === 'ground' && !this.swimming &&
        this.t > this.hitGateUntil && this.t > this.firingUntil) {
      this.hitGateUntil = this.t + 1.5;
      this.hitAnimUntil = this.t + 0.45;
      this._animName = 'HitRecieve';
      this.rig.play('HitRecieve', { once: true, fade: 0.08 });
    }
  }

  die(src) {
    if (!this.alive) return;
    this.alive = false;
    this.hp = 0;
    this._cancelHeal();
    this._setScope(false);
    this.group.visible = true;
    this._animName = 'Death';
    this.rig.play('Death', { once: true, fade: 0.1 });
    const hud = this.game.hud;
    if (hud && hud.prompt && this._swimPrompt) { hud.prompt(null); this._swimPrompt = false; }
    const m = this.game.match;
    if (m && m.onPlayerDeath) m.onPlayerDeath(src);
  }

  // ---------------- 治疗吟唱 ----------------
  _tryStartHeal(kind) {
    if (this.healCast || !this.alive) return;
    if (this.mode !== 'ground' || this.swimming) return;
    if (this.hp >= this.maxHp) return;
    const gear = this.game.loot ? this.game.loot.playerGear : null;
    const def = HEAL_DEFS[kind];
    if (!gear || !def || (gear[def.key] | 0) <= 0) return;
    this.healCast = { def, t: 0 };
    const a = this.game.audio;
    if (a && a.setHealing) a.setHealing(true);
  }

  _cancelHeal() {
    if (!this.healCast) return;
    this.healCast = null;
    const hud = this.game.hud;
    if (hud && hud.healCast) hud.healCast(null);
    const a = this.game.audio;
    if (a && a.setHealing) a.setHealing(false);
  }

  _updateHeal(dt, movingInput) {
    if (!this.healCast) return;
    if (movingInput || !this.onGround || this.swimming) { this._cancelHeal(); return; }
    const cast = this.healCast;
    cast.t += dt;
    const hud = this.game.hud;
    if (hud && hud.healCast) hud.healCast(Math.min(1, cast.t / cast.def.time));
    if (cast.t >= cast.def.time) {
      const gear = this.game.loot ? this.game.loot.playerGear : null;
      if (gear && (gear[cast.def.key] | 0) > 0) {
        gear[cast.def.key] -= 1;
        this.hp = Math.min(this.maxHp, this.hp + cast.def.heal);
      }
      this._cancelHeal();
      this._sfx('heal'); // 治疗完成轻响
    }
  }

  // ---------------- 主更新 ----------------
  update(dt) {
    const input = this.game.input;
    if (!input) return;
    this.t += dt;

    if (!this.alive) { this.rig.update(dt); return; }

    if (this.mode === 'plane') {
      this.group.visible = false;
      return; // 机舱内：drop 管相机
    }

    // 鼠标视角（开镜按 fov 比例降灵敏度）；加柔性下限，避免狙击镜极低 FOV 时慢到难受
    const sensMult = Math.max(0.32, this._fov / FOV_BASE);
    this.yaw -= input.mouse.dx * SENS * sensMult;
    this.pitch -= input.mouse.dy * SENS * sensMult;
    if (this.pitch < PITCH_MIN) this.pitch = PITCH_MIN;
    if (this.pitch > PITCH_MAX) this.pitch = PITCH_MAX;
    // 后坐力回中
    this.recoilOffset *= Math.exp(-RECOIL_RECOVER * dt);

    if (this.mode === 'freefall' || this.mode === 'chute') {
      this._updateAir(dt, input);
    } else {
      this._updateGround(dt, input);
    }

    this.rig.update(dt);
    this._updateCamera(dt);
  }

  // ---------------- 自由落体 / 滑翔伞 ----------------
  _updateAir(dt, input) {
    const island = this.game.island;
    const p = this.group.position;

    // WASD 相机系水平转向
    let mx = 0, mz = 0;
    if (input.keys.has('KeyW')) mz -= 1;
    if (input.keys.has('KeyS')) mz += 1;
    if (input.keys.has('KeyA')) mx -= 1;
    if (input.keys.has('KeyD')) mx += 1;
    if (input.moveX || input.moveY) { mx += input.moveX; mz += input.moveY; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = 0, wz = 0;
    if (mx !== 0 || mz !== 0) {
      const len = Math.hypot(mx, mz);
      const lx = mx / len, lz = mz / len;
      wx = lx * cos + lz * sin;
      wz = -lx * sin + lz * cos;
    }

    if (this.mode === 'freefall') {
      this.vel.y = Math.max(this.vel.y - GRAVITY * 1.6 * dt, -FREEFALL_TERMINAL);
      this.vel.x += wx * FREEFALL_STEER * dt;
      this.vel.z += wz * FREEFALL_STEER * dt;
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > FREEFALL_HMAX) {
        this.vel.x *= FREEFALL_HMAX / hs;
        this.vel.z *= FREEFALL_HMAX / hs;
      }
      if (wx === 0 && wz === 0) {
        const drag = Math.exp(-0.8 * dt);
        this.vel.x *= drag;
        this.vel.z *= drag;
      }
      // 前倾姿态
      this.group.rotation.x += (0.35 - this.group.rotation.x) * (1 - Math.exp(-4 * dt));
    } else {
      // 开伞：下降匀速、水平直接趋向目标速度
      this.vel.y += (-CHUTE_DESCENT - this.vel.y) * (1 - Math.exp(-3.5 * dt));
      const k = 1 - Math.exp(-2.5 * dt);
      this.vel.x += (wx * CHUTE_STEER - this.vel.x) * k;
      this.vel.z += (wz * CHUTE_STEER - this.vel.z) * k;
      // 伞体展开 + 摆动
      this._canopyPop = Math.min(1, this._canopyPop + dt / 0.3);
      const pop = 0.2 + 0.8 * (1 - (1 - this._canopyPop) * (1 - this._canopyPop));
      this.canopy.scale.setScalar(pop);
      const strafe = mx;
      this.group.rotation.x += (-0.12 - this.group.rotation.x) * (1 - Math.exp(-3 * dt));
      this.group.rotation.z += (Math.sin(this.t * 1.4) * 0.05 - strafe * 0.12 - this.group.rotation.z) * (1 - Math.exp(-3 * dt));
    }

    p.x += this.vel.x * dt;
    p.y += this.vel.y * dt;
    p.z += this.vel.z * dt;

    const groundH = island.getHeight(p.x, p.z);
    const surface = Math.max(groundH, WATER_Y);
    const height = p.y - surface;

    // 提前开伞 F / 低空自动开伞
    if (this.mode === 'freefall' && (height <= CHUTE_AUTO_HEIGHT || input.justPressed.has('KeyF'))) {
      this._deployChute();
    }

    if (height <= 0.2) {
      this._land(groundH);
      return;
    }

    // 朝运动方向
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const targetYaw = hs > 1 ? Math.atan2(-this.vel.x, -this.vel.z) : this.yaw;
    this._faceYaw(targetYaw, dt, 6);

    this.moving = hs > 1;
    this.airborne = true;
    this.ads = false;
    this.swimming = false;
    this.sprinting = false;
    this.holdingBreath = false;
    this._setScope(false);
    this.scoped = this._scopeOn;
  }

  // ---------------- 地面 / 游泳 ----------------
  _updateGround(dt, input) {
    const g = this.game;
    const island = g.island;
    const p = this.group.position;

    let mx = 0, mz = 0;
    if (input.keys.has('KeyW')) mz -= 1;
    if (input.keys.has('KeyS')) mz += 1;
    if (input.keys.has('KeyA')) mx -= 1;
    if (input.keys.has('KeyD')) mx += 1;
    if (input.moveX || input.moveY) { mx += input.moveX; mz += input.moveY; }
    const movingInput = mx !== 0 || mz !== 0;

    // 治疗：3 绷带 / 4 急救包；移动取消
    if (input.justPressed.has('Digit3')) this._tryStartHeal('bandage');
    if (input.justPressed.has('Digit4')) this._tryStartHeal('medkit');
    this._updateHeal(dt, movingInput);

    const groundHere = island.getHeight(p.x, p.z);
    this.swimming = groundHere < WATER_Y - SWIM_DEPTH;

    // 入水/出水水花
    if (this.swimming !== this._wasSwimming) {
      const w = g.water;
      if (w && w.splash) {
        w.splash(_tmpV1.set(p.x, WATER_Y + 0.05, p.z), this.swimming ? 0.6 : 0.25);
      }
      this._sfx('splash');
    }
    this._wasSwimming = this.swimming;

    // 游泳禁止开火提示（player 在 loot 之后更新，可覆盖其 prompt）
    const hud = g.hud;
    if (this.swimming) {
      if (hud && hud.prompt) hud.prompt('游泳中无法开火');
      this._swimPrompt = true;
    } else if (this._swimPrompt) {
      if (hud && hud.prompt) hud.prompt(null);
      this._swimPrompt = false;
    }

    // 速度：疾跑需大体朝前
    this.sprinting = !this.swimming && movingInput && input.keys.has('ShiftLeft') && mz < 0 && -mz >= Math.abs(mx);
    let speed = this.swimming ? SWIM_SPEED : (this.sprinting ? SPRINT_SPEED : WALK_SPEED);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let tx = 0, tz = 0;
    if (movingInput) {
      const len = Math.hypot(mx, mz);
      const lx = mx / len, lz = mz / len;
      tx = (lx * cos + lz * sin) * speed;
      tz = (-lx * sin + lz * cos) * speed;
    }
    const k = 1 - Math.exp(-12 * dt);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;

    if (input.justPressed.has('Space') && this.onGround && !this.swimming) {
      this.vel.y = JUMP_VEL;
      this.onGround = false;
    }

    const prev = _tmpV3.copy(p);
    if (this.swimming) {
      this.vel.y = 0;
      p.x += this.vel.x * dt;
      p.z += this.vel.z * dt;
      // 头部贴水面 + 轻微浮沉
      const targetY = WATER_Y - SWIM_BODY_SINK + Math.sin(this.t * 2.1) * 0.08;
      p.y += (targetY - p.y) * (1 - Math.exp(-6 * dt));
      this.onGround = true;
    } else {
      this.vel.y -= GRAVITY * dt;
      p.x += this.vel.x * dt;
      p.z += this.vel.z * dt;
      p.y += this.vel.y * dt;
    }

    // 建筑/道具碰撞（含 <=0.4 台阶）
    if (g.poi && g.poi.resolveMove) g.poi.resolveMove(p, PLAYER_RADIUS, prev);

    if (!this.swimming) {
      const groundH = island.getHeight(p.x, p.z);
      if (p.y <= groundH) {
        p.y = groundH;
        this.vel.y = 0;
        this.onGround = true;
      } else {
        this.onGround = p.y - groundH < 0.05;
      }
    }

    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    this.moving = hspeed > 1.0;
    this.airborne = !this.onGround;

    // ADS：持枪、非游泳时按住右键
    const gun = this._activeGun();
    this.ads = !!(input.rightDown && gun && !this.swimming);
    const scoped = this.ads && gun && GUN_DB[gun.id] && GUN_DB[gun.id].scoped;
    this._setScope(!!scoped);
    this.scoped = this._scopeOn;

    // 屏息：仅镜内 + 按住 Shift + 静止时生效（此时 sprinting 已为 false，
    // 不影响非镜状态下 Shift=疾跑）。屏息时 FOV 再深一档、晃动近乎归零。
    this.holdingBreath = this._scopeOn && input.keys.has('ShiftLeft') && !this.moving;

    // 武器外观兜底同步（loot 主动调 refreshGunModel，这里防漏）
    const key = gun ? gun.id : null;
    if (key !== this._gunKey) this.refreshGunModel();

    // 角色始终面向相机 yaw（横移由 strafes 动画表达）
    this._faceYaw(this.yaw, dt, 14);
    this.group.rotation.x += (0 - this.group.rotation.x) * (1 - Math.exp(-8 * dt));
    this.group.rotation.z += (0 - this.group.rotation.z) * (1 - Math.exp(-8 * dt));
    this.canopy.visible = false;

    this._animateGround(mx, mz, hspeed);
  }

  // ---------------- 动画状态机（地面） ----------------
  _animateGround(mx, mz, hspeed) {
    const now = this.t;
    if (now < this.hitAnimUntil) return; // 受击动画窗口
    const firing = now < this.firingUntil;

    if (this.swimming) {
      this._setAnim(hspeed > 0.8 ? 'Walk' : 'Idle_Neutral', { fade: 0.2, timeScale: 0.9 });
      return;
    }

    if (hspeed > 0.8) {
      if (firing) { this._setAnim('Run_Shoot', { fade: 0.12 }); return; }
      // 本地移动方向 -> 跑步/横移片段
      let clip = 'Run';
      if (Math.abs(mz) >= Math.abs(mx)) clip = mz <= 0 ? 'Run' : 'Run_Back';
      else clip = mx > 0 ? 'Run_Right' : 'Run_Left';
      const ts = clip === 'Run' && this.sprinting ? 1.2 : 0.95;
      this._setAnim(clip, { fade: 0.12, timeScale: ts });
      return;
    }

    if (firing) return; // 站立射击：applyRecoil 已触发 Gun_Shoot once，不抢
    if (this.healCast) { this._setAnim('Idle_Gun', { fade: 0.2 }); return; }
    this._setAnim(this.ads ? 'Idle_Gun_Pointing' : 'Idle_Gun', { fade: 0.18 });
  }

  _setAnim(name, opts) {
    if (this._animName === name) {
      this.rig.play(name, opts); // Rig 自身对同名循环幂等，仅刷 timeScale
      return;
    }
    this._animName = name;
    this.rig.play(name, opts);
  }

  _faceYaw(targetYaw, dt, rate) {
    let dy = targetYaw + MODEL_YAW_OFFSET - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.group.rotation.y += dy * (1 - Math.exp(-rate * dt));
    this._bodyYaw = this.group.rotation.y - MODEL_YAW_OFFSET;
  }

  _setScope(on) {
    if (on === this._scopeOn) return;
    this._scopeOn = on;
    const hud = this.game.hud;
    if (hud && hud.scopeOverlay) hud.scopeOverlay(on);
  }

  // ---------------- 相机 ----------------
  _updateCamera(dt) {
    const cam = this.game.camera;
    const island = this.game.island;
    const inAir = this.mode === 'freefall' || this.mode === 'chute';

    // 开镜过渡量 adsAmount：朝 (ads?1:0) 以 ADS_EASE/s 缓动，驱动相机/FOV 混合，避免突变
    const adsGoal = this.ads ? 1 : 0;
    this.adsAmount += (adsGoal - this.adsAmount) * (1 - Math.exp(-ADS_EASE * dt));
    if (this.adsAmount < 0.0005) this.adsAmount = 0;
    const a = inAir ? 0 : this.adsAmount;

    // 用 adsAmount 在“肩后”与“贴武器线”之间线性混合（替代硬切，过渡更顺）
    const backTarget = inAir ? CAM_BACK_AIR : (CAM_BACK + (CAM_BACK_ADS - CAM_BACK) * a);
    const upTarget = inAir ? CAM_UP_AIR : (CAM_UP + (CAM_UP_ADS - CAM_UP) * a);
    const shoulderTarget = inAir ? 0.2 : (CAM_RIGHT + (CAM_RIGHT_ADS - CAM_RIGHT) * a);
    const kc = 1 - Math.exp(-10 * dt);
    this._camBack += (backTarget - this._camBack) * kc;
    this._camUp += (upTarget - this._camUp) * kc;
    this._camShoulder += (shoulderTarget - this._camShoulder) * kc;

    const pitchEff = Math.min(PITCH_MAX, Math.max(PITCH_MIN, this.pitch + this.recoilOffset));
    const cp = Math.cos(pitchEff), sp = Math.sin(pitchEff);
    const fwd = _tmpV1.set(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
    const right = _tmpV2.set(-fwd.z, 0, fwd.x).normalize(); // cross(fwd, up) 的水平右向

    const pivot = _tmpV3.copy(this.group.position);
    pivot.y += this._camUp;
    pivot.addScaledVector(right, this._camShoulder);

    const desired = _tmpV4.copy(pivot).addScaledVector(fwd, -this._camBack);

    // 建筑碰撞：从肩点往外步进采样，撞墙就缩短臂长
    this._refreshNearColliders(dt);
    let camX = desired.x, camY = desired.y, camZ = desired.z;
    if (this._nearCols.length > 0) {
      const N = 10;
      for (let i = 1; i <= N; i++) {
        const t = i / N;
        const sx = pivot.x + (desired.x - pivot.x) * t;
        const sy = pivot.y + (desired.y - pivot.y) * t;
        const sz = pivot.z + (desired.z - pivot.z) * t;
        if (this._pointInCols(sx, sy, sz, 0.18)) {
          const tt = Math.max(0.08, (i - 1) / N * 0.95);
          camX = pivot.x + (desired.x - pivot.x) * tt;
          camY = pivot.y + (desired.y - pivot.y) * tt;
          camZ = pivot.z + (desired.z - pivot.z) * tt;
          break;
        }
      }
    }

    // 地形 / 海面下限
    const minY = Math.max(island.getHeight(camX, camZ) + 0.35, WATER_Y + 0.25);
    if (camY < minY) camY = minY;

    cam.position.set(camX, camY, camZ);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pitchEff, this.yaw, 0);

    // FOV：普通开镜 ~46，狙击镜 ~15（屏息再深到 ~13），并隐藏角色
    let fovTarget;
    if (this._scopeOn) fovTarget = this.holdingBreath ? FOV_SNIPER_BREATH : FOV_SNIPER;
    else fovTarget = FOV_BASE + (FOV_ADS - FOV_BASE) * (inAir ? 0 : this.adsAmount);
    this._fov += (fovTarget - this._fov) * (1 - Math.exp(-12 * dt));
    if (Math.abs(cam.fov - this._fov) > 0.05) {
      cam.fov = this._fov;
      cam.updateProjectionMatrix();
    }

    // 放大倍率（给 HUD 文本，如 "8x"）：相对基础 FOV
    this.zoomMag = Math.max(1, Math.round(FOV_BASE / this._fov));

    // 镜头晃动：仅镜内有意义，缓慢 Lissajous（两个不同正弦频率）。
    // 设计选择——只晃 HUD 光学叠层，不动真实相机 pitch/yaw，保证 hitscan 始终居中。
    if (this._scopeOn) {
      this._swayT += dt;
      const amp = this.holdingBreath ? SWAY_AMP_BREATH : SWAY_AMP;
      const tau = this._swayT * Math.PI * 2;
      this.scopeSway.x = Math.sin(tau * SWAY_FX) * amp;
      this.scopeSway.y = Math.sin(tau * SWAY_FY + 1.3) * amp;
    } else if (this.scopeSway.x !== 0 || this.scopeSway.y !== 0) {
      this.scopeSway.x = 0;
      this.scopeSway.y = 0;
    }

    this.group.visible = this.mode !== 'plane' && !this._scopeOn;
  }

  _refreshNearColliders(dt) {
    this._colScanT -= dt;
    if (this._colScanT > 0) return;
    this._colScanT = 0.3;
    this._nearCols.length = 0;
    const poi = this.game.poi;
    if (!poi || !poi.colliders) return;
    const p = this.group.position;
    const R = 14;
    for (const c of poi.colliders) {
      if (c.min.x > p.x + R || c.max.x < p.x - R) continue;
      if (c.min.z > p.z + R || c.max.z < p.z - R) continue;
      if (c.min.y > p.y + 8 || c.max.y < p.y - 4) continue;
      this._nearCols.push(c);
    }
  }

  _pointInCols(x, y, z, m) {
    for (const c of this._nearCols) {
      if (x > c.min.x - m && x < c.max.x + m &&
          y > c.min.y - m && y < c.max.y + m &&
          z > c.min.z - m && z < c.max.z + m) return true;
    }
    return false;
  }

  // ---------------- 重开一局 ----------------
  reset() {
    this.hp = this.maxHp;
    this.alive = true;
    this.mode = 'plane';
    this.vel.set(0, 0, 0);
    this.onGround = false;
    this.yaw = 0;
    this.pitch = -0.1;
    this.recoilOffset = 0;
    this.t = 0;
    this.lastShot = -10;
    this.firingUntil = -10;
    this.hitGateUntil = -10;
    this.hitAnimUntil = -10;
    this._hurtSfxGate = -10;
    this._landed = false;
    this._cancelHeal();
    this._setScope(false);
    if (this._swimPrompt) {
      // 退出到大厅不会走 die()，残留的游泳提示要在这里清掉，否则下一局开局复现
      const hud = this.game.hud;
      if (hud && hud.prompt) hud.prompt(null);
      this._swimPrompt = false;
    }
    this._wasSwimming = false;
    this.swimming = false;
    this.moving = false;
    this.airborne = false;
    this.ads = false;
    this.sprinting = false;
    this.scoped = false;
    this.adsAmount = 0;
    this.holdingBreath = false;
    this.zoomMag = 1;
    this.scopeSway.x = 0;
    this.scopeSway.y = 0;
    this._swayT = 0;
    this.canopy.visible = false;
    this._canopyPop = 0;
    this.group.rotation.set(0, MODEL_YAW_OFFSET, 0);
    this.group.position.set(0, 200, 0);
    this.group.visible = false;
    this._camBack = CAM_BACK;
    this._camUp = CAM_UP;
    this._camShoulder = CAM_RIGHT;
    this._fov = FOV_BASE;
    const cam = this.game.camera;
    if (cam && cam.fov !== FOV_BASE) { cam.fov = FOV_BASE; cam.updateProjectionMatrix(); }
    this.refreshGunModel(); // loot.reset 已清空装备 -> 摘枪
    this._animName = '';
    this.rig.play('Idle_Gun', { fade: 0 });
  }

  _sfx(name) {
    const a = this.game.audio;
    if (a && a.play) {
      try { a.play(name); } catch (e) { /* 音频未就绪时静默 */ }
    }
  }
}
