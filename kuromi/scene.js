// 库洛米 · 紫色黄昏南瓜田 —— 共享绘制代码（浏览器与 node/skia 通用）
(function (root) {
'use strict';
const TAU = Math.PI * 2;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function hex(c) { if (c[0] === 'r') return c.match(/[\d.]+/g).slice(0, 3).map(Number); c = c.replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
function mix(a, b, t) { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => clamp(Math.round(lerp(v, B[i], clamp(t, 0, 1))), 0, 255).toString(16).padStart(2, '0')).join(''); }
function shade(c, k) { return k > 0 ? mix(c, '#ffffff', k) : mix(c, '#1a1020', -k); }

// 左上打光的球体
function ball(ctx, x, y, rx, ry, col, opt = {}) {
  ry = ry || rx;
  const lk = opt.light ?? 0.45, dk = opt.dark ?? 0.35;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(-rx * 0.38, -rx * 0.42, rx * 0.05, -rx * 0.1, -rx * 0.12, rx * 1.15);
  g.addColorStop(0, shade(col, lk)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -dk));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
}
function softShadow(ctx, x, y, rx, ry, a = 0.32) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(60,30,70,${a})`); g.addColorStop(0.6, `rgba(60,30,70,${a * 0.45})`); g.addColorStop(1, 'rgba(60,30,70,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
}

// ---------- 地形 ----------
const POND = { u: 0.24, v: 0.70, ru: 0.15, rv: 0.115 };
const FIELD = { u0: 0.52, u1: 0.88, v0: 0.46, v1: 0.86, rows: 6 };
const pathU = v => 0.42 + 0.05 * Math.sin(v * 7.5 + 0.6);
function terrain(u, v) {
  const pd = ((u - POND.u) / POND.ru) ** 2 + ((v - POND.v) / POND.rv) ** 2;
  if (pd < 1) return { t: 'water', d: pd };
  if (pd < 1.35) return { t: 'shore', d: pd };
  if (u > FIELD.u0 && u < FIELD.u1 && v > FIELD.v0 && v < FIELD.v1) {
    const r = ((v - FIELD.v0) / (FIELD.v1 - FIELD.v0)) * FIELD.rows; const f = r - Math.floor(r);
    return { t: f > 0.22 && f < 0.78 ? 'soil' : 'ridge', row: Math.floor(r) };
  }
  if (v > 0.12 && Math.abs(u - pathU(v)) < 0.038) return { t: 'path' };
  return { t: 'grass' };
}

// 圆角方形地台
const M = 0.0, CR = 0.13;
function slabOutlineUV(n = 120) {
  const pts = []; const per = n / 4;
  const corners = [[1 - CR, 1 - CR, 0], [CR, 1 - CR, 0.25], [CR, CR, 0.5], [1 - CR, CR, 0.75]];
  for (const [cu, cv, a0] of corners) for (let i = 0; i <= per; i++) { const a = (a0 + i / per * 0.25) * TAU; pts.push([cu + Math.cos(a) * CR, cv + Math.sin(a) * CR]); }
  return pts;
}
function inSlab(u, v) {
  const du = Math.max(Math.abs(u - 0.5) - (0.5 - CR), 0), dv = Math.max(Math.abs(v - 0.5) - (0.5 - CR), 0);
  return du * du + dv * dv <= CR * CR;
}

// ---------- 相机 ----------
function makeCam(W, H, yaw, pitch, dpr, maxH = 0.42) {
  const cam = { W, H, yaw, pitch, F: 3.4, S: 1, cx: 0, cy: 0, dpr, thick: 50 * dpr };
  const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  cam.raw = (u, v, h = 0) => {
    const x = u - 0.5, z = v - 0.5;
    const xr = x * cy_ - z * sy_, zr = x * sy_ + z * cy_;
    const d = zr * cp + h * sp; const k = cam.F / (cam.F - d);
    return [xr * k, (zr * sp - h * cp) * k, k, d];
  };
  // 适配：地台 + 最高物体都完整装进画框
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [u, v] of slabOutlineUV(64)) {
    const [a, b] = cam.raw(u, v, 0), [, c] = cam.raw(u, v, maxH);
    x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b, c); y1 = Math.max(y1, b);
  }
  const mx = W * (W < H ? 0.012 : 0.06), my = H * (W < H ? 0.12 : 0.07);
  cam.S = Math.min((W - 2 * mx) / (x1 - x0), (H - 2 * my - cam.thick) / (y1 - y0));
  cam.cx = W / 2 - (x0 + x1) / 2 * cam.S; cam.cy = (H - cam.thick) / 2 - (y0 + y1) / 2 * cam.S;
  cam.p = (u, v, h = 0) => { const [a, b, k, d] = cam.raw(u, v, h); return [cam.cx + a * cam.S, cam.cy + b * cam.S, k, d]; };
  cam.unit = k => cam.S * k; // 1 个地台单位对应的像素
  return cam;
}

// ---------- 地面层 ----------
const PAL = {
  paper: '#f6efe4',
  grass: ['#a9cf9b', '#94c08d', '#bcdcab', '#86b483', '#c9e3b4', '#9fc79c'],
  soil: ['#b78463', '#a7745a', '#c3916f', '#9a6a52'], ridge: ['#9dbf8d', '#b0cc98', '#c2a07f'],
  path: ['#ead6b6', '#e0c8a3', '#f2e2c6', '#d7bd97'], shore: ['#d9cfae', '#c9c09c', '#e6dcbc'],
  water: '#8ea6e8',
};
function drawGround(ctx, cam, quality, seed = 7) {
  const R = rng(seed);
  const ol = slabOutlineUV(160).map(([u, v]) => cam.p(u, v));
  const path = c => { c.beginPath(); ol.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
  // 地台切面：分层土
  const T = cam.thick;
  const bands = [[0, '#7fae6f'], [0.1, '#b07f5d'], [0.35, '#9a6b4f'], [0.62, '#86593f'], [0.85, '#704a35']];
  for (let i = Math.ceil(T); i >= 0; i -= 1) {
    const f = i / T; let col = bands[0][1]; for (const [s, c] of bands) if (f >= s) col = c;
    ctx.save(); ctx.translate(0, i); path(ctx); ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }
  // 切面底部暗边 + 侧面明暗（左亮右暗）
  ctx.save(); ctx.translate(0, T); path(ctx); ctx.restore();
  // 切面里的小石子、根须
  ctx.save(); path(ctx); const topPath = true; ctx.restore();
  for (let n = 0; n < 260 * quality; n++) {
    const i = Math.floor(R() * ol.length); const [x, y] = ol[i]; const d = T * (0.18 + R() * 0.75);
    path(ctx); if (ctx.isPointInPath(x, y + d)) continue;
    const r = (1 + R() * 2.6) * cam.dpr; const c = ['#c9b39a', '#8d7461', '#e0cdb5', '#5e4030'][Math.floor(R() * 4)];
    ball(ctx, x + (R() - 0.5) * 4, y + d, r * 1.3, r, c, { light: 0.4, dark: 0.3 });
  }
  // 侧面光影：整体左上亮
  ctx.save();
  const sg = ctx.createLinearGradient(cam.cx - cam.S * 0.7, 0, cam.cx + cam.S * 0.7, 0);
  sg.addColorStop(0, 'rgba(255,240,220,0.18)'); sg.addColorStop(1, 'rgba(40,20,50,0.22)');
  ctx.globalCompositeOperation = 'source-atop'; ctx.restore();

  // 顶面
  ctx.save(); path(ctx); ctx.clip();
  ctx.fillStyle = PAL.grass[0]; ctx.fillRect(0, 0, cam.W, cam.H);
  // 色块斑驳（按 uv 网格）
  const G = 90;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const u = (i + 0.5) / G, v = (j + 0.5) / G; if (!inSlab(u, v)) continue;
    const t = terrain(u, v); let col;
    if (t.t === 'water') continue;
    if (t.t === 'grass') col = PAL.grass[Math.floor(R() * PAL.grass.length)];
    else if (t.t === 'soil') col = PAL.soil[Math.floor(R() * 4)];
    else if (t.t === 'ridge') col = PAL.ridge[Math.floor(R() * 3)];
    else if (t.t === 'path') col = PAL.path[Math.floor(R() * 4)];
    else col = PAL.shore[Math.floor(R() * 3)];
    const [x, y, k] = cam.p(u, v); const r = cam.unit(k) / G * (0.9 + R() * 0.8);
    ctx.globalAlpha = 0.85; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r, r * Math.sin(cam.pitch), 0, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 水面
  const wpts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU; const w = 1 + 0.06 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5); wpts.push(cam.p(POND.u + Math.cos(a) * POND.ru * w * 0.98, POND.v + Math.sin(a) * POND.rv * w * 0.98)); }
  const wp = () => { ctx.beginPath(); wpts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); };
  const [pcx, pcy, pk] = cam.p(POND.u, POND.v);
  wp(); const wg = ctx.createRadialGradient(pcx - 30 * cam.dpr, pcy - 20 * cam.dpr, 5, pcx, pcy, POND.ru * cam.unit(pk) * 1.2);
  wg.addColorStop(0, '#c4d3fb'); wg.addColorStop(0.55, '#97afec'); wg.addColorStop(1, '#7b8fd8'); ctx.fillStyle = wg; ctx.fill();
  ctx.save(); wp(); ctx.clip(); ctx.lineWidth = 3 * cam.dpr; ctx.strokeStyle = 'rgba(70,80,160,0.35)'; ctx.stroke(); ctx.restore();
  // 短笔触（几万根）
  const N = Math.round(42000 * quality);
  const buckets = new Map();
  const add = (col, seg) => { let b = buckets.get(col); if (!b) buckets.set(col, b = []); b.push(seg); };
  for (let n = 0; n < N; n++) {
    const u = R(), v = R(); if (!inSlab(u, v)) continue;
    const t = terrain(u, v); if (t.t === 'water') continue;
    const [x, y, k] = cam.p(u, v); const L = (2.2 + R() * 3.8) * cam.dpr * (k * 0.9);
    let col, ang;
    if (t.t === 'grass' || t.t === 'ridge') { col = (t.t === 'ridge' ? PAL.ridge : PAL.grass)[Math.floor(R() * 6) % (t.t === 'ridge' ? 3 : 6)]; col = shade(col, (R() - 0.5) * 0.35); ang = -Math.PI / 2 + (R() - 0.5) * 0.9; }
    else if (t.t === 'soil') { col = shade(PAL.soil[Math.floor(R() * 4)], (R() - 0.5) * 0.3); ang = (R() - 0.5) * 0.6 + cam.yaw * 0; }
    else if (t.t === 'path') { col = shade(PAL.path[Math.floor(R() * 4)], (R() - 0.5) * 0.25); ang = R() * TAU; }
    else { col = shade(PAL.shore[Math.floor(R() * 3)], (R() - 0.5) * 0.3); ang = R() * TAU; }
    const q = Math.round(R() * 3); const key = col + '|' + q;
    add(key, [x, y, x + Math.cos(ang) * L, y + Math.sin(ang) * L]);
  }
  ctx.lineCap = 'round';
  for (const [key, segs] of buckets) {
    const [col, q] = key.split('|'); ctx.strokeStyle = col; ctx.lineWidth = (0.9 + +q * 0.35) * cam.dpr; ctx.beginPath();
    for (const s of segs) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); } ctx.stroke();
  }
  // 水面高光波纹（静态）
  ctx.save(); wp(); ctx.clip();
  for (let i = 0; i < 26; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * 0.8; const [x, y, k] = cam.p(POND.u + Math.cos(a) * POND.ru * rr, POND.v + Math.sin(a) * POND.rv * rr); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5 * cam.dpr; ctx.beginPath(); ctx.moveTo(x - 6 * cam.dpr * k, y); ctx.lineTo(x + 6 * cam.dpr * k, y); ctx.stroke(); }
  ctx.restore();
  // 小花小草小石子
  const flowers = ['#f6a8c9', '#ffffff', '#c8a8f2', '#ffe08a', '#f7c1d9'];
  for (let n = 0; n < 380 * quality; n++) {
    const u = R(), v = R(); if (!inSlab(u, v)) continue; const t = terrain(u, v);
    const [x, y, k] = cam.p(u, v); const s = cam.dpr * k;
    if (t.t === 'grass' && R() < 0.55) { const c = flowers[Math.floor(R() * flowers.length)]; for (let p = 0; p < 5; p++) { const a = p / 5 * TAU; ball(ctx, x + Math.cos(a) * 2.2 * s, y + Math.sin(a) * 1.5 * s, 1.8 * s, 1.5 * s, c, { light: 0.3, dark: 0.15 }); } ball(ctx, x, y, 1.2 * s, 1.1 * s, '#f5c542'); }
    else if (t.t === 'grass') { ctx.strokeStyle = shade('#6f9f6a', (R() - 0.5) * 0.3); ctx.lineWidth = 1.4 * s; ctx.beginPath(); for (let b = -2; b <= 2; b++) { ctx.moveTo(x + b * 1.3 * s, y); ctx.quadraticCurveTo(x + b * 2 * s, y - 4 * s, x + b * 3 * s, y - (6 + R() * 3) * s); } ctx.stroke(); }
    else if (t.t === 'path' || t.t === 'shore') { softShadow(ctx, x + 1 * s, y + 1.5 * s, 4 * s, 2 * s, 0.25); ball(ctx, x, y, (2 + R() * 2.5) * s, (1.4 + R() * 1.6) * s, ['#d8d2cc', '#bdb5c4', '#e8e0d4'][Math.floor(R() * 3)]); }
  }
  // 池边一圈石头
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU + R() * 0.1; const w = 1.02 + 0.06 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5); const [x, y, k] = cam.p(POND.u + Math.cos(a) * POND.ru * w, POND.v + Math.sin(a) * POND.rv * w); const s = cam.dpr * k * (0.8 + R() * 0.7); softShadow(ctx, x + 1.5 * s, y + 2 * s, 7 * s, 3 * s, 0.3); ball(ctx, x, y, 6 * s, 4.2 * s, ['#e4ddd3', '#cfc6d6', '#d8cfc0'][i % 3]); }
  // 草地边缘悬垂的草须
  ctx.restore();
  for (let i = 0; i < ol.length; i++) {
    const [x, y] = ol[i]; path(ctx); if (ctx.isPointInPath(x, y + 4)) continue;
    for (let b = 0; b < 3; b++) { ctx.strokeStyle = PAL.grass[(i + b) % 6]; ctx.lineWidth = 1.6 * cam.dpr; ctx.beginPath(); const ox = (R() - 0.5) * 6; ctx.moveTo(x + ox, y - 2); ctx.quadraticCurveTo(x + ox + 1, y + 3, x + ox + (R() - 0.5) * 3, y + (4 + R() * 5) * cam.dpr); ctx.stroke(); }
  }
  // 顶面整体左上暖光
  ctx.save(); path(ctx); ctx.clip();
  const [lx, ly] = cam.p(0, 0), [rx, ry] = cam.p(1, 1);
  const lg = ctx.createLinearGradient(cam.cx - cam.S * 0.6, cam.cy - cam.S * 0.4, cam.cx + cam.S * 0.6, cam.cy + cam.S * 0.4);
  lg.addColorStop(0, 'rgba(255,236,210,0.22)'); lg.addColorStop(1, 'rgba(90,60,140,0.12)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, cam.W, cam.H);
  ctx.restore();
}

// ---------- 竖直物体小图 ----------
function crop(cv, createCanvas) {
  const c = cv.getContext('2d'); const { width: w, height: h } = cv; const d = c.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const o = createCanvas(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(cv, -x0, -y0); o.ax = cv.ax - x0; o.ay = cv.ay - y0; return o;
}
function sprite(createCanvas, w, h, ax, ay, fn) { const cv = createCanvas(w, h); cv.ax = ax; cv.ay = ay; const c = cv.getContext('2d'); c.translate(ax, ay); fn(c); return crop(cv, createCanvas); }

function bumpCloud(c, cx, cy, rw, rh, col, n, R, opt = {}) {
  // 很多带明暗的小鼓包，后面暗、前上亮
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, rr = Math.sqrt(R());
    const x = cx + Math.cos(a) * rw * rr * 0.85, y = cy + Math.sin(a) * rh * rr * 0.85;
    const r = (0.22 + R() * 0.16) * Math.min(rw, rh) * (opt.bumpScale || 1);
    items.push([x, y, r, (y - cy) / rh - (x - cx) / rw * 0.4]);
  }
  items.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, f] of items) { ball(c, x, y, r, r * 0.95, shade(col, -0.18 + (1 - (y - cy + rh) / (2 * rh)) * 0.22 - Math.max(0, (x - cx) / rw) * 0.08), { light: 0.42, dark: 0.32 }); }
}
function makeSprites(createCanvas, seed = 3) {
  const R = rng(seed); const S = {};
  // 蓬松紫树（圆冠，有完整树顶）
  const fluffy = (col, trunkH, cw, ch) => sprite(createCanvas, 420, 560, 210, 540, c => {
    const g = c.createLinearGradient(-14, 0, 14, 0); g.addColorStop(0, '#a77a5c'); g.addColorStop(1, '#6e4a37');
    c.fillStyle = g; c.beginPath(); c.moveTo(-16, 0); c.quadraticCurveTo(-10, -trunkH * 0.5, -9, -trunkH); c.lineTo(9, -trunkH); c.quadraticCurveTo(10, -trunkH * 0.5, 16, 0); c.closePath(); c.fill();
    c.strokeStyle = '#7a523d'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-4, -trunkH * 0.7); c.lineTo(-30, -trunkH - 20); c.moveTo(4, -trunkH * 0.6); c.lineTo(32, -trunkH - 10); c.stroke();
    bumpCloud(c, 0, -trunkH - ch * 0.75, cw, ch, col, 70, R);
    for (let i = 0; i < 9; i++) ball(c, (R() - 0.5) * cw * 1.3, -trunkH - ch * (0.3 + R() * 0.9), 6, 6, ['#ffd1e6', '#fff1a8', '#ffffff'][i % 3], { light: 0.3, dark: 0.2 });
  });
  S.treeA = { cv: fluffy('#b99be6', 110, 120, 125), h: 0.36, r: 0.06 };
  S.treeB = { cv: fluffy('#f0a7c8', 90, 100, 105), h: 0.30, r: 0.05 };
  // 高高的柏树（尖顶）
  S.cypress = { cv: sprite(createCanvas, 240, 620, 120, 600, c => {
    c.fillStyle = '#6e4a37'; c.fillRect(-8, -40, 16, 40);
    const layers = 14; for (let i = 0; i < layers; i++) { const t = i / (layers - 1); const y = -40 - t * 500; const w = (1 - t) * 70 + 10; for (let k = -2; k <= 2; k++) ball(c, k * w * 0.32 + (R() - 0.5) * 6, y - (Math.abs(k) === 2 ? -12 : 0), w * 0.42, w * 0.38, shade('#7c9f8a', 0.05 - Math.max(0, k) * 0.06 + t * 0.12)); }
    ball(c, 0, -560, 12, 18, '#9fbfa8');
  }), h: 0.40, r: 0.035 };
  // 南瓜
  const pumpkin = (col, w, h, face) => sprite(createCanvas, 260, 240, 130, 200, c => {
    const ribs = [-0.75, 0.75, -0.42, 0.42, 0];
    for (const k of ribs) ball(c, k * w * 0.62, -h * 0.5, w * (0.48 - Math.abs(k) * 0.12), h * 0.5, shade(col, -Math.abs(k) * 0.12 + (k < 0 ? 0.04 : -0.04)), { light: 0.5, dark: 0.35 });
    c.strokeStyle = '#4f7a3a'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -h * 0.9); c.quadraticCurveTo(4, -h * 1.15, 16, -h * 1.22); c.stroke();
    ball(c, -w * 0.45, -h * 0.98, 22, 11, '#7fb06a'); c.strokeStyle = '#6a9a55'; c.lineWidth = 3; c.beginPath(); c.moveTo(10, -h * 0.95); c.bezierCurveTo(40, -h * 1.2, 50, -h * 0.85, 34, -h * 0.82); c.stroke();
    if (face) {
      c.save(); c.shadowColor = '#ffd36a'; c.shadowBlur = 18; c.fillStyle = '#ffe48a';
      const e = (x) => { c.beginPath(); c.moveTo(x - 11, -h * 0.5); c.lineTo(x + 11, -h * 0.5); c.lineTo(x, -h * 0.66); c.closePath(); c.fill(); };
      e(-w * 0.28); e(w * 0.28);
      c.beginPath(); c.moveTo(-w * 0.32, -h * 0.34); c.quadraticCurveTo(0, -h * 0.1, w * 0.32, -h * 0.34); c.quadraticCurveTo(0, -h * 0.24, -w * 0.32, -h * 0.34); c.fill(); c.restore();
    }
  });
  S.pumpkinO = { cv: pumpkin('#f5953a', 110, 90, false), h: 0.075, r: 0.035 };
  S.pumpkinP = { cv: pumpkin('#a585dc', 96, 80, false), h: 0.065, r: 0.03 };
  S.pumpkinW = { cv: pumpkin('#f4ece0', 80, 66, false), h: 0.055, r: 0.026 };
  S.jack = { cv: pumpkin('#f08a2e', 120, 98, true), h: 0.085, r: 0.04 };
  // 蘑菇
  const mush = (cap, h) => sprite(createCanvas, 200, 220, 100, 200, c => {
    const g = c.createLinearGradient(-14, 0, 14, 0); g.addColorStop(0, '#fff8ee'); g.addColorStop(1, '#d9cbbb'); c.fillStyle = g;
    c.beginPath(); c.moveTo(-18, 0); c.quadraticCurveTo(-14, -h * 0.5, -12, -h); c.lineTo(12, -h); c.quadraticCurveTo(14, -h * 0.5, 18, 0); c.closePath(); c.fill();
    c.save(); c.beginPath(); c.rect(-80, -h - 80, 160, 80); c.clip(); ball(c, 0, -h + 4, 62, 50, cap, { light: 0.4, dark: 0.3 }); c.restore();
    c.fillStyle = shade(cap, -0.3); c.beginPath(); c.ellipse(0, -h + 3, 60, 8, 0, 0, Math.PI); c.fill();
    for (const [x, y, r] of [[-28, -h - 22, 9], [10, -h - 36, 7], [32, -h - 14, 8], [-6, -h - 12, 5]]) ball(c, x, y, r, r * 0.8, '#fff8f0', { light: 0.2, dark: 0.15 });
  });
  S.mushR = { cv: mush('#ef7b8f', 46), h: 0.06, r: 0.025 };
  S.mushP = { cv: mush('#9c7ad6', 34), h: 0.045, r: 0.02 };
  // 挂灯的木桩
  S.lamp = { cv: sprite(createCanvas, 220, 520, 110, 500, c => {
    const g = c.createLinearGradient(-9, 0, 9, 0); g.addColorStop(0, '#b0866a'); g.addColorStop(1, '#6d4a38'); c.fillStyle = g; c.fillRect(-9, -400, 18, 400);
    c.fillRect(-9, -400, 70, 14); ball(c, 0, -404, 12, 9, '#8d6650');
    c.strokeStyle = '#4a3a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(52, -386); c.lineTo(52, -360); c.stroke();
    c.save(); c.shadowColor = '#ffcf6b'; c.shadowBlur = 40; ball(c, 52, -330, 26, 32, '#ffd877', { light: 0.6, dark: 0.15 }); c.restore();
    c.fillStyle = '#5a4550'; c.fillRect(34, -364, 36, 7); c.fillRect(38, -300, 28, 6);
  }), h: 0.22, r: 0.02 };
  // 小木牌（库洛米骷髅）
  S.sign = { cv: sprite(createCanvas, 220, 260, 110, 240, c => {
    c.fillStyle = '#7b5440'; c.fillRect(-7, -150, 14, 150);
    c.save(); c.beginPath(); c.roundRect ? c.roundRect(-70, -200, 140, 80, 18) : c.rect(-70, -200, 140, 80); const g = c.createLinearGradient(0, -200, 0, -120); g.addColorStop(0, '#c9a07e'); g.addColorStop(1, '#9d7557'); c.fillStyle = g; c.fill(); c.restore();
    ball(c, 0, -163, 24, 22, '#f6a7c8'); c.fillStyle = '#4a2f45'; ball(c, -8, -166, 5, 6, '#3a2238'); ball(c, 8, -166, 5, 6, '#3a2238'); c.fillRect(-2, -154, 4, 3);
  }), h: 0.11, r: 0.02 };
  return S;
}

// 场景布置（uv + 占地半径）
function layout(seed = 11) {
  const R = rng(seed); const L = [];
  const put = (type, u, v) => L.push({ type, u, v });
  put('treeA', 0.17, 0.2); put('cypress', 0.07, 0.4); put('treeB', 0.3, 0.1); put('treeA', 0.82, 0.14); put('cypress', 0.93, 0.27); put('treeB', 0.68, 0.08);
  put('treeB', 0.9, 0.9); put('cypress', 0.95, 0.62); put('lamp', 0.48, 0.32); put('sign', 0.36, 0.86);
  // 南瓜田
  for (let r = 0; r < FIELD.rows; r++) for (let i = 0; i < 4; i++) {
    if (R() < 0.18) continue; const u = FIELD.u0 + 0.05 + i * 0.085 + (R() - 0.5) * 0.02, v = FIELD.v0 + (r + 0.5) / FIELD.rows * (FIELD.v1 - FIELD.v0);
    const pick = R(); put(pick < 0.12 ? 'jack' : pick < 0.55 ? 'pumpkinO' : pick < 0.8 ? 'pumpkinP' : 'pumpkinW', u, v);
  }
  put('mushR', 0.6, 0.24); put('mushP', 0.64, 0.27); put('mushR', 0.12, 0.55); put('mushP', 0.16, 0.5); put('mushR', 0.72, 0.93); put('pumpkinO', 0.3, 0.42); put('jack', 0.55, 0.92);
  return L;
}

// ---------- 库洛米 ----------
// 原点在脚底中心，s = 整体高度（像素）
function drawKuromi(c, x, y, s, pose = 'idle', t = 0, opt = {}) {
  const u = s / 100; // 设计坐标 100 = 全高
  c.save(); c.translate(x, y);
  let bob = 0, lean = 0, lift = 0, sq = 1;
  if (pose === 'idle') bob = Math.sin(t * 2.2) * 1.2;
  if (pose === 'walk') { bob = -Math.abs(Math.sin(t * 6)) * 3; lean = Math.sin(t * 6) * 0.06; }
  if (pose === 'jump') { lift = 14 + Math.sin(t * 3) * 2; sq = 1.04; }
  if (pose === 'lifted') lift = 18;
  if (!opt.noShadow) softShadow(c, 0, 0, 30 * u * (1 - lift / 60), 9 * u * (1 - lift / 60), 0.35);
  c.scale(u, u); c.translate(0, bob - lift); if (opt.flip) c.scale(-1, 1); c.rotate(lean);
  const BLK = '#2c2533', BLK2 = '#3e3448', WHT = '#fffaf6', PINK = '#f7a9c8';
  const sit = pose === 'sit' || pose === 'sleep';
  const ph = t * 6;
  // 尾巴（恶魔尾）
  c.strokeStyle = BLK; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath();
  const tw = Math.sin(t * 3) * 4; c.moveTo(12, sit ? -10 : -22); c.bezierCurveTo(28, sit ? -8 : -20, 30 + tw, sit ? -22 : -36, 24 + tw, sit ? -30 : -44); c.stroke();
  c.fillStyle = BLK; c.beginPath(); c.moveTo(24 + tw, sit ? -36 : -50); c.lineTo(19 + tw, sit ? -26 : -40); c.lineTo(30 + tw, sit ? -29 : -43); c.closePath(); c.fill();
  // 腿（无毛）
  const leg = (lx, ly, rx, ry) => ball(c, lx, ly, rx, ry, WHT, { light: 0.2, dark: 0.18 });
  if (sit) { /* 坐姿腿画在身体前面 */ }
  else if (pose === 'walk') { const a = Math.sin(ph); leg(-8 + a * 7, -4 - Math.max(0, -a) * 5, 7, 5.5); leg(8 - a * 7, -4 - Math.max(0, a) * 5, 7, 5.5); }
  else if (pose === 'lifted') { leg(-7, -1 + Math.sin(t * 8) * 1.5, 6, 6.5); leg(7, -1 - Math.sin(t * 8) * 1.5, 6, 6.5); }
  else { leg(-8, -4, 7, 5.5); leg(8, -4, 7, 5.5); }
  // 身体
  const by = sit ? -16 : -21;
  ball(c, 0, by, 20, 17 * sq, BLK2, { light: 0.35, dark: 0.45 });
  ball(c, 0, by + 3, 11, 9, '#4b3f57', { light: 0.25, dark: 0.3 }); // 肚兜高光
  if (sit) { leg(-11, -3, 8.5, 6.5); leg(11, -3, 8.5, 6.5); c.fillStyle = 'rgba(230,200,215,0.9)'; c.beginPath(); c.ellipse(-11, -2, 3.5, 2.6, 0, 0, TAU); c.ellipse(11, -2, 3.5, 2.6, 0, 0, TAU); c.fill(); }
  // 手
  const arm = (ax, ay) => ball(c, ax, ay, 6, 5.5, WHT, { light: 0.2, dark: 0.2 });
  if (pose === 'wave') { arm(-20, by - 2); c.save(); c.translate(30, by - 14); c.rotate(Math.sin(t * 8) * 0.35); arm(4, -8); c.restore(); }
  else if (pose === 'jump' || pose === 'lifted') { arm(-27, by - 11); arm(27, by - 11); }
  else if (pose === 'walk') { const a = Math.sin(ph) * 6; arm(-19 - a * 0.5, by + 1 + a); arm(19 - a * 0.5, by + 1 - a); }
  else if (pose === 'stretch') { arm(-37, by - 24); arm(37, by - 24); }
  else arm(-19, by + 2), arm(19, by + 2);
  // 头：兜帽（含耳朵）
  const hy = sit ? -50 : -56;
  const ear = (sx) => {
    c.save(); c.scale(sx, 1);
    const g = c.createLinearGradient(20, hy - 50, 40, hy - 10); g.addColorStop(0, '#4a3f55'); g.addColorStop(1, BLK); c.fillStyle = g;
    c.beginPath(); c.moveTo(12, hy - 22); c.bezierCurveTo(18, hy - 42, 30, hy - 58, 50, hy - 64);
    c.bezierCurveTo(44, hy - 56, 40, hy - 46, 37, hy - 34); c.bezierCurveTo(35, hy - 24, 33, hy - 14, 28, hy - 8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,105,140,0.55)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(18, hy - 32); c.bezierCurveTo(23, hy - 44, 32, hy - 54, 45, hy - 60); c.stroke();
    c.restore();
  };
  ear(-1); ear(1);
  ball(c, 0, hy, 34, 30, BLK2, { light: 0.32, dark: 0.45 });
  // 兜帽边短软笔触（只在帽子外缘）
  c.strokeStyle = 'rgba(70,60,84,0.55)'; c.lineWidth = 1.4;
  for (let i = 0; i < 40; i++) { const a = Math.PI * (1.08 + i / 39 * 0.84); const px = Math.cos(a) * 33, py = hy + Math.sin(a) * 29; c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + Math.cos(a + 0.5) * 1.2, py + Math.sin(a + 0.5) * 1.2, px + Math.cos(a + 0.3) * 2.2, py + Math.sin(a + 0.3) * 2.2); c.stroke(); }
  // 脸
  c.save(); c.beginPath(); c.ellipse(0, hy + 7, 27, 21, 0, 0, TAU); c.clip();
  ball(c, 0, hy + 7, 27, 21, WHT, { light: 0.15, dark: 0.12 }); c.restore();
  // 帽檐弧
  c.fillStyle = BLK2; c.beginPath(); c.ellipse(0, hy - 13, 26, 9, 0, Math.PI, TAU); c.fill();
  // 粉色骷髅
  ball(c, 0, hy - 18, 6.5, 6, PINK, { light: 0.35, dark: 0.2 }); c.fillStyle = PINK; c.fillRect(-3, hy - 14, 6, 3.2);
  c.fillStyle = '#3b2238'; c.beginPath(); c.arc(-2.4, hy - 18.5, 1.4, 0, TAU); c.arc(2.4, hy - 18.5, 1.4, 0, TAU); c.fill();
  // 眼睛
  const blink = opt.blink || pose === 'sleep' || pose === 'stretch';
  const eye = (sx) => {
    const ex = 10 * sx, ey = hy + 4;
    if (blink) { c.strokeStyle = BLK; c.lineWidth = 1.8; c.beginPath(); c.arc(ex, ey - 1, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    else {
      ball(c, ex, ey, 4.6, 6, '#231c2a', { light: 0.25, dark: 0.2 });
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 1.5, ey - 2.4, 1.7, 0, TAU); c.fill(); c.beginPath(); c.arc(ex + 1.6, ey + 2, 0.8, 0, TAU); c.fill();
    }
    // 外眼角睫毛：向外下垂
    c.strokeStyle = BLK; c.lineWidth = 1.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex + 4.3 * sx, ey + (blink ? 0 : 1)); c.lineTo(ex + 7 * sx, ey + 3); c.moveTo(ex + 4 * sx, ey + (blink ? 1.5 : 3)); c.lineTo(ex + 6 * sx, ey + 5.5); c.stroke();
  };
  eye(-1); eye(1);
  // 腮红
  softShadow(c, -17, hy + 13, 5.5, 3, 0); c.fillStyle = 'rgba(247,140,180,0.55)'; c.beginPath(); c.ellipse(-17, hy + 13, 5, 2.8, 0, 0, TAU); c.ellipse(17, hy + 13, 5, 2.8, 0, 0, TAU); c.fill();
  // 嘴
  c.strokeStyle = '#3a2c3c'; c.lineWidth = 1.3;
  if (pose === 'jump' || pose === 'wave' || pose === 'stretch') { c.fillStyle = '#e46a8a'; c.beginPath(); c.moveTo(-3, hy + 13); c.quadraticCurveTo(0, hy + 18, 3, hy + 13); c.closePath(); c.fill(); c.stroke(); }
  else if (pose === 'lifted') { c.beginPath(); c.ellipse(0, hy + 14.5, 1.8, 2.2, 0, 0, TAU); c.stroke(); }
  else { c.beginPath(); c.moveTo(-3, hy + 13); c.quadraticCurveTo(-1.5, hy + 15, 0, hy + 13.5); c.quadraticCurveTo(1.5, hy + 15, 3, hy + 13); c.stroke(); }
  if (pose === 'sleep') { c.fillStyle = '#8b78b8'; c.font = 'bold 11px sans-serif'; c.fillText('z', 26, hy - 26); c.font = 'bold 8px sans-serif'; c.fillText('z', 34, hy - 34); }
  c.restore();
}

// ---------- 合成整帧（静态样图用） ----------
function renderScene(ctx, W, H, createCanvas, o = {}) {
  const dpr = o.dpr || 1, cam = makeCam(W, H, o.yaw ?? -0.62, o.pitch ?? 0.92, dpr);
  const R = rng(5);
  // 纸面
  ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(${150 + R() * 60},${120 + R() * 50},${110 + R() * 50},${0.04 + R() * 0.05})`; ctx.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2); }
  // 地台投影
  const [scx, scy, sk] = cam.p(0.5, 0.5); softShadow(ctx, scx + 20 * dpr, scy + cam.thick + 60 * dpr, cam.unit(sk) * 0.62, cam.unit(sk) * 0.2, 0.22);
  drawGround(ctx, cam, o.quality || 1);
  const SP = o.sprites || makeSprites(createCanvas);
  const items = layout().map(it => { const [x, y, k] = cam.p(it.u, it.v); return { ...it, x, y, k }; });
  for (const kd of (o.kuromis || [])) { const [x, y, k] = cam.p(kd.u, kd.v); items.push({ type: 'kuromi', ...kd, x, y, k }); }
  items.sort((a, b) => a.y - b.y);
  // 接触阴影先画（物体下方）
  for (const it of items) {
    if (it.type === 'kuromi') continue; const sp = SP[it.type]; const r = sp.r * cam.unit(it.k);
    softShadow(ctx, it.x + r * 0.35, it.y + r * 0.12, r * 1.25, r * 0.5, 0.3); softShadow(ctx, it.x, it.y, r * 0.55, r * 0.22, 0.45);
  }
  for (const it of items) {
    if (it.type === 'kuromi') { drawKuromi(ctx, it.x, it.y, it.size * cam.unit(it.k), it.pose, it.t || 0, { blink: it.blink, flip: it.flip }); continue; }
    const sp = SP[it.type], cv = sp.cv; const sc = sp.h * cam.unit(it.k) / cv.height;
    ctx.drawImage(cv, it.x - cv.ax * sc, it.y - cv.ay * sc, cv.width * sc, cv.height * sc);
  }
  // 飘动的小东西：萤火虫、小蝙蝠、池面涟漪
  for (let i = 0; i < 18; i++) { const u = 0.1 + R() * 0.8, v = 0.1 + R() * 0.8; const [x, y, k] = cam.p(u, v, 0.05 + R() * 0.12); ctx.save(); const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * dpr * k); g.addColorStop(0, 'rgba(255,245,170,0.95)'); g.addColorStop(0.3, 'rgba(255,230,120,0.5)'); g.addColorStop(1, 'rgba(255,230,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9 * dpr * k, 0, TAU); ctx.fill(); ctx.restore(); }
  for (const [u, v, h, s] of [[0.35, 0.3, 0.33, 1], [0.62, 0.38, 0.38, 0.8]]) { const [x, y, k] = cam.p(u, v, h); drawBat(ctx, x, y, 16 * dpr * k * s, 0.3); }
  for (const [u, v, r] of [[0.2, 0.68, 0.035], [0.29, 0.74, 0.022]]) for (let q = 0; q < 2; q++) { const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU; pts.push(cam.p(u + Math.cos(a) * r * (1 + q * 0.6), v + Math.sin(a) * r * (1 + q * 0.6))); } ctx.strokeStyle = `rgba(255,255,255,${0.6 - q * 0.3})`; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
  return cam;
}
function drawBat(c, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20); const f = Math.sin(t * 10) * 0.5 + 0.5;
  c.fillStyle = '#5b4a73';
  for (const sx of [-1, 1]) { c.save(); c.scale(sx, 1); c.beginPath(); c.moveTo(4, 0); c.quadraticCurveTo(16, -14 + f * 10, 26, -6 + f * 8); c.quadraticCurveTo(20, -1, 22, 4); c.quadraticCurveTo(15, 0, 12, 5); c.quadraticCurveTo(8, 2, 4, 4); c.closePath(); c.fill(); c.restore(); }
  ball(c, 0, 0, 7, 6.5, '#6a5786'); c.fillStyle = '#6a5786'; c.beginPath(); c.moveTo(-5, -4); c.lineTo(-4, -10); c.lineTo(-1, -5); c.moveTo(5, -4); c.lineTo(4, -10); c.lineTo(1, -5); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-2.4, -0.5, 1.4, 0, TAU); c.arc(2.4, -0.5, 1.4, 0, TAU); c.fill();
  c.restore();
}

// 后期：移轴模糊 + 对比/饱和 + 暖到冷柔光
function post(src, createCanvas, dpr = 1) {
  const W = src.width, H = src.height;
  const blur = createCanvas(W, H), bc = blur.getContext('2d'); bc.filter = `blur(${5 * dpr}px)`; bc.drawImage(src, 0, 0); bc.filter = 'none';
  const sharp = createCanvas(W, H), sc = sharp.getContext('2d'); sc.drawImage(src, 0, 0);
  const g = sc.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(0,0,0,1)'); g.addColorStop(0.72, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  sc.globalCompositeOperation = 'destination-in'; sc.fillStyle = g; sc.fillRect(0, 0, W, H);
  const out = createCanvas(W, H), oc = out.getContext('2d');
  oc.filter = 'contrast(1.06) saturate(1.12)'; oc.drawImage(blur, 0, 0); oc.drawImage(sharp, 0, 0); oc.filter = 'none';
  const lg = oc.createLinearGradient(0, 0, W, H); lg.addColorStop(0, 'rgba(255,190,130,0.55)'); lg.addColorStop(0.5, 'rgba(240,170,220,0.3)'); lg.addColorStop(1, 'rgba(120,130,240,0.55)');
  oc.globalCompositeOperation = 'soft-light'; oc.fillStyle = lg; oc.fillRect(0, 0, W, H); oc.globalCompositeOperation = 'source-over';
  return out;
}

const API = { CR, PAL, shade, rng, ball, softShadow, terrain, inSlab, slabOutlineUV, makeCam, drawGround, makeSprites, layout, drawKuromi, drawBat, renderScene, post, POND, FIELD };
if (typeof module !== 'undefined') module.exports = API; else root.KScene = API;
})(this);
