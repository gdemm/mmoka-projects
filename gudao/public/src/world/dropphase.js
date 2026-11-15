import * as THREE from 'three';

// ============================================================
// 空投阶段：运输机沿随机弦线飞越孤岛，玩家按空格跳伞，bot 各自按时刻离机。
// bot 离机后的自由落体/开伞/落地由 bots 系统自管（bots.jumpBot / ejectAll）。
// 对外契约：
// - begin(): 创建飞机、player.enterPlane()、assignBots()；由 game.restartMatch 在进入 'drop' 后调用
// - assignBots(): 给每个 bot 写入 bot.poi（目标兴趣点）+ 离机时刻调度表
// - 跳伞: player.jumpFromPlane(planePos, planeVel*0.3)
// - hud 小地图可读: active / planeDone / playerAboard / planePos / planeDir / pathStart / pathEnd
// - 'playing' 状态主循环不更新 drop 时由 zone.update 兜底驱动（_zoneFrame 帧标记防一帧双跳）
// - 飞机引擎音通过 audio.setPlaneDrone(on, dist) 驱动（audio 侧已提供适配方法）
// ============================================================

const PLANE_ALT = 360;       // 巡航高度
const PLANE_SPEED = 55;      // m/s
const DROP_R = 650;          // 跳伞许可圈，航线为该圆的弦
const LEAD_IN = 420;         // 入圈前助跑距离
const LEAD_OUT = 850;        // 出圈后退场距离
const PLANE_SCALE = 1.6;
const NOSE_ALONG_X = 1;      // an2 机头沿 +X；若实测反向改为 -1
const PROP_SPIN = 25;        // rad/s，旋转名字含 'Prop' 的子网格

export class Drop {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.planeDone = false;
    this.playerAboard = false;

    this.planeGroup = null;
    this.prop = null;
    this.planePos = new THREE.Vector3();
    this.planeDir = new THREE.Vector3(1, 0, 0);
    this.pathStart = new THREE.Vector3();
    this.pathEnd = new THREE.Vector3();

    this.botDrops = [];

    this._elapsed = 0;
    this._pathLen = 0;
    this._exitDist = 0;
    this._promptShown = false;
    this._snapCam = true;
    this._zoneFrame = -2;     // zone 兜底驱动用的帧标记
    this._lastTickMs = -1e9;  // 同帧双跳保险
    this._camTarget = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
  }

  begin() {
    this.reset();
    const game = this.game;

    // ---- 随机弦线航线：方向角随机 + 垂直偏移，使航线为 r650 圆的一条弦
    const ang = Math.random() * Math.PI * 2;
    const dir = this.planeDir.set(Math.cos(ang), 0, Math.sin(ang));
    const offset = (Math.random() * 2 - 1) * DROP_R * 0.45;
    const halfLen = Math.sqrt(DROP_R * DROP_R - offset * offset);
    const px = -dir.z * offset;
    const pz = dir.x * offset;
    this.pathStart.set(px - dir.x * (halfLen + LEAD_IN), PLANE_ALT, pz - dir.z * (halfLen + LEAD_IN));
    this._pathLen = halfLen * 2 + LEAD_IN + LEAD_OUT;
    this._exitDist = LEAD_IN + halfLen * 2;
    this.pathEnd.copy(this.pathStart).addScaledVector(dir, this._pathLen);
    this.pathEnd.y = PLANE_ALT;
    this.planePos.copy(this.pathStart);

    // ---- 飞机模型：包一层 Group 控制朝向，内层把机头 ±X 转到组 +Z
    this.planeGroup = new THREE.Group();
    this.planeGroup.name = 'drop_plane';
    const inner = game.assets.getScene('plane');
    const noseFix = new THREE.Group(); // 独立一层做机头对齐，避免与 glb 根节点自带旋转的欧拉角合成顺序冲突
    noseFix.rotation.y = NOSE_ALONG_X > 0 ? -Math.PI / 2 : Math.PI / 2;
    noseFix.add(inner);
    this.planeGroup.add(noseFix);
    this.planeGroup.scale.setScalar(PLANE_SCALE);
    this.planeGroup.rotation.y = Math.atan2(dir.x, dir.z);
    this.planeGroup.position.copy(this.planePos);
    this.prop = null;
    inner.traverse((o) => {
      if (!this.prop && o.name && o.name.includes('Prop')) this.prop = o;
    });
    game.scene.add(this.planeGroup);

    // ---- 玩家登机 + bot 分配
    this.playerAboard = true;
    if (game.player && typeof game.player.enterPlane === 'function') game.player.enterPlane();
    this.assignBots();

    this._elapsed = 0;
    this._promptShown = false;
    this._snapCam = true;
    this.planeDone = false;
    this.active = true;

    const audio = game.audio;
    if (audio && typeof audio.setPlaneDrone === 'function') audio.setPlaneDrone(true, 0);
  }

  // 给每个 bot 分配跳点时刻 + 目标兴趣点（按 quality 加权并随人数衰减以分散人流）。
  // 离机后的自由落体/开伞/落地全部交给 bots 系统（bots.jumpBot -> falling/chute 状态机），
  // 本系统只负责"什么时候、在哪儿离机"。
  assignBots() {
    this.botDrops.length = 0;
    const game = this.game;
    const bots = game.bots && game.bots.list ? game.bots.list : [];
    const pois = game.poi && game.poi.pois ? game.poi.pois : [];
    if (!bots.length || !pois.length) return;

    const counts = new Map();
    const dir = this.planeDir;
    const tEnter = (LEAD_IN + 25) / PLANE_SPEED;
    const tExit = (this._exitDist - 25) / PLANE_SPEED;

    for (const bot of bots) {
      // 加权抽样：质量越高越热门，已分配人数越多权重越低
      let total = 0;
      for (const poi of pois) total += poi.quality / (1 + (counts.get(poi.id) || 0) * 0.45);
      let roll = Math.random() * total;
      let chosen = pois[0];
      for (const poi of pois) {
        roll -= poi.quality / (1 + (counts.get(poi.id) || 0) * 0.45);
        if (roll <= 0) { chosen = poi; break; }
      }
      counts.set(chosen.id, (counts.get(chosen.id) || 0) + 1);

      // 跳点 = 航线离目标点最近处的时刻 + 抖动
      const sx = chosen.center.x - this.pathStart.x;
      const sz = chosen.center.z - this.pathStart.z;
      const proj = sx * dir.x + sz * dir.z;
      let jumpT = proj / PLANE_SPEED + (Math.random() * 5 - 2.5);
      jumpT = Math.min(tExit, Math.max(tEnter, jumpT));

      bot.poi = chosen; // bots._eject 离机时按它重新散布真实落点 + 物资品质
      this.botDrops.push({ bot, jumpT, jumped: false });
    }
  }

  update(dt) {
    // zone 兜底驱动的帧标记：声明"本帧已更新"（zone._frame 在 zone.update 开头自增）
    const zone = this.game.zone;
    this._zoneFrame = zone ? zone._frame + 1 : -1;
    const nowMs = performance.now();
    if (nowMs - this._lastTickMs < 1) return; // 同帧双跳保险（1ms：不影响任何真实刷新率）
    this._lastTickMs = nowMs;

    if (!this.active) return;
    const game = this.game;
    this._elapsed += dt;

    // ---- 飞机推进
    const traveled = Math.min(this._elapsed * PLANE_SPEED, this._pathLen);
    if (!this.planeDone) {
      this.planePos.copy(this.pathStart).addScaledVector(this.planeDir, traveled);
      this.planePos.y = PLANE_ALT + Math.sin(this._elapsed * 0.9) * 1.5;
      if (this.planeGroup) {
        this.planeGroup.position.copy(this.planePos);
        if (this.prop) this.prop.rotation.x += PROP_SPIN * dt;
      }
      const audio = game.audio;
      if (audio && typeof audio.setPlaneDrone === 'function') {
        audio.setPlaneDrone(true, game.camera.position.distanceTo(this.planePos));
      }
      if (traveled >= this._pathLen) this._despawnPlane();
    }

    // ---- 玩家：跳伞提示 / 空格跳伞 / 出圈自动跳伞 / 追机镜头
    if (this.playerAboard) {
      const planar = Math.sqrt(this.planePos.x * this.planePos.x + this.planePos.z * this.planePos.z);
      const canJump = !this.planeDone && planar < DROP_R && traveled > LEAD_IN * 0.6;

      const hud = game.hud;
      if (canJump && !this._promptShown) {
        if (hud && hud.prompt) hud.prompt('按 空格 跳伞');
        this._promptShown = true;
      } else if (!canJump && this._promptShown) {
        if (hud && hud.prompt) hud.prompt(null);
        this._promptShown = false;
      }

      if (canJump && game.input && game.input.justPressed && game.input.justPressed.has('Space')) {
        this._ejectPlayer(false);
      } else if (traveled >= this._exitDist || this.planeDone) {
        this._ejectPlayer(true);
      }
    }

    // 追机镜头：仅当玩家还在机上（跳伞后镜头归 player 管）
    if (this.playerAboard && game.state === 'drop' && game.player && game.player.mode === 'plane') {
      const cam = game.camera;
      this._camTarget.copy(this.planePos).addScaledVector(this.planeDir, -30);
      this._camTarget.y += 13;
      if (this._snapCam) {
        cam.position.copy(this._camTarget);
        this._snapCam = false;
      } else {
        cam.position.lerp(this._camTarget, 1 - Math.exp(-5 * dt));
      }
      this._camLook.copy(this.planePos).addScaledVector(this.planeDir, 10);
      this._camLook.y -= 4;
      cam.lookAt(this._camLook);
    }

    // ---- bot 离机调度：到点把 bot 交给 bots 系统（它自管自由落体/开伞/落地）
    const botsSys = game.bots;
    let pendingJump = false;
    for (const bd of this.botDrops) {
      if (bd.jumped) continue;
      if (!bd.bot.alive || bd.bot.state !== 'plane') { bd.jumped = true; continue; }
      if (this._elapsed >= bd.jumpT) {
        bd.jumped = true;
        if (botsSys && typeof botsSys.jumpBot === 'function') {
          this._tmpV.copy(this.planeDir).multiplyScalar(PLANE_SPEED * 0.3);
          botsSys.jumpBot(bd.bot, this.planePos, this._tmpV);
        }
      } else {
        pendingJump = true;
      }
    }

    // 飞机退场：仍在机上的 bot 一次性弹出（理论上 jumpT 都在出圈前，这是兜底）
    if (this.planeDone && pendingJump) {
      if (botsSys && typeof botsSys.ejectAll === 'function') {
        this._tmpV.copy(this.planeDir).multiplyScalar(PLANE_SPEED * 0.3);
        botsSys.ejectAll(this.planePos, this._tmpV);
      }
      for (const bd of this.botDrops) bd.jumped = true;
      pendingJump = false;
    }

    // ---- 收尾：飞机退场且无人在机上、所有 bot 已离机 -> 关闭本系统
    if (this.planeDone && !this.playerAboard && !pendingJump) {
      this.active = false;
    }
  }

  _ejectPlayer(auto) {
    if (!this.playerAboard) return;
    this.playerAboard = false;
    const game = this.game;
    const hud = game.hud;
    if (this._promptShown && hud && hud.prompt) hud.prompt(null);
    this._promptShown = false;
    const vel = this.planeDir.clone().multiplyScalar(PLANE_SPEED * 0.3);
    if (game.player && typeof game.player.jumpFromPlane === 'function') {
      game.player.jumpFromPlane(this.planePos.clone(), vel);
    }
    if (auto && hud && hud.notify) hud.notify('已飞越孤岛边缘，自动跳伞');
  }

  _despawnPlane() {
    this.planeDone = true;
    if (this.planeGroup) {
      this.game.scene.remove(this.planeGroup);
      this.planeGroup = null;
      this.prop = null;
    }
    const audio = this.game.audio;
    if (audio && typeof audio.setPlaneDrone === 'function') audio.setPlaneDrone(false, 0);
  }

  reset() {
    if (this.planeGroup) {
      this.game.scene.remove(this.planeGroup);
      this.planeGroup = null;
      this.prop = null;
    }
    this.botDrops.length = 0;
    if (this._promptShown) {
      const hud = this.game.hud;
      if (hud && hud.prompt) hud.prompt(null);
      this._promptShown = false;
    }
    const audio = this.game.audio;
    if (audio && typeof audio.setPlaneDrone === 'function') audio.setPlaneDrone(false, 0);
    this.active = false;
    this.planeDone = false;
    this.playerAboard = false;
    this._elapsed = 0;
    this._snapCam = true;
  }
}
