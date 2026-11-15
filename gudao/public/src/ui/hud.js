import * as THREE from 'three';
import { GUN_DB } from '../combat/guns.js';

const MAP_EXT = 780; // world half-extent shown on the map
const MINIMAP_CSS = 230; // css pixels of the minimap
const MINIMAP_BACKING = 460; // 2x backing for crispness
const TAU = Math.PI * 2;
const SCRATCH = new THREE.Vector3();

const VEST_LABELS = ['', '防弹衣 I', '防弹衣 II', '防弹衣 III'];

function el(tag, cls, parent, text) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (text !== undefined) d.textContent = text;
  if (parent) parent.appendChild(d);
  return d;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function fmtTime(t) {
  const s = Math.max(0, Math.ceil(t || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export class HUD {
  constructor(game) {
    this.game = game;
    this.root = el('div', null, document.body);
    this.root.id = 'hud';
    this.root.style.display = 'none';

    // ---- zone countdown chip (top-center) ----
    this.zoneChip = el('div', 'hud-zone-chip', this.root);
    this._zoneText = '';
    this._zoneDanger = false;

    // ---- big center banner (zone phases) ----
    this.banner = el('div', 'hud-zonebanner', this.root);
    this.bannerQueue = [];
    this.bannerT = -1;

    // ---- killfeed (top-left) ----
    this.killfeedBox = el('div', 'hud-killfeed', this.root);
    this.kfItems = [];

    // ---- right column: stats + minimap + notify ----
    const right = el('div', 'hud-right', this.root);
    const stats = el('div', 'hud-stats', right);
    const aliveChip = el('div', 'hud-stat', stats);
    el('span', 'hud-stat-label', aliveChip, '存活');
    this.aliveVal = el('span', 'hud-stat-value', aliveChip, '24');
    const killsChip = el('div', 'hud-stat', stats);
    el('span', 'hud-stat-label', killsChip, '击杀');
    this.killsVal = el('span', 'hud-stat-value', killsChip, '0');
    this._alive = -1;
    this._kills = -1;

    this.mapCanvas = el('canvas', 'hud-minimap', right);
    this.mapCanvas.width = MINIMAP_BACKING;
    this.mapCanvas.height = MINIMAP_BACKING;
    this.mapCanvas.style.width = MINIMAP_CSS + 'px';
    this.mapCanvas.style.height = MINIMAP_CSS + 'px';
    this.mapCtx = null;
    try {
      this.mapCtx = this.mapCanvas.getContext('2d');
    } catch (e) {
      this.mapCtx = null;
    }
    this.mapT = 1; // force a render on the first update

    this.notifyStack = el('div', 'hud-notify-stack', right);
    this.notifyItems = [];

    // ---- crosshair ----
    this.crosshair = el('div', 'hud-crosshair', this.root);
    el('div', 'hud-ch-line hud-ch-t', this.crosshair);
    el('div', 'hud-ch-line hud-ch-b', this.crosshair);
    el('div', 'hud-ch-line hud-ch-l', this.crosshair);
    el('div', 'hud-ch-line hud-ch-r', this.crosshair);
    el('div', 'hud-ch-dot', this.crosshair);
    this.chPip = el('div', 'hud-ch-pip', this.crosshair); // ADS 精瞄中心点
    this._chShown = null;
    this._chGap = -1;
    this._chAds = -1;

    // ---- hitmarker ----
    this.hitEl = el('div', 'hud-hitmarker', this.root);
    for (let i = 0; i < 4; i++) el('div', 'hud-hm-seg hud-hm-' + i, this.hitEl);
    this.hitT = 0;

    // ---- scope optic (sniper ADS) ----
    this.buildScope();
    this.scoped = false;

    // ---- damage vignette ----
    this.vignette = el('div', 'hud-vignette', this.root);
    this.flashT = 0;

    // ---- heal cast bar ----
    this.castWrap = el('div', 'hud-cast', this.root);
    this.castLabel = el('div', 'hud-cast-label', this.castWrap, '治疗中');
    const castBack = el('div', 'hud-cast-back', this.castWrap);
    this.castFill = el('div', 'hud-cast-fill', castBack);
    this._casting = false;
    this._castLabel = '治疗中';

    // ---- pickup / action prompt ----
    this.promptBox = el('div', 'hud-prompt', this.root);
    this.promptKey = el('span', 'hud-keycap', this.promptBox, 'E');
    this.promptLabel = el('span', 'hud-prompt-label', this.promptBox);
    this._promptText = null;

    // ---- bottom-center: armor pips + HP bar ----
    const bc = el('div', 'hud-bottom-center', this.root);
    this.vestRow = el('div', 'hud-vest-row', bc);
    this.vestPips = [];
    for (let i = 0; i < 3; i++) this.vestPips.push(el('div', 'hud-vest-pip', this.vestRow));
    this.vestLabel = el('span', 'hud-vest-label', this.vestRow, '');
    this._vest = -1;
    const hpRow = el('div', 'hud-hp-row', bc);
    const hpBack = el('div', 'hud-hp-back', hpRow);
    this.hpFill = el('div', 'hud-hp-fill', hpBack);
    this.hpNum = el('div', 'hud-hp-num', hpRow, '100');
    this._hp = -1;

    // ---- bottom-right: slots + gun + ammo ----
    const br = el('div', 'hud-bottom-right', this.root);
    const slotRow = el('div', 'hud-slot-row', br);
    this.slotEls = [];
    for (let i = 0; i < 2; i++) {
      const box = el('div', 'hud-slot', slotRow);
      el('span', 'hud-slot-num', box, String(i + 1));
      this.slotEls.push({ box, name: el('span', 'hud-slot-name', box, '空'), label: '空', active: false });
    }
    this.gunNameEl = el('div', 'hud-gun-name', br, '徒手');
    this._gunName = '徒手';
    const ammoRow = el('div', 'hud-ammo-row', br);
    this.ammoMag = el('span', 'hud-ammo-mag', ammoRow, '--');
    el('span', 'hud-ammo-sep', ammoRow, '/');
    this.ammoReserve = el('span', 'hud-ammo-reserve', ammoRow, '--');
    this._mag = null;
    this._reserve = null;

    // ---- bottom-left: heal chips ----
    const bl = el('div', 'hud-bottom-left', this.root);
    this.healChips = {};
    const mkHeal = (key, name) => {
      const chip = el('div', 'hud-heal-chip', bl);
      el('span', 'hud-keycap', chip, key);
      const txt = el('span', 'hud-heal-text', chip, name + ' ×0');
      this.healChips[key] = { chip, txt, name, count: -1 };
    };
    mkHeal('3', '绷带');
    mkHeal('4', '急救包');

    // ---- offscreen zone direction arrow ----
    this.zoneArrowWrap = el('div', 'hud-zone-arrow-wrap', this.root);
    this.zoneArrow = el('div', 'hud-zone-arrow', this.zoneArrowWrap);
    this._arrowShown = false;

    // ---- big map (M) ----
    this.bigWrap = el('div', 'hud-bigmap', this.root);
    const bigHead = el('div', 'hud-bigmap-head', this.bigWrap);
    el('span', 'hud-bigmap-title', bigHead, '岛屿地图');
    el('span', 'hud-bigmap-hint', bigHead, '按 M 关闭');
    this.bigCanvas = el('canvas', 'hud-bigmap-canvas', this.bigWrap);
    this.bigCtx = null;
    try {
      this.bigCtx = this.bigCanvas.getContext('2d');
    } catch (e) {
      this.bigCtx = null;
    }
    this._bigMap = false;

    // prerender the island once (island is constructed before hud)
    this.baseMap = null;
    this.buildBaseMap();
    this.renderMap(this.mapCtx, MINIMAP_BACKING);
  }

  // ======== island prerender ========

  heightColor(h) {
    const deep = [10, 53, 82];
    const shal = [29, 90, 116];
    const sand = [207, 195, 152];
    const grass = [93, 128, 72];
    const high = [138, 138, 122];
    if (h <= 0.25) return mix3(deep, shal, clamp01((h + 10) / 10.25));
    if (h <= 2.5) {
      const t = clamp01((h - 0.25) / 0.7);
      return mix3(shal, sand, t);
    }
    const base = mix3(sand, grass, clamp01((h - 2.5) / 2.2));
    return mix3(base, high, clamp01((h - 24) / 22));
  }

  buildBaseMap() {
    try {
      const N = 256;
      const c = document.createElement('canvas');
      c.width = N;
      c.height = N;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(N, N);
      const data = img.data;
      const island = this.game.island;
      const ok = island && typeof island.getHeight === 'function';
      let k = 0;
      for (let j = 0; j < N; j++) {
        const z = -MAP_EXT + ((j + 0.5) / N) * 2 * MAP_EXT;
        for (let i = 0; i < N; i++) {
          const x = -MAP_EXT + ((i + 0.5) / N) * 2 * MAP_EXT;
          let h = -10;
          if (ok) {
            try {
              h = island.getHeight(x, z);
            } catch (e) {
              h = -10;
            }
          }
          const col = this.heightColor(h);
          data[k] = col[0] | 0;
          data[k + 1] = col[1] | 0;
          data[k + 2] = col[2] | 0;
          data[k + 3] = 255;
          k += 4;
        }
      }
      ctx.putImageData(img, 0, 0);
      this.baseMap = c;
    } catch (e) {
      this.baseMap = null;
    }
  }

  // ======== map overlay renderer (shared by minimap + big map) ========

  renderMap(ctx, S) {
    if (!ctx) return;
    const g = this.game;
    const k = S / MINIMAP_CSS;
    const m = S / (2 * MAP_EXT);
    const wx = (x) => (x + MAP_EXT) * m;
    const wz = (z) => (z + MAP_EXT) * m;

    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#0a3552';
    ctx.fillRect(0, 0, S, S);
    if (this.baseMap) ctx.drawImage(this.baseMap, 0, 0, S, S);

    // zone circles
    const z = g.zone;
    if (z && z.currentCenter && z.currentR > 0) {
      const cx = wx(z.currentCenter.x);
      const cy = wz(z.currentCenter.z);
      const cr = z.currentR * m;
      ctx.beginPath();
      ctx.rect(0, 0, S, S);
      ctx.arc(cx, cy, cr, 0, TAU);
      ctx.fillStyle = 'rgba(46, 96, 176, 0.17)';
      ctx.fill('evenodd');
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, TAU);
      ctx.strokeStyle = 'rgba(86, 148, 224, 0.95)';
      ctx.lineWidth = 2 * k;
      ctx.stroke();
      if (z.targetCenter && z.targetR > 0 && (z.mode === 'wait' || z.mode === 'shrink')) {
        ctx.beginPath();
        ctx.arc(wx(z.targetCenter.x), wz(z.targetCenter.z), z.targetR * m, 0, TAU);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 1.3 * k;
        ctx.stroke();
      }
    }

    // POI labels
    const pois = g.poi && g.poi.pois;
    if (pois && pois.length) {
      ctx.font = Math.max(8, 9 * k) + "px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 3 * k;
      ctx.fillStyle = 'rgba(240, 242, 244, 0.92)';
      for (let i = 0; i < pois.length; i++) {
        const c = pois[i].center;
        if (!c) continue;
        ctx.fillText(pois[i].name || '', wx(c.x), wz(c.z));
      }
      ctx.shadowBlur = 0;
    }

    // plane chord + marker during drop
    if (g.state === 'drop' && g.drop) {
      const d = g.drop;
      const pp = (d.plane && d.plane.position) || d.planePos || null;
      const pv = d.planeDir || d.planeVel || d.vel || d.velocity || d.dir || null;
      if (pp) {
        let ux = 1;
        let uz = 0;
        if (pv && (pv.x || pv.z)) {
          const L = Math.hypot(pv.x, pv.z) || 1;
          ux = pv.x / L;
          uz = pv.z / L;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 1.2 * k;
          ctx.setLineDash([5 * k, 5 * k]);
          ctx.beginPath();
          ctx.moveTo(wx(pp.x - ux * 2200), wz(pp.z - uz * 2200));
          ctx.lineTo(wx(pp.x + ux * 2200), wz(pp.z + uz * 2200));
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(wx(pp.x), wz(pp.z));
        ctx.rotate(Math.atan2(uz, ux));
        ctx.beginPath();
        ctx.moveTo(8 * k, 0);
        ctx.lineTo(-6 * k, 5 * k);
        ctx.lineTo(-3 * k, 0);
        ctx.lineTo(-6 * k, -5 * k);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
    }

    // player arrow
    const p = g.player;
    if (p && p.pos) {
      let ang = 0;
      if (g.camera) {
        g.camera.getWorldDirection(SCRATCH);
        ang = Math.atan2(SCRATCH.z, SCRATCH.x);
      }
      ctx.save();
      ctx.translate(wx(p.pos.x), wz(p.pos.z));
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(7.5 * k, 0);
      ctx.lineTo(-5 * k, 4.8 * k);
      ctx.lineTo(-5 * k, -4.8 * k);
      ctx.closePath();
      ctx.fillStyle = '#ffd24a';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.lineWidth = 1 * k;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ======== sniper optic ========

  buildScope() {
    // 全屏纯黑遮罩，中心 CRISP 圆形镜片切口；镜片内含暗角 / 冷蓝镜环 / 准星 / 倍率
    const scope = el('div', 'hud-scope', this.root);
    this.scopeEl = scope;

    // 黑色遮罩层（眼罩外区域纯黑，圆内透明）——可独立做眼距视差
    this.scopeMask = el('div', 'hud-scope-mask', scope);

    // 镜筒：暗角 + 玻璃微亮 + 冷蓝镜环 + 准星画布，跟随晃动整体平移
    this.scopeTube = el('div', 'hud-scope-tube', scope);
    this.scopeGlass = el('div', 'hud-scope-glass', this.scopeTube);
    this.scopeRing = el('div', 'hud-scope-ring', this.scopeTube);
    this.reticleCanvas = el('canvas', 'hud-scope-reticle', this.scopeTube);
    this.reticleCtx = null;
    try {
      this.reticleCtx = this.reticleCanvas.getContext('2d');
    } catch (e) {
      this.reticleCtx = null;
    }

    // 镜内文字：右下倍率 + 屏息提示
    this.scopeMag = el('div', 'hud-scope-mag', this.scopeTube, '6.0x');
    this.scopeBreath = el('div', 'hud-scope-breath', this.scopeTube, '屏息');

    this._reticleSize = 0;
    this._magText = '';
    this._breathOn = null;
  }

  // 在圆形镜片画布上绘制密位准星（高 DPR、1px 锐利）
  drawReticle() {
    const ctx = this.reticleCtx;
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssSize = Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.86);
    const px = Math.round(cssSize * dpr);
    if (px !== this._reticleSize) {
      this._reticleSize = px;
      this.reticleCanvas.width = px;
      this.reticleCanvas.height = px;
      this.reticleCanvas.style.width = cssSize + 'px';
      this.reticleCanvas.style.height = cssSize + 'px';
    }
    const S = px;
    const c = S / 2;
    const R = S / 2; // 镜片半径
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(c, c);
    ctx.scale(dpr, dpr);
    const r = R / dpr;

    const arm = r * 0.9;       // 准星臂长（到镜片边沿前收住）
    const gap = r * 0.045;     // 中心缺口
    const INK = '#111';
    const HALO = 'rgba(235,238,242,0.55)'; // 浅色描边，使其在暗地面也可见

    // —— 主十字（先描浅边再画深线，双色可读）——
    const drawLine = (x0, y0, x1, y1, w) => {
      ctx.lineCap = 'butt';
      ctx.strokeStyle = HALO;
      ctx.lineWidth = w + 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    // 四臂
    drawLine(-arm, 0, -gap, 0, 1);
    drawLine(gap, 0, arm, 0, 1);
    drawLine(0, -arm, 0, -gap, 1);
    drawLine(0, gap, 0, arm, 1);

    // —— 密位点：每臂 5 个，第 3 个为较长刻度 ——
    const step = (arm - gap) / 6;
    const tick = (cx, cy, vert, long) => {
      const len = long ? 5 : 3;
      ctx.strokeStyle = HALO;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (vert) { ctx.moveTo(cx - len, cy); ctx.lineTo(cx + len, cy); }
      else { ctx.moveTo(cx, cy - len); ctx.lineTo(cx, cy + len); }
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (vert) { ctx.moveTo(cx - len, cy); ctx.lineTo(cx + len, cy); }
      else { ctx.moveTo(cx, cy - len); ctx.lineTo(cx, cy + len); }
      ctx.stroke();
    };
    for (let i = 1; i <= 5; i++) {
      const d = gap + step * i;
      const long = i === 3;
      tick(-d, 0, false, long); // 左臂（纵向刻度）
      tick(d, 0, false, long);  // 右臂
      tick(0, -d, true, long);  // 上臂（横向刻度）
      tick(0, d, true, long);   // 下臂
    }

    // —— 下方编号测距刻度 1/2/3（细横线 + 数字）——
    ctx.font = '600 ' + Math.round(r * 0.026) + "px 'Consolas','SF Mono',monospace";
    ctx.textBaseline = 'middle';
    for (let n = 1; n <= 3; n++) {
      const y = gap + step * (n * 1.6) + step * 0.6;
      const half = r * 0.04 * (4 - n); // 渐窄
      ctx.strokeStyle = HALO;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(235,238,242,0.5)';
      ctx.fillText(String(n), half + 5, y);
      ctx.fillStyle = INK;
      ctx.fillText(String(n), half + 4, y);
    }

    // —— 中心点 ——
    ctx.fillStyle = HALO;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  // 每帧驱动晃动 / 倍率 / 屏息（仅开镜时）
  updateScope() {
    const p = this.game.player;
    if (!p) return;

    // 视口尺寸变化时重绘准星（窗口缩放）
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const wantPx = Math.round(Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.86) * dpr);
    if (wantPx !== this._reticleSize) this.drawReticle();

    // 晃动：归一化(~-1..1) -> px。准星跟随更多，遮罩跟随更少 = 眼距视差。
    const sway = p.scopeSway || { x: 0, y: 0 };
    const sx = (sway.x || 0) * 18;
    const sy = (sway.y || 0) * 18;
    this.scopeTube.style.transform = 'translate(' + sx.toFixed(2) + 'px,' + sy.toFixed(2) + 'px)';
    this.scopeMask.style.transform = 'translate(' + (sx * 0.35).toFixed(2) + 'px,' + (sy * 0.35).toFixed(2) + 'px)';

    // 倍率文本
    const mag = (typeof p.zoomMag === 'number' && p.zoomMag > 1 ? p.zoomMag : 6);
    const magText = mag.toFixed(1) + 'x';
    if (magText !== this._magText) {
      this._magText = magText;
      this.scopeMag.textContent = magText;
    }

    // 屏息：true 时变金
    const breath = !!p.holdingBreath;
    if (breath !== this._breathOn) {
      this._breathOn = breath;
      this.scopeBreath.classList.toggle('on', breath);
    }
  }

  // ======== public API ========

  setVisible(v) {
    this.root.style.display = v ? 'block' : 'none';
    if (!v) this.setBigMap(false);
  }

  sfx(name) {
    const a = this.game.audio;
    if (a && typeof a.play === 'function') {
      try {
        a.play(name);
      } catch (e) {
        /* audio is best-effort */
      }
    }
  }

  prompt(text) {
    if (text === this._promptText) return;
    this._promptText = text;
    if (!text) {
      this.promptBox.style.display = 'none';
      return;
    }
    this.promptBox.style.display = 'flex';
    if (text.indexOf('E ') === 0) {
      this.promptKey.style.display = window.__TOUCH ? 'none' : 'inline-block';
      this.promptLabel.textContent = text.slice(2);
    } else {
      this.promptKey.style.display = 'none';
      this.promptLabel.textContent = text;
    }
  }

  notify(text) {
    const n = el('div', 'hud-notify', this.notifyStack, text);
    this.notifyItems.push({ dom: n, t: 3.6 });
    while (this.notifyItems.length > 5) {
      const old = this.notifyItems.shift();
      if (old.dom.parentNode) old.dom.parentNode.removeChild(old.dom);
    }
  }

  killfeed(killer, victim, weapon) {
    const row = el('div', 'hud-kf-row', this.killfeedBox);
    el('span', killer === '你' ? 'hud-kf-name hud-kf-you' : 'hud-kf-name', row, killer || '？');
    if (weapon) {
      el('span', 'hud-kf-sep', row, '▸');
      el('span', 'hud-kf-weapon', row, weapon);
    }
    el('span', 'hud-kf-sep', row, '▸');
    el('span', victim === '你' ? 'hud-kf-name hud-kf-you' : 'hud-kf-name', row, victim || '？');
    this.kfItems.push({ dom: row, t: 6 });
    while (this.kfItems.length > 5) {
      const old = this.kfItems.shift();
      if (old.dom.parentNode) old.dom.parentNode.removeChild(old.dom);
    }
  }

  hitmarker(killed) {
    this.hitT = killed ? 0.3 : 0.12;
    this.hitEl.classList.toggle('hud-hm-kill', !!killed);
    this.hitEl.style.opacity = '1';
    this.sfx(killed ? 'kill' : 'hitmarker');
  }

  zoneBanner(text) {
    this.bannerQueue.push(text);
  }

  damageFlash() {
    this.flashT = 0.5;
  }

  healCast(t, label) {
    if (t === null || t === undefined || t === false) {
      if (this._casting) {
        this._casting = false;
        this.castWrap.style.display = 'none';
      }
      return;
    }
    if (!this._casting) {
      this._casting = true;
      this.castWrap.style.display = 'block';
    }
    if (label && label !== this._castLabel) {
      this._castLabel = label;
      this.castLabel.textContent = label;
    }
    this.castFill.style.width = (clamp01(t) * 100).toFixed(1) + '%';
  }

  scopeOverlay(on) {
    on = !!on;
    if (on === this.scoped) return;
    this.scoped = on;
    if (on) {
      // 准星按当前视口尺寸重绘，再播放虹膜开镜动画
      this.drawReticle();
      this.scopeEl.style.display = 'block';
      // reflow 后加 in 类，触发 120ms 虹膜放大 + 黑闪 + 准星淡入
      this.scopeEl.classList.remove('hud-scope-in');
      void this.scopeEl.offsetWidth; // 强制重排，保证动画从 0 起
      this.scopeEl.classList.add('hud-scope-in');
      // 立即同步一帧晃动/倍率，避免首帧跳变
      this.updateScope();
    } else {
      // 关闭立即隐藏，重入安全
      this.scopeEl.classList.remove('hud-scope-in');
      this.scopeEl.style.display = 'none';
    }
  }

  get bigMap() {
    return this._bigMap;
  }

  set bigMap(v) {
    this.setBigMap(v);
  }

  toggleBigMap() {
    this.setBigMap(!this._bigMap);
  }

  setBigMap(on) {
    on = !!on;
    if (on === this._bigMap) return;
    this._bigMap = on;
    this.bigWrap.style.display = on ? 'flex' : 'none';
    if (on) {
      const css = Math.max(220, Math.floor(Math.min(window.innerHeight * 0.7, window.innerWidth * 0.8)));
      const backing = Math.min(css * 2, 1500);
      this.bigCanvas.width = backing;
      this.bigCanvas.height = backing;
      this.bigCanvas.style.width = css + 'px';
      this.bigCanvas.style.height = css + 'px';
      this.renderMap(this.bigCtx, backing);
    }
  }

  // ======== helpers ========

  gunLabel(gun) {
    if (!gun) return null;
    if (gun.name) return gun.name;
    if (gun.def && gun.def.name) return gun.def.name;
    const db = GUN_DB[gun.id] || GUN_DB[gun.key];
    return db ? db.name : '武器';
  }

  // ======== per-frame ========

  update(dt) {
    const g = this.game;
    const st = g.state;

    // damage vignette
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      this.vignette.style.opacity = ((this.flashT / 0.5) * 0.55).toFixed(3);
    }

    // hitmarker fade
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) {
        this.hitT = 0;
        this.hitEl.style.opacity = '0';
      } else {
        this.hitEl.style.opacity = String(Math.min(1, this.hitT / 0.06));
      }
    }

    // zone banner queue
    if (this.bannerT < 0 && this.bannerQueue.length) {
      this.banner.textContent = this.bannerQueue.shift();
      this.bannerT = 0;
    }
    if (this.bannerT >= 0) {
      this.bannerT += dt;
      const t = this.bannerT;
      let o;
      if (t < 0.4) o = t / 0.4;
      else if (t < 2.4) o = 1;
      else if (t < 3.1) o = 1 - (t - 2.4) / 0.7;
      else {
        o = 0;
        this.bannerT = -1;
      }
      this.banner.style.opacity = o.toFixed(3);
    }

    // notify timers
    for (let i = this.notifyItems.length - 1; i >= 0; i--) {
      const it = this.notifyItems[i];
      it.t -= dt;
      if (it.t <= 0) {
        if (it.dom.parentNode) it.dom.parentNode.removeChild(it.dom);
        this.notifyItems.splice(i, 1);
      }
    }

    // killfeed timers (css animation fades; we just clean up)
    for (let i = this.kfItems.length - 1; i >= 0; i--) {
      const it = this.kfItems[i];
      it.t -= dt;
      if (it.t <= 0) {
        if (it.dom.parentNode) it.dom.parentNode.removeChild(it.dom);
        this.kfItems.splice(i, 1);
      }
    }

    // ---- HP bar ----
    const p = g.player;
    const maxHp = p && p.maxHp ? p.maxHp : 100;
    const hp = Math.max(0, Math.ceil(p ? p.hp : 0));
    if (hp !== this._hp) {
      this._hp = hp;
      const frac = clamp01(hp / maxHp);
      this.hpFill.style.width = frac * 100 + '%';
      const t = clamp01(1 - frac / 0.6);
      const r = Math.round(lerp(232, 214, t));
      const gc = Math.round(lerp(234, 58, t));
      const b = Math.round(lerp(236, 58, t));
      this.hpFill.style.background = 'rgb(' + r + ',' + gc + ',' + b + ')';
      this.hpNum.textContent = String(hp);
    }

    // ---- armor pips ----
    const gear = g.loot && g.loot.playerGear ? g.loot.playerGear : null;
    const vest = gear ? gear.vest | 0 : 0;
    if (vest !== this._vest) {
      this._vest = vest;
      for (let i = 0; i < 3; i++) this.vestPips[i].classList.toggle('on', i < vest);
      this.vestLabel.textContent = VEST_LABELS[Math.max(0, Math.min(3, vest))];
    }

    // ---- gun slots / name / ammo ----
    const slots = gear && gear.slots ? gear.slots : null;
    const activeIdx = gear ? gear.active | 0 : 0;
    for (let i = 0; i < 2; i++) {
      const s = this.slotEls[i];
      const gun = slots ? slots[i] : null;
      const label = gun ? this.gunLabel(gun) : '空';
      if (label !== s.label) {
        s.label = label;
        s.name.textContent = label;
        s.box.classList.toggle('hud-slot-empty', !gun);
      }
      const act = i === activeIdx && !!gun;
      if (act !== s.active) {
        s.active = act;
        s.box.classList.toggle('hud-slot-active', act);
      }
    }
    const activeGun = slots ? slots[activeIdx] : null;
    const gunName = activeGun ? this.gunLabel(activeGun) : '徒手';
    if (gunName !== this._gunName) {
      this._gunName = gunName;
      this.gunNameEl.textContent = gunName;
    }
    const mag = activeGun ? String(activeGun.mag | 0) : '--';
    const reserve = gear ? String(gear.ammo | 0) : '--';
    if (mag !== this._mag) {
      this._mag = mag;
      this.ammoMag.textContent = mag;
    }
    if (reserve !== this._reserve) {
      this._reserve = reserve;
      this.ammoReserve.textContent = reserve;
    }

    // ---- heal chips ----
    const bandages = gear ? gear.bandages | 0 : 0;
    const medkits = gear ? gear.medkits | 0 : 0;
    const c3 = this.healChips['3'];
    if (bandages !== c3.count) {
      c3.count = bandages;
      c3.txt.textContent = c3.name + ' ×' + bandages;
      c3.chip.classList.toggle('dim', bandages <= 0);
    }
    const c4 = this.healChips['4'];
    if (medkits !== c4.count) {
      c4.count = medkits;
      c4.txt.textContent = c4.name + ' ×' + medkits;
      c4.chip.classList.toggle('dim', medkits <= 0);
    }

    // ---- alive / kills ----
    const alive = g.match && typeof g.match.alive === 'number' ? g.match.alive : 24;
    const kills = g.match ? g.match.playerKills | 0 : 0;
    if (alive !== this._alive) {
      this._alive = alive;
      this.aliveVal.textContent = String(alive);
    }
    if (kills !== this._kills) {
      this._kills = kills;
      this.killsVal.textContent = String(kills);
    }

    // ---- zone chip ----
    const z = g.zone;
    let zoneText = '';
    let zoneDanger = false;
    if (z && (st === 'playing' || st === 'drop')) {
      if (z.mode === 'wait') zoneText = '收缩倒计时 ' + fmtTime(z.timeLeft);
      else if (z.mode === 'shrink') {
        zoneText = '毒圈收缩中';
        zoneDanger = true;
      }
    }
    if (zoneText !== this._zoneText || zoneDanger !== this._zoneDanger) {
      this._zoneText = zoneText;
      this._zoneDanger = zoneDanger;
      if (!zoneText) this.zoneChip.style.display = 'none';
      else {
        this.zoneChip.style.display = 'block';
        this.zoneChip.textContent = zoneText;
        this.zoneChip.classList.toggle('danger', zoneDanger);
      }
    }

    // ---- offscreen zone direction arrow ----
    let showArrow = false;
    if (st === 'playing' && z && p && p.pos && typeof z.isOutside === 'function' && z.currentCenter) {
      try {
        showArrow = !!z.isOutside(p.pos);
      } catch (e) {
        showArrow = false;
      }
    }
    if (showArrow !== this._arrowShown) {
      this._arrowShown = showArrow;
      this.zoneArrowWrap.style.display = showArrow ? 'block' : 'none';
    }
    if (showArrow && g.camera) {
      g.camera.getWorldDirection(SCRATCH);
      const fx = SCRATCH.x;
      const fz = SCRATCH.z;
      const dx = z.currentCenter.x - p.pos.x;
      const dz = z.currentCenter.z - p.pos.z;
      const dot = fx * dx + fz * dz;
      const cross = fz * dx - fx * dz;
      const deg = (-Math.atan2(cross, dot) * 180) / Math.PI - 90;
      this.zoneArrow.style.transform = 'rotate(' + deg.toFixed(1) + 'deg) translateX(128px)';
    }

    // ---- sniper optic (drive each frame while scoped) ----
    if (this.scoped) this.updateScope();

    // ---- crosshair (hip + ADS reticle) ----
    const showCh = st === 'playing' && !this.scoped;
    if (showCh !== this._chShown) {
      this._chShown = showCh;
      this.crosshair.style.display = showCh ? 'block' : 'none';
    }
    if (showCh) {
      // adsAmount 0..1：开镜过渡量（普通枪）；收紧缺口 + 显示精瞄中心 pip
      const adsAmt = p && typeof p.adsAmount === 'number' ? clamp01(p.adsAmount) : (p && p.ads ? 1 : 0);
      let spread = 8;
      if (g.guns && typeof g.guns.currentSpreadPx === 'function') {
        try {
          spread = 4 + Math.max(0, g.guns.currentSpreadPx());
        } catch (e) {
          spread = 8;
        }
      }
      // ADS 时整体收紧缺口（最多收到 0.45 倍），但仍由扩散驱动
      const gap = Math.max(2.5, Math.min(70, spread * (1 - 0.55 * adsAmt)));
      if (Math.abs(gap - this._chGap) > 0.4) {
        this._chGap = gap;
        this.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
      }
      if (Math.abs(adsAmt - this._chAds) > 0.02) {
        this._chAds = adsAmt;
        this.crosshair.style.setProperty('--ads', adsAmt.toFixed(2));
        this.crosshair.classList.toggle('hud-ch-ads', adsAmt > 0.05);
      }
    }

    // big map only exists while playing
    if (this._bigMap && st !== 'playing') this.setBigMap(false);

    // ---- minimap overlay at 10 Hz ----
    this.mapT += dt;
    if (this.mapT >= 0.1) {
      this.mapT = 0;
      if (this.root.style.display !== 'none') {
        this.renderMap(this.mapCtx, MINIMAP_BACKING);
        if (this._bigMap) this.renderMap(this.bigCtx, this.bigCanvas.width);
      }
    }
  }
}
