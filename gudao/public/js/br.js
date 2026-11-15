// 大逃杀：沙暴圈、物资箱、机器人名字
import * as THREE from 'three';
import { A, fit } from './assets.js';
import { POIS, floorAt, boxes } from './scene.js';

export const GUNS = {
  pistol: { key: 'pistol', name: 'P92 手枪', mag: 12, dmg: 26, head: 55, cd: .25, reload: 1.3, range: 120 },
  smg: { key: 'smg', name: 'UMP 冲锋枪', mag: 25, dmg: 22, head: 40, cd: .09, reload: 1.9, range: 120, auto: true },
  rifle: { key: 'rifle', name: 'M4 步枪', mag: 30, dmg: 32, head: 60, cd: .11, reload: 2.2, range: 260, auto: true },
  shotgun: { key: 'shotgun', name: 'S686 霰弹枪', mag: 5, dmg: 100, head: 130, cd: .8, reload: 2.4, range: 30, falloff: true },
  sniper: { key: 'sniper', name: 'Kar 狙击枪', mag: 5, dmg: 90, head: 220, cd: 1.3, reload: 2.8, range: 400, zoom: true },
};
export const NAMES = ['幽灵', '毒蛇', '猎鹰', '铁锤', '夜鹰', '老K', '雷子', '黑熊', '阿杰', '大刘', '狙神', '胖虎', '风行', '白狼', '老炮',
  '猴子', '刀锋', '石头', '闪电', '山猫', '铁军', '黑桃', '北风', '小李'];
// 沙暴阶段：等待秒数、收缩秒数、目标半径、圈外每秒伤害
export const PHASES = [
  { wait: 70, shrink: 45, r: 170, dmg: 1 },
  { wait: 50, shrink: 35, r: 95, dmg: 2 },
  { wait: 40, shrink: 30, r: 50, dmg: 4 },
  { wait: 30, shrink: 25, r: 22, dmg: 7 },
  { wait: 20, shrink: 20, r: 0, dmg: 12 },
];

export function createZone(scene) {
  const Z = { cx: 0, cz: 0, r: 330, from: { x: 0, z: 0, r: 330 }, to: { x: 0, z: 0, r: 330 }, phase: -1, t: 0, shrinking: false, dmg: .5, next: null };
  // 沙暴墙：开口圆柱，内侧可见
  const geo = new THREE.CylinderGeometry(1, 1, 60, 96, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){ float a=atan(vW.z,vW.x)*30.; float v=n(vec2(a+uT*2.,vW.y*.15-uT*.6))*.6+n(vec2(a*2.3-uT*3.,vW.y*.4))*.4;
        float fade=smoothstep(0.,.15,vUv.y)*(1.-smoothstep(.55,1.,vUv.y));
        gl_FragColor=vec4(mix(vec3(.15,.4,1.),vec3(.5,.8,1.),v), (.35+.35*v)*fade); }`,
  });
  const wall = new THREE.Mesh(geo, mat); wall.renderOrder = 5; wall.frustumCulled = false; scene.add(wall);
  const pick = (r0, r1, cx, cz) => { const a = Math.random() * 6.283, d = Math.random() * Math.max(0, r0 - r1) * .85; return { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d }; };
  Z.start = () => {
    Z.phase = 0; Z.t = 0; Z.shrinking = false; Z.r = 330; Z.cx = 0; Z.cz = -20;
    const c = pick(160, PHASES[0].r, 0, -20); Z.from = { x: Z.cx, z: Z.cz, r: Z.r }; Z.to = { x: c.x, z: c.z, r: PHASES[0].r }; Z.dmg = .5;
  };
  Z.update = (dt, time) => {
    mat.uniforms.uT.value = time;
    if (Z.phase >= 0 && Z.phase < PHASES.length) {
      const P = PHASES[Z.phase]; Z.t += dt;
      if (!Z.shrinking && Z.t >= P.wait) { Z.shrinking = true; Z.t = 0; Z.ev = 'shrink'; }
      if (Z.shrinking) {
        const k = Math.min(1, Z.t / P.shrink);
        Z.cx = THREE.MathUtils.lerp(Z.from.x, Z.to.x, k); Z.cz = THREE.MathUtils.lerp(Z.from.z, Z.to.z, k); Z.r = THREE.MathUtils.lerp(Z.from.r, Z.to.r, k);
        if (k >= 1) {
          Z.dmg = P.dmg; Z.phase++; Z.t = 0; Z.shrinking = false;
          if (Z.phase < PHASES.length) { const c = pick(Z.r, PHASES[Z.phase].r, Z.cx, Z.cz); Z.from = { x: Z.cx, z: Z.cz, r: Z.r }; Z.to = { x: c.x, z: c.z, r: PHASES[Z.phase].r }; Z.ev = 'next'; }
        }
      }
    }
    wall.position.set(Z.cx, 10, Z.cz); wall.scale.set(Math.max(.5, Z.r), 1, Math.max(.5, Z.r));
  };
  Z.timeLeft = () => { if (Z.phase < 0 || Z.phase >= PHASES.length) return 0; const P = PHASES[Z.phase]; return Math.ceil((Z.shrinking ? P.shrink : P.wait) - Z.t); };
  Z.outside = (x, z) => Math.hypot(x - Z.cx, z - Z.cz) > Z.r;
  Z.randomInside = (k = .8) => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * Math.max(1, Z.to.r) * k; return new THREE.Vector3(Z.to.x + Math.cos(a) * d, 0, Z.to.z + Math.sin(a) * d); };
  return Z;
}

// 物资箱：散在各据点，靠近自动拾取
export function createLoot(scene) {
  const list = [];
  const R = (a, b) => a + Math.random() * (b - a);
  const kinds = [['rifle', 3], ['smg', 3], ['shotgun', 2], ['sniper', 1], ['ammo', 6], ['med', 4], ['armor', 2]];
  const roll = () => { let s = 0; for (const k of kinds) s += k[1]; let r = Math.random() * s; for (const k of kinds) { r -= k[1]; if (r < 0) return k[0]; } return 'ammo'; };
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: .35, depthWrite: false });
  const ring = new THREE.RingGeometry(.45, .62, 24); ring.rotateX(-Math.PI / 2);
  for (const p of POIS) {
    const n = p.r > 40 ? 14 : 9;
    for (let i = 0; i < n; i++) {
      let x, z, tries = 0;
      do { const a = Math.random() * 6.283, d = R(3, p.r * .8); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; tries++; }
      while (tries < 20 && boxes.some(b => x > b.minX - .5 && x < b.maxX + .5 && z > b.minZ - .5 && z < b.maxZ + .5));
      const g = new THREE.Group();
      if (A.crate) g.add(fit(A.crate.scene.clone(true), .42));
      const r = new THREE.Mesh(ring, glowMat); r.position.y = .03; g.add(r);
      g.position.set(x, floorAt(x, z), z); g.userData.kind = roll(); scene.add(g); list.push(g);
    }
  }
  return {
    list,
    drop(pos, kind) { const g = new THREE.Group(); if (A.crate) g.add(fit(A.crate.scene.clone(true), .42)); const r = new THREE.Mesh(ring, glowMat); r.position.y = .03; g.add(r); g.position.set(pos.x, floorAt(pos.x, pos.z), pos.z); g.userData.kind = kind; scene.add(g); list.push(g); },
    near(p, rad) { for (let i = 0; i < list.length; i++) { const g = list[i]; if (Math.hypot(g.position.x - p.x, g.position.z - p.z) < rad) return i; } return -1; },
    take(i) { const g = list[i]; scene.remove(g); list.splice(i, 1); return g.userData.kind; },
  };
}
