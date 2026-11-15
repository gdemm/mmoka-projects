import * as THREE from 'three';

// ============================================================
// 毒圈系统：阶段计时、收缩插值、圈外掉血、能量墙视觉。
// 对外契约：
// - match.start() 在玩家落地时调用 zone.reset() + zone.begin()
// - hud 读取: currentR / currentCenter / targetR / targetCenter / mode / timeLeft / phaseIndex
// - isOutside(pos) 供任意系统判定圈外
// - 圈外伤害: player.damage(dps*dt,'毒圈')、bot.takeDamage(dps*dt,'毒圈','毒圈')
// - 'playing' 状态主循环若不更新 drop，由本系统兜底驱动（帧标记防止一帧双跳）
// ============================================================

const PHASES = [
  { wait: 35, shrink: 50, dps: 1, rf: 0.62 },
  { wait: 30, shrink: 40, dps: 2, rf: 0.6 },
  { wait: 25, shrink: 35, dps: 4, rf: 0.55 },
  { wait: 20, shrink: 30, dps: 7, rf: 0.5 },
  { wait: 15, shrink: 25, dps: 10, rf: 0.45 },
  { wait: 12, shrink: 20, dps: 14, rf: 0.001 },
];

const START_R = 700;
const WALL_HEIGHT = 240;

const WALL_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WALL_FRAG = `
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  // 向上渐隐 + 缓慢上滚的横向条带 + 细竖纹
  float fadeUp = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.7);
  float bands = 0.5 + 0.5 * sin(vUv.y * 46.0 - uTime * 1.1);
  float seams = 0.9 + 0.1 * sin(vUv.x * 240.0 + uTime * 0.25);
  float a = fadeUp * (0.13 + 0.09 * bands) * seams;
  a += (1.0 - smoothstep(0.0, 0.05, vUv.y)) * 0.22;
  gl_FragColor = vec4(uColor * a, a);
}
`;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class Zone {
  constructor(game) {
    this.game = game;
    this.phases = PHASES;
    this.startR = START_R;

    this.currentR = START_R;
    this.currentCenter = new THREE.Vector3(0, 0, 0);
    this.targetR = START_R;
    this.targetCenter = new THREE.Vector3(0, 0, 0);
    this.phaseIndex = 0;
    this.mode = 'idle'; // 'idle' | 'wait' | 'shrink' | 'done'
    this.timeLeft = 0;

    this._fromR = START_R;
    this._fromCenter = new THREE.Vector3(0, 0, 0);
    this._heartbeat = false;
    this._frame = 0;
    this._wallTime = 0;

    const geo = new THREE.CylinderGeometry(1, 1, 1, 128, 1, true);
    this.wallMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x3a7fd6) },
      },
      vertexShader: WALL_VERT,
      fragmentShader: WALL_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.wall = new THREE.Mesh(geo, this.wallMat);
    this.wall.name = 'zone_wall';
    this.wall.frustumCulled = false;
    this.wall.renderOrder = 6;
    this.wall.visible = false;
    game.scene.add(this.wall);
    this._applyWallTransform();
  }

  reset() {
    this.currentR = START_R;
    this.currentCenter.set(0, 0, 0);
    this.targetR = START_R;
    this.targetCenter.set(0, 0, 0);
    this.phaseIndex = 0;
    this.mode = 'idle';
    this.timeLeft = 0;
    this._fromR = START_R;
    this._fromCenter.set(0, 0, 0);
    this.wall.visible = false;
    this._setHeartbeat(false);
    this._applyWallTransform();
  }

  // 玩家落地后由 match 调用，进入第一阶段倒计时
  begin() {
    this.phaseIndex = 0;
    this.currentR = START_R;
    this.currentCenter.set(0, 0, 0);
    this.wall.visible = true;
    this._enterWait();
  }

  isOutside(pos) {
    const dx = pos.x - this.currentCenter.x;
    const dz = pos.z - this.currentCenter.z;
    return Math.sqrt(dx * dx + dz * dz) > this.currentR;
  }

  _enterWait() {
    const phase = PHASES[this.phaseIndex];
    this.mode = 'wait';
    this.timeLeft = phase.wait;
    this._pickTarget(phase.rf);
    const hud = this.game.hud;
    if (hud && hud.zoneBanner) hud.zoneBanner(`毒圈将于 ${Math.round(phase.wait)} 秒后收缩`);
    const audio = this.game.audio;
    if (audio && audio.play) audio.play('zonewarn');
  }

  _enterShrink() {
    const phase = PHASES[this.phaseIndex];
    this.mode = 'shrink';
    this.timeLeft = phase.shrink;
    this._fromR = this.currentR;
    this._fromCenter.copy(this.currentCenter);
    const hud = this.game.hud;
    if (hud && hud.zoneBanner) hud.zoneBanner('毒圈正在收缩！');
    const audio = this.game.audio;
    if (audio && audio.play) audio.play('zonewarn');
  }

  // 下一圈圆心随机，但保证整个新圈落在当前圈内
  _pickTarget(rf) {
    const nextR = this.currentR * rf;
    const maxD = Math.max(0, this.currentR - nextR);
    const d = Math.sqrt(Math.random()) * maxD;
    const ang = Math.random() * Math.PI * 2;
    this.targetR = nextR;
    this.targetCenter.set(
      this.currentCenter.x + Math.cos(ang) * d,
      0,
      this.currentCenter.z + Math.sin(ang) * d
    );
  }

  _applyWallTransform() {
    this.wall.scale.set(Math.max(this.currentR, 0.05), WALL_HEIGHT, Math.max(this.currentR, 0.05));
    this.wall.position.set(this.currentCenter.x, WALL_HEIGHT / 2 - 15, this.currentCenter.z);
  }

  _setHeartbeat(on) {
    if (on === this._heartbeat) return;
    this._heartbeat = on;
    const audio = this.game.audio;
    if (audio && audio.setOutsideZone) audio.setOutsideZone(on);
  }

  _botPos(bot) {
    if (bot.pos && bot.pos.isVector3) return bot.pos;
    const rig = bot.rig;
    if (!rig) return null;
    const obj = rig.group || rig.root || (rig.isObject3D ? rig : null);
    return obj ? obj.position : null;
  }

  update(dt) {
    // ---- 兜底驱动 drop：'playing' 更新清单不含 drop，但飞机/bot 跳伞可能仍在进行。
    // 帧标记协议：drop.update 自己会把 _zoneFrame 写为 (zone._frame+1)，
    // 主循环先更新过 drop 时这里读到相等值即跳过，避免一帧双跳。
    this._frame++;
    const drop = this.game.drop;
    if (drop && drop.active && typeof drop.update === 'function' && drop._zoneFrame !== this._frame) {
      drop.update(dt);
      drop._zoneFrame = this._frame;
    }

    if (this.mode === 'idle') return;

    this._wallTime += dt;
    this.wallMat.uniforms.uTime.value = this._wallTime;

    // ---- 阶段计时与收缩插值
    if (this.mode === 'wait') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) this._enterShrink();
    } else if (this.mode === 'shrink') {
      this.timeLeft -= dt;
      const phase = PHASES[this.phaseIndex];
      const t = Math.min(1, Math.max(0, 1 - this.timeLeft / phase.shrink));
      this.currentR = lerp(this._fromR, this.targetR, t);
      this.currentCenter.lerpVectors(this._fromCenter, this.targetCenter, t);
      if (this.timeLeft <= 0) {
        this.currentR = this.targetR;
        this.currentCenter.copy(this.targetCenter);
        this.phaseIndex++;
        if (this.phaseIndex < PHASES.length) {
          this._enterWait();
        } else {
          this.mode = 'done';
          this.timeLeft = 0;
        }
      }
    }

    this._applyWallTransform();

    // ---- 圈外伤害
    const dps = PHASES[Math.min(this.phaseIndex, PHASES.length - 1)].dps;
    const player = this.game.player;
    let playerOutside = false;
    if (player && player.pos && player.hp > 0) {
      playerOutside = this.isOutside(player.pos);
      if (playerOutside) player.damage(dps * dt, '毒圈');
      this._setHeartbeat(playerOutside && player.hp > 0);
    } else {
      this._setHeartbeat(false);
    }

    const bots = this.game.bots;
    if (bots && bots.list) {
      for (const bot of bots.list) {
        if (!bot || !bot.alive) continue;
        const p = this._botPos(bot);
        if (p && this.isOutside(p)) bot.takeDamage(dps * dt, '毒圈', '毒圈');
      }
    }
  }
}
