const { Canvas } = require('skia-canvas');
const K = require('./scene.js');
const mk = (w, h) => new Canvas(Math.max(1, w | 0), Math.max(1, h | 0));
(async () => {
  const W = 1600, H = 1100;
  const cv = mk(W, H), ctx = cv.getContext('2d');
  K.renderScene(ctx, W, H, mk, { dpr: 1, kuromis: [
    { u: 0.4, v: 0.55, size: 0.13, pose: 'wave' }, { u: 0.34, v: 0.68, size: 0.09, pose: 'walk', t: 0.3 },
    { u: 0.48, v: 0.74, size: 0.1, pose: 'sit' }, { u: 0.6, v: 0.33, size: 0.085, pose: 'idle', blink: true },
    { u: 0.26, v: 0.46, size: 0.1, pose: 'jump' }, { u: 0.72, v: 0.4, size: 0.075, pose: 'sleep' }, { u: 0.43, v: 0.6, size: 0.06, pose: 'walk', t: 0.1 } ] });
  const out = K.post(cv, mk, 1);
  await out.toFile('panorama.png');
  // 姿态特写
  const PW = 1600, PH = 900, pc = mk(PW, PH), p = pc.getContext('2d');
  const bg = p.createLinearGradient(0, 0, PW, PH); bg.addColorStop(0, '#fbf4ea'); bg.addColorStop(1, '#efe6f7'); p.fillStyle = bg; p.fillRect(0, 0, PW, PH);
  const poses = [['idle', '站立'], ['walk', '走路', 0.26], ['walk', '走路·换脚', 0.78], ['blink', '眨眼'], ['wave', '挥手'], ['jump', '蹦跳'], ['sit', '坐下'], ['sleep', '睡觉'], ['lifted', '被拎起'], ['stretch', '伸懒腰']];
  poses.forEach(([pose, name, t, flip], i) => {
    const col = i % 5, row = Math.floor(i / 5); const x = 160 + col * 320, y = 380 + row * 420;
    p.fillStyle = 'rgba(160,190,140,0.35)'; p.beginPath(); p.ellipse(x, y, 110, 26, 0, 0, Math.PI * 2); p.fill();
    K.drawKuromi(p, x, y, 260, pose === 'blink' ? 'idle' : pose, t || 0, { blink: pose === 'blink', flip });
    p.fillStyle = '#6b5a7e'; p.font = '26px "PingFang SC","Noto Sans CJK SC",sans-serif'; p.textAlign = 'center'; p.fillText(name, x, y + 62);
  });
  await pc.toFile('poses.png');
  console.log('ok');
})();
