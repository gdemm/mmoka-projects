const EMBLEM_SVG =
  '<svg viewBox="0 0 120 120" width="92" height="92" aria-hidden="true">' +
  '<g fill="none" stroke="#c9a86a" stroke-width="3" stroke-linecap="square">' +
  '<circle cx="60" cy="60" r="44"/>' +
  '<path d="M60 6 L60 28"/>' +
  '<path d="M60 92 L60 114"/>' +
  '<path d="M6 60 L28 60"/>' +
  '<path d="M92 60 L114 60"/>' +
  '<circle cx="60" cy="60" r="4.5" fill="#c9a86a" stroke="none"/>' +
  '</g></svg>';

const HELP_KEYS = [
  ['W A S D', '移动'],
  ['Shift', '疾跑'],
  ['空格', '跳跃 · 跳伞'],
  ['鼠标', '视角'],
  ['左键', '开火'],
  ['右键', '开镜'],
  ['R', '装填'],
  ['1 2', '切换武器'],
  ['E', '拾取'],
  ['3 4', '治疗'],
  ['F', '提前开伞'],
  ['M', '地图'],
  ['Esc', '暂停'],
];

function el(tag, cls, parent, text) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (text !== undefined) d.textContent = text;
  if (parent) parent.appendChild(d);
  return d;
}

export class Menus {
  constructor(game) {
    this.game = game;
    this.helpReturn = 'main';
    this.splashHidden = false;
    this.root = el('div', null, document.body);
    this.root.id = 'menus';
    this.screens = {};
    this.buildMain();
    this.buildHelp();
    this.buildPause();
    this.buildDeath();
    this.buildVictory();
    this.buildEndButtons();
    this.onState(game.state || 'menu');
  }

  // ---- plumbing ----

  clickSfx() {
    const a = this.game.audio;
    if (!a) return;
    try {
      if (typeof a.init === 'function') a.init();
      if (typeof a.play === 'function') a.play('click');
    } catch (e) {
      /* audio is best-effort */
    }
  }

  btn(label, id, onClick) {
    const b = document.createElement('button');
    b.className = 'menu-btn';
    if (id) b.id = id;
    b.textContent = label;
    b.addEventListener('click', () => {
      this.clickSfx();
      onClick();
    });
    return b;
  }

  screen(name, id) {
    const s = el('div', 'menu-screen', this.root);
    s.id = id;
    this.screens[name] = s;
    return s;
  }

  showScreen(name) {
    for (const k in this.screens) this.screens[k].style.display = k === name ? 'flex' : 'none';
  }

  hideAll() {
    for (const k in this.screens) this.screens[k].style.display = 'none';
  }

  hideSplash() {
    if (this.splashHidden) return;
    const s = document.getElementById('boot-splash');
    if (!s) return;
    this.splashHidden = true;
    s.classList.add('boot-splash-hide');
    setTimeout(() => {
      if (s.parentNode) s.parentNode.removeChild(s);
    }, 700);
  }

  startGame() {
    const g = this.game;
    if (typeof g.startMatch === 'function') g.startMatch();
    else if (typeof g.restartMatch === 'function') g.restartMatch();
    else {
      // last-resort chain mirroring game.restartMatch()
      if (g.match && typeof g.match.restart === 'function') g.match.restart();
      else {
        g.setState('drop');
        if (g.drop && typeof g.drop.begin === 'function') g.drop.begin();
      }
    }
  }

  // ---- screens ----

  buildMain() {
    const s = this.screen('main', 'menu-main');
    const panel = el('div', 'menu-panel menu-main-panel', s);
    const emblem = el('div', 'menu-emblem', panel);
    emblem.innerHTML = EMBLEM_SVG;
    el('div', 'menu-title', panel, '孤 岛 吃 鸡');
    const rule = el('div', 'menu-rule', panel);
    el('div', 'menu-rule-diamond', rule);
    el('div', 'menu-subtitle', panel, 'BATTLE ROYALE · 24');
    const col = el('div', 'menu-btn-col', panel);
    col.appendChild(this.btn('开始游戏', 'btn-start', () => this.startGame()));
    col.appendChild(
      this.btn('操作说明', 'btn-help', () => {
        this.helpReturn = 'main';
        this.showScreen('help');
      })
    );
    el('div', 'menu-footer', s, '孤岛吃鸡 · 1 名玩家对抗 23 名 AI · 基于 Three.js 构筑');
  }

  showMain() {
    this.hideSplash();
    this.showScreen('main');
  }

  buildHelp() {
    const s = this.screen('help', 'menu-help');
    const panel = el('div', 'menu-panel menu-box-panel', s);
    el('h2', 'menu-h2', panel, '操作说明');
    const grid = el('div', 'menu-keys', panel);
    for (const [k, d] of HELP_KEYS) {
      const row = el('div', 'menu-key-row', grid);
      el('span', 'menu-keycap', row, k);
      el('span', 'menu-keydesc', row, d);
    }
    panel.appendChild(this.btn('返回', 'btn-help-back', () => this.showScreen(this.helpReturn)));
  }

  buildPause() {
    const s = this.screen('pause', 'menu-pause');
    const panel = el('div', 'menu-panel menu-box-panel', s);
    el('h2', 'menu-h2', panel, '已暂停');
    this.pauseMain = el('div', 'menu-btn-col', panel);
    this.pauseMain.appendChild(this.btn('继续', 'btn-resume', () => this.game.setState('playing')));
    this.pauseMain.appendChild(
      this.btn('操作说明', 'btn-pause-help', () => {
        this.helpReturn = 'pause';
        this.showScreen('help');
      })
    );
    this.pauseMain.appendChild(
      this.btn('回到大厅', 'btn-lobby', () => {
        this.pauseMain.style.display = 'none';
        this.pauseConfirm.style.display = 'flex';
      })
    );
    this.pauseConfirm = el('div', 'menu-confirm', panel);
    el('div', 'menu-confirm-text', this.pauseConfirm, '本局将放弃，确定回到大厅？');
    const row = el('div', 'menu-confirm-row', this.pauseConfirm);
    row.appendChild(
      this.btn('确定', 'btn-lobby-confirm', () => {
        this.resetPause();
        this.game.setState('menu');
      })
    );
    row.appendChild(this.btn('取消', 'btn-lobby-cancel', () => this.resetPause()));
  }

  resetPause() {
    this.pauseMain.style.display = 'flex';
    this.pauseConfirm.style.display = 'none';
  }

  showPause() {
    this.resetPause();
    this.showScreen('pause');
  }

  buildDeath() {
    const s = this.screen('death', 'menu-death');
    const panel = el('div', 'menu-panel menu-end-panel', s);
    el('div', 'menu-death-title', panel, '你被淘汰了');
    this.deathRank = el('div', 'menu-end-rank', panel, '排名 #24 / 24');
    const stats = el('div', 'menu-end-stats', panel);
    const kc = el('div', 'menu-end-stat', stats);
    el('div', 'menu-end-stat-label', kc, '击杀');
    this.deathKills = el('div', 'menu-end-stat-value', kc, '0');
    this.deathBtnSlot = el('div', 'menu-end-btnslot', panel);
  }

  buildVictory() {
    const s = this.screen('victory', 'menu-victory');
    const panel = el('div', 'menu-panel menu-end-panel', s);
    el('div', 'menu-victory-title', panel, '大吉大利，今晚吃鸡！');
    this.victoryRank = el('div', 'menu-end-rank menu-end-rank-gold', panel, '排名 #1 / 24');
    const stats = el('div', 'menu-end-stats', panel);
    const kc = el('div', 'menu-end-stat', stats);
    el('div', 'menu-end-stat-label', kc, '击杀');
    this.victoryKills = el('div', 'menu-end-stat-value', kc, '0');
    const dc = el('div', 'menu-end-stat', stats);
    el('div', 'menu-end-stat-label', dc, '伤害');
    this.victoryDamage = el('div', 'menu-end-stat-value', dc, '0');
    this.victoryBtnSlot = el('div', 'menu-end-btnslot', panel);
  }

  buildEndButtons() {
    // shared between death and victory screens (re-parented on show)
    this.endBtns = el('div', 'menu-btn-col');
    this.endBtns.appendChild(
      this.btn('再来一局', 'btn-again', () => {
        if (typeof this.game.restartMatch === 'function') this.game.restartMatch();
        else this.startGame();
      })
    );
    this.endBtns.appendChild(this.btn('回到大厅', 'btn-menu', () => this.game.setState('menu')));
  }

  showDeath(data) {
    data = data || {};
    const total = data.total || 24;
    const rank = data.rank || total;
    this.deathRank.textContent = '排名 #' + rank + ' / ' + total;
    this.deathKills.textContent = String(data.kills | 0);
    this.deathBtnSlot.appendChild(this.endBtns);
    this.showScreen('death');
  }

  showVictory(data) {
    data = data || {};
    this.victoryRank.textContent = '排名 #' + (data.rank || 1) + ' / 24';
    this.victoryKills.textContent = String(data.kills | 0);
    this.victoryDamage.textContent = String(Math.round(data.damage || 0));
    this.victoryBtnSlot.appendChild(this.endBtns);
    this.showScreen('victory');
  }

  onState(s) {
    if (s === 'menu') {
      this.showMain();
    } else if (s === 'paused') {
      this.showPause();
    } else if (s === 'dead') {
      this.deathBtnSlot.appendChild(this.endBtns);
      this.showScreen('death');
    } else if (s === 'victory') {
      this.victoryBtnSlot.appendChild(this.endBtns);
      this.showScreen('victory');
    } else {
      this.hideAll();
    }
  }
}
