// 无头测试：假 DOM + skia-canvas 跑真实页面脚本
const { Canvas } = require('skia-canvas');
const fs = require('fs');
const errors = [];
function el(id) {
  const h = {}; return { id, h, style: {}, textContent: '', classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    addEventListener(t, f) { (h[t] = h[t] || []).push(f); }, fire(t, e) { (h[t] || []).forEach(f => { try { f(e); } catch (err) { errors.push(err.stack); } }); } };
}
const VW = +process.argv[2] || 390, VH = +process.argv[3] || 844, DPR = +process.argv[4] || 2;
const main = new Canvas(10, 10); Object.assign(main, el('c')); main.setPointerCapture = () => {};
const els = { c: main }; for (const id of ['count', 'left', 'right', 'reset', 'del', 'toast', 'hint', 'loading', 'zin', 'zout']) els[id] = el(id);
let raf = null; const win = el('window');
global.window = Object.assign(win, { innerWidth: VW, innerHeight: VH, devicePixelRatio: DPR });
window.requestAnimationFrame = f => { raf = f; };
global.requestAnimationFrame = window.requestAnimationFrame;
global.document = { getElementById: id => els[id], createElement: () => { const c = new Canvas(10, 10); c.style = {}; return c; } };
let now = 0; global.performance = { now: () => now };
const src = fs.readFileSync(__dirname + '/kuromi.html', 'utf8');
const scripts = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
try { new Function(scripts[scripts.length-2]).call(window); new Function('window', scripts[scripts.length-1])(window); } catch (e) { errors.push(e.stack); }
const G = window.__kuromi;
function step(n = 1, ms = 16.7) { for (let i = 0; i < n; i++) { now += ms; const f = raf; raf = null; try { f(now); } catch (e) { errors.push(e.stack); } } }
const P = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, preventDefault() {}, ...extra });
function drag(pts, extra) { main.fire('pointerdown', P(...pts[0], extra)); for (const p of pts.slice(1)) { main.fire('pointermove', P(...p, extra)); step(1); } main.fire('pointerup', P(...pts[pts.length - 1], extra)); step(1); }
function uvToCss(u, v) { const [x, y] = G.cam.p(u, v); return [x / DPR, y / DPR]; }
function circleAt(u, v, rUV) { const pts = []; for (let i = 0; i <= 26; i++) { const a = i / 24 * Math.PI * 2; pts.push(uvToCss(u + Math.cos(a) * rUV, v + Math.sin(a) * rUV)); } return pts; }
const shot = name => main.toFile(__dirname + '/t_' + name + '.png');
const log = (...a) => console.log(...a);
(async () => {
  step(30);
  log('start chars', G.chars.length, 'fps-ish n/a');
  // 1 画圈生成
  drag(circleAt(0.62, 0.3, 0.05)); step(10);
  log('after circle', G.chars.length, 'toast:', els.toast.textContent);
  drag(circleAt(0.3, 0.27, 0.08)); step(40);
  log('after big circle', G.chars.length, 'sizes', G.chars.map(c => c.size.toFixed(3)).join(','));
  await shot('1_spawn');
  // 2 水里画圈
  els.toast.textContent = ''; drag(circleAt(0.24, 0.7, 0.04)); log('pond circle toast:', els.toast.textContent, 'chars', G.chars.length);
  // 树上画圈
  els.toast.textContent = ''; drag(circleAt(0.17, 0.2, 0.03)); log('tree circle toast:', els.toast.textContent);
  // 3 拖到水里 → 自动挪到最近空地
  const c0 = G.chars[0]; const [cx, cy] = uvToCss(c0.u, c0.v); const tgt = uvToCss(0.24, 0.7);
  const path = []; for (let i = 0; i <= 12; i++) path.push([cx + (tgt[0] - cx) * i / 12, cy - 20 / 1 + (tgt[1] - cy) * i / 12]);
  main.fire('pointerdown', P(cx, cy - 20)); for (const p of path) { main.fire('pointermove', P(...p)); step(1); }
  await shot('2_lifted'); main.fire('pointerup', P(...path[path.length - 1])); step(60);
  log('dropped in pond -> now at', c0.u.toFixed(3), c0.v.toFixed(3), 'walkable', G.walkable(c0.u, c0.v, c0.r));
  // 4 点选 + Delete
  step(5); const c1 = G.chars[G.chars.length - 1]; const [sx, sy] = uvToCss(c1.u, c1.v);
  main.fire('pointerdown', P(sx, sy - 15)); main.fire('pointerup', P(sx, sy - 15)); step(2);
  log('selected', !!G.selected, 'del btn shown', els.del.classList.contains('show'));
  await shot('3_selected');
  const n0 = G.chars.length; win.fire('keydown', { key: 'Delete', preventDefault() {} }); step(3); log('after Delete', n0, '->', G.chars.length);
  // 5 旋转：拖空白处 + 右键 + 按钮 + 键盘
  const y0 = G.yaw, p0 = G.pitch; drag([[20, 120], [60, 140], [120, 170], [180, 190]]); log('drag-outside yaw', y0.toFixed(2), '->', G.yaw.toFixed(2), 'pitch', p0.toFixed(2), '->', G.pitch.toFixed(2));
  step(1); log('draft mode while just released: full==cam?', G.fullKey === G.camKey); step(20); log('after settle full==cam?', G.fullKey === G.camKey);
  await shot('4_rotated');
  const y1 = G.yaw; drag([[200, 500], [150, 500], [100, 480]], { button: 2 }); log('right-drag on slab yaw', y1.toFixed(2), '->', G.yaw.toFixed(2));
  els.right.fire('click'); step(60); log('+45 btn yaw', G.yaw.toFixed(3));
  win.fire('keydown', { key: 'ArrowLeft', preventDefault() {} }); step(60); log('ArrowLeft yaw', G.yaw.toFixed(3));
  els.reset.fire('click'); step(80); log('reset yaw/pitch', G.yaw.toFixed(3), G.pitch.toFixed(3));
  els.zin.fire('click'); els.zin.fire('click'); step(60); await shot('7_zoom'); log('zoomed, full==cam?', G.fullKey===G.camKey);
  els.reset.fire('click'); step(80);
  // 6 十只同时 + 计时
  for (let i = 0; i < 9; i++) G.spawn(0.3 + (i % 3) * 0.08, 0.35 + Math.floor(i / 3) * 0.08, 0.05 + (i % 4) * 0.02);
  step(30); let t0 = Date.now(); step(60); const per = (Date.now() - t0) / 60;
  log('chars', G.chars.length, 'avg frame ms (node CPU skia)', per.toFixed(1));
  // 走 20 秒检查：都在可站区域
  step(1200, 16.7); const bad = G.chars.filter(c => !c.drag && !G.walkable(c.u, c.v, c.r * 0.7));
  log('after 20s wandering, chars in invalid spots:', bad.length);
  await shot('5_ten');
  // 30 上限
  for (let i = 0; i < 40; i++) G.spawn(0.3, 0.4, 0.05); // 直接调用不受限，测 UI 路径：
  while (G.chars.length > 30) G.removeChar(G.chars[G.chars.length - 1]);
  els.toast.textContent = ''; drag(circleAt(0.62, 0.62, 0.04)); log('31st circle toast:', els.toast.textContent, 'chars', G.chars.length);
  // 7 窗口缩放
  window.innerWidth = 1280; window.innerHeight = 800; win.fire('resize'); step(5); log('resize ok canvas', main.width, main.height);
  await shot('6_desktop');
  log('ERRORS:', errors.length); errors.slice(0, 5).forEach(e => log(e));
})();
