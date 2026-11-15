import * as THREE from 'three';
import { Sky as SkyDome } from 'three/addons/objects/Sky.js';
import { mulberry32 } from '../core/noise.js';

// 固定时刻：上午偏晚（dayTime = 0.42），BR 单局约 6-8 分钟，不做昼夜循环。
// 光照常量在构造时一次算好，update 只负责跟随相机，保持极低开销。
const DAY_TIME = 0.42;
const SKY_SCALE = 2600; // 相机 far 3000，天穹/星空/日盘都收在视距内
const SPRITE_DIST = 2300;
const FOG_COLOR = 0x9fb8c8;
const FOG_NEAR = 150;
const FOG_FAR = 2400;

const COL_SUN_NOON = new THREE.Color(0xfff6e2);
const COL_SUN_HORIZON = new THREE.Color(0xffa45f);
const COL_HEMI_SKY = new THREE.Color(0xcfe3f2);
const COL_HEMI_GND = new THREE.Color(0x6f6b54);

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class Sky {
  constructor(game) {
    this.game = game;

    // 与全局时间约定保持一致：dayTime 恒为 0.42
    if (game.time) game.time.dayTime = DAY_TIME;

    const sunAngle = (DAY_TIME - 0.25) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const dayFactor = smoothstep(-0.06, 0.18, elev); // = 1（正午前）
    this.dayFactor = dayFactor;
    this.nightFactor = 1 - dayFactor; // 恒为 0，水面/音频等系统可放心读取
    this.sunDir = new THREE.Vector3(Math.cos(sunAngle) * 0.95, elev, -0.35).normalize();

    const scene = game.scene;

    // —— 直射阳光（晴朗热带，强度与 renderer exposure 0.5 配对） ——
    this.sun = new THREE.DirectionalLight(0xffffff, 6.5 * dayFactor);
    this.sun.color.lerpColors(COL_SUN_HORIZON, COL_SUN_NOON, smoothstep(0, 0.55, elev));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -85;
    sc.right = 85;
    sc.top = 85;
    sc.bottom = -85;
    sc.near = 10;
    sc.far = 900;
    this.sun.shadow.bias = -0.0005;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(COL_HEMI_SKY, COL_HEMI_GND, 0.35 + 1.05 * dayFactor);
    scene.add(this.hemi);

    // —— 天穹 / 星空 / 日盘 随相机平移 ——
    this.skyGroup = new THREE.Group();
    scene.add(this.skyGroup);

    this.skyMesh = new SkyDome();
    this.skyMesh.scale.setScalar(SKY_SCALE);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -1;
    this.skyUniforms = this.skyMesh.material.uniforms;
    this.skyUniforms.turbidity.value = 2.6;
    this.skyUniforms.rayleigh.value = 1.4;
    this.skyUniforms.mieCoefficient.value = 0.003;
    this.skyUniforms.mieDirectionalG.value = 0.8;
    this.skyUniforms.sunPosition.value.copy(this.sunDir).multiplyScalar(100);
    this.skyGroup.add(this.skyMesh);

    // 星空：固定白天（nightFactor=0）下永远不可见，仍保留组件以维持
    // 「夜晚有星」的天空模式约定（透明度跟随 nightFactor，开销为零）
    const rand = mulberry32(4242 + 53);
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const y = 0.06 + rand() * 0.94;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      starPos[i * 3] = Math.cos(theta) * r * 2200;
      starPos[i * 3 + 1] = y * 2200;
      starPos[i * 3 + 2] = Math.sin(theta) * r * 2200;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdfe8ff,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: this.nightFactor,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.visible = this.nightFactor > 0.01;
    this.skyGroup.add(this.stars);

    // —— 日盘 + 光晕（径向渐变贴图的 Sprite） ——
    const makeGlowTex = (innerStop, midAlpha) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const ctx = cv.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(innerStop, 'rgba(255,246,224,' + midAlpha + ')');
      grad.addColorStop(1, 'rgba(255,216,160,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    this.sunDiscMat = new THREE.SpriteMaterial({
      map: makeGlowTex(0.18, 0.95),
      color: COL_SUN_NOON,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.sunDisc = new THREE.Sprite(this.sunDiscMat);
    this.sunDisc.scale.setScalar(130);
    this.sunDisc.position.copy(this.sunDir).multiplyScalar(SPRITE_DIST);
    this.skyGroup.add(this.sunDisc);

    this.sunHaloMat = new THREE.SpriteMaterial({
      map: makeGlowTex(0.5, 0.35),
      color: COL_SUN_NOON,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.4,
    });
    this.sunHalo = new THREE.Sprite(this.sunHaloMat);
    this.sunHalo.scale.setScalar(460);
    this.sunHalo.position.copy(this.sunDir).multiplyScalar(SPRITE_DIST - 20);
    this.skyGroup.add(this.sunHalo);

    // —— 背景与雾（固定晴天值） ——
    if (!(scene.background instanceof THREE.Color)) {
      scene.background = new THREE.Color(FOG_COLOR);
    } else {
      scene.background.setHex(FOG_COLOR);
    }
    scene.fog = new THREE.Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);

    this._groundAnchor = new THREE.Vector3();
  }

  update(dt) {
    const game = this.game;
    if (game.time) game.time.dayTime = DAY_TIME; // 恒定，防止外部漂移

    const anchor = game.camera ? game.camera.position : this._groundAnchor;

    // 阴影体跟随相机的地面投影：跳伞高空时相机很高，
    // 把锚点 y 压回地表附近，保证地面建筑/人物阴影始终在阴影相机范围内
    this._groundAnchor.set(
      anchor.x,
      Math.min(Math.max(anchor.y, 0), 60),
      anchor.z
    );
    this.sun.position.copy(this._groundAnchor).addScaledVector(this.sunDir, 400);
    this.sun.target.position.copy(this._groundAnchor);

    this.skyGroup.position.set(anchor.x, 0, anchor.z);
  }
}
