// 对局状态机：存活计数、击杀上报、胜负判定、重开链。
// 毒圈在玩家落地（onPlayerLanded）时启动第一阶段。
import { GUN_DB } from '../combat/guns.js';

export class Match {
  constructor(game) {
    this.game = game;
    this.total = 24; // 玩家 + 23 个 AI
    this.alive = this.total;
    this.playerKills = 0;
    this.playerDamage = 0; // 玩家造成的伤害总量（guns 上报）
    this.started = false;
    this.zoneStarted = false;
    this.over = false;
    this._checkTimer = 0;
  }

  reset() {
    this.alive = this.total;
    this.playerKills = 0;
    this.playerDamage = 0;
    this.started = false;
    this.zoneStarted = false;
    this.over = false;
    this._checkTimer = 0;
  }

  // 一局开始：game.restartMatch() 在 drop.begin() 之后调用。
  // 此处只置计数与标志；毒圈等玩家落地才开始。
  start() {
    this.alive = this.total;
    this.playerKills = 0;
    this.playerDamage = 0;
    this.started = true;
    this.zoneStarted = false;
    this.over = false;
    this._checkTimer = 0;
  }

  // 玩家落地（player 落地时调用）：进入 playing 并启动毒圈第一阶段
  onPlayerLanded() {
    if (this.game.state === 'drop') this.game.setState('playing');
    if (!this.zoneStarted) {
      this.zoneStarted = true;
      this.game.zone.begin();
    }
  }

  // 玩家伤害总量由 guns._tallyDamage 直接累加到 this.playerDamage（结算页展示）

  // 任何一名 AI 阵亡都经此上报（玩家击杀 / AI 互击 / 毒圈）
  reportKill(killer, victim, weapon) {
    if (this.over) return;
    if (this.alive > 1) this.alive -= 1;
    this.game.hud.killfeed(killer, victim, weapon || '');
    if (killer === '你') {
      this.playerKills += 1;
      this.game.hud.notify('击杀 ' + victim + '（' + this.playerKills + '）');
    }
    this.checkWin();
  }

  checkWin() {
    if (this.over || !this.started) return;
    if (this.alive !== 1) return;
    const p = this.game.player;
    if (!p || p.hp <= 0) return;
    this.over = true;
    this.game.setState('victory');
    this.game.menus.showVictory({
      kills: this.playerKills,
      damage: Math.round(this.playerDamage),
      rank: 1
    });
    this._sting('victory');
  }

  // 玩家死亡（player.die 调用）。名次 = 死亡时刻的存活人数。
  onPlayerDeath(src) {
    if (this.over) return;
    this.over = true;
    const rank = this.alive;
    // player.damage(amount, src) 只带击杀者名（机器人名或 '毒圈'），不带武器；
    // 若是机器人，按其当前枪反查武器中文名，使本行与其余击杀播报格式一致
    const killer = src || '毒圈';
    let weapon = '';
    if (killer !== '毒圈') {
      const list = this.game.bots && this.game.bots.list;
      const b = list && list.find((x) => x && x.name === killer);
      if (b && b.gun && GUN_DB[b.gun]) weapon = GUN_DB[b.gun].name;
    }
    this.game.hud.killfeed(killer, '你', weapon);
    this.game.setState('dead');
    this.game.menus.showDeath({
      rank,
      total: this.total,
      kills: this.playerKills
    });
    this._sting('death');
  }

  // 结算页「再来一局」：完整重开链由 main.js 的 game.restartMatch() 执行
  restart() {
    this.game.restartMatch();
  }

  update(dt) {
    // 胜负主要由 reportKill 事件驱动；这里仅做 1Hz 的兜底巡检
    if (!this.started || this.over) return;
    this._checkTimer += dt;
    if (this._checkTimer >= 1) {
      this._checkTimer = 0;
      this.checkWin();
    }
  }

  _sting(name) {
    try {
      this.game.audio.play(name);
    } catch (err) {
      // 音频键缺失或上下文未就绪时静默忽略，不阻断结算流程
    }
  }
}
