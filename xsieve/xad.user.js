// ==UserScript==
// @name         X滤·去广告
// @namespace    xs.mokaa.ccwu.cc
// @version      1.6.0
// @description  隐藏 X/Twitter 推广帖和营销号引流帖，折叠洗稿/搬运帖。纯页面文字识别，兼容 X浏览器/Via 等。
// @downloadURL  https://xs.mokaa.ccwu.cc/xad.user.js
// @updateURL    https://xs.mokaa.ccwu.cc/xad.meta.js
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.x.com/*
// @match        https://mobile.twitter.com/*
// @include      *://x.com/*
// @include      *://*.x.com/*
// @include      *://twitter.com/*
// @include      *://*.twitter.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==
(function () {
  'use strict';
  var LABEL = /^(Ad|Ads|Promoted|广告|推广|已推广|廣告|推廣|已推廣|広告|プロモーション|광고)$/;
  var CTA = /^(了解更多|了解詳情|瞭解更多|Learn more|詳しくはこちら|자세히 알아보기)$/;
  var FROM = /(来自|來自).{1,80}的(广告|廣告)/;
  var APP = /^(获取应用|獲取應用程式|Get the app|马上下载|立即下载)$/;
  var n = 0;
  function clean(s) { return (s || '').replace(/[\u200b-\u200f\u2060\ufeff·•]/g, '').replace(/^\s+|\s+$/g, ''); }
  function inText(el) { return el.closest && el.closest('[data-testid="tweetText"],[data-testid="UserDescription"]'); }
  function isAd(a) {
    var els = a.querySelectorAll('span,div,a');
    var hasTime = !!a.querySelector('time');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (inText(e)) continue;
      var t = clean(e.textContent);
      if (!t || t.length > 140) continue;
      if (!hasTime && FROM.test(t) && !e.querySelector('[data-testid="tweetText"],time')) return true;
      if (e.children.length > 1) continue;
      if (t.length <= 8 && LABEL.test(t)) return true;
      if (!hasTime && CTA.test(t)) return true;
      if (!hasTime && FROM.test(t)) return true;
    }
    return false;
  }
  function hide(el) { el.style.setProperty('display', 'none', 'important'); el.setAttribute('data-xsad', '1'); el.classList.add('xs-ad'); n++; }
  function run() {
    try {
      var arts = document.querySelectorAll('article');
      for (var i = 0; i < arts.length; i++) {
        var a = arts[i];
        var cell = (a.closest && a.closest('[data-testid="cellInnerDiv"]')) || a;
        if (cell.getAttribute('data-xsad')) continue;
        if (isAd(a)) hide(cell);
      }
      var sp = document.querySelectorAll('span,h2');
      for (var j = 0; j < sp.length; j++) {
        if (!APP.test(clean(sp[j].textContent)) || sp[j].closest('article')) continue;
        var c = sp[j].closest('[data-testid="cellInnerDiv"]');
        if (c && !c.getAttribute('data-xsad')) hide(c);
      }
    } catch (e) {}
  }

  // ===== 洗稿过滤：不同作者发了几乎相同的文字 → 折叠后发的那条 =====
  var WK = 'xsad_wash_v2', WMAX = 2000, WSIM = 0.45, WMIN = 12, MK = 'xsad_media_v1', MMAX = 3000, MDIST = 5;
  var REPOST = /(搬运|转自|来源网络|来源于网络|源于网络|侵删|侵权删|如有侵权|图文来自网络|网图侵删)/;
  var store = [];
  try { store = JSON.parse(localStorage.getItem(WK) || '[]') || []; } catch (e) { store = []; }
  var dirty = 0;
  function save() { if (!dirty) return; dirty = 0; try { if (store.length > WMAX) store = store.slice(store.length - WMAX); localStorage.setItem(WK, JSON.stringify(store)); } catch (e) {} }
  setInterval(save, 3000);
  function norm(t) {
    return (t || '').toLowerCase()
      .replace(/https?:\/\/\S+/g, '').replace(/[@#][\w\u4e00-\u9fa5]+/g, '')
      .replace(/[^\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7afa-z0-9]/g, '');
  }
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  // MinHash(48) 估算两段文字 2 字片段的 Jaccard 相似度，能抓到改字/加字的洗稿
  var NP = 48, SEEDS = [];
  for (var q = 0; q < NP; q++) SEEDS.push([(Math.imul(q + 1, 0x9e3779b1) | 1) >>> 0, Math.imul(q + 7, 0x85ebca6b) >>> 0]);
  function mh(t) {
    var m = []; for (var k = 0; k < NP; k++) m.push(0xffffffff);
    for (var i = 0; i + 2 <= t.length; i++) {
      var x = fnv(t.substr(i, 2));
      for (var j = 0; j < NP; j++) { var y = (Math.imul(x ^ SEEDS[j][1], SEEDS[j][0]) >>> 0); y = (y ^ (y >>> 15)) >>> 0; if (y < m[j]) m[j] = y; }
    }
    return m.map(function (v) { return v.toString(36); }).join(',');
  }
  function sim(a, b) { var A = a.split(','), B = b.split(','), n = 0; for (var i = 0; i < NP; i++) if (A[i] === B[i]) n++; return n / NP; }
  function info(a) {
    var tx = a.querySelector('[data-testid="tweetText"]');
    var name = a.querySelector('[data-testid="User-Name"]'); if (!name) return null;
    var au = '', links = name.querySelectorAll('a[href^="/"]');
    for (var i = 0; i < links.length; i++) { var m = links[i].getAttribute('href').match(/^\/([A-Za-z0-9_]{1,15})$/); if (m) { au = m[1].toLowerCase(); break; } }
    if (!au) return null;
    var tm = a.querySelector('time'), ts = tm ? Date.parse(tm.getAttribute('datetime')) || 0 : 0;
    var raw = tx ? tx.textContent || '' : '';
    return { au: au, ts: ts, raw: raw, t: norm(raw) };
  }
  // 返回 null 不折叠；否则返回原作者
  function checkWash(o) {
    if (o.t.length < WMIN) return null;
    var h = mh(o.t), best = null;
    for (var i = store.length - 1; i >= 0; i--) {
      var r = store[i];
      if (Math.abs(r.l - o.t.length) > Math.max(12, o.t.length * 0.3)) continue;
      if (sim(h, r.h) >= (o.t.length < 24 ? 0.6 : WSIM)) { best = r; break; }
    }
    if (!best) { store.push({ h: h, a: o.au, ts: o.ts, l: o.t.length }); dirty = 1; return null; }
    if (best.a === o.au) return null;
    if (o.ts && best.ts && o.ts < best.ts) { best.a = o.au; best.ts = o.ts; dirty = 1; resetWash(); return null; }
    return best.a;
  }
  function resetWash() { var d = document.querySelectorAll('[data-xswash]'); for (var i = 0; i < d.length; i++) { if (d[i].getAttribute('data-xswash') !== 'open') d[i].removeAttribute('data-xsk'); } }
  function fold(cell, a, why) {
    cell.setAttribute('data-xswash', '1');
    if (cell.querySelector('.xs-wash')) return;
    var bar = document.createElement('div');
    bar.className = 'xs-wash';
    bar.style.cssText = 'padding:8px 16px;font-size:13px;color:#8b98a5;border-bottom:1px solid rgba(128,128,128,.2);cursor:pointer';
    bar.textContent = why + ' · 点击展开';
    a.style.setProperty('display', 'none', 'important');
    bar.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); a.style.removeProperty('display'); bar.parentNode && bar.parentNode.removeChild(bar); cell.setAttribute('data-xswash', 'open'); });
    a.parentNode.insertBefore(bar, a);
  }

  // ===== 同图/同视频：媒体缩略图 dHash 比对（搬运别人视频再配一句话） =====
  var mstore = [];
  try { mstore = JSON.parse(localStorage.getItem(MK) || '[]') || []; } catch (e) { mstore = []; }
  var mdirty = 0, mcache = {};
  setInterval(function () { if (!mdirty) return; mdirty = 0; try { if (mstore.length > MMAX) mstore = mstore.slice(mstore.length - MMAX); localStorage.setItem(MK, JSON.stringify(mstore)); } catch (e) {} }, 3000);
  function mediaUrl(a) {
    var names = a.querySelectorAll('[data-testid="User-Name"]'), q = names.length > 1 ? names[1] : null;
    var els = a.querySelectorAll('video[poster],[data-testid="tweetPhoto"] img,[data-testid="videoComponent"] img,[data-testid="videoPlayer"] img');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (q && (q.compareDocumentPosition(e) & 4)) continue; // 在引用帖里，不算
      var u = e.tagName === 'VIDEO' ? e.getAttribute('poster') : e.getAttribute('src');
      if (!u || u.indexOf('pbs.twimg.com') < 0 || /profile_images|emoji/.test(u)) continue;
      if (/[?&]name=/.test(u)) u = u.replace(/([?&]name=)[^&]+/, '$1small'); else u += (u.indexOf('?') < 0 ? '?' : '&') + 'name=small';
      return u;
    }
    return '';
  }
  function pc(x) { x = x - ((x >>> 1) & 0x55555555); x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }
  function dhash(u, cb) {
    if (mcache[u] !== undefined) { if (mcache[u] !== 'p') cb(mcache[u]); return; }
    mcache[u] = 'p';
    var img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = 9; c.height = 8;
        var g = c.getContext('2d'); g.drawImage(img, 0, 0, 9, 8);
        var d = g.getImageData(0, 0, 9, 8).data, v = [], sum = 0, sq = 0;
        for (var i = 0; i < 72; i++) { var y = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114; v.push(y); sum += y; sq += y * y; }
        var mean = sum / 72; if (Math.sqrt(sq / 72 - mean * mean) < 10) { mcache[u] = null; cb(null); return; } // 纯色/黑屏不比
        var h = [0, 0], b = 0;
        for (var r = 0; r < 8; r++) for (var x = 0; x < 8; x++) { if (v[r * 9 + x] > v[r * 9 + x + 1]) h[b >> 5] |= (1 << (b & 31)); b++; }
        h = [h[0] >>> 0, h[1] >>> 0]; mcache[u] = h; cb(h);
      } catch (e) { mcache[u] = null; cb(null); }
    };
    img.onerror = function () { mcache[u] = null; cb(null); };
    img.src = u;
  }
  function checkMedia(cell, a, o) {
    var u = mediaUrl(a); if (!u) return;
    var key = cell.getAttribute('data-xsk');
    dhash(u, function (h) {
      if (!h || cell.getAttribute('data-xsk') !== key || cell.getAttribute('data-xswash') !== 'skip') return;
      var best = null;
      for (var i = mstore.length - 1; i >= 0; i--) { var r = mstore[i]; if (pc((r.h[0] ^ h[0]) >>> 0) + pc((r.h[1] ^ h[1]) >>> 0) <= MDIST) { best = r; break; } }
      if (!best) { mstore.push({ h: h, a: o.au, ts: o.ts }); mdirty = 1; return; }
      if (best.a === o.au) return;
      if (o.ts && best.ts && o.ts < best.ts) { best.a = o.au; best.ts = o.ts; mdirty = 1; resetWash(); return; }
      fold(cell, a, '疑似搬运：与 @' + best.a + ' 的图片/视频相同');
    });
  }
  function runWash() {
    try {
      var onStatus = /\/status\/\d+/.test(location.pathname);
      var arts = document.querySelectorAll('article');
      for (var i = 0; i < arts.length; i++) {
        var a = arts[i];
        var cell = (a.closest && a.closest('[data-testid="cellInnerDiv"]')) || a;
        if (cell.getAttribute('data-xsad')) continue;
        var o = info(a);
        var key = o ? o.au + ':' + o.raw.length + ':' + (mediaUrl(a) ? 1 : 0) : 'x';
        var st = cell.getAttribute('data-xswash');
        if (st && cell.getAttribute('data-xsk') === key) continue;
        if (st) { var ob = cell.querySelector('.xs-wash'); if (ob && ob.parentNode) ob.parentNode.removeChild(ob); a.style.removeProperty('display'); }
        cell.setAttribute('data-xsk', key);
        if (!o) { cell.setAttribute('data-xswash', 'skip'); continue; }
        if (onStatus && a.getAttribute('tabindex') === '-1') { checkWash(o); cell.setAttribute('data-xswash', 'focus'); continue; }
        var orig = checkWash(o);
        if (orig) { fold(cell, a, '疑似洗稿：与 @' + orig + ' 的帖子内容雷同'); continue; }
        if (REPOST.test(o.raw)) { fold(cell, a, '疑似搬运帖'); continue; }
        cell.setAttribute('data-xswash', 'skip');
        checkMedia(cell, a, o);
      }
    } catch (e) {}
  }

  // ===== 营销号引流帖：组合打分，单个弱词不隐藏；反诈/曝光语境不误伤 =====
  var MKT_STRONG = [
    /(加|私信|联系|扫码|添加).{0,6}(微信|vx|v信|威信|薇信|qq|扣扣|电报|telegram|whatsapp|飞机)/i,
    /(微信号|vx|v信|qq群|电报群|飞机群|tg群)\s*[:：]/i,
    /(t\.me|wa\.me)\//i,
    /日赚|月入过万|月入[0-9一二三四五六七八九十]+万|躺赚|稳赚不赔|刷单|兼职.{0,8}(日结|赚钱|招人|在家做)|招代理|代理加盟|招商加盟/,
    /带单|喊单|跟单赚钱|保证收益|保本高息|合约跟单/,
    /(免费领取|点击.{0,6}领取|私信领取).{0,10}(红包|现金|空投|福利|资料|课程)/,
    /博彩|网赌|赌场优惠|上分下分|菠菜平台/,
    /约炮|同城约|附近妹妹|福利姬|裸聊/,
    /(出售|出).{0,6}(飞机号|电报号|推特号|老号)|卖号|接码平台|代刷|刷粉|买粉|涨粉服务|代投广告/,
    /连接钱包.{0,6}领取|空投领取|claim\s+(your\s+)?(airdrop|free)|connect\s+(your\s+)?wallet\s+to\s+claim|guaranteed\s+profit|dm\s+me\s+to\s+earn/i
  ];
  var MKT_MID = [
    /私信我|评论区扣\s*1|扣\s*1\s*领取|进群领取|扫码加入|名额有限.{0,10}(报名|私信|抢)/,
    /限时优惠.{0,12}(私信|点击|链接|下单)|副业赚钱|创业项目.{0,8}(加盟|代理|私信)/
  ];
  var MKT_NAME = /营销|推广|赚钱|兼职|博彩|代理|引流|带单|空投|刷单|卖号|副业/;
  var MKT_WEAK = /优惠|折扣|限时|免费|赚钱|副业|课程报名|名额有限/;
  var MKT_GUARD = /警惕|防范|诈骗|被骗|警方|揭秘|曝光|不要相信|谨防|举报|反诈/;
  var copySeen = {}, copyKeys = [];
  function isCopyMatrix(o, sid) {
    var fp = o.t.slice(0, 200);
    if (fp.length < 20 || !sid) return false;
    var m = copySeen[fp];
    if (!m) { m = copySeen[fp] = {}; copyKeys.push(fp); if (copyKeys.length > 500) delete copySeen[copyKeys.shift()]; }
    m[sid] = o.au;
    var ids = Object.keys(m); if (ids.length < 3) return false;
    var au = {}; for (var i = 0; i < ids.length; i++) au[m[ids[i]]] = 1;
    return Object.keys(au).length >= 2;
  }
  function statusId(a) { var l = a.querySelectorAll('a[href*="/status/"]'); for (var i = 0; i < l.length; i++) { var m = (l[i].getAttribute('href') || '').match(/status\/(\d+)/); if (m) return m[1]; } return ''; }
  function isMarketing(a, o) {
    var body = clean(o.raw);
    if (body.length < 4) return false;
    var nameEl = a.querySelector('[data-testid="User-Name"]');
    var name = nameEl ? clean(nameEl.textContent) : '';
    var strong = 0;
    for (var i = 0; i < MKT_STRONG.length; i++) if (MKT_STRONG[i].test(body)) strong++;
    var contact = MKT_STRONG[0].test(body) || MKT_STRONG[1].test(body) || MKT_STRONG[2].test(body);
    if (MKT_GUARD.test(body) && !contact) return false;
    if (body.length > 800 && strong < 2) return false;
    var score = strong * 3;
    for (var j = 0; j < MKT_MID.length; j++) if (MKT_MID[j].test(body)) score += 2;
    if (MKT_NAME.test(name)) score += 1;
    if (/https?:\/\/|t\.co\/|[a-z0-9-]+\.(com|cn|net|io|xyz|top|vip|cc|me)\b/i.test(body)) score += 1;
    if ((body.match(/#/g) || []).length >= 4) score += 1;
    if ((body.match(/@/g) || []).length >= 3) score += 1;
    if (MKT_WEAK.test(body)) score += 1;
    var copy = isCopyMatrix(o, statusId(a));
    return score >= 3 || copy;
  }
  function runMkt() {
    try {
      var onStatus = /\/status\/\d+/.test(location.pathname);
      var arts = document.querySelectorAll('article');
      for (var i = 0; i < arts.length; i++) {
        var a = arts[i];
        var cell = (a.closest && a.closest('[data-testid="cellInnerDiv"]')) || a;
        if (cell.getAttribute('data-xsad')) continue;
        if (onStatus && a.getAttribute('tabindex') === '-1') continue; // 点开看的那条不隐藏
        var o = info(a); if (!o) continue;
        var k = o.au + ':' + o.raw.length;
        if (cell.getAttribute('data-xsmk') === k) continue;
        cell.setAttribute('data-xsmk', k);
        if (isMarketing(a, o)) hide(cell);
      }
    } catch (e) {}
  }
  function toast() {
    try {
      if (!document.body) { setTimeout(toast, 300); return; }
      var d = document.createElement('div');
      d.textContent = 'X滤·去广告 1.6 已运行（含营销号/洗稿过滤）';
      d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483647;background:rgba(0,0,0,.75);color:#fff;font-size:13px;padding:6px 12px;border-radius:14px;pointer-events:none';
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2500);
    } catch (e) {}
  }
  var run0 = run; run = function () { run0(); runMkt(); runWash(); };
  setInterval(run, 700);
  try { var tq = 0; new MutationObserver(function () { if (tq) return; tq = setTimeout(function () { tq = 0; run(); }, 250); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  run();
  toast();
})();
