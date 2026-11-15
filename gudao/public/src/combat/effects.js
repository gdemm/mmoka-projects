import * as THREE from 'three';

// 战斗特效：粒子爆点（沿用 tianjie 模式）、弹道曳光池（面向相机的双三角四边形）、
// 枪口闪光池（Sprite 40ms + 复用 PointLight 环，灯常驻场景避免 shader 重编译）。
// 无弹孔贴花（按规格省略）。

const MAX_TRACERS = 48;
const TRACER_LIFE = 0.08;
const FLASH_SPRITES = 10;
const FLASH_LIFE = 0.04;
const MUZZLE_LIGHTS = 3;
const LIGHT_FADE = 0.06;

function makeFlashTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,214,140,0.9)');
  grad.addColorStop(0.55, 'rgba(255,150,60,0.35)');
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  constructor(game) {
    this.game = game;
    this.bursts = [];
    this._added = false;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._v4 = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    // ---- 曳光池：单 Mesh，MAX_TRACERS 个四边形，顶点色含透明度（加色混合下黑=不可见） ----
    const positions = new Float32Array(MAX_TRACERS * 4 * 3);
    const colors = new Float32Array(MAX_TRACERS * 4 * 3);
    const index = new Uint16Array(MAX_TRACERS * 6);
    for (let i = 0; i < MAX_TRACERS; i++) {
      const v = i * 4, o = i * 6;
      index[o] = v; index[o + 1] = v + 1; index[o + 2] = v + 2;
      index[o + 3] = v + 2; index[o + 4] = v + 1; index[o + 5] = v + 3;
    }
    const geo = new THREE.BufferGeometry();
    this.tracerPosAttr = new THREE.BufferAttribute(positions, 3);
    this.tracerPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.tracerColAttr = new THREE.BufferAttribute(colors, 3);
    this.tracerColAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.tracerPosAttr);
    geo.setAttribute('color', this.tracerColAttr);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10000);
    const tracerMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    this.tracerMesh = new THREE.Mesh(geo, tracerMat);
    this.tracerMesh.frustumCulled = false;
    this.tracerMesh.renderOrder = 5;
    this.tracerPool = [];
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracerPool.push({
        active: false,
        zeroed: true,
        t: 0,
        life: TRACER_LIFE,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        color: new THREE.Color(1, 0.85, 0.63),
        width: 0.03
      });
    }
    this.tracerIdx = 0;

    // ---- 枪口闪光 Sprite 池 ----
    this.flashTex = makeFlashTexture();
    this.flashes = [];
    for (let i = 0; i < FLASH_SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.flashTex || null,
        color: 0xffc97a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 1,
        fog: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 6;
      this.flashes.push({ sprite, mat, active: false, t: 0, life: FLASH_LIFE, scale: 0.5 });
    }
    this.flashIdx = 0;

    // ---- 枪口光源环（常驻 intensity 0，避免增删灯触发材质重编译） ----
    this.lights = [];
    for (let i = 0; i < MUZZLE_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffb45f, 0, 10, 2);
      this.lights.push({ light, active: false, t: 0, peak: 3.2 });
    }
    this.lightIdx = 0;
  }

  _ensureAdded() {
    if (this._added) return;
    const scene = this.game ? this.game.scene : null;
    if (!scene) return;
    scene.add(this.tracerMesh);
    for (let i = 0; i < this.flashes.length; i++) scene.add(this.flashes[i].sprite);
    for (let i = 0; i < this.lights.length; i++) scene.add(this.lights[i].light);
    this._added = true;
  }

  // ---- 粒子爆点（命中火花/尘土/血雾/水花伴随） ----
  spawnBurst(pos, colorHex, count = 10, speed = 6, life = 0.6, size = 0.16) {
    if (!this.game || !this.game.scene) return;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = pos.x;
      positions[i3 + 1] = pos.y;
      positions[i3 + 2] = pos.z;
      const theta = Math.random() * Math.PI * 2;
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const s = speed * (0.4 + 0.6 * Math.random());
      velocities[i3] = Math.cos(theta) * sinPhi * s;
      velocities[i3 + 1] = cosPhi * s;
      velocities[i3 + 2] = Math.sin(theta) * sinPhi * s;
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(positions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(colorHex),
      size,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.game.scene.add(points);
    this.bursts.push({ points, geo, mat, attr, velocities, count, t: 0, life });
  }

  // ---- 曳光：from -> to，0.08s 淡出 ----
  tracer(from, to, colorHex = '#ffd9a0', width = 0.03) {
    this._ensureAdded();
    const tr = this.tracerPool[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % MAX_TRACERS;
    tr.active = true;
    tr.zeroed = false;
    tr.t = 0;
    tr.life = TRACER_LIFE;
    tr.from.copy(from);
    tr.to.copy(to);
    tr.color.set(colorHex);
    tr.width = width;
  }

  // ---- 枪口闪光：sprite 40ms +（可选）点光 ----
  muzzleFlash(pos, useLight = true, scale = 1) {
    this._ensureAdded();
    const f = this.flashes[this.flashIdx];
    this.flashIdx = (this.flashIdx + 1) % FLASH_SPRITES;
    f.active = true;
    f.t = 0;
    f.scale = (0.42 + Math.random() * 0.16) * scale;
    f.sprite.position.copy(pos);
    f.mat.rotation = Math.random() * Math.PI * 2;
    f.mat.opacity = 1;
    f.sprite.scale.set(f.scale, f.scale, 1);
    f.sprite.visible = true;
    if (useLight) {
      const L = this.lights[this.lightIdx];
      this.lightIdx = (this.lightIdx + 1) % MUZZLE_LIGHTS;
      L.active = true;
      L.t = 0;
      L.peak = 3.4 * scale;
      L.light.position.copy(pos);
      L.light.intensity = L.peak;
    }
  }

  _zeroTracer(i) {
    const pArr = this.tracerPosAttr.array;
    const cArr = this.tracerColAttr.array;
    const base = i * 12;
    for (let k = 0; k < 12; k++) {
      pArr[base + k] = 0;
      cArr[base + k] = 0;
    }
  }

  update(dt) {
    this._ensureAdded();

    // 爆点粒子
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      if (b.t >= b.life) {
        this.game.scene.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const arr = b.attr.array;
      const vel = b.velocities;
      for (let j = 0; j < b.count; j++) {
        const j3 = j * 3;
        vel[j3 + 1] -= 5 * dt;
        arr[j3] += vel[j3] * dt;
        arr[j3 + 1] += vel[j3 + 1] * dt;
        arr[j3 + 2] += vel[j3 + 2] * dt;
      }
      b.attr.needsUpdate = true;
      const k = 1 - b.t / b.life;
      b.mat.opacity = k * k;
    }

    // 曳光四边形
    const cam = this.game ? this.game.camera : null;
    let tracersDirty = false;
    const pArr = this.tracerPosAttr.array;
    const cArr = this.tracerColAttr.array;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const tr = this.tracerPool[i];
      if (!tr.active) {
        if (!tr.zeroed) {
          this._zeroTracer(i);
          tr.zeroed = true;
          tracersDirty = true;
        }
        continue;
      }
      tr.t += dt;
      if (tr.t >= tr.life) {
        tr.active = false;
        this._zeroTracer(i);
        tr.zeroed = true;
        tracersDirty = true;
        continue;
      }
      const seg = this._v1.copy(tr.to).sub(tr.from);
      const mid = this._v2.copy(tr.from).addScaledVector(seg, 0.5);
      const toCam = cam ? this._v3.copy(cam.position).sub(mid) : this._v3.set(0, 1, 0);
      const side = this._v4.crossVectors(seg, toCam);
      if (side.lengthSq() < 1e-8) side.set(0, 1, 0);
      side.normalize().multiplyScalar(tr.width);
      const base = i * 12;
      // v0 = from - side, v1 = from + side, v2 = to - side, v3 = to + side
      pArr[base] = tr.from.x - side.x; pArr[base + 1] = tr.from.y - side.y; pArr[base + 2] = tr.from.z - side.z;
      pArr[base + 3] = tr.from.x + side.x; pArr[base + 4] = tr.from.y + side.y; pArr[base + 5] = tr.from.z + side.z;
      pArr[base + 6] = tr.to.x - side.x; pArr[base + 7] = tr.to.y - side.y; pArr[base + 8] = tr.to.z - side.z;
      pArr[base + 9] = tr.to.x + side.x; pArr[base + 10] = tr.to.y + side.y; pArr[base + 11] = tr.to.z + side.z;
      const a = (1 - tr.t / tr.life) * 1.15;
      const r = tr.color.r * a, g = tr.color.g * a, bl = tr.color.b * a;
      for (let v = 0; v < 4; v++) {
        const cb = base + v * 3;
        cArr[cb] = r; cArr[cb + 1] = g; cArr[cb + 2] = bl;
      }
      tracersDirty = true;
    }
    if (tracersDirty) {
      this.tracerPosAttr.needsUpdate = true;
      this.tracerColAttr.needsUpdate = true;
    }

    // 枪口闪光 sprite
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      f.t += dt;
      if (f.t >= f.life) {
        f.active = false;
        f.sprite.visible = false;
        continue;
      }
      const k = 1 - f.t / f.life;
      f.mat.opacity = k;
      const s = f.scale * (1 + (1 - k) * 0.55);
      f.sprite.scale.set(s, s, 1);
    }

    // 枪口光
    for (let i = 0; i < this.lights.length; i++) {
      const L = this.lights[i];
      if (!L.active) continue;
      L.t += dt;
      if (L.t >= LIGHT_FADE) {
        L.active = false;
        L.light.intensity = 0;
        continue;
      }
      L.light.intensity = L.peak * (1 - L.t / LIGHT_FADE);
    }
  }

  reset() {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      if (this.game && this.game.scene) this.game.scene.remove(b.points);
      b.geo.dispose();
      b.mat.dispose();
    }
    this.bursts.length = 0;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const tr = this.tracerPool[i];
      tr.active = false;
      this._zeroTracer(i);
      tr.zeroed = true;
    }
    this.tracerPosAttr.needsUpdate = true;
    this.tracerColAttr.needsUpdate = true;
    for (let i = 0; i < this.flashes.length; i++) {
      this.flashes[i].active = false;
      this.flashes[i].sprite.visible = false;
    }
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].active = false;
      this.lights[i].light.intensity = 0;
    }
  }
}
