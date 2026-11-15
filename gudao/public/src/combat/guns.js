import * as THREE from 'three';

// 枪械系统：玩家射击管线（hitscan：POI 碰撞箱 / 地形 / 水面 / 机器人球体）、
// 换弹、后坐力与扩散、曳光与枪口闪光调用、机器人开火的廉价路径 botShot、
// 准星扩散像素 currentSpreadPx()。

export const GUN_DB = {
  pistol: { key: 'pistol', name: '手枪', dmg: 22, rpm: 380, mag: 12, reload: 1.6, range: 60, auto: false, spread: 0.025, recoil: 0.012, rarity: 1 },
  smg: { key: 'smg', name: '冲锋枪', dmg: 16, rpm: 720, mag: 30, reload: 2.1, range: 45, auto: true, spread: 0.035, recoil: 0.010, rarity: 1 },
  rifle: { key: 'rifle', name: '步枪', dmg: 24, rpm: 480, mag: 30, reload: 2.3, range: 110, auto: true, spread: 0.022, recoil: 0.016, rarity: 2 },
  shotgun: { key: 'shotgun', name: '霰弹枪', dmg: 9, pellets: 12, rpm: 65, mag: 5, reload: 2.6, range: 22, auto: false, spread: 0.08, recoil: 0.045, rarity: 2 },
  sniper: { key: 'sniper', name: '狙击枪', dmg: 85, rpm: 35, mag: 5, reload: 3.0, range: 300, auto: false, spread: 0.002, recoil: 0.06, rarity: 3, scoped: true }
};

// 机器人基础命中率（霰弹枪为近距离值，距离衰减很快）
const BOT_BASE_ACC = { pistol: 0.14, smg: 0.12, rifle: 0.16, shotgun: 0.22, sniper: 0.30 };

const TRACER_STYLE = {
  pistol: { c: '#ffd9a0', w: 0.028 },
  smg: { c: '#ffd9a0', w: 0.028 },
  rifle: { c: '#ffcf8a', w: 0.034 },
  shotgun: { c: '#ffc070', w: 0.022 },
  sniper: { c: '#fff0c8', w: 0.06 }
};

const BODY_H = 0.9, BODY_R = 0.55;
const HEAD_H = 1.62, HEAD_R = 0.22;
const HEAD_MULT = 2;
const MAX_RANGE_MULT = 1.8;   // 弹道飞行距离 = range * 1.8（衰减到 0.35 下限处）
const TERRAIN_STEP = 2;
const UP = new THREE.Vector3(0, 1, 0);

export function damageFalloff(def, dist) {
  return THREE.MathUtils.clamp(1 - Math.max(0, dist - def.range * 0.6) / (def.range * 1.2), 0.35, 1);
}

// 射线 vs 球，返回 t（>=0）或 -1
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const b = lx * dx + ly * dy + lz * dz;
  const d2 = lx * lx + ly * ly + lz * lz - b * b;
  const r2 = r * r;
  if (d2 > r2) return -1;
  const thc = Math.sqrt(r2 - d2);
  let t = b - thc;
  if (t < 0) t = b + thc;
  return t >= 0 ? t : -1;
}

// 射线 vs AABB（slab），返回进入 t（钳到 >=0）或 -1
function rayAABB(ox, oy, oz, dx, dy, dz, min, max, tLimit) {
  let tmin = 0, tmax = tLimit;
  if (Math.abs(dx) < 1e-9) {
    if (ox < min.x || ox > max.x) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (min.x - ox) * inv, t2 = (max.x - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < min.y || oy > max.y) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (min.y - oy) * inv, t2 = (max.y - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz < min.z || oz > max.z) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (min.z - oz) * inv, t2 = (max.z - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export class Guns {
  constructor(game) {
    this.game = game;
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadT = 0;
    this.reloadTotal = 1;
    this._reloadGun = null;
    this.bloom = 0;            // 连射准星扩张（仅视觉）
    this.emptyCd = 0;
    this.playerFiredThisFrame = false;
    this._playerSpeed = 0;
    this._hasLast = false;
    this._lastPos = new THREE.Vector3();
    // 临时向量
    this._o = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._upv = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._m = new THREE.Vector3();
    this._end = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._hit = new THREE.Vector3();
    this._trace = { type: 'none', t: 0, point: this._hit, bot: null, head: false };
  }

  // ---------- 工具 ----------

  getActiveGun() {
    const loot = this.game.loot;
    if (!loot) return null;
    if (typeof loot.getActiveGun === 'function') return loot.getActiveGun();
    const gear = loot.playerGear;
    if (gear && gear.slots) return gear.slots[gear.active] || null;
    return null;
  }

  gunDef(gun) {
    if (!gun) return null;
    if (gun.def && gun.def.rpm) return gun.def;
    if (gun.id && GUN_DB[gun.id]) return GUN_DB[gun.id];
    if (gun.key && GUN_DB[gun.key]) return GUN_DB[gun.key];
    return null;
  }

  _gear() {
    const loot = this.game.loot;
    return loot ? loot.playerGear : null;
  }

  _audio(name) {
    const a = this.game.audio;
    if (a && typeof a.play === 'function') a.play(name);
  }

  _getPlayerPos() {
    const p = this.game.player;
    if (!p) return null;
    if (p.pos) return p.pos;
    if (p.position) return p.position;
    if (p.rig && p.rig.group && p.rig.group.position) return p.rig.group.position;
    return null;
  }

  _isADS() {
    const i = this.game.input;
    return !!(i && i.rightDown);
  }

  isPlayerMoving() {
    return this._playerSpeed > 0.8;
  }

  _isPlayerAirborne() {
    const p = this.game.player;
    if (!p) return false;
    if (typeof p.onGround === 'boolean') return !p.onGround;
    if (typeof p.grounded === 'boolean') return !p.grounded;
    if (p.mode && p.mode !== 'ground') return true;
    const pos = this._getPlayerPos();
    if (pos && this.game.island && typeof this.game.island.getHeight === 'function') {
      return pos.y - this.game.island.getHeight(pos.x, pos.z) > 0.55;
    }
    return false;
  }

  _moveMult() {
    if (this._isPlayerAirborne()) return 2.2;
    if (this.isPlayerMoving()) return 1.6;
    return 1;
  }

  _playerCanFire() {
    const p = this.game.player;
    if (!p) return false;
    if (typeof p.canFire === 'function') return !!p.canFire();
    if (p.mode && p.mode !== 'ground') return false;
    return p.hp > 0;
  }

  _trackPlayerMotion(dt) {
    const pp = this._getPlayerPos();
    if (!pp) {
      this._playerSpeed = 0;
      this._hasLast = false;
      return;
    }
    if (this._hasLast && dt > 1e-4) {
      const dx = pp.x - this._lastPos.x, dz = pp.z - this._lastPos.z;
      const inst = Math.min(Math.sqrt(dx * dx + dz * dz) / dt, 20);
      this._playerSpeed += (inst - this._playerSpeed) * Math.min(1, dt * 10);
    }
    this._lastPos.copy(pp);
    this._hasLast = true;
  }

  // 当前实际角扩散（弧度），与开火管线一致
  currentSpreadRad() {
    const def = this.gunDef(this.getActiveGun());
    const base = def ? def.spread : 0.02;
    return base * this._moveMult() * (this._isADS() ? 0.35 : 1);
  }

  // 准星缺口像素：角扩散 + 后坐 bloom -> 屏幕像素（供 HUD 准星）
  currentSpreadPx() {
    const total = this.currentSpreadRad() + this.bloom * 0.035;
    const cam = this.game.camera;
    const fov = cam ? cam.fov : 70;
    const halfH = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight * 0.5 : 360;
    const px = Math.tan(total) / Math.tan(fov * Math.PI / 360) * halfH;
    return Math.min(140, Math.max(3, px + 3));
  }

  isReloading() { return this.reloading; }

  reloadProgress01() {
    if (!this.reloading || this.reloadTotal <= 0) return null;
    return Math.min(1, this.reloadT / this.reloadTotal);
  }

  // ---------- 换弹 ----------

  reload() {
    if (this.reloading) return;
    const gun = this.getActiveGun();
    const def = this.gunDef(gun);
    if (!gun || !def) return;
    if (gun.mag >= def.mag) return;
    const gear = this._gear();
    if (!gear || gear.ammo <= 0) {
      if (this.emptyCd <= 0) {
        this.emptyCd = 0.4;
        this._audio('empty');
        if (this.game.hud && typeof this.game.hud.notify === 'function') this.game.hud.notify('没有备用弹药');
      }
      return;
    }
    this.reloading = true;
    this.reloadT = 0;
    this.reloadTotal = def.reload;
    this._reloadGun = gun;
    this._audio('reload');
  }

  _cancelReload() {
    this.reloading = false;
    this.reloadT = 0;
    this._reloadGun = null;
  }

  _updateReload(dt) {
    if (!this.reloading) return;
    const gun = this.getActiveGun();
    if (!gun || gun !== this._reloadGun) { this._cancelReload(); return; }
    const p = this.game.player;
    if (!p || p.hp <= 0) { this._cancelReload(); return; }
    this.reloadT += dt;
    if (this.reloadT >= this.reloadTotal) {
      const def = this.gunDef(gun);
      const gear = this._gear();
      if (def && gear) {
        const take = Math.min(def.mag - gun.mag, Math.max(0, gear.ammo));
        if (take > 0) {
          gun.mag += take;
          gear.ammo -= take;
        }
      }
      this._cancelReload();
    }
  }

  // ---------- 主更新（玩家射击管线） ----------

  update(dt) {
    const g = this.game;
    this.playerFiredThisFrame = false;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.emptyCd = Math.max(0, this.emptyCd - dt);
    this.bloom = Math.max(0, this.bloom - dt * 1.5);
    this._trackPlayerMotion(dt);
    this._updateReload(dt);

    if (g.state && g.state !== 'playing') return;
    const player = g.player;
    if (!player || player.hp <= 0) return;
    const input = g.input;
    if (!input) return;

    if (input.justPressed && input.justPressed.has('KeyR')) this.reload();

    const gun = this.getActiveGun();
    const def = this.gunDef(gun);
    if (!gun || !def) return;
    if (this.reloading) return;

    const wantFire = def.auto ? input.leftDown : input.leftClick;
    if (!wantFire) return;
    if (!this._playerCanFire()) return;
    if (this.fireCooldown > 0) return;

    if (gun.mag <= 0) {
      const gear = this._gear();
      if (gear && gear.ammo > 0) {
        this.reload();
      } else if (this.emptyCd <= 0) {
        this.emptyCd = 0.3;
        this._audio('empty');
      }
      return;
    }

    this._firePlayerShot(gun, def);
  }

  _firePlayerShot(gun, def) {
    const g = this.game;
    this.fireCooldown = 60 / def.rpm;
    gun.mag--;
    this.bloom = Math.min(1, this.bloom + def.recoil * 14);
    this.playerFiredThisFrame = true;
    this._audio('shot_' + def.key);

    const player = g.player;
    if (player && typeof player.applyRecoil === 'function') {
      player.applyRecoil(def.recoil, (Math.random() - 0.5) * def.recoil * 0.5);
    }
    if (player && typeof player.onFired === 'function') player.onFired(def);

    const cam = g.camera;
    if (!cam) return;
    cam.getWorldPosition(this._o);
    cam.getWorldDirection(this._fwd);
    this._right.crossVectors(this._fwd, UP);
    if (this._right.lengthSq() < 1e-8) this._right.set(1, 0, 0);
    this._right.normalize();
    this._upv.crossVectors(this._right, this._fwd).normalize();

    const spreadRad = def.spread * this._moveMult() * (this._isADS() ? 0.35 : 1);
    const muzzle = this._muzzleWorld(this._m, def);
    const style = TRACER_STYLE[def.key] || TRACER_STYLE.rifle;
    const maxDist = def.range * MAX_RANGE_MULT;
    const pellets = def.pellets || 1;

    let anyHit = false, anyKill = false, totalDmg = 0;

    for (let p = 0; p < pellets; p++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spreadRad;
      this._dir.copy(this._fwd)
        .addScaledVector(this._right, Math.cos(ang) * r)
        .addScaledVector(this._upv, Math.sin(ang) * r)
        .normalize();

      const res = this._traceRay(this._o, this._dir, maxDist);
      const end = res.point;

      if (g.effects) g.effects.tracer(muzzle, end, style.c, style.w);

      if (res.type === 'bot' && res.bot) {
        const dmg = def.dmg * damageFalloff(def, res.t) * (res.head ? HEAD_MULT : 1);
        if (typeof res.bot.takeDamage === 'function') res.bot.takeDamage(dmg, '你', def.name);
        totalDmg += dmg;
        anyHit = true;
        if (res.bot.alive === false || res.bot.hp <= 0) anyKill = true;
        if (g.effects) g.effects.spawnBurst(end, '#b22a2a', 8, 4, 0.45, 0.13);
      } else if (res.type === 'wall') {
        if (g.effects) g.effects.spawnBurst(end, '#ffcf7e', 6, 4.5, 0.3, 0.1);
      } else if (res.type === 'terrain') {
        if (g.effects) g.effects.spawnBurst(end, '#a89a78', 8, 3.5, 0.4, 0.14);
      } else if (res.type === 'water') {
        if (g.water && typeof g.water.splash === 'function') g.water.splash(end, 0.6);
        if (g.effects) g.effects.spawnBurst(end, '#cfe8f2', 6, 3, 0.4, 0.12);
      }
    }

    if (g.effects) g.effects.muzzleFlash(muzzle, true, 0.8 + def.recoil * 12);

    if (anyHit) {
      if (g.hud && typeof g.hud.hitmarker === 'function') g.hud.hitmarker(anyKill);
      this._tallyDamage(totalDmg);
    }
  }

  _tallyDamage(d) {
    const m = this.game.match;
    if (!m) return;
    if (typeof m.playerDamage === 'number') m.playerDamage += d;
    else m.playerDamage = d;
  }

  // 玩家枪口世界坐标（近似：肩位右前上；狙击开镜隐藏角色时取相机前方）
  _muzzleWorld(out, def) {
    const g = this.game;
    const p = g.player;
    if (p && typeof p.getMuzzleWorldPos === 'function') {
      const m = p.getMuzzleWorldPos();
      if (m) return out.copy(m);
    }
    const cam = g.camera;
    const pp = this._getPlayerPos();
    if (cam) {
      if (def && def.scoped && this._isADS()) {
        cam.getWorldPosition(out).addScaledVector(this._fwd, 1.1);
        out.y -= 0.08;
        return out;
      }
      if (pp) {
        out.copy(pp);
        out.y += 1.42;
        out.addScaledVector(this._right, 0.32);
        out.addScaledVector(this._fwd, 0.55);
        return out;
      }
      return cam.getWorldPosition(out).addScaledVector(this._fwd, 1);
    }
    if (pp) { out.copy(pp); out.y += 1.42; return out; }
    return out.set(0, 0, 0);
  }

  // ---------- hitscan ----------

  // 返回复用对象 {type:'none'|'wall'|'terrain'|'water'|'bot', t, point, bot, head}
  _traceRay(origin, dir, maxDist) {
    const g = this.game;
    const res = this._trace;
    res.type = 'none';
    res.bot = null;
    res.head = false;
    let bestT = maxDist;

    // (a) POI 碰撞箱
    const wallT = this._raycastColliders(origin, dir, bestT);
    if (wallT >= 0 && wallT < bestT) {
      bestT = wallT;
      res.type = 'wall';
    }

    // 水面（y=0 平面，要求该处地形在海面下）
    if (origin.y > 0 && dir.y < -1e-4) {
      const tw = -origin.y / dir.y;
      if (tw > 0 && tw < bestT && g.island && typeof g.island.getHeight === 'function') {
        const wx = origin.x + dir.x * tw, wz = origin.z + dir.z * tw;
        if (g.island.getHeight(wx, wz) < -0.15) {
          bestT = tw;
          res.type = 'water';
        }
      }
    }

    // (b) 地形：2m 步进 + 二分细化
    if (g.island && typeof g.island.getHeight === 'function') {
      let t = 1;
      while (t < bestT) {
        const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
        if (y <= g.island.getHeight(x, z)) {
          let lo = Math.max(0, t - TERRAIN_STEP), hi = t;
          for (let i = 0; i < 6; i++) {
            const mid = (lo + hi) * 0.5;
            const my = origin.y + dir.y * mid;
            if (my <= g.island.getHeight(origin.x + dir.x * mid, origin.z + dir.z * mid)) hi = mid;
            else lo = mid;
          }
          if (hi < bestT) {
            bestT = hi;
            res.type = 'terrain';
          }
          break;
        }
        t += TERRAIN_STEP;
      }
    }

    // (c) 机器人：头球（x2 伤害）+ 身体球
    const bots = g.bots ? g.bots.list : null;
    if (bots) {
      const reach = bestT + 3;
      const reach2 = reach * reach;
      for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        // 机上（state 'plane'）的机器人隐藏且无敌（bots.js _takeDamage 同规则），跳过以免幽灵命中
        if (!b || b.alive === false || b.hp <= 0 || b.state === 'plane') continue;
        const bp = b.pos || (b.group && b.group.position);
        if (!bp) continue;
        const dx = bp.x - origin.x, dy = bp.y - origin.y, dz = bp.z - origin.z;
        if (dx * dx + dy * dy + dz * dz > reach2) continue;
        const th = raySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bp.x, bp.y + HEAD_H, bp.z, HEAD_R);
        if (th >= 0 && th < bestT) {
          bestT = th;
          res.type = 'bot';
          res.bot = b;
          res.head = true;
        }
        const tb = raySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bp.x, bp.y + BODY_H, bp.z, BODY_R);
        if (tb >= 0 && tb < bestT) {
          bestT = tb;
          res.type = 'bot';
          res.bot = b;
          res.head = false;
        }
      }
    }

    res.t = bestT;
    res.point.copy(origin).addScaledVector(dir, bestT);
    return res;
  }

  // POI 碰撞箱射线检测：优先精确 slab（poi.colliders），退化为 raycastBlocked 二分
  _raycastColliders(origin, dir, tMax) {
    const poi = this.game.poi;
    if (!poi) return -1;
    const list = poi.colliders;
    if (list && list.length) {
      let limit = tMax;
      let best = -1;
      for (let i = 0; i < list.length; i++) {
        const box = list[i];
        if (!box || !box.min || !box.max) continue;
        const t = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, box.min, box.max, limit);
        if (t >= 0 && t < limit) {
          limit = t;
          best = t;
        }
      }
      return best;
    }
    if (typeof poi.raycastBlocked === 'function') {
      this._end.copy(origin).addScaledVector(dir, tMax);
      if (!poi.raycastBlocked(origin, this._end)) return -1;
      let lo = 0, hi = tMax;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) * 0.5;
        this._end.copy(origin).addScaledVector(dir, mid);
        if (poi.raycastBlocked(origin, this._end)) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    return -1;
  }

  // ---------- 机器人开火（廉价路径：概率判定 + 视听表现） ----------
  // bots.js 负责射速/弹道节奏/LOS，这里做单发判定。返回是否命中。

  botShot(bot, targetPos, targetObj, dist) {
    const g = this.game;
    if (!bot || !targetPos) return false;
    const def = GUN_DB[bot.gun] || GUN_DB.pistol;
    const bp = bot.pos || (bot.group && bot.group.position);
    if (!bp) return false;

    // 瞄准方向 + 枪口近似（胸口高度往目标方向探出）
    const muzzle = this._m.copy(bp);
    muzzle.y += 1.42;
    const aim = this._dir.copy(targetPos).sub(muzzle);
    if (targetObj && targetObj === g.player) aim.y += 1.0; // 目标点若为脚底，抬向躯干
    if (aim.lengthSq() < 1e-6) aim.set(1, 0, 0);
    aim.normalize();
    muzzle.addScaledVector(aim, 0.45);

    // 音频按听者（玩家）距离衰减
    const pp = this._getPlayerPos();
    const distToListener = pp ? pp.distanceTo(bp) : dist;
    if (g.audio && typeof g.audio.shotAt === 'function') g.audio.shotAt(def.key, distToListener);

    // 命中判定
    let acc = BOT_BASE_ACC[def.key] || 0.14;
    acc *= THREE.MathUtils.clamp(1 - Math.max(0, dist - def.range * 0.5) / def.range, 0.15, 1);
    const isPlayer = targetObj === g.player;
    if (isPlayer && this.isPlayerMoving()) acc *= 0.7;
    const hit = !!targetObj && Math.random() < acc;

    if (hit) {
      let dmg = def.dmg * damageFalloff(def, dist);
      if (def.pellets) dmg *= 4; // 霰弹合并判定（刻意调校：约 4/12 颗弹丸命中；按单颗 9 伤机器人霰弹枪几乎无威胁）
      if (isPlayer || (typeof targetObj.damage === 'function' && typeof targetObj.takeDamage !== 'function')) {
        targetObj.damage(dmg, bot.name);
      } else if (typeof targetObj.takeDamage === 'function') {
        targetObj.takeDamage(dmg, bot.name, def.name);
      }
    }

    // 视觉表现（远离玩家的交火不画）
    if (g.effects && distToListener < 480) {
      const end = this._v2.copy(targetPos);
      const tObjPos = targetObj ? (targetObj.pos || (targetObj.group && targetObj.group.position) || targetObj.position) : null;
      if (tObjPos && Math.abs(end.x - tObjPos.x) < 1e-3 && Math.abs(end.y - tObjPos.y) < 1e-3 && Math.abs(end.z - tObjPos.z) < 1e-3) {
        end.y += 1.15; // 传的是脚底位置，抬到躯干
      }
      if (!hit) {
        // 脱靶：横向 + 纵向偏移并过冲，让失误看得出来
        const perp = this._v1.crossVectors(aim, UP);
        if (perp.lengthSq() < 1e-8) perp.set(1, 0, 0);
        perp.normalize();
        end.addScaledVector(perp, (0.5 + Math.random() * 1.8) * (Math.random() < 0.5 ? -1 : 1));
        end.y += (Math.random() - 0.3) * 1.2;
        end.addScaledVector(aim, 1 + Math.random() * 5);
      }
      const style = TRACER_STYLE[def.key] || TRACER_STYLE.rifle;
      g.effects.tracer(muzzle, end, style.c, Math.min(style.w, 0.034));
      g.effects.muzzleFlash(muzzle, distToListener < 90, 0.85);
      if (hit) g.effects.spawnBurst(end, '#b22a2a', 5, 3.5, 0.4, 0.12);
    }

    return hit;
  }

  reset() {
    this.fireCooldown = 0;
    this.emptyCd = 0;
    this.bloom = 0;
    this.playerFiredThisFrame = false;
    this._playerSpeed = 0;
    this._hasLast = false;
    this._cancelReload();
  }
}
