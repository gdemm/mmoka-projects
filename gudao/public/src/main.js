import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AssetLib } from './core/assets.js';
import { Island } from './world/island.js';
import { Sky } from './world/sky.js';
import { WaterSurface } from './world/water.js';
import { POI } from './world/poi.js';
import { Flora } from './world/flora.js';
import { Effects } from './combat/effects.js';
import { Guns } from './combat/guns.js';
import { Loot } from './systems/loot.js';
import { Zone } from './world/zone.js';
import { Player } from './player/player.js';
import { Bots } from './entities/bots.js';
import { Drop } from './world/dropphase.js';
import { Match } from './systems/match.js';
import { AudioSys } from './audio/audio.js';
import { HUD } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { installTouch } from './ui/touch.js';

window.__TOUCH = /[?&]touch=1/.test(location.search) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);

class Game {
  constructor(assets) {
    this.assets = assets;
    this.state = 'menu';
    // 固定上午光照（BR 一局约 6-8 分钟，不做昼夜循环）
    this.time = { elapsed: 0, dayTime: 0.42 };

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.__TOUCH ? 1.25 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.5;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = window.__TOUCH ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    document.body.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // 中性 IBL 环境贴图（PMREM 预滤波 RoomEnvironment）：高 metalness 的枪械金属件
    // 在无 env 反射时会读成近黑的死块；给一张轻量室内探针让金属吃到反射 -> 出金属高光/层次。
    // 白天静态、仅生成一次；soldier/prop/env 多为高糙度，受影响甚微。
    {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      // r160 无 scene.environmentIntensity；环境贡献的强弱由各材质 envMapIntensity 控制
      // （枪械材质在 assets.js 里按需调，其余材质 default=1 但多为高糙度，几乎无反射）。
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 3000);
    this.camera.position.set(0, 180, 400);
    this.camera.lookAt(0, 20, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.5, 0.95));
    this.composer.addPass(new OutputPass());

    this.input = {
      keys: new Set(),
      justPressed: new Set(),
      mouse: { dx: 0, dy: 0 },
      wheel: 0,
      moveX: 0, moveY: 0, // 触屏摇杆模拟量
      leftDown: false,   // 按住（全自动连发）
      leftClick: false,  // 单帧点击（半自动）
      rightDown: false,  // 按住开镜
      pointerLocked: false
    };

    // 构造顺序（合同规定）：island, sky, water, poi, flora, effects, guns,
    // loot, zone, player, bots, drop, match, audio, hud, menus
    this.island = new Island(this);
    this.sky = new Sky(this);
    this.water = new WaterSurface(this);
    this.poi = new POI(this);
    this.flora = new Flora(this);
    this.effects = new Effects(this);
    this.guns = new Guns(this);
    this.loot = new Loot(this);
    this.zone = new Zone(this);
    this.player = new Player(this);
    this.bots = new Bots(this);
    this.drop = new Drop(this);
    this.match = new Match(this);
    this.audio = new AudioSys(this);
    this.hud = new HUD(this);
    this.menus = new Menus(this);

    this._ambienceStarted = false;
    this.wireInput();
    window.addEventListener('resize', () => this.onResize());
  }

  setState(s) {
    this.state = s;
    this.menus.onState(s);
    this.hud.setVisible(s === 'playing' || s === 'drop');
    if (s === 'playing' || s === 'drop') {
      this.requestPointerLock();
    } else {
      this.releasePointerLock();
      this.input.leftDown = false;
      this.input.rightDown = false;
    }
  }

  requestPointerLock() {
    if (window.__TOUCH) return;
    const el = this.renderer.domElement;
    if (this.input.pointerLocked || !el.requestPointerLock) return;
    try {
      const p = el.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (err) {
      // 无指针锁环境（如 headless）下静默忽略
    }
  }

  releasePointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    } catch (err) {
      // 同上
    }
  }

  // 开始/重开一局：按文档顺序重置 zone/loot/bots/player/drop/match，
  // 然后进入跳伞阶段（不刷新页面）。
  restartMatch() {
    this.zone.reset();
    this.loot.reset();
    this.bots.reset();
    this.player.reset();
    this.drop.reset();
    this.match.reset();
    this.guns.reset();
    this.effects.reset();
    // hud 没有 reset()：清掉上一局残留的击杀播报/提示行
    // （结算页期间 hud.update 不运行，计时器不走，否则会带进下一局）
    for (const arr of [this.hud.kfItems, this.hud.notifyItems]) {
      if (!Array.isArray(arr)) continue;
      for (const it of arr) {
        if (it.dom && it.dom.parentNode) it.dom.parentNode.removeChild(it.dom);
      }
      arr.length = 0;
    }
    this.setState('drop');
    this.drop.begin();
    this.match.start();
    if (!this._ambienceStarted) {
      this.audio.startAmbience();
      this._ambienceStarted = true;
    }
  }

  // 主菜单「开始游戏」与结算页「再来一局」走同一条链
  startMatch() {
    this.restartMatch();
  }

  returnToLobby() {
    this.setState('menu');
    this.menus.showMain();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  wireInput() {
    const input = this.input;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault(); // 本游戏无背包界面，仅禁用默认焦点切换
      if (e.repeat) return;
      input.keys.add(e.code);
      input.justPressed.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      input.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      input.keys.clear();
      input.leftDown = false;
      input.rightDown = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!input.pointerLocked) return;
      input.mouse.dx += e.movementX;
      input.mouse.dy += e.movementY;
    });

    window.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing' && this.state !== 'drop') return;
      if (e.button === 0) {
        input.leftDown = true;
        input.leftClick = true;
      } else if (e.button === 2) {
        input.rightDown = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) input.leftDown = false;
      else if (e.button === 2) input.rightDown = false;
    });

    window.addEventListener('wheel', (e) => {
      input.wheel += e.deltaY;
    }, { passive: true });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      input.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (!input.pointerLocked) {
        input.leftDown = false;
        input.rightDown = false;
        if (this.state === 'playing') {
          // 浏览器按 Esc 退出指针锁时不派发 keydown，这里兜底进入暂停
          input.justPressed.delete('Escape');
          this.setState('paused');
        }
        // drop 阶段失锁不暂停，点击画布重新锁定
      }
    });

    this.renderer.domElement.addEventListener('click', () => {
      if ((this.state === 'playing' || this.state === 'drop') && !input.pointerLocked) {
        this.requestPointerLock();
      }
    });
  }

  routeKeys() {
    const jp = this.input.justPressed;
    if (jp.has('Escape')) {
      if (this.state === 'playing') this.setState('paused');
      else if (this.state === 'paused') this.setState('playing');
      // drop 阶段忽略 Esc
    }
    if (jp.has('KeyM') && this.state === 'playing') {
      if (typeof this.hud.toggleBigMap === 'function') this.hud.toggleBigMap();
      else this.hud.bigMap = !this.hud.bigMap;
    }
    // Tab：无操作（默认行为已在 keydown 中禁用）
  }
}

function buildBootSplash() {
  // 样式统一由 styles.css 的 #boot-splash / .boot-splash-* 区块负责，避免双份真相
  const div = document.createElement('div');
  div.id = 'boot-splash';
  const title = document.createElement('div');
  title.className = 'boot-splash-title';
  title.textContent = '孤 岛 吃 鸡';
  const line = document.createElement('div');
  line.className = 'boot-splash-tip';
  line.textContent = '正在空投物资……(0/19)';
  div.appendChild(title);
  div.appendChild(line);
  document.body.appendChild(div);
  return { div, line };
}

const bootSplash = buildBootSplash();
const assets = new AssetLib();
try {
  await assets.loadAll((done, total) => {
    bootSplash.line.textContent = `正在空投物资……(${done}/${total})`;
  });
} catch (err) {
  console.error('[boot] 资源加载失败:', err);
  const msg = err && err.message ? err.message : String(err);
  bootSplash.line.textContent = `资源加载失败：${msg}（请刷新重试）`;
  bootSplash.line.style.cssText += 'color:#e07a6a;opacity:1;animation:none;max-width:80%;text-align:center;';
  throw err;
}

const game = new Game(assets);
game.setState('menu');
game.menus.showMain();
window.game = game;
if (window.__TOUCH) installTouch(game);

const clock = new THREE.Clock();
let splashHidden = false;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  game.time.elapsed += dt;

  game.routeKeys();

  const s = game.state;
  if (s === 'drop') {
    game.sky.update(dt);
    game.water.update(dt);
    game.island.update(dt);
    game.drop.update(dt);
    game.player.update(dt);
    game.bots.update(dt);
    game.zone.update(dt);
    game.effects.update(dt);
    game.hud.update(dt);
    game.audio.update(dt);
  } else if (s === 'playing') {
    game.sky.update(dt);
    game.water.update(dt);
    game.island.update(dt);
    game.poi.update(dt);
    game.loot.update(dt);
    game.player.update(dt);
    game.bots.update(dt);
    game.zone.update(dt);
    game.guns.update(dt);
    game.effects.update(dt);
    game.match.update(dt);
    game.hud.update(dt);
    game.audio.update(dt);
  } else {
    // menu / paused / dead / victory：世界静帧渲染（天空/海面/地形/特效仍流动）
    game.sky.update(dt);
    game.water.update(dt);
    game.island.update(dt);
    game.effects.update(dt);
    if (s === 'menu') {
      // 主菜单：环岛巡航镜头
      const a = game.time.elapsed * 0.04;
      game.camera.position.set(Math.sin(a) * 400, 180, Math.cos(a) * 400);
      game.camera.lookAt(0, 20, 0);
    }
  }

  if (window.__TOUCH) game.renderer.render(game.scene, game.camera); else game.composer.render();

  if (!splashHidden) {
    splashHidden = true;
    bootSplash.div.remove();
  }

  const input = game.input;
  input.justPressed.clear();
  input.leftClick = false;
  input.mouse.dx = 0;
  input.mouse.dy = 0;
  input.wheel = 0;
}

requestAnimationFrame(loop);
