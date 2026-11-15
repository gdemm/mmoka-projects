// 手机触屏操作层：左摇杆 + 右半屏滑动视角 + 右侧按钮（开火/开镜/跳/换弹/拾取/切枪/治疗/开伞/地图/暂停）
// 只往 game.input 里写和键鼠相同的信号，不改游戏逻辑。
const LOOK_GAIN = 1.6;      // 手指像素 → 鼠标位移
const JOY_R = 56;           // 摇杆半径（px）

export function installTouch(game) {
  const input = game.input;
  const css = document.createElement('style');
  css.textContent = `
  html,body{touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #tc{position:fixed;inset:0;z-index:50;touch-action:none;display:none}
  #tc.on{display:block}
  #tc .b{position:absolute;border-radius:50%;background:rgba(20,22,26,.38);border:1.5px solid rgba(255,255,255,.35);
    color:#f2efe6;font:600 13px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;display:flex;align-items:center;justify-content:center;
    text-shadow:0 1px 2px #000;box-sizing:border-box}
  #tc .b.dn{background:rgba(230,190,90,.45)}
  #tc .b.act{background:rgba(230,190,90,.5);border-color:#e9c46a}
  #tc .fire{width:84px;height:84px;font-size:16px;background:rgba(170,40,30,.42)}
  #tc .fire.dn{background:rgba(230,70,50,.65)}
  #tc .joy{position:absolute;width:${JOY_R*2}px;height:${JOY_R*2}px;border-radius:50%;background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.28);pointer-events:none}
  #tc .knob{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.35)}
  #tc .hide{display:none}
  #rot{position:fixed;inset:0;z-index:999;background:#111;color:#eee;display:none;align-items:center;justify-content:center;font:600 18px system-ui,"PingFang SC",sans-serif}
  @media (orientation:portrait){#rot{display:flex}}
  /* 手机 HUD 缩小、避开按钮 */
  .hud-right{top:8px!important;right:8px!important;gap:4px!important}
  .hud-minimap{width:118px!important;height:118px!important}
  .hud-stat{padding:2px 8px!important}.hud-stat-value{font-size:15px!important}.hud-stat-label{font-size:10px!important;letter-spacing:1px!important}
  .hud-notify-stack{width:200px!important}
  .hud-bottom-right{bottom:auto!important;top:178px!important;right:8px!important;transform:scale(.75);transform-origin:top right}
  .hud-bottom-left{display:none!important}
  .hud-bottom-center{bottom:8px!important;transform:scale(.8)}
  .hud-killfeed{transform:scale(.8);transform-origin:top left;top:56px!important}

  `;
  document.head.appendChild(css);
  const rot = document.createElement('div'); rot.id = 'rot'; rot.textContent = '请横屏游玩'; document.body.appendChild(rot);

  const root = document.createElement('div'); root.id = 'tc'; document.body.appendChild(root);
  const joy = document.createElement('div'); joy.className = 'joy'; const knob = document.createElement('div'); knob.className = 'knob'; joy.appendChild(knob); root.appendChild(joy);

  const B = {};
  // pos: right/bottom 或 left/bottom（px），size
  function btn(id, label, pos, size = 54, cls = '') {
    const e = document.createElement('div'); e.className = 'b ' + cls; e.textContent = label;
    e.style.width = e.style.height = size + 'px';
    for (const k in pos) e.style[k] = pos[k] + 'px';
    root.appendChild(e); B[id] = e; return e;
  }
  btn('fire', '开火', { right: 26, bottom: 30 }, 84, 'fire');
  btn('fireL', '开火', { left: 30, bottom: 190 }, 58, 'fire');
  btn('ads', '开镜', { right: 124, bottom: 92 }, 56);
  btn('jump', '跳', { right: 120, bottom: 18 }, 52);
  btn('reload', '换弹', { right: 196, bottom: 22 }, 48);
  btn('pick', '拾取', { right: 196, bottom: 140 }, 56);
  btn('swap', '切枪', { right: 270, bottom: 84 }, 48);
  btn('band', '绷带', { right: 260, bottom: 18 }, 46);
  btn('med', '急救', { right: 312, bottom: 18 }, 46);
  btn('chute', '开伞', { right: 124, bottom: 160 }, 60);
  btn('map', '地图', { right: 250, top: 12 }, 42);
  btn('pause', 'Ⅱ', { left: 12, top: 12 }, 38);

  const tap = (code) => { input.justPressed.add(code); };
  const owner = new Map(); // pointerId -> {kind, ...}
  let joyId = null, joyCx = 0, joyCy = 0;

  function setJoy(dx, dy) {
    const L = Math.hypot(dx, dy), k = L > JOY_R ? JOY_R / L : 1;
    const x = dx * k, y = dy * k;
    knob.style.transform = `translate(${x}px,${y}px)`;
    const nx = x / JOY_R, ny = y / JOY_R;
    const dead = Math.hypot(nx, ny) < 0.12;
    input.moveX = dead ? 0 : nx; input.moveY = dead ? 0 : ny;
    // 推到边且主要向前 → 冲刺
    if (L > JOY_R * 1.15 && ny < -0.6) input.keys.add('ShiftLeft'); else if (!input.keys.has('__kbShift')) input.keys.delete('ShiftLeft');
  }
  function placeJoy(x, y) { joyCx = x; joyCy = y; joy.style.left = (x - JOY_R) + 'px'; joy.style.top = (y - JOY_R) + 'px'; }
  function restJoy() { placeJoy(30 + JOY_R + 40, innerHeight - JOY_R - 40); knob.style.transform = ''; }
  restJoy(); addEventListener('resize', restJoy);

  function btnAt(t) {
    for (const id in B) { const e = B[id]; if (e.classList.contains('hide')) continue; const r = e.getBoundingClientRect(); const pad = 6;
      if (t.clientX >= r.left - pad && t.clientX <= r.right + pad && t.clientY >= r.top - pad && t.clientY <= r.bottom + pad) return id; }
    return null;
  }

  function press(id) {
    const e = B[id]; e.classList.add('dn');
    switch (id) {
      case 'fire': case 'fireL': input.leftDown = true; input.leftClick = true; break;
      case 'ads': input.rightDown = !input.rightDown; e.classList.toggle('act', input.rightDown); break;
      case 'jump': tap('Space'); break;
      case 'reload': tap('KeyR'); break;
      case 'pick': tap('KeyE'); break;
      case 'swap': input.wheel += 1; break;
      case 'band': tap('Digit3'); break;
      case 'med': tap('Digit4'); break;
      case 'chute': tap('KeyF'); break;
      case 'map': tap('KeyM'); break;
      case 'pause': tap('Escape'); break;
    }
  }
  function release(id) {
    B[id].classList.remove('dn');
    if (id === 'fire' || id === 'fireL') {
      const still = [...owner.values()].some(o => o.kind === 'btn' && (o.id === 'fire' || o.id === 'fireL'));
      if (!still) input.leftDown = false;
    }
  }

  root.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    for (const t of ev.changedTouches) {
      const id = btnAt(t);
      if (id) { owner.set(t.identifier, { kind: 'btn', id, x: t.clientX, y: t.clientY }); press(id); continue; }
      if (t.clientX < innerWidth * 0.42 && joyId === null) {
        joyId = t.identifier; placeJoy(t.clientX, t.clientY); setJoy(0, 0);
        owner.set(t.identifier, { kind: 'joy' }); continue;
      }
      owner.set(t.identifier, { kind: 'look', x: t.clientX, y: t.clientY });
    }
  }, { passive: false });

  root.addEventListener('touchmove', (ev) => {
    ev.preventDefault();
    for (const t of ev.changedTouches) {
      const o = owner.get(t.identifier); if (!o) continue;
      if (o.kind === 'joy') { setJoy(t.clientX - joyCx, t.clientY - joyCy); continue; }
      // 视角：空白区滑动；按住开火/开镜键也能拖动瞄准（同和平精英）
      if (o.kind === 'look' || (o.kind === 'btn' && (o.id === 'fire' || o.id === 'ads'))) {
        const sens = input.rightDown ? 0.6 : 1;
        input.mouse.dx += (t.clientX - o.x) * LOOK_GAIN * sens;
        input.mouse.dy += (t.clientY - o.y) * LOOK_GAIN * sens;
        o.x = t.clientX; o.y = t.clientY;
      }
    }
  }, { passive: false });

  const end = (ev) => {
    ev.preventDefault();
    for (const t of ev.changedTouches) {
      const o = owner.get(t.identifier); if (!o) continue;
      owner.delete(t.identifier);
      if (o.kind === 'joy') { joyId = null; input.moveX = input.moveY = 0; input.keys.delete('ShiftLeft'); restJoy(); }
      else if (o.kind === 'btn') release(o.id);
    }
  };
  root.addEventListener('touchend', end, { passive: false });
  root.addEventListener('touchcancel', end, { passive: false });

  function clearAll() {
    owner.clear(); joyId = null; input.moveX = input.moveY = 0; input.leftDown = false;
    input.keys.delete('ShiftLeft'); restJoy(); for (const id in B) B[id].classList.remove('dn');
  }

  // 只在跳伞/对局时显示；按阶段隐藏不相关按钮
  const origSet = game.setState.bind(game);
  game.setState = (s) => {
    origSet(s);
    const on = s === 'playing' || s === 'drop';
    root.classList.toggle('on', on);
    if (!on) { clearAll(); input.rightDown = false; B.ads.classList.remove('act'); }
  };
  function refresh() {
    requestAnimationFrame(refresh);
    if (!root.classList.contains('on')) return;
    const air = game.state === 'drop' || (game.player && (game.player.mode === 'freefall' || game.player.mode === 'chute' || game.player.mode === 'parachute' || game.player.mode === 'plane'));
    const freefall = game.player && game.player.mode === 'freefall';
    for (const id of ['fire', 'fireL', 'ads', 'reload', 'swap', 'band', 'med', 'pick']) B[id].classList.toggle('hide', air);
    B.chute.classList.toggle('hide', !freefall);
    const inPlane = game.player && game.player.mode === 'plane';
    B.jump.classList.toggle('hide', air && !inPlane);
    B.jump.textContent = inPlane ? '跳伞' : '跳';
    if (inPlane) { B.jump.style.width = B.jump.style.height = '70px'; } else { B.jump.style.width = B.jump.style.height = '52px'; }
  }
  refresh();
  // 提示文字改成触屏说法
  const hud = game.hud, op = hud.prompt.bind(hud);
  hud.prompt = (t) => op(t ? t.replace('按 空格 跳伞', '点「跳伞」').replace(/^E (.*)$/, '点「拾取」$1') : t);
  hud.promptKey.style.display = 'none';
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
}
