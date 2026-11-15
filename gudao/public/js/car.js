// 载具：吉普 / 皮卡（Toolbench Low-poly Vehicles Kit, CC0）。接口与原来的马一致：canMount / mount / dismount / updateHorse / seatRider
import * as THREE from 'three';
import { A, alignPelvis, straddle } from './assets.js';
import { terrainH, collide, boxes } from './scene.js';

const MAXV = 21, REV = 6, ACC = 9, BRAKE = 16;
const PAINT = [0x4a5236, 0x6e6046, 0x3a3c40, 0x5a4a32, 0x2e3a2a];
export const cars = [];
let hitCb = null;
export function onCarHit(f) { hitCb = f; }

export function createCar(scene, at, kind = 'suv', yaw = 0) {
  const src = A[kind]; if (!src) return null;
  const root = new THREE.Group();
  const body = src.scene.clone(true);
  const paint = new THREE.Color(PAINT[Math.random() * PAINT.length | 0]);
  const wheels = [];
  body.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      o.material = ms.map(m => { const c = m.clone(); if (/Paint/i.test(m.name)) { c.color.copy(paint); c.roughness = .75; c.metalness = .2; } return c; });
      if (o.material.length === 1) o.material = o.material[0];
    }
    if (/^Wheel_/.test(o.name)) wheels.push(o);
  });
  root.add(body); scene.add(root);
  const box = new THREE.Box3().setFromObject(body), size = box.getSize(new THREE.Vector3());
  const C = { kind, root, body, wheels, pos: at.clone(), yaw, pitch: 0, roll: 0, speed: 0, state: 'idle', rider: null, len: size.z, wid: size.x, hgt: size.y,
    seat: new THREE.Vector3(-0.38, kind === 'pickup' ? 0.78 : 0.72, kind === 'pickup' ? 0.35 : 0.1), hp: 400, col: null, h: { root } };
  C.pos.y = terrainH(C.pos.x, C.pos.z);
  // 停着的车也是掩体：一个按朝向取外接盒的碰撞体（行驶时每帧更新）
  C.col = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: 0, maxY: 0, b: new THREE.Box3(), car: C };
  boxes.push(C.col);
  place(C); cars.push(C);
  return C;
}
function place(C) {
  C.root.position.copy(C.pos);
  C.root.rotation.set(0, C.yaw, 0); C.root.rotateX(C.pitch); C.root.rotateZ(C.roll);
  const c = Math.abs(Math.cos(C.yaw)), s = Math.abs(Math.sin(C.yaw));
  const hx = (C.wid * c + C.len * s) / 2 * .85, hz = (C.len * c + C.wid * s) / 2 * .85;
  const b = C.col; b.minX = C.pos.x - hx; b.maxX = C.pos.x + hx; b.minZ = C.pos.z - hz; b.maxZ = C.pos.z + hz;
  b.minY = C.pos.y + .25; b.maxY = C.pos.y + C.hgt * .8; b.b.min.set(b.minX, b.minY, b.minZ); b.b.max.set(b.maxX, b.maxY, b.maxZ);
}

export const canMount = (C, P) => C && !C.rider && C.hp > 0 && C.pos.distanceTo(P.pos) < Math.max(4, C.len * .7);
export function mount(C, P) { C.rider = P; C.state = 'ridden'; C.col.minY = 99; C.col.maxY = 99; C.col.b.min.y = C.col.b.max.y = 99; }
export function dismount(C, P) {
  C.rider = null; C.state = 'idle';
  const left = new THREE.Vector3(-Math.cos(C.yaw), 0, Math.sin(C.yaw));
  P.pos.copy(C.pos).addScaledVector(left, C.wid / 2 + .7);
  collide(P.pos, .4, P.pos.y); P.pos.y = terrainH(P.pos.x, P.pos.z);
  place(C);
}
export function nearestCar(p) {
  let best = null, bd = 1e9;
  for (const c of cars) { const d = c.pos.distanceToSquared(p); if (d < bd && c.hp > 0) { bd = d; best = c; } }
  return best;
}

const _f = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
// input: { mx, mz, gallop, camYaw }  摇杆方向相对镜头，车头转向摇杆方向
export function updateHorse(C, dt, input, fx) {
  if (C.rider) {
    const m = Math.min(1, Math.hypot(input.mx, input.mz));
    let throttle = 0, steer = 0;
    if (m > .12) {
      const cy = input.camYaw, fx_ = -Math.sin(cy), fz_ = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      const want = Math.atan2(rx * input.mx - fx_ * input.mz, rz * input.mx - fz_ * input.mz);   // 世界里想去的方向
      let d = Math.atan2(Math.sin(want - C.yaw), Math.cos(want - C.yaw));
      if (Math.abs(d) > 2.3 && C.speed < 4) { throttle = -m; d = Math.atan2(Math.sin(want + Math.PI - C.yaw), Math.cos(want + Math.PI - C.yaw)); steer = -THREE.MathUtils.clamp(d * 1.6, -1, 1); }
      else { throttle = m * (Math.abs(d) > 1.6 ? .4 : 1); steer = THREE.MathUtils.clamp(d * 1.6, -1, 1); }
    }
    if (throttle > 0) C.speed += (C.speed < 0 ? BRAKE : ACC * (input.gallop ? 1.3 : 1)) * throttle * dt;
    else if (throttle < 0) C.speed += (C.speed > 0 ? -BRAKE : -ACC * .6) * -throttle * dt;
    else C.speed -= Math.sign(C.speed) * Math.min(Math.abs(C.speed), 5 * dt);
    C.speed = THREE.MathUtils.clamp(C.speed, -REV, MAXV);
    const turn = steer * 1.7 * THREE.MathUtils.clamp(Math.abs(C.speed) / 6, 0, 1) * Math.sign(C.speed || 1);
    C.yaw += turn * dt;
  } else C.speed -= Math.sign(C.speed) * Math.min(Math.abs(C.speed), 8 * dt);
  if (Math.abs(C.speed) < .01 && !C.rider) return;
  _f.set(Math.sin(C.yaw), 0, Math.cos(C.yaw));
  _p.copy(C.pos).addScaledVector(_f, C.speed * dt);
  // 撞墙：用车身半宽做圆形碰撞，被推开就减速
  const ox = _p.x, oz = _p.z;
  const save = C.col.minY; C.col.minY = 99;
  collide(_p, C.wid * .55, C.pos.y);
  _s.copy(_p).addScaledVector(_f, C.len * .32); const fx0 = _s.x, fz0 = _s.z; collide(_s, C.wid * .5, C.pos.y);
  const push = Math.hypot(_s.x - fx0, _s.z - fz0) + Math.hypot(_p.x - ox, _p.z - oz);
  C.col.minY = save;
  if (push > .02) { _p.x += _s.x - fx0; _p.z += _s.z - fz0; if (Math.abs(C.speed) > 8 && C.rider && hitCb) hitCb(null, C, Math.abs(C.speed)); C.speed *= .3; }
  C.pos.x = _p.x; C.pos.z = _p.z;
  // 贴地：前后轮高度算俯仰，左右算侧倾
  const L = C.len * .35, W = C.wid * .4;
  const hf = terrainH(C.pos.x + _f.x * L, C.pos.z + _f.z * L), hb = terrainH(C.pos.x - _f.x * L, C.pos.z - _f.z * L);
  const hl = terrainH(C.pos.x - _f.z * W, C.pos.z + _f.x * W), hr = terrainH(C.pos.x + _f.z * W, C.pos.z - _f.x * W);
  C.pos.y += ((hf + hb + hl + hr) / 4 - C.pos.y) * Math.min(1, dt * 12);
  C.pitch += (-Math.atan2(hf - hb, L * 2) - C.pitch) * Math.min(1, dt * 8);
  C.roll += (Math.atan2(hl - hr, W * 2) - C.roll) * Math.min(1, dt * 8);
  for (const w of C.wheels) {
    w.rotation.x += C.speed * dt / .38;
    if (/F[LR]$/.test(w.name)) w.rotation.y = 0;
  }
  // 撞人
  if (hitCb && Math.abs(C.speed) > 5) hitCb(C.pos, C, Math.abs(C.speed));
  if (fx && Math.abs(C.speed) > 8 && Math.random() < dt * 14) fx.dustKick(_s.copy(C.pos).addScaledVector(_f, -C.len * .45).setY(C.pos.y + .15), .6 + Math.abs(C.speed) * .04);
  place(C);
}

// 坐到驾驶座
const _seat = new THREE.Vector3();
export function seatRider(C, ch) {
  ch.root.rotation.set(0, C.yaw, 0); ch.root.rotateX(C.pitch);
  straddle(ch, .18);
  C.root.updateMatrixWorld(true);
  _seat.copy(C.seat).applyMatrix4(C.root.matrixWorld);
  alignPelvis(ch, _seat);
}
export function callHorse() {}
export function updateReins() {}
