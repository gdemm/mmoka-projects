// src/audio/audio.js —— 《孤岛吃鸡》全合成音效系统（WebAudio，无任何音频资源文件）
//
// 公共接口：
//   init()                          手势后创建 AudioContext（构造器自动挂一次性手势监听，菜单按钮再调一次也安全）
//   play(name)                      一次性音效：
//                                     'shot_pistol'|'shot_smg'|'shot_rifle'|'shot_shotgun'|'shot_sniper'
//                                     'hitmarker' 'kill' 'reload' 'empty' 'zonewarn' 'chute' 'land'
//                                     'splash' 'victory' 'death' 'click' 'heal' 'pickup' 'hurt'
//   shotAt(gunKey, dist)            远处枪声：按距离低通 + 衰减 + 声音延迟，最远约 650m（软"啵"声）
//   setOutsideZone(bool)            毒圈外 55Hz 双响心跳循环（1.1s 周期）
//   setWind(mode)                   'off' | 'freefall' | 'chute' —— 跳伞风声（开伞自动压低）
//                                   （update 里也会按 game.player.mode 自动跟随，幂等）
//   startPlane()/setPlaneDistance(d)/stopPlane()  运输机螺旋桨轰鸣（按距离增益 + 近似多普勒）
//   setHealing(bool)                治疗施法沙沙声循环
//   startAmbience()/stopAmbience()  海浪 + 微风 + 偶发海鸥
//   update(dt)
//
// 所有循环（海浪/风/飞机/心跳/治疗）都有启停守卫，重复调用幂等；
// ctx 未解锁前的调用会记录意图，init 后自动恢复。

// 各枪种远处可闻距离（米）
const SHOT_RANGE = {
  pistol: 360,
  smg: 380,
  rifle: 560,
  shotgun: 480,
  sniper: 650,
};

export class AudioSys {
  constructor(game) {
    this.game = game;
    this.ctx = null;
    this.master = null;
    this.comp = null;

    // 环境声（菜单的海岛漫游也配海浪，故默认 wanted）
    this.ambienceWanted = true;
    this.ambienceStarted = false;
    this.seaNodes = null;
    this.wavePhase = Math.random() * Math.PI * 2;
    this.breezePhase = Math.random() * Math.PI * 2;
    this.gullTimer = 5 + Math.random() * 6;

    // 跳伞风声
    this.windMode = 'off';
    this.windNodes = null;

    // 运输机轰鸣
    this.planeWanted = false;
    this.planeNodes = null;
    this.planeDist = 400;
    this._planeDistExternal = false;
    this._lastPlaneDist = null;
    this._lastPlaneT = 0;

    // 治疗循环
    this.healingWanted = false;
    this.healNodes = null;

    // 毒圈心跳
    this.outsideZone = false;
    this.heartTimer = 0;

    // 远处枪声限流（防 23 个 bot 齐射爆音）
    this._shotVoices = [];

    // 复用噪声缓冲
    this._noiseBuf = null;
    this._brownBuf = null;

    // 浏览器自动播放策略：首个手势解锁
    if (typeof window !== 'undefined') {
      const onGesture = () => {
        this.init();
        try {
          window.removeEventListener('pointerdown', onGesture);
          window.removeEventListener('keydown', onGesture);
        } catch (e) {}
      };
      try {
        window.addEventListener('pointerdown', onGesture);
        window.addEventListener('keydown', onGesture);
      } catch (e) {}
    }
  }

  init() {
    if (this.ctx) {
      this._resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch (e) {
      this.ctx = null;
      return;
    }
    // master -> 压缩器 -> 输出：枪声响而不破
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 14;
    this.comp.ratio.value = 5;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.25;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.38;
    this.master.connect(this.comp);
    this.comp.connect(this.ctx.destination);
    this._resume();
    // 恢复 ctx 解锁前各系统表达过的循环意图
    if (this.ambienceWanted && !this.ambienceStarted) this.startAmbience();
    if (this.windMode !== 'off') this.setWind(this.windMode);
    if (this.planeWanted && !this.planeNodes) this.startPlane();
    if (this.healingWanted && !this.healNodes) this.setHealing(true);
  }

  _resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // ---------- 基础合成原件 ----------

  _getNoiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _getBrownBuffer() {
    if (this._brownBuf) return this._brownBuf;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    this._brownBuf = buf;
    return buf;
  }

  _noiseSrc(t0, dur, brown) {
    const src = this.ctx.createBufferSource();
    src.buffer = brown ? this._getBrownBuffer() : this._getNoiseBuffer();
    src.loop = true;
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
    return src;
  }

  // 包络增益：0 -> peak（attack 秒）-> 指数衰减到 end
  _env(t0, peak, attack, end, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(dest || this.master);
    return g;
  }

  _tone(type, f0, f1, t0, dur, peak, dest) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(f0, 1), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t0 + dur);
    const g = this._env(t0, peak, Math.min(0.02, dur * 0.25), t0 + dur, dest);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    return osc;
  }

  // 滤波噪声脉冲：o = {type,f0,f1,q,peak,attack,dest,brown}
  _burst(t0, dur, o) {
    const src = this._noiseSrc(t0, dur, !!o.brown);
    const bq = this.ctx.createBiquadFilter();
    bq.type = o.type || 'bandpass';
    bq.frequency.setValueAtTime(Math.max(o.f0, 10), t0);
    if (o.f1 && o.f1 !== o.f0) bq.frequency.exponentialRampToValueAtTime(Math.max(o.f1, 10), t0 + dur);
    bq.Q.value = o.q != null ? o.q : 0.8;
    const g = this._env(t0, o.peak, o.attack != null ? o.attack : Math.min(0.005, dur * 0.3), t0 + dur, o.dest);
    src.connect(bq);
    bq.connect(g);
  }

  // ---------- 枪声配方（dest 可路由：本地=master，远处=低通链） ----------

  _shotInto(key, t, dest, v) {
    switch (key) {
      case 'smg': // 紧凑短促的"哒"，适合 720rpm 连发
        this._burst(t, 0.03, { type: 'highpass', f0: 1900, peak: 0.4 * v, dest });
        this._tone('sine', 330, 130, t, 0.06, 0.3 * v, dest);
        this._burst(t, 0.025, { type: 'bandpass', f0: 900, q: 1.2, peak: 0.18 * v, dest });
        break;
      case 'rifle': // 噼啪裂响 + 低频闷响
        this._burst(t, 0.05, { type: 'highpass', f0: 1100, peak: 0.5 * v, dest });
        this._tone('sawtooth', 200, 75, t, 0.12, 0.26 * v, dest);
        this._tone('sine', 95, 50, t, 0.14, 0.34 * v, dest);
        break;
      case 'shotgun': // 深沉轰鸣 + 0.3s 散射噪声尾
        this._burst(t, 0.06, { type: 'highpass', f0: 800, peak: 0.5 * v, dest });
        this._burst(t, 0.32, { type: 'lowpass', f0: 750, f1: 240, q: 0.6, peak: 0.55 * v, brown: true, dest });
        this._tone('sine', 75, 38, t, 0.3, 0.5 * v, dest);
        break;
      case 'sniper': { // 重炮裂响 + 0.6s 回声尾
        this._burst(t, 0.08, { type: 'highpass', f0: 700, peak: 0.65 * v, dest });
        this._tone('sawtooth', 160, 55, t, 0.2, 0.3 * v, dest);
        this._tone('sine', 85, 40, t, 0.25, 0.48 * v, dest);
        this._burst(t + 0.18, 0.14, { type: 'lowpass', f0: 900, q: 0.7, peak: 0.18 * v, attack: 0.02, dest });
        this._burst(t + 0.4, 0.18, { type: 'lowpass', f0: 480, q: 0.7, peak: 0.08 * v, attack: 0.03, dest });
        break;
      }
      case 'pistol': // 干脆的"啪"，0.12s
      default:
        this._burst(t, 0.05, { type: 'highpass', f0: 1400, peak: 0.5 * v, dest });
        this._tone('sine', 270, 95, t, 0.1, 0.42 * v, dest);
        this._burst(t, 0.04, { type: 'bandpass', f0: 700, q: 1.2, peak: 0.2 * v, dest });
        break;
    }
  }

  // 远处枪声：低通 + 距离衰减 + 真实声延迟（~340m/s），战场感的关键
  shotAt(gunKey, dist) {
    if (!this.ctx || !this.master) return;
    this._resume();
    const range = SHOT_RANGE[gunKey] || 420;
    const d = Math.max(0, dist || 0);
    if (d >= range) return;
    const now = this.ctx.currentTime;
    // 限流：120ms 窗口最多 8 个远处枪声
    this._shotVoices = this._shotVoices.filter((x) => now - x < 0.12);
    if (this._shotVoices.length >= 8) return;
    this._shotVoices.push(now);

    const atten = 1 - d / range;
    const v = 0.1 + 0.85 * Math.pow(atten, 1.5);
    const cutoff = 320 + 5200 * Math.pow(atten, 1.8);
    const t = now + 0.005 + Math.min(1.2, d / 340);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    lp.Q.value = 0.5;
    lp.connect(this.master);
    this._shotInto(gunKey, t, lp, v);
  }

  // ---------- 一次性音效 ----------

  play(name) {
    if (!this.ctx || !this.master) return;
    this._resume();
    const t = this.ctx.currentTime + 0.01;
    if (typeof name === 'string' && name.indexOf('shot_') === 0) {
      this._shotInto(name.slice(5), t, this.master, 1);
      return;
    }
    switch (name) {
      case 'hitmarker': this._fxHitmarker(t); break;
      case 'kill': this._fxKill(t); break;
      case 'reload': this._fxReload(t); break;
      case 'empty': this._fxEmpty(t); break;
      case 'zonewarn': this._fxZonewarn(t); break;
      case 'chute': this._fxChute(t); break;
      case 'land': this._fxLand(t); break;
      case 'splash': this._fxSplash(t); break;
      case 'victory': this._fxVictory(t); break;
      case 'death': this._fxDeath(t); break;
      case 'click': this._fxClick(t); break;
      case 'heal': this._fxHeal(t); break;
      case 'pickup': this._fxPickup(t); break;
      case 'hurt': this._fxHurt(t); break;
      default: break;
    }
  }

  // 命中标记：1.6kHz 短哔
  _fxHitmarker(t) {
    this._tone('square', 1600, 1600, t, 0.03, 0.1);
    this._burst(t, 0.012, { type: 'highpass', f0: 3200, peak: 0.05 });
  }

  // 击杀：双音叮
  _fxKill(t) {
    this._tone('sine', 880, 880, t, 0.14, 0.14);
    this._tone('sine', 1318.51, 1318.51, t + 0.09, 0.3, 0.15);
    this._tone('triangle', 2637.02, 2637.02, t + 0.09, 0.18, 0.04);
  }

  // 装填：两声咔哒 + 拉滑机匣 + 复位
  _fxReload(t) {
    const click = (t0, f) => {
      this._burst(t0, 0.02, { type: 'highpass', f0: 2200, peak: 0.16 });
      this._tone('square', f, f * 0.8, t0, 0.025, 0.08);
    };
    click(t, 1500);
    click(t + 0.13, 1230);
    this._burst(t + 0.3, 0.16, { type: 'bandpass', f0: 600, f1: 2000, q: 1.1, peak: 0.14, attack: 0.03 });
    this._tone('square', 900, 700, t + 0.46, 0.03, 0.07);
  }

  // 空仓干响
  _fxEmpty(t) {
    this._burst(t, 0.015, { type: 'highpass', f0: 2600, peak: 0.12 });
    this._tone('square', 1900, 1500, t, 0.02, 0.08);
  }

  // 毒圈警报：双音扫频警笛
  _fxZonewarn(t) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.06);
    g.gain.setValueAtTime(0.13, t + 1.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    lp.connect(g);
    g.connect(this.master);
    const mk = (type, mul, peak) => {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(470 * mul, t);
      osc.frequency.linearRampToValueAtTime(740 * mul, t + 0.3);
      osc.frequency.linearRampToValueAtTime(470 * mul, t + 0.6);
      osc.frequency.linearRampToValueAtTime(740 * mul, t + 0.9);
      osc.frequency.linearRampToValueAtTime(470 * mul, t + 1.2);
      const og = this.ctx.createGain();
      og.gain.value = peak;
      osc.connect(og);
      og.connect(lp);
      osc.start(t);
      osc.stop(t + 1.35);
    };
    mk('sawtooth', 1, 0.8);
    mk('sine', 0.5, 0.6);
  }

  // 开伞：布料炸响 + 几下扑动 + 绳索张紧
  _fxChute(t) {
    this._burst(t, 0.07, { type: 'bandpass', f0: 950, q: 0.9, peak: 0.4 });
    this._burst(t + 0.09, 0.05, { type: 'bandpass', f0: 650, q: 1.0, peak: 0.18 });
    this._burst(t + 0.17, 0.05, { type: 'bandpass', f0: 520, q: 1.0, peak: 0.12 });
    this._tone('sine', 180, 90, t + 0.02, 0.12, 0.12);
  }

  // 落地闷响
  _fxLand(t) {
    this._tone('sine', 130, 42, t, 0.16, 0.32);
    this._burst(t, 0.06, { type: 'lowpass', f0: 500, peak: 0.16 });
  }

  // 入水
  _fxSplash(t) {
    this._burst(t, 0.35, { type: 'bandpass', f0: 1500, f1: 380, q: 0.8, peak: 0.25, attack: 0.015 });
    this._tone('sine', 280, 75, t, 0.14, 0.16);
    this._burst(t + 0.18, 0.1, { type: 'highpass', f0: 2400, peak: 0.05, attack: 0.02 });
  }

  // 吃鸡奏乐：大调号角 ~2.5s
  _fxVictory(t) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    lp.connect(this.master);
    const chords = [
      { f: [261.63, 329.63, 392.0], t0: 0.0, dur: 0.5 },
      { f: [349.23, 440.0, 523.25], t0: 0.42, dur: 0.5 },
      { f: [392.0, 493.88, 587.33], t0: 0.84, dur: 0.55 },
      { f: [523.25, 659.25, 783.99, 1046.5], t0: 1.3, dur: 1.2 },
    ];
    for (const ch of chords) {
      const t0 = t + ch.t0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.07, t0 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + ch.dur);
      g.connect(lp);
      for (const f of ch.f) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.connect(g);
        osc.start(t0);
        osc.stop(t0 + ch.dur + 0.05);
      }
      this._tone('sine', ch.f[0] / 2, ch.f[0] / 2, t0, Math.min(ch.dur, 0.5), 0.08);
    }
    this._tone('triangle', 2093.0, 2093.0, t + 1.35, 0.5, 0.03);
    this._tone('sine', 1567.98, 1567.98, t + 1.5, 0.7, 0.03);
  }

  // 阵亡：低沉下坠
  _fxDeath(t) {
    this._tone('sawtooth', 196, 42, t, 1.5, 0.15);
    this._tone('sawtooth', 208, 46, t, 1.5, 0.09);
    this._tone('sine', 98, 28, t, 1.4, 0.16);
  }

  // UI 点击
  _fxClick(t) {
    this._tone('square', 880, 760, t, 0.04, 0.1);
  }

  // 治疗完成轻响
  _fxHeal(t) {
    this._tone('sine', 659.25, 659.25, t, 0.16, 0.09);
    this._tone('sine', 987.77, 987.77, t + 0.12, 0.22, 0.08);
  }

  // 拾取
  _fxPickup(t) {
    this._tone('triangle', 620, 930, t, 0.06, 0.1);
    this._tone('triangle', 930, 1240, t + 0.06, 0.07, 0.08);
  }

  // 受击闷哼
  _fxHurt(t) {
    this._tone('sawtooth', 220, 70, t, 0.22, 0.12);
    this._tone('sine', 150, 60, t, 0.2, 0.1);
  }

  // ---------- 毒圈心跳 ----------

  setOutsideZone(b) {
    const v = !!b;
    if (v === this.outsideZone) return;
    this.outsideZone = v;
    this.heartTimer = 0; // 进圈外立刻来第一下
  }

  _heartThump(now) {
    const thump = (t0, f, peak) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.6, t0 + 0.14);
      const g = this._env(t0, peak, 0.012, t0 + 0.17, this.master);
      osc.connect(g);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    };
    thump(now + 0.01, 58, 0.3);
    thump(now + 0.31, 52, 0.2);
  }

  // ---------- 跳伞风声循环 ----------

  _ensureWind() {
    if (!this.ctx || this.windNodes) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1000;
    lp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.2;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0;
    lfo.connect(lfoDepth);
    lfoDepth.connect(g.gain);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start();
    lfo.start();
    this.windNodes = { src, lp, g, lfo, lfoDepth };
  }

  setWind(mode) {
    if (mode !== 'freefall' && mode !== 'chute') mode = 'off';
    this.windMode = mode;
    if (!this.ctx) return; // init 后由意图恢复逻辑接管
    this._ensureWind();
    const n = this.windNodes;
    const t = this.ctx.currentTime;
    if (mode === 'freefall') {
      // 自由落体：猛烈宽频风噪
      n.g.gain.setTargetAtTime(0.5, t, 0.18);
      n.lp.frequency.setTargetAtTime(1500, t, 0.2);
      n.lfoDepth.gain.setTargetAtTime(0.04, t, 0.3);
    } else if (mode === 'chute') {
      // 开伞：骤降为轻风 + 伞布扑动
      n.g.gain.setTargetAtTime(0.13, t, 0.25);
      n.lp.frequency.setTargetAtTime(650, t, 0.3);
      n.lfoDepth.gain.setTargetAtTime(0.05, t, 0.3);
    } else {
      n.g.gain.setTargetAtTime(0.0001, t, 0.35);
      n.lfoDepth.gain.setTargetAtTime(0, t, 0.3);
    }
  }

  // ---------- 运输机轰鸣循环 ----------

  startPlane() {
    this.planeWanted = true;
    if (!this.ctx || this.planeNodes) return;
    const t = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    lp.Q.value = 0.8;
    const am = this.ctx.createGain();
    am.gain.value = 0.8;
    const out = this.ctx.createGain();
    out.gain.value = 0;
    // 螺旋桨叶频调制
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 23;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.22;
    lfo.connect(lfoDepth);
    lfoDepth.connect(am.gain);
    // 引擎基频 + 谐波 + 次低频
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.value = 82;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 164;
    osc2.detune.value = 8;
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = 41;
    const mix = this.ctx.createGain();
    mix.gain.value = 0.5;
    osc1.connect(mix);
    osc2.connect(mix);
    osc3.connect(mix);
    mix.connect(lp);
    lp.connect(am);
    am.connect(out);
    out.connect(this.master);
    osc1.start(t);
    osc2.start(t);
    osc3.start(t);
    lfo.start(t);
    this.planeNodes = { osc1, osc2, osc3, lfo, lfoDepth, lp, am, out };
    this._lastPlaneDist = null;
    this._setPlaneGain(this.planeDist);
  }

  setPlaneDistance(dist) {
    this.planeDist = Math.max(0, dist || 0);
    this._planeDistExternal = true;
    if (this.planeNodes) this._setPlaneGain(this.planeDist);
  }

  _setPlaneGain(dist) {
    const n = this.planeNodes;
    if (!n || !this.ctx) return;
    const t = this.ctx.currentTime;
    const a = Math.max(0, 1 - dist / 900);
    n.out.gain.setTargetAtTime(0.34 * Math.pow(a, 1.25), t, 0.25);
    // 近似多普勒：按接近速率升降调
    if (this._lastPlaneDist != null && t > this._lastPlaneT + 0.001) {
      const rate = (this._lastPlaneDist - dist) / (t - this._lastPlaneT); // m/s，接近为正
      const cents = Math.max(-70, Math.min(70, rate * 1.2));
      n.osc1.detune.setTargetAtTime(cents, t, 0.4);
      n.osc2.detune.setTargetAtTime(8 + cents, t, 0.4);
    }
    this._lastPlaneDist = dist;
    this._lastPlaneT = t;
  }

  // dropphase 使用的适配接口：setPlaneDrone(on, dist)
  setPlaneDrone(on, dist) {
    if (on) {
      if (!this.planeNodes) this.startPlane();
      else this.planeWanted = true;
      this.setPlaneDistance(dist || 0);
    } else {
      this.stopPlane();
    }
  }

  stopPlane() {
    this.planeWanted = false;
    this._planeDistExternal = false;
    this._lastPlaneDist = null;
    const n = this.planeNodes;
    if (!n || !this.ctx) {
      this.planeNodes = null;
      return;
    }
    this.planeNodes = null;
    const t = this.ctx.currentTime;
    n.out.gain.cancelScheduledValues(t);
    n.out.gain.setTargetAtTime(0.0001, t, 0.4);
    try {
      n.osc1.stop(t + 2);
      n.osc2.stop(t + 2);
      n.osc3.stop(t + 2);
      n.lfo.stop(t + 2);
    } catch (e) {}
  }

  // ---------- 治疗沙沙声循环 ----------

  setHealing(b) {
    this.healingWanted = !!b;
    if (!this.ctx) return;
    if (this.healingWanted) {
      if (this.healNodes) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer();
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1200;
      bp.Q.value = 0.8;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 2.6;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 0.022;
      lfo.connect(lfoDepth);
      lfoDepth.connect(g.gain);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start();
      lfo.start();
      g.gain.setTargetAtTime(0.055, this.ctx.currentTime, 0.15);
      this.healNodes = { src, bp, g, lfo, lfoDepth };
    } else {
      const n = this.healNodes;
      if (!n) return;
      this.healNodes = null;
      const t = this.ctx.currentTime;
      n.g.gain.cancelScheduledValues(t);
      n.g.gain.setTargetAtTime(0.0001, t, 0.12);
      n.lfoDepth.gain.setTargetAtTime(0, t, 0.1);
      try {
        n.src.stop(t + 0.8);
        n.lfo.stop(t + 0.8);
      } catch (e) {}
    }
  }

  // ---------- 海岛环境声 ----------

  startAmbience() {
    this.ambienceWanted = true;
    if (!this.ctx || this.ambienceStarted) return;
    this.ambienceStarted = true;
    // 海浪：棕噪低通，update 里做慢起伏
    const wave = this.ctx.createBufferSource();
    wave.buffer = this._getBrownBuffer();
    wave.loop = true;
    const waveLp = this.ctx.createBiquadFilter();
    waveLp.type = 'lowpass';
    waveLp.frequency.value = 300;
    waveLp.Q.value = 0.6;
    const waveGain = this.ctx.createGain();
    waveGain.gain.value = 0.07;
    wave.connect(waveLp);
    waveLp.connect(waveGain);
    waveGain.connect(this.master);
    wave.start();
    // 微风：白噪低通
    const breeze = this.ctx.createBufferSource();
    breeze.buffer = this._getNoiseBuffer();
    breeze.loop = true;
    const breezeLp = this.ctx.createBiquadFilter();
    breezeLp.type = 'lowpass';
    breezeLp.frequency.value = 750;
    breezeLp.Q.value = 0.7;
    const breezeGain = this.ctx.createGain();
    breezeGain.gain.value = 0.03;
    breeze.connect(breezeLp);
    breezeLp.connect(breezeGain);
    breezeGain.connect(this.master);
    breeze.start();
    this.seaNodes = { wave, waveLp, waveGain, breeze, breezeLp, breezeGain };
    this.gullTimer = 4 + Math.random() * 6;
  }

  stopAmbience() {
    this.ambienceWanted = false;
    const n = this.seaNodes;
    if (!n || !this.ctx) return;
    this.seaNodes = null;
    this.ambienceStarted = false;
    const t = this.ctx.currentTime;
    n.waveGain.gain.setTargetAtTime(0.0001, t, 0.5);
    n.breezeGain.gain.setTargetAtTime(0.0001, t, 0.5);
    try {
      n.wave.stop(t + 2);
      n.breeze.stop(t + 2);
    } catch (e) {}
  }

  // 海鸥：高频下滑啼叫 1-3 声
  _gullCry() {
    const n = 1 + Math.floor(Math.random() * 3);
    let t = this.ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const f0 = 2300 + Math.random() * 900;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.linearRampToValueAtTime(f0 * 1.08, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.68, t + 0.24);
      const g = this._env(t, 0.028, 0.03, t + 0.27, this.master);
      osc.connect(g);
      osc.start(t);
      osc.stop(t + 0.3);
      t += 0.28 + Math.random() * 0.2;
    }
  }

  // ---------- 主循环 ----------

  update(dt) {
    if (!this.ctx || !this.master) return;
    const step = Math.min(dt || 0, 0.1);
    const t = this.ctx.currentTime;
    const st = this.game ? this.game.state : '';

    // 海浪起伏 + 微风摆动
    if (this.seaNodes) {
      this.wavePhase += step * ((Math.PI * 2) / 8.5);
      const w = 0.5 + 0.5 * Math.sin(this.wavePhase);
      this.seaNodes.waveGain.gain.setTargetAtTime(0.045 + 0.055 * w, t, 0.4);
      this.seaNodes.waveLp.frequency.setTargetAtTime(260 + 90 * Math.sin(this.wavePhase * 0.9 + 1.7), t, 0.5);
      this.breezePhase += step * ((Math.PI * 2) / 13);
      const b = 0.5 + 0.5 * Math.sin(this.breezePhase);
      this.seaNodes.breezeGain.gain.setTargetAtTime(0.018 + 0.022 * b, t, 0.5);
      // 海鸥（跳伞风声大时不叫）
      this.gullTimer -= step;
      if (this.gullTimer <= 0) {
        this.gullTimer = 8 + Math.random() * 12;
        if (this.windMode !== 'freefall') this._gullCry();
      }
    }

    // 毒圈外心跳（仅对局中）
    if (this.outsideZone && (st === 'playing' || st === 'drop')) {
      this.heartTimer -= step;
      if (this.heartTimer <= 0) {
        this.heartTimer = 1.1;
        this._heartThump(t);
      }
    }

    // 防御性：风声自动跟随玩家模式（setWind 幂等，手动调用同样有效）
    const p = this.game ? this.game.player : null;
    if (p && typeof p.mode === 'string') {
      const want = p.mode === 'freefall' ? 'freefall' : p.mode === 'chute' ? 'chute' : 'off';
      if (want !== this.windMode) this.setWind(want);
    }

    // 防御性：drop 未主动喂距离时，按相机到飞机的距离估算轰鸣增益
    if (this.planeNodes && !this._planeDistExternal && this.game && this.game.camera) {
      const dp = this.game.drop;
      const pl = dp ? dp.plane || dp.planeGroup || dp.planeMesh : null;
      if (pl && pl.position) {
        const c = this.game.camera.position;
        const dx = pl.position.x - c.x;
        const dy = pl.position.y - c.y;
        const dz = pl.position.z - c.z;
        this._setPlaneGain(Math.sqrt(dx * dx + dy * dy + dz * dz));
      }
    }
    // 防御性：回到菜单等非对局状态时收掉飞机轰鸣
    if (this.planeNodes && st !== 'drop' && st !== 'playing') this.stopPlane();
  }
}
