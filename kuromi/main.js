// 互动层：画圈生成、闲逛避障、拖动删除、转视角
(function () {
'use strict';
const K = window.KScene, TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
const R = K.rng(Date.now() % 100000 + 1);
const DEF_YAW = window.innerWidth < window.innerHeight ? -0.42 : -0.62, DEF_PITCH = 0.92, PMIN = 0.55, PMAX = 1.25, MAXN = 30;
let W = 0, H = 0, dpr = 1, yaw = DEF_YAW, pitch = DEF_PITCH, yawT = null, pitchT = null;
let cam = null, camKey = '', items = [], overlay = null;
let groundFull = null, groundDraft = null, fullKey = '', fade = 1, settleAt = 0, rotating = false;
let canFilter = false, zoom = 1, zoomT = null; const ZMIN = 1, ZMAX = 2.4; const touches = new Map(); let pinch = null;

// ---------- 能力探测：ctx.filter（Safari 老版本不支持） ----------
(function () { try { const a = mk(20, 20), b = a.getContext('2d'); b.filter = 'blur(4px)'; b.fillStyle = '#000'; b.fillRect(9, 9, 2, 2); canFilter = b.getImageData(4, 10, 1, 1).data[3] > 0; } catch (e) { canFilter = false; } })();
function blurCopy(src, radius, pad = 0) {
  const o = mk(src.width + pad * 2, src.height + pad * 2), c = o.getContext('2d');
  if (canFilter) { c.filter = `blur(${radius}px)`; c.drawImage(src, pad, pad); c.filter = 'none'; }
  else { // 退化：缩小再放大
    const f = Math.max(2, Math.round(radius / 1.5)), s = mk(o.width / f, o.height / f), sc = s.getContext('2d');
    sc.imageSmoothingEnabled = true; sc.drawImage(src, pad / f, pad / f, src.width / f, src.height / f);
    c.imageSmoothingEnabled = true; c.drawImage(s, 0, 0, o.width, o.height);
  }
  return o;
}

// ---------- 物体小图（固定视角各画一张，自动裁透明边） ----------
const SP = K.makeSprites(mk);
for (const k in SP) { const sp = SP[k], pad = 10; sp.blur = blurCopy(sp.cv, 6, pad); sp.blur.ax = sp.cv.ax + pad; sp.blur.ay = sp.cv.ay + pad; }
const LAYOUT = K.layout();
const OBST = LAYOUT.map(it => ({ u: it.u, v: it.v, r: SP[it.type].r * (it.type.startsWith('tree') ? 1.1 : 1) }));

// ---------- 坐标 ----------
function screenToUV(X, Y) {
  const a = (X - cam.cx) / cam.S, b = (Y - cam.cy) / cam.S, cp = Math.cos(pitch), sp = Math.sin(pitch), F = cam.F;
  const zr = b * F / (sp * F + b * cp); const k = F / (F - zr * cp); const xr = a / k;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [xr * c + zr * s + 0.5, -xr * s + zr * c + 0.5];
}
function insetSlab(u, v, r) {
  const CR = K.CR, half = 0.5 - r; if (half <= CR) return false;
  const dx = Math.max(Math.abs(u - 0.5) - (half - CR), 0), dy = Math.max(Math.abs(v - 0.5) - (half - CR), 0);
  return dx * dx + dy * dy <= CR * CR;
}
function walkable(u, v, r, ignore) {
  if (!insetSlab(u, v, r + 0.012)) return false;
  const P = K.POND; if (((u - P.u) / (P.ru + r)) ** 2 + ((v - P.v) / (P.rv + r)) ** 2 < 1.08) return false;
  for (const o of OBST) if ((u - o.u) ** 2 + (v - o.v) ** 2 < (o.r + r) ** 2) return false;
  return true;
}
function crowded(u, v, r, self) { for (const c of chars) if (c !== self && !c.drag && (u - c.u) ** 2 + (v - c.v) ** 2 < ((c.r + r) * 0.9) ** 2) return true; return false; }
function nearestFree(u, v, r, self) {
  u = Math.min(0.95, Math.max(0.05, u)); v = Math.min(0.95, Math.max(0.05, v));
  if (walkable(u, v, r) && !crowded(u, v, r, self)) return [u, v];
  for (let d = 0.01; d < 0.9; d += 0.008) for (let i = 0; i < 28; i++) {
    const a = i / 28 * TAU, x = u + Math.cos(a) * d, y = v + Math.sin(a) * d;
    if (walkable(x, y, r) && !crowded(x, y, r, self)) return [x, y];
  }
  return [0.4, 0.55];
}

// ---------- 视图 / 地面层 ----------
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 1.5 : 2);
  W = Math.round(window.innerWidth * dpr); H = Math.round(window.innerHeight * dpr);
  cv.width = W; cv.height = H; cv.style.width = window.innerWidth + 'px'; cv.style.height = window.innerHeight + 'px';
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255,190,130,0.5)'); g.addColorStop(0.5, 'rgba(240,170,220,0.25)'); g.addColorStop(1, 'rgba(120,130,240,0.5)'); overlay = g;
  camKey = ''; fullKey = '';
}
function updateCam() {
  const key = [W, H, yaw.toFixed(4), pitch.toFixed(4), zoom.toFixed(3)].join();
  if (key === camKey) return false;
  camKey = key; cam = K.makeCam(W, H, yaw, pitch, dpr * Math.min(1, Math.min(W, H) / dpr / 700 + 0.25));
  if (zoom !== 1) { cam.S *= zoom; cam.cx = W / 2 + (cam.cx - W / 2) * zoom; cam.cy = H / 2 + (cam.cy - H / 2) * zoom; }
  cam.thick = 50 * dpr * Math.min(1, Math.min(W, H) / dpr / 760 + 0.2);
  items = LAYOUT.map(it => { const [x, y, k] = cam.p(it.u, it.v); return { ...it, x, y, k, sp: SP[it.type] }; });
  return true;
}
function paper(g) {
  g.fillStyle = K.PAL.paper; g.fillRect(0, 0, W, H);
  const r = K.rng(5); for (let i = 0; i < W * H / 260; i++) { g.fillStyle = `rgba(${150 + r() * 60},${120 + r() * 50},${110 + r() * 50},${0.04 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 1 + r() * 2 * dpr, 1 + r() * 2 * dpr); }
  const [x, y, k] = cam.p(0.5, 0.5); K.softShadow(g, x + 20 * dpr, y + cam.thick + 60 * dpr, cam.unit(k) * 0.62, cam.unit(k) * 0.2, 0.22);
}
function staticShadows(g) {
  for (const it of items) { const r = it.sp.r * cam.unit(it.k); K.softShadow(g, it.x + r * 0.35, it.y + r * 0.12, r * 1.25, r * 0.5, 0.3); K.softShadow(g, it.x, it.y, r * 0.55, r * 0.22, 0.45); }
}
function renderDraft() {
  const o = groundDraft && groundDraft.width === W && groundDraft.height === H ? groundDraft : (groundDraft = mk(W, H));
  const g = o.getContext('2d'); g.fillStyle = K.PAL.paper; g.fillRect(0, 0, W, H);
  const ol = K.slabOutlineUV(64).map(([u, v]) => cam.p(u, v));
  const path = () => { g.beginPath(); ol.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const T = cam.thick; const bands = [[0, '#7fae6f'], [0.1, '#b07f5d'], [0.35, '#9a6b4f'], [0.62, '#86593f'], [0.85, '#704a35']];
  for (let i = Math.ceil(T); i >= 0; i -= 3) { let col = bands[0][1]; for (const [s, c] of bands) if (i / T >= s) col = c; g.save(); g.translate(0, i); path(); g.fillStyle = col; g.fill(); g.restore(); }
  path(); g.fillStyle = '#a7cd99'; g.fill();
  const F = K.FIELD, quad = [[F.u0, F.v0], [F.u1, F.v0], [F.u1, F.v1], [F.u0, F.v1]].map(([u, v]) => cam.p(u, v));
  g.beginPath(); quad.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = '#b48867'; g.fill();
  const P = K.POND; g.beginPath(); for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU, [x, y] = cam.p(P.u + Math.cos(a) * P.ru, P.v + Math.sin(a) * P.rv); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.fillStyle = '#97afec'; g.fill();
  staticShadows(g);
}
function renderFull() {
  const raw = mk(W, H), g = raw.getContext('2d');
  paper(g); K.drawGround(g, cam, Math.min(1.1, Math.max(0.3, W * H / (1800 * 1200)))); staticShadows(g);
  // 移轴：模糊半径手动乘渲染倍率
  const bl = blurCopy(raw, 5 * dpr);
  const sharp = mk(W, H), sc = sharp.getContext('2d'); sc.drawImage(raw, 0, 0);
  const m = sc.createLinearGradient(0, 0, 0, H); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.3, '#000'); m.addColorStop(0.72, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
  sc.globalCompositeOperation = 'destination-in'; sc.fillStyle = m; sc.fillRect(0, 0, W, H);
  const out = mk(W, H), oc = out.getContext('2d');
  if (canFilter) oc.filter = 'contrast(1.06) saturate(1.12)';
  oc.drawImage(bl, 0, 0); oc.drawImage(sharp, 0, 0); oc.filter = 'none';
  groundFull = out; fullKey = camKey; fade = 0;
}
const tiltW = y => { const f = y / H; return f < 0.3 ? 1 - f / 0.3 : f > 0.72 ? (f - 0.72) / 0.28 : 0; };

// ---------- 主角 ----------
const chars = []; let selected = null, nextId = 1;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function spawn(u, v, size) {
  const c = { id: nextId++, u, v, size, r: size * 0.3, home: [u, v], wander: 0.06 + size * 0.9, state: 'idle', st: 0.6 + R(), tgt: null, age: 0, t: R() * 10, flip: R() < 0.5, blinkT: 1 + R() * 3, blink: 0, leader: null, leadT: 0, drag: null, settle: null };
  chars.push(c); burst(u, v, size, 16); return c;
}
const ACTS = [['walk', 0.42], ['idle', 0.2], ['sit', 0.1], ['wave', 0.08], ['jump', 0.07], ['stretch', 0.06], ['sleep', 0.07]];
function pickAct(c) {
  if (c.leader && !c.leader.dead && dist(c, c.leader) > c.r + c.leader.r + 0.05) return go(c, 'walk');
  let x = R(), s = 'idle'; for (const [n, w] of ACTS) { if ((x -= w) < 0) { s = n; break; } } go(c, s);
}
function go(c, s) {
  c.state = s; c.t = 0;
  c.st = { walk: 6, idle: 1.5 + R() * 2, sit: 3 + R() * 3, wave: 1.6, jump: 1.2, stretch: 1.6, sleep: 5 + R() * 5 }[s];
  if (s === 'walk') { c.tgt = null; for (let i = 0; i < 14; i++) { const a = R() * TAU, d = Math.sqrt(R()) * c.wander, x = c.home[0] + Math.cos(a) * d, y = c.home[1] + Math.sin(a) * d; if (walkable(x, y, c.r)) { c.tgt = [x, y]; break; } } if (!c.tgt) go(c, 'idle'); }
}
const dist = (a, b) => Math.hypot(a.u - b.u, a.v - b.v);
function findLeader(c) {
  let best = null, bd = 0.4;
  for (const o of chars) if (o !== c && !o.dead && o.size >= c.size * 1.3 && o.leader !== c) { const d = dist(c, o); if (d < bd) { bd = d; best = o; } }
  c.leader = best;
}
function updateChar(c, dt) {
  c.age += dt; c.t += dt;
  c.blinkT -= dt; if (c.blinkT < 0) { c.blink = 0.13; c.blinkT = 2 + R() * 3.5; } if (c.blink > 0) c.blink -= dt;
  if (c.drag) return;
  if (c.settle) { const [x, y] = c.settle; c.u += (x - c.u) * Math.min(1, dt * 8); c.v += (y - c.v) * Math.min(1, dt * 8); if (Math.hypot(x - c.u, y - c.v) < 0.002) { c.u = x; c.v = y; c.settle = null; } return; }
  if (!walkable(c.u, c.v, c.r * 0.7)) { c.settle = nearestFree(c.u, c.v, c.r, c); c.home = c.settle.slice(); return; }
  if ((c.leadT -= dt) < 0) { c.leadT = 2 + R() * 2; findLeader(c); }
  if (c.leader && (c.leader.dead)) c.leader = null;
  c.st -= dt;
  if (c.state === 'walk') {
    let tx, ty;
    if (c.leader) { const L = c.leader; const back = L.r + c.r + 0.02; const a = Math.atan2(c.v - L.v, c.u - L.u); tx = L.u + Math.cos(a) * back; ty = L.v + Math.sin(a) * back; c.home = [L.u, L.v]; if (dist(c, L) < back + 0.01) { go(c, R() < 0.5 ? 'idle' : 'wave'); return; } }
    else [tx, ty] = c.tgt;
    let dx = tx - c.u, dy = ty - c.v; const d = Math.hypot(dx, dy);
    if (d < 0.006 || c.st < 0) { pickAct(c); return; }
    dx /= d; dy /= d;
    // 让路：前方有别的主角就往侧面偏
    let ax = 0, ay = 0;
    for (const o of chars) { if (o === c || o.drag || o.dead) continue; const ox = o.u - c.u, oy = o.v - c.v, od = Math.hypot(ox, oy), lim = (o.r + c.r) * 1.8; if (od < lim && od > 1e-5) { const ahead = (ox * dx + oy * dy) / od; if (ahead > 0.2) { const side = (ox * -dy + oy * dx) > 0 ? -1 : 1; const w = (1 - od / lim) * 1.4; ax += -dy * side * w - ox / od * w * 0.4; ay += dx * side * w - oy / od * w * 0.4; } } }
    dx += ax; dy += ay;
    const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const sp = (0.035 + c.size * 0.35) * dt;
    let moved = false;
    for (const rot of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const cs = Math.cos(rot), sn = Math.sin(rot), mx = dx * cs - dy * sn, my = dx * sn + dy * cs;
      const x = c.u + mx * sp, y = c.v + my * sp;
      if (walkable(x, y, c.r) && !crowded(x, y, c.r * 0.8, c)) { faceTo(c, mx, my); c.u = x; c.v = y; moved = true; break; }
    }
    if (!moved) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 0.6) { c.stuck = 0; go(c, 'idle'); } } else c.stuck = 0;
  } else if (c.st < 0) pickAct(c);
  // 重叠时轻轻推开
  for (const o of chars) { if (o === c || o.drag) continue; const ox = c.u - o.u, oy = c.v - o.v, od = Math.hypot(ox, oy), lim = (o.r + c.r) * 0.85; if (od < lim) { const k = (lim - od) * 0.5 * Math.min(1, dt * 6), nx = od > 1e-5 ? ox / od : R() - 0.5, ny = od > 1e-5 ? oy / od : R() - 0.5; const x = c.u + nx * k, y = c.v + ny * k; if (walkable(x, y, c.r)) { c.u = x; c.v = y; } } }
}
function faceTo(c, du, dv) { const a = cam.p(c.u, c.v), b = cam.p(c.u + du * 0.01, c.v + dv * 0.01); if (Math.abs(b[0] - a[0]) > 0.05) c.flip = b[0] < a[0]; }
function charScreen(c) {
  const [x, y, k] = cam.p(c.u, c.v); const sc = c.age < 0.55 ? Math.max(0.01, easeOutBack(c.age / 0.55)) : 1;
  return { x, y, s: c.size * cam.unit(k) * sc };
}
function hitChar(X, Y) {
  let best = null;
  for (const c of chars) { if (c.dead) continue; const p = c.drag ? { x: c.drag[0], y: c.drag[1], s: charScreen(c).s } : charScreen(c); if (X > p.x - p.s * 0.48 && X < p.x + p.s * 0.48 && Y > p.y - p.s * 1.15 && Y < p.y + p.s * 0.06) if (!best || p.y > best.y) best = { c, y: p.y }; }
  return best && best.c;
}
function removeChar(c) { c.dead = true; const i = chars.indexOf(c); if (i >= 0) chars.splice(i, 1); burst(c.u, c.v, c.size, 12, true); if (selected === c) select(null); updCount(); }

// ---------- 会动的小东西 ----------
const parts = [];
function burst(u, v, size, n, poof) {
  const [x, y, k] = cam.p(u, v); const s = size * cam.unit(k);
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.6, sp = (0.6 + R()) * s * 2.4; parts.push({ x, y: y - s * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8 + R() * 0.4, age: 0, r: (3 + R() * 4) * dpr, col: poof ? '#d9cfe8' : ['#ffe27a', '#ffb6d5', '#c9b2ff', '#ffffff'][i % 4], star: !poof, rot: R() * TAU }); }
}
function star(g, x, y, r, rot) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + i / 10 * TAU - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
const flies = Array.from({ length: 16 }, () => ({ u: 0.1 + R() * 0.8, v: 0.1 + R() * 0.8, h: 0.04 + R() * 0.12, ph: R() * TAU, sp: 0.4 + R() * 0.6 }));
const bats = Array.from({ length: 3 }, (_, i) => ({ a: i / 3 * TAU, rr: 0.22 + i * 0.07, h: 0.3 + i * 0.04, w: (i % 2 ? -1 : 1) * (0.25 + i * 0.05) }));
const ripples = []; let rippleT = 0;
const petals = Array.from({ length: 10 }, () => newPetal(true));
function newPetal(init) { const trees = LAYOUT.filter(t => t.type.startsWith('tree')); const t = trees[Math.floor(R() * trees.length)]; return { u: t.u + (R() - 0.5) * 0.08, v: t.v + (R() - 0.5) * 0.08, h: init ? R() * 0.3 : 0.3, ph: R() * TAU, col: t.type === 'treeB' ? '#f7b3d1' : '#cdb4f2' }; }
function updAmbient(dt, time) {
  rippleT -= dt; if (rippleT < 0) { rippleT = 0.7 + R() * 1.2; const P = K.POND, a = R() * TAU, rr = Math.sqrt(R()) * 0.7; ripples.push({ u: P.u + Math.cos(a) * P.ru * rr, v: P.v + Math.sin(a) * P.rv * rr, age: 0 }); }
  for (let i = ripples.length - 1; i >= 0; i--) if ((ripples[i].age += dt) > 2.4) ripples.splice(i, 1);
  for (const b of bats) b.a += b.w * dt;
  for (let i = 0; i < petals.length; i++) { const p = petals[i]; p.h -= dt * 0.03; p.u += Math.sin(time * 1.3 + p.ph) * dt * 0.01 + dt * 0.006; if (p.h <= 0) petals[i] = newPetal(false); }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dpr * dt * 0.5; p.vx *= 0.97; p.rot += dt * 4; if (p.age > p.life) parts.splice(i, 1); }
}
function drawRipples(g) {
  const P = K.POND;
  for (const r of ripples) { const t = r.age / 2.4, rad = 0.008 + t * 0.04; g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - t)})`; g.lineWidth = 1.5 * dpr; g.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU; let u = r.u + Math.cos(a) * rad, v = r.v + Math.sin(a) * rad; const [x, y] = cam.p(u, v); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.save(); g.beginPath(); for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; const [x, y] = cam.p(P.u + Math.cos(a) * P.ru * 0.98, P.v + Math.sin(a) * P.rv * 0.98); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.restore(); g.stroke(); }
}

// ---------- 输入 ----------
let ptr = null; const circle = [];
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1600); }
function updCount() { $('count').textContent = chars.length + ' / ' + MAXN; }
function select(c) { selected = c; $('del').classList.toggle('show', !!c); }
function onSlab(X, Y) { const [u, v] = screenToUV(X, Y); return K.inSlab(u, v); }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
  const X = e.clientX * dpr, Y = e.clientY * dpr;
  touches.set(e.pointerId, [X, Y]);
  if (touches.size === 2) { // 双指缩放：取消当前单指操作
    if (ptr && ptr.mode === 'char' && ptr.c.drag) { const c = ptr.c; c.drag = null; c.settle = nearestFree(c.u, c.v, c.r, c); }
    circle.length = 0; ptr = null; rotating = true; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; return;
  }
  if (touches.size > 2) return;
  ptr = { id: e.pointerId, x0: X, y0: Y, x: X, y: Y, moved: false };
  if (e.button === 2) { ptr.mode = 'rot'; rotating = true; return; }
  const c = hitChar(X, Y);
  if (c) { ptr.mode = 'char'; ptr.c = c; return; }
  if (onSlab(X, Y)) { ptr.mode = 'draw'; circle.length = 0; circle.push([X, Y]); if (selected) select(null); return; }
  ptr.mode = 'rot'; rotating = true; if (selected) select(null);
});
cv.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX * dpr, e.clientY * dpr]);
  if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; zoomT = null; zoom = Math.min(ZMAX, Math.max(ZMIN, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); return; }
  if (!ptr || e.pointerId !== ptr.id) return;
  const X = e.clientX * dpr, Y = e.clientY * dpr, dx = X - ptr.x, dy = Y - ptr.y; ptr.x = X; ptr.y = Y;
  if (Math.hypot(X - ptr.x0, Y - ptr.y0) > 6 * dpr) ptr.moved = true;
  if (ptr.mode === 'rot') { yawT = pitchT = null; yaw += dx / dpr * 0.008; pitch = Math.min(PMAX, Math.max(PMIN, pitch + dy / dpr * 0.004)); }
  else if (ptr.mode === 'draw') circle.push([X, Y]);
  else if (ptr.mode === 'char' && ptr.moved) {
    const c = ptr.c; if (!c.drag) { c.drag = [X, Y]; c.settle = null; c.state = 'lifted'; }
    c.drag = [X, Y]; const [u, v] = screenToUV(X, Y); c.u = u; c.v = v;
  }
});
function endPtr(e) {
  touches.delete(e.pointerId);
  if (pinch) { if (touches.size < 2) { pinch = null; rotating = false; settleAt = performance.now() + 150; } return; }
  if (!ptr || e.pointerId !== ptr.id) return; const p = ptr; ptr = null;
  if (p.mode === 'rot') { rotating = false; settleAt = performance.now() + 120; }
  else if (p.mode === 'char') {
    const c = p.c;
    if (!c.drag) { select(selected === c ? null : c); return; }
    c.drag = null; let [u, v] = screenToUV(p.x, p.y);
    if (!isFinite(u) || !isFinite(v)) { u = 0.5; v = 0.5; }
    c.u = u; c.v = v;
    if (!walkable(u, v, c.r) || crowded(u, v, c.r, c)) { const [x, y] = nearestFree(u, v, c.r, c); if (!K.inSlab(u, v)) { c.u = x; c.v = y; } else c.settle = [x, y]; }
    const dest = c.settle || [c.u, c.v]; c.home = dest.slice(); go(c, 'idle'); c.st = 0.8;
  } else if (p.mode === 'draw') finishCircle();
}
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
function finishCircle() {
  const pts = circle.slice(); circle.length = 0; if (pts.length < 8) return;
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length;
  let sweep = 0; for (let i = 1; i < pts.length; i++) { let a = Math.atan2(pts[i][1] - my, pts[i][0] - mx) - Math.atan2(pts[i - 1][1] - my, pts[i - 1][0] - mx); while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; sweep += a; }
  const gap = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  if (chars.length >= MAXN) { toast('最多 ' + MAXN + ' 只啦'); return; }
  if (len < 40 * dpr || (Math.abs(sweep) < TAU * 0.75 && gap > len * 0.2)) { toast('画一个圈圈哦'); return; }
  const uvs = pts.map(([x, y]) => screenToUV(x, y)); let cu = 0, cvv = 0; for (const [u, v] of uvs) { cu += u; cvv += v; } cu /= uvs.length; cvv /= uvs.length;
  let rad = 0; for (const [u, v] of uvs) rad += Math.hypot(u - cu, v - cvv); rad /= uvs.length;
  const size = Math.min(0.17, Math.max(0.045, rad * 1.15));
  if (!K.inSlab(cu, cvv)) { toast('换块空地画圈吧'); return; }
  let u = cu, v = cvv;
  if (!walkable(u, v, size * 0.3) || crowded(u, v, size * 0.3, null)) {
    const [x, y] = nearestFree(u, v, size * 0.3, null); // 圈里有空地就挪一点，否则提示
    if (Math.hypot(x - cu, y - cvv) > rad * 0.8) { toast('换块空地画圈吧'); return; } u = x; v = y;
  }
  spawn(u, v, size); updCount();
}
window.addEventListener('keydown', e => {
  if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { removeChar(selected); e.preventDefault(); }
  if (e.key === 'ArrowLeft') turn(-1); if (e.key === 'ArrowRight') turn(1);
});
function turn(d) { yawT = (yawT ?? yaw) + d * Math.PI / 4; }
$('left').addEventListener('click', () => turn(-1)); $('right').addEventListener('click', () => turn(1));
$('reset').addEventListener('click', () => { yawT = DEF_YAW + Math.round((yaw - DEF_YAW) / TAU) * TAU; pitchT = DEF_PITCH; zoomT = 1; });
cv.addEventListener('wheel', e => { e.preventDefault && e.preventDefault(); zoomT = Math.min(ZMAX, Math.max(ZMIN, (zoomT ?? zoom) * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); }, { passive: false });
$('zin').addEventListener('click', () => { zoomT = Math.min(ZMAX, (zoomT ?? zoom) * 1.25); });
$('zout').addEventListener('click', () => { zoomT = Math.max(ZMIN, (zoomT ?? zoom) / 1.25); });
$('del').addEventListener('click', () => { if (selected) removeChar(selected); });
window.addEventListener('resize', () => { resize(); });

// ---------- 主循环 ----------
let last = performance.now(), time = 0, fpsAcc = 0, fpsN = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { window.__fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  let tweening = false;
  if (yawT !== null) { const d = yawT - yaw; if (Math.abs(d) < 0.003) { yaw = yawT; yawT = null; settleAt = now + 120; } else { yaw += d * Math.min(1, dt * 7); tweening = true; } }
  if (pitchT !== null) { const d = pitchT - pitch; if (Math.abs(d) < 0.003) { pitch = pitchT; pitchT = null; settleAt = now + 120; } else { pitch += d * Math.min(1, dt * 7); tweening = true; } }
  if (zoomT !== null) { const d = zoomT - zoom; if (Math.abs(d) < 0.002) { zoom = zoomT; zoomT = null; settleAt = now + 150; } else { zoom += d * Math.min(1, dt * 8); tweening = true; } }
  const changed = updateCam();
  const moving = rotating || tweening;
  if (changed) renderDraft();
  if (!moving && fullKey !== camKey && now >= settleAt) renderFull();
  if (fade < 1) fade = Math.min(1, fade + dt / 0.35);

  for (const c of chars.slice()) updateChar(c, dt);
  updAmbient(dt, time);

  // 地面层
  const full = fullKey === camKey && !moving;
  if (full) { if (fade < 1) { ctx.drawImage(groundDraft, 0, 0); ctx.globalAlpha = fade; } ctx.drawImage(groundFull, 0, 0); ctx.globalAlpha = 1; }
  else ctx.drawImage(groundDraft, 0, 0);
  drawRipples(ctx);
  // 主角阴影 + 选中圈
  const draws = items.map(it => ({ y: it.y, it }));
  for (const c of chars) {
    const p = charScreen(c); let gx = p.x, gy = p.y;
    if (selected === c) { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5 * dpr; ctx.setLineDash([6 * dpr, 5 * dpr]); ctx.beginPath(); ctx.ellipse(gx, gy, p.s * 0.42, p.s * 0.16, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    if (c.drag) K.softShadow(ctx, gx, gy, p.s * 0.28, p.s * 0.09, 0.28);
    draws.push({ y: c.drag ? c.drag[1] + 1e5 : p.y, c, p });
  }
  draws.sort((a, b) => a.y - b.y);
  for (const d of draws) {
    if (d.it) {
      const it = d.it, sp = it.sp, cvs = sp.cv, sc = sp.h * cam.unit(it.k) / cvs.height;
      const top = it.y - cvs.ay * sc + cvs.height * sc * 0.4, w = tiltW(top);
      if (w < 0.98) ctx.drawImage(cvs, it.x - cvs.ax * sc, it.y - cvs.ay * sc, cvs.width * sc, cvs.height * sc);
      if (w > 0.02) { const b = sp.blur; ctx.globalAlpha = w; ctx.drawImage(b, it.x - b.ax * sc, it.y - b.ay * sc, b.width * sc, b.height * sc); ctx.globalAlpha = 1; }
    } else {
      const c = d.c, p = d.p;
      const pose = c.drag ? 'lifted' : c.settle ? 'lifted' : c.state;
      if (c.drag) K.drawKuromi(ctx, c.drag[0], c.drag[1] + p.s * 0.1, p.s, 'lifted', c.t, { blink: c.blink > 0, flip: c.flip, noShadow: true });
      else K.drawKuromi(ctx, p.x, p.y, p.s, pose, c.t, { blink: c.blink > 0, flip: c.flip });
    }
  }
  // 蝙蝠、花瓣、萤火虫
  for (const b of bats) { const [x, y, k] = cam.p(0.5 + Math.cos(b.a) * b.rr, 0.5 + Math.sin(b.a) * b.rr, b.h + Math.sin(time * 2 + b.a) * 0.02); K.drawBat(ctx, x, y, 15 * dpr * k * (cam.S / 700 / dpr + 0.4), time + b.a); }
  for (const p of petals) { const [x, y, k] = cam.p(p.u, p.v, p.h); ctx.save(); ctx.translate(x, y); ctx.rotate(time * 2 + p.ph); ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(0, 0, 3.2 * dpr * k, 1.8 * dpr * k, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  ctx.globalCompositeOperation = 'lighter';
  for (const f of flies) { const u = f.u + Math.sin(time * f.sp + f.ph) * 0.03, v = f.v + Math.cos(time * f.sp * 0.8 + f.ph) * 0.03; const [x, y, k] = cam.p(u, v, f.h + Math.sin(time * 1.7 + f.ph) * 0.02); const a = 0.45 + 0.45 * Math.sin(time * 3 + f.ph); const r = 9 * dpr * k; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,240,160,${a})`); g.addColorStop(0.35, `rgba(255,220,110,${a * 0.45})`); g.addColorStop(1, 'rgba(255,220,110,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  ctx.globalCompositeOperation = 'source-over';
  // 星星粒子
  for (const p of parts) { ctx.globalAlpha = Math.max(0, 1 - p.age / p.life); ctx.fillStyle = p.col; if (p.star) star(ctx, p.x, p.y, p.r, p.rot); else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.4, 0, TAU); ctx.fill(); } } ctx.globalAlpha = 1;
  // 暖到冷柔光
  ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = overlay; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
  // 正在画的圈
  if (circle.length > 1) { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4 * dpr; ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([2 * dpr, 9 * dpr]); ctx.beginPath(); circle.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.setLineDash([]); }
  requestAnimationFrame(frame);
}
resize(); updateCam(); renderDraft(); settleAt = performance.now() + 60; updCount();
const ld = $('loading'); if (ld) ld.style.display = 'none';
// 开场放两只
spawn(0.4, 0.56, 0.12).age = 1; spawn(0.47, 0.64, 0.07).age = 1; updCount();
requestAnimationFrame(t => { last = t; frame(t); });
window.__kuromi = { chars, get cam() { return cam; }, screenToUV, walkable, spawn, select, removeChar, get selected() { return selected; }, get yaw() { return yaw; }, get pitch() { return pitch; }, get fullKey() { return fullKey; }, get camKey() { return camKey; } };
})();
