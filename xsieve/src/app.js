  // ======================================================================
  // 页面层：读取 X 自己的 GraphQL 响应 → 打标 / 指标 / 主页 / 发帖 / AI 味 / 浮动面板。
  // 原则：除用户主动点击的功能（补全、AI 味检测、拉黑、定时发帖）外，不滚动、不额外请求 X、不上传。
  // ======================================================================
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const LS = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('xs_' + k)); return v ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('xs_' + k, JSON.stringify(v)); } catch (e) { console.warn('[X滤] 存储失败', k, e); } },
  };
  const HAS_GM_VAL = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  const GS = { // 大块数据（社区名单 / 词库 / 博主帖子库）优先放脚本管理器存储，不挤占 localStorage
    get: (k, d) => { try { if (HAS_GM_VAL) { const v = GM_getValue('xs_' + k); return v === undefined ? d : (typeof v === 'string' ? JSON.parse(v) : v); } } catch {} return LS.get(k, d); },
    set: (k, v) => { try { if (HAS_GM_VAL) { GM_setValue('xs_' + k, JSON.stringify(v)); return; } } catch {} LS.set(k, v); },
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = n => formatCountZh(Math.max(0, n || 0));
  const fmtX = m => (m >= 10 ? m.toFixed(0) : m.toFixed(1));
  const pct = x => Math.round(x * 100) + '%';
  const RESERVED = new Set(['home', 'explore', 'notifications', 'messages', 'i', 'settings', 'search', 'compose', 'login', 'logout', 'signup', 'tos', 'privacy', 'jobs', 'premium', 'communities', 'lists', 'bookmarks', 'hashtag', 'intent', 'share', 'account', 'download', 'grok', 'verified-choose', 'about']);

  // ---------------- 设置 ----------------
  const OLD_DEFAULT_KW = ['看我主页', '主页有惊喜', '点我头像', '私信我', '加V', '加微', '约吗', '同城', '裸聊', '福利姬', '资源群', '空投', '带单', '稳赚', '翻倍', '上车', 'tg群', 'telegram', '日结', '兼职'];
  const cfg = Object.assign({
    packs: { adult_gray_traffic: true, crypto_giveaway_scams: true }, community: true, deepClean: false,
    skipFollowing: true, badges: true, hideAds: true, hideMarketing: true, foldSpam: true, foldAi: true, aiThreshold: 0.6, articleHelper: true, fillOnly: false, hotSort: 'heat',
  }, LS.get('cfg', {}));
  const saveCfg = () => { LS.set('cfg', cfg); bumpRev(); };
  // 0.1.x 的词库迁移成「自定义关键词」；原默认词误伤较多（上车/翻倍/兼职…），没改过的不再沿用
  if (LS.get('kwv', 0) < 2) {
    const old = LS.get('kw', null);
    const custom = Array.isArray(old) && JSON.stringify(old) !== JSON.stringify(OLD_DEFAULT_KW) ? old : [];
    LS.set('custom', custom.filter(Boolean).slice(0, 80)); LS.set('kwv', 2);
  }
  let rev = 1; // 设置/名单变更后所有帖子重算
  const bumpRev = () => { rev++; detCache.clear(); schedule(); };

  // ---------------- 词库：内置 + 远程（api.feedsieve.win 公开词库，只读） ----------------
  const API = 'https://api.feedsieve.win';
  const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
  function currentPack() {
    const remote = GS.get('kpack', null);
    if (remote && remote.v && Array.isArray(remote.packs) && verCmp(remote.v, XS_DATA.packVersion) > 0) return remote;
    return { v: XS_DATA.packVersion, packs: XS_DATA.packs, builtin: true };
  }
  let PACK = currentPack(), KEYWORDS = [];
  function rebuildKeywords() {
    const rules = LS.get('custom', []).map((p, i) => ({ id: 'custom:' + i, phrase: p, source: 'custom', category: 'other' }));
    for (const pack of PACK.packs) {
      if (!cfg.packs[pack.id]) continue;
      for (const r of pack.rules) {
        if (typeof r === 'string') rules.push({ id: 'official:' + pack.id + ':' + r, phrase: r, source: 'official', category: pack.id });
        else rules.push({ id: 'official:' + pack.id + ':' + r[0], phrase: r[0], terms: r[1], maxGap: r[2], source: 'official', category: pack.id });
      }
    }
    KEYWORDS = compileKeywordRules(rules.filter(r => r.phrase && r.phrase.trim()));
    if (PACK.dcfg) applyDetectorConfig(PACK.dcfg);
  }
  rebuildKeywords();

  function gmGet(url, timeout = 60e3) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') return reject(new Error('脚本管理器不支持 GM_xmlhttpRequest'));
      GM_xmlhttpRequest({ method: 'GET', url, timeout, headers: { accept: 'application/json' },
        onload: r => (r.status >= 200 && r.status < 300 ? resolve(r.responseText) : reject(new Error('HTTP ' + r.status))),
        onerror: () => reject(new Error('网络错误')), ontimeout: () => reject(new Error('超时')) });
    });
  }
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function syncKeywordPack(force) {
    const st = LS.get('kpst', {});
    if (!force && Date.now() - (st.at || 0) < 24 * 3600e3) return;
    try {
      const man = JSON.parse(await gmGet(API + '/v1/keyword-packs/latest', 20e3));
      LS.set('kpst', { at: Date.now(), ok: true, remote: man.pack_version });
      if (!man.pack_version || verCmp(man.pack_version, PACK.v) <= 0) return;
      const body = await gmGet(`${API}/v1/keyword-packs/${encodeURIComponent(man.pack_version)}/official.json`);
      if (man.files?.[0]?.sha256 && (await sha256Hex(body)) !== man.files[0].sha256) throw new Error('词库校验和不符');
      const d = JSON.parse(body);
      const packs = d.packs.map(p => ({ id: p.id, name: p.name?.zh || p.id, rules: p.rules.map(r => (r.terms ? [r.phrase, r.terms, r.max_gap ?? 12] : r.phrase)) }));
      GS.set('kpack', { v: d.pack_version, packs, dcfg: d.detector_config || null, at: Date.now() });
      PACK = currentPack(); rebuildKeywords(); bumpRev();
    } catch (e) { LS.set('kpst', { at: Date.now(), ok: false, err: e.message }); }
  }

  // ---------------- 社区黑名单（只读，用于本地标黄框） ----------------
  // 存储形态：{v, at, rows: {handle: [uid, cat, fps]}, white: [handle], verified: [handle]}
  let CL = null, CL_INDEX = null, FP_INDEX = null, WHITE = new Set();
  function rowOf(e) { return [e.x_user_id ? String(e.x_user_id) : '', e.category || '', (e.fingerprints || []).join(',')]; }
  function loadCommunity() {
    CL = GS.get('clist', null);
    CL_INDEX = null; FP_INDEX = null; WHITE = new Set();
    if (!CL || !CL.rows) return;
    const byHandle = new Map(), byUid = new Map(), fps = [];
    for (const [h, [uid, cat, fp]] of Object.entries(CL.rows)) {
      const row = { handle: h, cat };
      byHandle.set(h, row);
      if (uid) byUid.set(uid, row);
      if (fp) fps.push(...fp.split(','));
    }
    CL_INDEX = { byHandle, byUid };
    FP_INDEX = buildFpIndex(fps);
    for (const h of [...(CL.white || []), ...(CL.verified || [])]) WHITE.add(normalizeHandle(h));
  }
  function fromFull(d) {
    const rows = {};
    for (const e of d.entries || []) rows[normalizeHandle(e.handle)] = rowOf(e);
    return { v: d.snapshot_version, at: Date.now(), rows, white: (d.whitelist || []).map(w => w.handle), verified: (d.verified || []).map(w => w.handle) };
  }
  function applyDelta(base, d) {
    if (!d || d.delta_version !== 1 || d.from !== base.v || !d.entries || !Array.isArray(d.entries.upsert) || !Array.isArray(d.entries.remove)) return null;
    const rows = { ...base.rows };
    for (const h of d.entries.remove) delete rows[normalizeHandle(h)];
    for (const e of d.entries.upsert) rows[normalizeHandle(e.handle)] = rowOf(e);
    let verified = new Set(base.verified || []);
    if (d.verified) { for (const h of d.verified.remove || []) verified.delete(h); for (const e of d.verified.upsert || []) verified.add(e.handle); }
    return { v: d.to, at: Date.now(), rows, white: d.whitelist ? d.whitelist.map(w => w.handle) : base.white, verified: [...verified] };
  }
  let clSyncing = false;
  async function syncCommunity(force) {
    if (!cfg.community || clSyncing) return;
    const st = LS.get('clst', {});
    if (!force && Date.now() - (st.at || 0) < 3 * 3600e3) return;
    clSyncing = true;
    try {
      const man = JSON.parse(await gmGet(API + '/v1/snapshots/latest', 20e3));
      const latest = man.snapshot_version;
      if (CL && CL.v === latest) { LS.set('clst', { at: Date.now(), ok: true }); return; }
      let next = null;
      if (CL && CL.v) { try { next = applyDelta(CL, JSON.parse(await gmGet(`${API}/v1/snapshots/delta/${encodeURIComponent(CL.v)}/${encodeURIComponent(latest)}`))); } catch { next = null; } }
      if (!next) {
        const body = await gmGet(`${API}/v1/snapshots/${encodeURIComponent(latest)}/official.json`, 120e3);
        const f = (man.files || []).find(x => x.path === 'official.json');
        if (f?.sha256 && (await sha256Hex(body)) !== f.sha256) throw new Error('名单校验和不符');
        next = fromFull(JSON.parse(body));
      }
      GS.set('clist', next); loadCommunity();
      LS.set('clst', { at: Date.now(), ok: true }); bumpRev();
    } catch (e) { LS.set('clst', { at: Date.now(), ok: false, err: e.message }); }
    finally { clSyncing = false; }
  }
  loadCommunity();

  // ---------------- 读取 X 自己的 GraphQL 响应（不发请求、不改请求） ----------------
  const tweets = new Map(); // id -> tweet
  const users = new Map();  // uid -> user
  const bySn = new Map();   // sn(lower) -> uid
  const catalog = new Map(); // sn(lower) -> Map(postId -> ProfilePost)
  let catalogDirty = false;
  (function loadCatalog() {
    const saved = GS.get('prof', {});
    for (const [sn, rows] of Object.entries(saved)) {
      const m = new Map();
      for (const r of rows) m.set(r[0], { postId: r[0], createdAt: r[1], views: r[2], likes: r[3], retweets: r[4], replies: r[5], quotes: r[6], bookmarks: r[7], kind: ['original', 'reply', 'quote'][r[8]] || 'original', media: ['none', 'photo', 'video', 'gif', 'mixed'][r[9]] || 'none', pinned: !!r[10] });
      catalog.set(sn, m);
    }
  })();
  function saveCatalog() {
    if (!catalogDirty) return;
    catalogDirty = false;
    const order = LS.get('profOrder', []);
    const keep = [...new Set([...order, ...[...catalog.keys()].filter(k => catalog.get(k).size >= 10)])].slice(0, 40);
    const out = {};
    for (const sn of keep) {
      const m = catalog.get(sn); if (!m) continue;
      out[sn] = [...m.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 800).map(p => [p.postId, p.createdAt, p.views ?? null, p.likes ?? 0, p.retweets ?? 0, p.replies ?? 0, p.quotes ?? 0, p.bookmarks ?? 0, ['original', 'reply', 'quote'].indexOf(p.kind), ['none', 'photo', 'video', 'gif', 'mixed'].indexOf(p.media), p.pinned ? 1 : 0]);
    }
    GS.set('prof', out);
  }
  setInterval(saveCatalog, 8000);
  function touchProfile(sn) { const o = LS.get('profOrder', []).filter(x => x !== sn); o.unshift(sn); LS.set('profOrder', o.slice(0, 40)); }

  function pickUser(u) {
    if (!u || !u.rest_id || u.__typename === 'UserUnavailable') return null;
    const L = u.legacy || {}, C = u.core || {};
    const sn = C.screen_name || L.screen_name;
    if (!sn) return null;
    const prev = users.get(u.rest_id) || {};
    const avatar = u.avatar?.image_url || L.profile_image_url_https || prev.avatar || '';
    const info = Object.assign(prev, {
      uid: u.rest_id, sn, name: C.name || L.name || prev.name || '',
      fol: u.relationship_counts?.followers ?? L.followers_count ?? prev.fol,
      fing: u.relationship_counts?.following ?? L.friends_count ?? prev.fing,
      tweets: u.tweet_counts?.tweets ?? L.statuses_count ?? prev.tweets,
      createdAt: Date.parse(C.created_at || L.created_at) || prev.createdAt,
      bio: L.description ?? u.profile_bio?.description ?? prev.bio ?? '',
      following: !!(u.relationship_perspectives?.following ?? L.following ?? prev.following),
      blue: u.is_blue_verified ?? prev.blue, avatar,
      defaultAvatar: L.default_profile_image === true || /default_profile_images/.test(avatar),
    });
    users.set(info.uid, info); bySn.set(sn.toLowerCase(), info.uid);
    return info;
  }
  function mediaKind(L) {
    const kinds = new Set();
    for (const m of L.extended_entities?.media || []) kinds.add(m.type === 'photo' ? 'photo' : m.type === 'video' ? 'video' : m.type === 'animated_gif' ? 'gif' : '');
    kinds.delete('');
    return kinds.size === 0 ? 'none' : kinds.size > 1 ? 'mixed' : [...kinds][0];
  }
  function addTweet(o, pinned, at) {
    const u = pickUser(o.core?.user_results?.result);
    const L = o.legacy;
    const views = o.views?.count != null ? +o.views.count : undefined;
    const prev = tweets.get(o.rest_id);
    const t = Object.assign(prev || { id: o.rest_id, latest: null, anchor: null, firstAt: at }, {
      uid: u?.uid, sn: u?.sn || prev?.sn || '',
      text: o.note_tweet?.note_tweet_results?.result?.text || L.full_text,
      created: Date.parse(L.created_at) || snowflakeMs(o.rest_id), views, likes: L.favorite_count, rts: L.retweet_count,
      replies: L.reply_count, quotes: L.quote_count, bms: L.bookmark_count,
      isRT: !!(L.retweeted_status_result || L.retweeted_status_results || o.retweeted_status_results), inReplyTo: L.in_reply_to_status_id_str || null, inReplyToSn: L.in_reply_to_screen_name || null,
      kind: L.in_reply_to_status_id_str ? 'reply' : (L.is_quote_status ? 'quote' : 'original'),
      media: mediaKind(L), pinned: !!(pinned || prev?.pinned), sensitive: !!L.possibly_sensitive, lastSeenAt: at,
    });
    if (typeof views === 'number') { // 观测序列（与上游 tweet-stats 一致：锚点最多保留 1 小时后滚动）
      const prior = t.latest;
      if (!prior || prior.at !== at) { t.latest = { views, at }; if (prior && (!t.anchor || at - t.anchor.at > 3600e3)) t.anchor = prior; }
      else t.latest = { views, at };
    }
    tweets.set(t.id, t);
    if (u && t.inReplyTo && !t.isRT) { // 同页复读：多个账号在评论区发同一句话
      const sk = replySkeleton(t.text);
      if (sk.length >= 8) { let g = repeatGroups.get(sk); if (!g) { g = new Set(); repeatGroups.set(sk, g); } if (!g.has(u.uid)) { g.add(u.uid); if (g.size === REPEAT_MIN) bumpRev(); } }
      if (repeatGroups.size > 5000) repeatGroups.clear();
    }
    if (u && !t.isRT) {
      const sn = u.sn.toLowerCase();
      let m = catalog.get(sn);
      if (!m) { m = new Map(); catalog.set(sn, m); }
      m.set(t.id, { postId: t.id, createdAt: t.created, views: t.views, likes: t.likes, retweets: t.rts, replies: t.replies, quotes: t.quotes, bookmarks: t.bms, kind: t.kind, media: t.media, pinned: t.pinned });
      catalogDirty = true;
    }
  }
  const repeatGroups = new Map(); const REPEAT_MIN = 3;
  // ---------------- 时间线广告 ----------------
  const adIds = new Set(); let adHidden = 0;
  const aiFoldedIds = new Set();
  function markAd(o, d) {
    if (!o || typeof o !== 'object' || d > 12) return;
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string') { adIds.add(o.rest_id); if (adIds.size > 3000) adIds.delete(adIds.values().next().value); }
    for (const k in o) markAd(o[k], d + 1);
  }
  const AD_LABEL = /^(Ad|Ads|Promoted|広告|プロモーション|广告|推广|已推广|廣告|推廣|已推廣|광고)$/;
  function adLabelIn(a) {
    // 2026-12 X 改版：「广告」标签移到右上角「…」旁，不再挂在 User-Name 下。扫描帖子正文以外的叶子文字。
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = (t.nodeValue || '').replace(/[\u200b-\u200f\u2060\ufeff·•]/g, '').trim();
      if (!tx || tx.length > 6 || !AD_LABEL.test(tx)) continue;
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"], [role="link"][href*="/status/"] [data-testid="tweetText"]')) continue;
      return true;
    }
    return false;
  }
  // 2026-12 新版广告：名字旁无「广告」标签，靠正文下方「来自 <域名> 的广告」披露行标识（doodles.toys 那类）
  const AD_FROM = /(?:来自|來自)\s*\S{1,80}?\s*的(?:广告|廣告)/;
  function adFromIn(a) {
    // 披露行在真实 DOM 里被拆成多个节点（「来自 」+域名链接+「 的广告」），单文本节点匹配不到，
    // 改为逐元素聚合 textContent 整行匹配；披露行所在元素整行就只有这句话。
    // 0.5.0：元素范围放宽到全部元素（bomtoon.tw 那条披露行在图片下方的卡片结构里，容器不一定是 div/span/a）。
    for (const el of a.querySelectorAll('*')) {
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      const tx = (el.textContent || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').trim();
      if (!tx || tx.length > 140 || !AD_FROM.test(tx)) continue;
      return true;
    }
    return false;
  }
  function isAdArticle(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) { const m = l.getAttribute('href').match(/status\/(\d+)/); if (m && adIds.has(m[1])) return true; }
    if (adLabelIn(a)) return true;
    if (adFromIn(a)) return true;
    if (a.querySelector('a[href*="/status/"] time')) return false; // 普通帖子都有发帖时间，广告没有
    if (a.querySelector('time')) return false;
    if (a.querySelector('[data-testid="placementTracking"]') && a.querySelector('[data-testid="User-Name"]')) return true;
    return !!a.querySelector('[data-testid="User-Name"]') && !!a.querySelector('[data-testid="caret"]') && (a.textContent || '').length > 20;
  }
  function hideAds() {
    const arts = document.querySelectorAll('article[data-testid="tweet"], article[role="article"], [data-testid="cellInnerDiv"] article');
    for (const a of arts) {
      const cell = a.closest('[data-testid="cellInnerDiv"]') || a;
      if (!cfg.hideAds) { if (cell.classList.contains('xs-ad')) cell.classList.remove('xs-ad'); continue; }
      if (cell.classList.contains('xs-ad') || a.dataset.xsad === adIds.size + ':' + (a.textContent || '').length) continue;
      // 0.5.0：没有时间戳的帖子不盖「已查」章——广告没有时间戳，披露行又常迟到渲染，盖了章就永远漏检。
      if (isAdArticle(a)) { cell.classList.add('xs-ad'); adHidden++; } else if (a.querySelector('time')) a.dataset.xsad = adIds.size + ':' + (a.textContent || '').length;
    }
    // 兜底：不是 <article> 结构的推广帖（移动网页版对话页等），按格子里「广告」标签判断
    if (!cfg.hideAds) return;
    for (const c of document.querySelectorAll('[data-testid="cellInnerDiv"]:not(.xs-ad)')) {
      const k = 'c' + (c.textContent || '').length;
      if (c.dataset.xsad === k) continue;
      if (c.querySelector('[data-testid="User-Name"], [data-testid="caret"], a[href^="/"] img') && (adLabelIn(c) || adFromIn(c))) { c.classList.add('xs-ad'); adHidden++; }
      else if (c.querySelector('time')) c.dataset.xsad = k;
    }
  }
  // 移动网页版时间线顶部的「获取应用 / 马上下载」推广卡
  const APP_H = /^(获取应用|獲取應用程式|取得應用程式|Get the app|Get the X app|アプリを入手|앱 받기)$/;
  const APP_B = /^(马上下载|立即下载|馬上下載|立即下載|Download now|Get the app|Download|今すぐダウンロード|지금 다운로드)$/;
  function hideAppPromo() {
    if (!cfg.hideAds) return;
    for (const el of document.querySelectorAll('h1, h2, span, div')) {
      if (el.childElementCount > 1) continue;
      if (!APP_H.test((el.textContent || '').trim())) continue;
      if (el.closest('article, .xs-ad, #xs-panel')) continue;
      let box = null, n = el.parentElement;
      for (let i = 0; n && i < 10; i++, n = n.parentElement) {
        if (box && (n.textContent || '').length > (box.textContent || '').length + 4) break;
        if (n === document.body || n.matches('main, [data-testid="primaryColumn"]') || n.querySelector('article') || (n.textContent || '').length > 220) break;
        const hasBtn = [...n.querySelectorAll('a, [role="button"], button, span')].some(b => APP_B.test((b.textContent || '').trim()) && b !== el);
        if (hasBtn) box = n;
      }
      if (box) { (box.closest('[data-testid="cellInnerDiv"]') || box).classList.add('xs-ad'); }
    }
  }
  function walk(o, pinned, at, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 80) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, pinned, at, depth + 1); return; }
    if (o.type === 'TimelinePinEntry') pinned = true;
    if (o.promotedMetadata || o.promoted_metadata || o.promotedContent || (typeof o.entryId === 'string' && /promoted|-ad-|^ad-/i.test(o.entryId)) || (typeof o.__typename === 'string' && /Promoted/i.test(o.__typename))) markAd(o, 0);
    if (o.__typename === 'User' && o.rest_id) pickUser(o);
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string' && o.core) addTweet(o, pinned, at);
    for (const k in o) walk(o[k], pinned, at, depth + 1);
  }
  function prune() {
    if (tweets.size < 8000) return;
    [...tweets.values()].sort((a, b) => a.lastSeenAt - b.lastSeenAt).slice(0, 3000).forEach(t => tweets.delete(t.id));
  }
  function onData(url, data) {
    if (!/\/graphql\//.test(url)) return;
    try { walk(typeof data === 'string' ? JSON.parse(data) : data, false, Date.now()); prune(); schedule(); } catch {}
  }
  const exportFn = (fn, target) => (typeof exportFunction === 'function' ? exportFunction(fn, target) : fn);
  const XO = W.XMLHttpRequest.prototype.open;
  W.XMLHttpRequest.prototype.open = exportFn(function (m, u) {
    this.addEventListener('load', () => {
      try {
        if (this.responseType === '' || this.responseType === 'text') onData(String(u), this.responseText);
        else if (this.responseType === 'json') onData(String(u), this.response);
      } catch {}
    });
    return XO.apply(this, arguments);
  }, W);
  const F = W.fetch;
  W.fetch = exportFn(function (...a) {
    const p = F.apply(this, a);
    try {
      const u = String(a[0]?.url || a[0]);
      if (/\/graphql\//.test(u)) p.then(r => { try { r.clone().text().then(t => onData(u, t)).catch(() => {}); } catch {} }).catch(() => {});
    } catch {}
    return p;
  }, W);

  // ---------------- 帖子指标 ----------------
  function tweetVelocity(t) {
    if (!t.latest) return null;
    return velocityPerHour({ createdAt: t.created, views: t.latest.views, now: t.latest.at, previous: t.anchor || undefined });
  }
  const baselineCache = new Map();
  function authorAnalysis(sn) {
    sn = (sn || '').toLowerCase();
    const m = catalog.get(sn);
    if (!m) return null;
    const key = sn + ':' + m.size + ':' + Math.floor(Date.now() / 600e3);
    const c = baselineCache.get(sn);
    if (c && c.key === key) return c.a;
    const a = analyzeProfile([...m.values()], Date.now());
    baselineCache.set(sn, { key, a });
    return a;
  }

  // ---------------- 检测 ----------------
  const detCache = new Map();
  const myName = () => (document.querySelector('a[data-testid="AppTabBar_Profile_Link"]')?.getAttribute('href') || '').slice(1).toLowerCase();
  function spamOf(t, u, article) {
    if (!u) return null;
    const key = t.id + ':' + rev + ':' + (u.bio ? 1 : 0);
    if (detCache.has(key)) return detCache.get(key);
    let r = null;
    const sn = u.sn.toLowerCase();
    const white = LS.get('white', []);
    if (!(sn === myName() || (cfg.skipFollowing && u.following) || white.includes(u.uid) || white.includes(sn))) {
      const defaultAvatar = u.defaultAvatar || !!article?.querySelector('[data-testid="Tweet-User-Avatar"] img[src*="default_profile_images"]');
      r = detectSpam({
        handle: u.sn, uid: u.uid, displayName: u.name, text: t.text, bio: u.bio,
        author: { followers: u.fol, following: u.fing, tweets: u.tweets, createdAt: u.createdAt, defaultAvatar },
        observedAt: Date.now(), replyTo: t.inReplyToSn,
      }, { whitelist: WHITE, list: cfg.community ? CL_INDEX : null, fp: FP_INDEX, deepClean: cfg.deepClean, keywords: KEYWORDS, adult: !!cfg.packs.adult_gray_traffic });
      if (!r && t.inReplyTo && !u.following) {
        const g = repeatGroups.get(replySkeleton(t.text));
        if (g && g.size >= REPEAT_MIN) r = { source: 'heuristic', ruleId: 'page-repeat', reason: `启发式：同页 ${g.size} 个账号复读同一句话` };
      }
    }
    detCache.set(key, r);
    if (detCache.size > 6000) detCache.clear();
    if (r) flagged.set(u.uid, { uid: u.uid, sn: u.sn, name: u.name, reason: r.reason, at: Date.now(), text: (t.text || '').slice(0, 80) });
    return r;
  }
  const flagged = new Map(); // 本页面会话里被打黄框的账号（清理页用）

  // ---------------- 原生拉黑（只在你点击时调用；400 个/24h；遇 429 暂停） ----------------
  const BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const todayBlocks = () => LS.get('blk', []).filter(x => Date.now() - x < 864e5);
  const blockedSet = new Set(LS.get('blocked', []));
  async function block(uid) {
    const log = todayBlocks();
    if (log.length >= 400) throw new Error('今天已满 400');
    if (LS.get('pause', 0) > Date.now()) throw new Error('限流暂停中');
    const ct0 = (document.cookie.match(/ct0=([^;]+)/) || [])[1];
    const r = await F.call(W, '/i/api/1.1/blocks/create.json', {
      method: 'POST', credentials: 'include',
      headers: { authorization: 'Bearer ' + BEARER, 'x-csrf-token': ct0, 'x-twitter-auth-type': 'OAuth2Session', 'x-twitter-active-user': 'yes', 'content-type': 'application/x-www-form-urlencoded' },
      body: 'user_id=' + encodeURIComponent(uid),
    });
    if (r.status === 429) { LS.set('pause', Date.now() + 15 * 60e3); throw new Error('429，暂停 15 分钟'); }
    if (r.status === 401 || r.status === 403) {
      let ch = false;
      try { ch = /arkose|challenge_id|verification_required|\/i\/flow\/login/i.test((await r.clone().text()).slice(0, 2048)); } catch (e) {}
      throw new Error(ch ? '触发人机验证，请先在 X 页面完成验证' : '登录失效或被拒绝 ' + r.status);
    }
    if (!r.ok) throw new Error('失败 ' + r.status);
    log.push(Date.now()); LS.set('blk', log);
    blockedSet.add(uid); LS.set('blocked', [...blockedSet].slice(-5000));
  }
  let batchStop = false, batchRunning = false;
  async function blockBatch(list, onProgress) { // 用户点「全部拉黑」后逐个执行，间隔 2–4 秒，遇错即停
    if (batchRunning) return;
    batchRunning = true; batchStop = false;
    let done = 0;
    try {
      for (const it of list) {
        if (batchStop) { onProgress(done, '已停止'); break; }
        if (blockedSet.has(it.uid)) continue;
        try { await block(it.uid); done++; onProgress(done, null); }
        catch (e) { onProgress(done, e.message); break; }
        await sleep(2000 + Math.random() * 2000);
      }
    } finally { batchRunning = false; }
    return done;
  }

  // ---------------- 样式 ----------------
  const css = `
.xs-b{display:inline-block;margin-left:6px;padding:0 5px;border-radius:9px;font-size:11px;line-height:16px;border:1px solid #8b98a5;color:#8b98a5;white-space:nowrap;vertical-align:middle}
.xs-b.hot{border-color:#f4212e;color:#f4212e}.xs-b.rocket{background:#f4212e;border-color:#f4212e;color:#fff}.xs-b.gold{border-color:#d4a017;color:#d4a017}.xs-b.blue{border-color:#1d9bf0;color:#1d9bf0}
.xs-b.ai{border-color:#ff4d6d;color:#ff4d6d}.xs-b.mixed{border-color:#ffb020;color:#ffb020}.xs-b.human{border-color:#22d39b;color:#22d39b}
.xs-bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:2px 0 4px;line-height:16px}.xs-bar .xs-b,.xs-bar .xs-t{margin-left:0}.xs-t{margin-left:4px;font-size:11px;color:#8b98a5;white-space:nowrap;vertical-align:middle}
article.xs-spam{outline:2px solid #ffd400;outline-offset:-2px}
article.xs-fold [data-testid="tweetText"],article.xs-fold [data-testid="tweetPhoto"],article.xs-fold [data-testid="card.wrapper"],article.xs-fold [data-testid="videoComponent"],article.xs-fold [aria-labelledby],article.xs-fold [role="group"]{display:none!important}
.xs-ad{display:none!important}
.xs-r{font-size:12px;color:#b58900;margin:4px 0}.xs-r.xs-ai{color:#8b5cf6}
.xs-r button,.xs-btn{margin-left:8px;font-size:12px;cursor:pointer;border:1px solid #f4212e;color:#f4212e;background:none;border-radius:10px;padding:0 8px;line-height:18px}
.xs-r button.ok,.xs-btn.ok{border-color:#8b98a5;color:#8b98a5}.xs-btn.blue{border-color:#1d9bf0;color:#1d9bf0}
#xs-card{margin:10px 16px 4px;padding:8px 10px;border:1px solid rgba(139,152,165,.35);border-radius:12px;font-size:13px;line-height:1.6;color:inherit}
#xs-card .xs-k{color:#8b98a5}#xs-card .xs-row{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}#xs-card .xs-btns{margin-top:6px}#xs-card .xs-btns .xs-btn{margin:0 6px 0 0}
#xs-fab{position:fixed;left:12px;bottom:80px;z-index:9999;width:48px;height:48px;border-radius:24px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;border:none;background:#f4212e;color:#fff;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)}
#xs-pan{position:fixed;z-index:9999;width:380px;max-width:94vw;max-height:72vh;display:flex;flex-direction:column;background:#15202b;color:#e7e9ea;border:1px solid #38444d;border-radius:12px;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.4)}
#xs-pan .xs-hd{display:flex;align-items:center;gap:6px;padding:12px 10px;cursor:move;touch-action:none;border-bottom:1px solid #38444d;user-select:none}
#xs-pan .xs-hd b{flex:1}#xs-pan .xs-x{cursor:pointer;background:none;border:none;color:#8b98a5;font-size:16px}
#xs-pan .xs-tabs{display:flex;border-bottom:1px solid #38444d}#xs-pan .xs-tabs button{flex:1;background:none;border:none;color:#8b98a5;padding:6px 0;cursor:pointer;font-size:13px}
#xs-pan .xs-tabs button.on{color:#1d9bf0;box-shadow:inset 0 -2px #1d9bf0}
#xs-pan .xs-bd{overflow:auto;padding:8px 10px 12px}
#xs-pan a{color:#1d9bf0;text-decoration:none}#xs-pan ol,#xs-pan ul{padding-left:18px;margin:4px 0}#xs-pan li{margin:6px 0}
#xs-pan textarea,#xs-pan input[type=text],#xs-pan input[type=time],#xs-pan select{background:#000;color:#e7e9ea;border:1px solid #38444d;border-radius:6px;font-size:12px}
#xs-pan textarea{width:100%;box-sizing:border-box;height:80px}#xs-pan h4{margin:10px 0 4px;font-size:13px}
#xs-pan .xs-note{color:#8b98a5;font-size:12px;margin:4px 0}#xs-pan .xs-warn{color:#ffb020;font-size:12px;margin:4px 0}
#xs-pan table{border-collapse:collapse;font-size:12px}#xs-pan td,#xs-pan th{padding:2px 4px;text-align:center}
#xs-pan .xs-item{border-bottom:1px solid #26323d;padding:6px 0}#xs-pan .xs-sm{font-size:12px;color:#8b98a5}
#xs-pan button.xs-a{font-size:12px;cursor:pointer;border:1px solid #1d9bf0;color:#1d9bf0;background:none;border-radius:10px;padding:1px 8px;margin:2px 4px 2px 0}
#xs-pan button.xs-a.red{border-color:#f4212e;color:#f4212e}#xs-pan button.xs-a.gray{border-color:#8b98a5;color:#8b98a5}
#xs-pan .xs-days label{margin-right:2px;font-size:11px}
#xs-toast{position:fixed;left:50%;bottom:24px;z-index:10000;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:#1d9bf0;color:#fff;font-size:13px;pointer-events:none}
#xs-art{position:fixed;right:16px;bottom:16px;z-index:30;width:240px;max-height:45vh;overflow:auto;border:1px solid rgba(127,127,127,.3);border-radius:12px;background:rgba(21,24,28,.96);color:#e7e9ea;font-size:12px;padding:8px 10px}
#xs-art button{font-size:12px;cursor:pointer;border:1px solid #1d9bf0;color:#1d9bf0;background:none;border-radius:10px;padding:0 6px;margin:2px 4px 0 0}
#xs-art li{cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  function toast(text, ms = 2500) {
    document.getElementById('xs-toast')?.remove();
    const t = el('div', null, text); t.id = 'xs-toast'; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  // ---------------- 帖子渲染 ----------------
  let pending = false;
  function schedule() { if (!pending && document.body) { pending = true; requestAnimationFrame(() => { pending = false; try { render(); } catch (e) { console.warn('[X滤]', e); } }); } }
  function tweetIdOf(a) {
    const t = a.querySelector('a[href*="/status/"] time');
    const m = t && t.closest('a')?.getAttribute('href')?.match(/status\/(\d+)/);
    return m && m[1];
  }
  const aiResults = () => LS.get('ai', {});
  function render() {
    try { hideAds(); } catch {}
    try { hideAppPromo(); } catch {}
    const now = Date.now(), ai = aiResults();
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
      const id = tweetIdOf(a); if (!id) continue;
      const t = tweets.get(id); if (!t) continue;
      if (!t.seenAt) t.seenAt = now;
      const u = users.get(t.uid);
      const an = cfg.badges && u ? authorAnalysis(u.sn) : null;
      const key = [id, t.views, rev, an?.baseline?.sample || 0, u?.bio ? 1 : 0, u && ai[u.sn.toLowerCase()] ? 1 : 0].join(':');
      if (a.dataset.xs === key) continue;
      a.dataset.xs = key;
      a.querySelectorAll('.xs-x').forEach(e => e.remove()); a.classList.remove('xs-spam', 'xs-fold');
      const head = a.querySelector('[data-testid="User-Name"]');
      if (head && cfg.badges) {
        const bar = el('div', 'xs-bar xs-x');
        { const cr = a.querySelector('[data-testid="caret"]'); let row = head; if (cr) { while (row.parentElement && row.parentElement !== a && !row.parentElement.contains(cr)) row = row.parentElement; if (row.parentElement && row.parentElement !== a) row = row.parentElement; } (row === a ? head : row).insertAdjacentElement('afterend', bar); }
        const hd0 = head; { const head = bar;
        if (u && isCount(u.fol)) { const tr = accountTier(u.fol); head.appendChild(el('span', 'xs-t xs-x', `${TIER_NAMES[tr]} ${fmt(u.fol)}`)); }
        if (!t.isRT) {
          const v = tweetVelocity(t);
          if (v !== null && v >= MCFG.velocityShowAtLeast) {
            const lv = velocityLevel(v);
            const b = el('span', 'xs-b xs-x' + (lv === 'rocket' ? ' rocket' : lv === 'hot' ? ' hot' : ''), fmt(v) + '/h');
            const age = ageHours(t.created, now);
            b.title = `流速 ${fmt(v)} 浏览/小时 · 总浏览 ${fmt(t.views)} · 预计 24h ${fmt(projectedViews(t.views, age) || 0)}`;
            head.appendChild(b);
          }
          const br = u ? breakoutRatio(t.views, u.fol) : null;
          if (br !== null && br >= MCFG.breakoutShowAtLeast) { const b = el('span', 'xs-b xs-x blue', '破圈×' + fmtX(br)); b.title = '浏览 ÷ 作者粉丝数'; head.appendChild(b); }
          const sc = an?.baseline && t.kind !== 'reply' ? an.scores.get(id) : null;
          if (sc && sc.multiple !== null) {
            const b = el('span', 'xs-b xs-x' + (sc.multiple >= OUTLIER_MULTIPLE ? ' gold' : ''), (sc.estimated ? '≈×' : '×') + fmtX(sc.multiple));
            b.title = `相对该作者浏览中位数 ${fmt(an.baseline.medianViews)}（${an.baseline.sample} 条成熟帖子）` + (sc.estimated ? '；发出不满 24 小时，按预计 24h 浏览估算' : '') + '；3 倍以上算爆款';
            head.appendChild(b);
          }
        }
        const r = u && ai[u.sn.toLowerCase()];
        if (r && r.verdict !== 'insufficient') { const b = el('span', 'xs-b xs-x ' + r.tone, `AI 味 ${r.percent}%`); b.title = `本地检测 · ${r.level} · ${new Date(r.at).toLocaleDateString()}`; head.appendChild(b); }
        if (!bar.childNodes.length) bar.remove(); }
      }
      const why = spamOf(t, u, a);
      if (why && !blockedSet.has(u.uid)) {
        a.classList.add('xs-spam');
        const d = el('div', 'xs-r xs-x', '⚠ ' + why.reason);
        const bb = el('button', '', '拉黑');
        bb.onclick = async e => { e.preventDefault(); e.stopPropagation(); bb.disabled = true; try { await block(u.uid); bb.textContent = '已拉黑'; } catch (err) { bb.textContent = err.message; bb.disabled = false; } };
        const ok = el('button', 'ok', '误报');
        ok.onclick = e => { e.preventDefault(); e.stopPropagation(); const w = LS.get('white', []); w.push(u.uid); LS.set('white', w); flagged.delete(u.uid); bumpRev(); };
        d.append(bb, ok);
        if (cfg.foldSpam && t.inReplyTo && a.dataset.xsopen !== id) {
          a.classList.add('xs-fold');
          const op = el('button', 'ok', '展开');
          op.onclick = e => { e.preventDefault(); e.stopPropagation(); a.dataset.xsopen = id; a.dataset.xs = ''; schedule(); };
          d.append(op);
        }
        const tx = a.querySelector('[data-testid="tweetText"]');
        tx ? tx.before(d) : head?.after(d);
      } else if (cfg.foldAi && t.inReplyTo && u && !blockedSet.has(u.uid)) {
        const sn = u.sn.toLowerCase(), white = LS.get('white', []);
        if (!(sn === myName() || (cfg.skipFollowing && u.following) || white.includes(u.uid) || white.includes(sn))) {
          const acc = ai[sn]?.verdict === 'ai';
          const sc = aiReplyScore(t.text);
          if (acc || sc.score >= (cfg.aiThreshold || 0.6)) {
            aiFoldedIds.add(id);
            const label = acc ? '🤖 该账号 AI 味检测：AI' : `🤖 疑似 AI 评论 ${Math.round(sc.score * 100)}%` + (sc.reasons.length ? ' · ' + sc.reasons.slice(0, 2).join('、') : '');
            const d = el('div', 'xs-r xs-x xs-ai', label);
            if (a.dataset.xsopen !== id) {
              a.classList.add('xs-fold');
              const op = el('button', 'ok', '展开');
              op.onclick = e => { e.preventDefault(); e.stopPropagation(); a.dataset.xsopen = id; a.dataset.xs = ''; schedule(); };
              d.append(op);
            }
            const ok = el('button', 'ok', '误报');
            ok.onclick = e => { e.preventDefault(); e.stopPropagation(); const w = LS.get('white', []); w.push(u.uid); LS.set('white', w); bumpRev(); };
            const bb = el('button', '', '拉黑');
            bb.onclick = async e => { e.preventDefault(); e.stopPropagation(); bb.disabled = true; try { await block(u.uid); bb.textContent = '已拉黑'; } catch (err) { bb.textContent = err.message; bb.disabled = false; } };
            d.append(ok, bb);
            const tx = a.querySelector('[data-testid="tweetText"]');
            tx ? tx.before(d) : head?.after(d);
          }
        }
      }
    }
    renderProfileCard();
    articleTick();
  }

  // ---------------- 博主主页 ----------------
  function profileHandle() {
    const m = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})(?:\/(with_replies|media|highlights|articles|superfollows|likes))?\/?$/);
    if (!m || RESERVED.has(m[1].toLowerCase())) return null;
    return m[1];
  }
  function profileSummary(sn) {
    const uid = bySn.get(sn.toLowerCase()), u = uid ? users.get(uid) : null;
    const an = authorAnalysis(sn);
    const posts = catalog.get(sn.toLowerCase());
    return { u, an, count: posts ? posts.size : 0, posts: posts ? [...posts.values()] : [] };
  }
  const SLOT_LABEL = s => `${String(s * HEATMAP_SLOT_HOURS).padStart(2, '0')}–${String((s + 1) * HEATMAP_SLOT_HOURS).padStart(2, '0')}点`;
  function renderProfileCard() {
    const sn = profileHandle();
    let card = document.getElementById('xs-card');
    if (!sn) { card?.remove(); return; }
    const anchor = document.querySelector('[data-testid="UserProfileHeader_Items"]') || document.querySelector('[data-testid="UserDescription"]') || document.querySelector('[data-testid="UserName"]');
    if (!anchor) return;
    const S = profileSummary(sn), ai = aiResults()[sn.toLowerCase()];
    const key = [sn, S.count, S.an?.baseline?.sample || 0, fill.running ? 1 : 0, fill.msg, ai?.at || 0, aiRun.handle === sn ? aiRun.msg : ''].join('|');
    if (card && card.dataset.key === key && card.previousElementSibling === anchor) return;
    if (!card) { card = el('div'); card.id = 'xs-card'; }
    card.dataset.key = key;
    if (card.previousElementSibling !== anchor) anchor.after(card);
    const parts = [];
    if (S.u && isCount(S.u.fol)) parts.push(`<span><span class="xs-k">量级</span> ${TIER_NAMES[accountTier(S.u.fol)]} · ${fmt(S.u.fol)} 粉</span>`);
    const ratio = S.u ? followRatio(S.u.fing, S.u.fol) : null;
    if (ratio !== null) parts.push(`<span><span class="xs-k">关注比</span> ${ratio < 10 ? ratio.toFixed(2) : Math.round(ratio)}</span>`);
    parts.push(`<span><span class="xs-k">已收</span> ${S.count} 条</span>`);
    const b = S.an?.baseline;
    if (b) {
      parts.push(`<span><span class="xs-k">中位浏览</span> ${fmt(b.medianViews)}</span>`);
      if (S.an.outlierRate !== null) parts.push(`<span><span class="xs-k">爆款率</span> ${pct(S.an.outlierRate)}</span>`);
      const f = S.an.formats[0];
      if (f) parts.push(`<span><span class="xs-k">最佳形式</span> ${FORMAT_NAMES[f.format]} ×${fmtX(f.medianMultiple)}</span>`);
      const slot = S.an.heatmap ? bestSlots(S.an.heatmap.cells, 1)[0] : null;
      if (slot) parts.push(`<span><span class="xs-k">最佳时段</span> ${SLOT_LABEL(slot.slot)} ×${fmtX(slot.score)}</span>`);
    } else {
      const mature = S.posts.filter(p => isBaselinePost(p) && ageHours(p.createdAt, Date.now()) >= PROFILE_MATURE_HOURS).length;
      parts.push(`<span class="xs-k">再收 ${Math.max(0, PROFILE_MIN_SAMPLE - mature)} 条满 24 小时的原创帖子就能算倍数</span>`);
    }
    if (ai && ai.verdict !== 'insufficient') parts.push(`<span><span class="xs-k">AI 味</span> <b style="color:${{ ai: '#ff4d6d', mixed: '#ffb020', human: '#22d39b' }[ai.tone]}">${ai.percent}%</b> ${esc(ai.level)}</span>`);
    const q = encodeURIComponent(`from:${sn} min_faves:${highLikesThreshold(b)}`);
    card.innerHTML = `<div class="xs-row">${parts.join('')}</div>
<div class="xs-btns"><button class="xs-btn blue" data-a="fill">${fill.running ? '停止补全' : '补全这个博主'}</button><button class="xs-btn blue" data-a="ai">${aiRun.running && aiRun.handle === sn ? '检测中…' : 'AI 味检测'}</button><button class="xs-btn ok" data-a="panel">详情</button><a class="xs-btn ok" href="/search?q=${q}&f=live" style="text-decoration:none">在 X 搜高赞帖</a>
<span class="xs-k" style="font-size:12px">${esc(aiRun.handle === sn && aiRun.msg ? aiRun.msg : fill.msg || '')}</span></div>
<div class="xs-k" style="font-size:11px">倍数标在下面每条帖子上（×N = 相对该博主浏览中位数）。只有点「补全」才会自动向下滚动，不额外请求 X。</div>`;
    card.querySelector('[data-a="fill"]').onclick = () => (fill.running ? fill.stop() : fill.run(sn));
    card.querySelector('[data-a="ai"]').onclick = () => startAiCheck(sn);
    card.querySelector('[data-a="panel"]').onclick = () => openPanel('profile');
    touchProfile(sn.toLowerCase());
  }

  // 主页补全（profile-fill.ts）：用户点击才滚；到底（连续 8 批无新帖）停；后台标签页暂停；同一博主 3 分钟冷却；10 分钟保险丝
  function collectPostIds() {
    const ids = new Set();
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) { const m = a.querySelector('a[href*="/status/"]')?.getAttribute('href')?.match(/\/status\/(\d+)/); if (m) ids.add(m[1]); }
    return ids;
  }
  const isProfilePath = h => new RegExp(`^/${h}(?:/(with_replies|media|highlights|articles|superfollows|likes))?/?$`, 'i').test(location.pathname);
  async function waitVisible(stopFn) { while (document.hidden && !stopFn()) await new Promise(r => { const f = () => { document.removeEventListener('visibilitychange', f); r(); }; document.addEventListener('visibilitychange', f); setTimeout(f, 1000); }); }
  async function scrollStep(seen, stopFn) {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    for (let i = 0; i < 8; i++) {
      await sleep(150);
      if (stopFn() || document.hidden) return null;
      let grew = false;
      for (const id of collectPostIds()) if (!seen.has(id)) { seen.add(id); grew = true; }
      if (grew) return true;
    }
    return false;
  }
  const fill = {
    running: false, stopReq: false, msg: '', last: new Map(),
    stop() { this.stopReq = true; },
    async run(handle) {
      if (this.running) return;
      const h = handle.toLowerCase();
      if (!isProfilePath(handle)) { this.msg = '补全只在这个博主的主页上生效'; schedule(); return; }
      const last = this.last.get(h);
      if (last && Date.now() - last < 3 * 60e3) { this.msg = `刚补过，${Math.ceil((3 * 60e3 - (Date.now() - last)) / 60e3)} 分钟后再试`; schedule(); return; }
      this.last.set(h, Date.now());
      this.running = true; this.stopReq = false; this.msg = '正在慢慢向下滚动补全…'; schedule();
      const seen = collectPostIds(), before = seen.size, stopFn = () => this.stopReq;
      let started = Date.now(), stagnant = 0, why = 'limit';
      try {
        while (Date.now() - started < 10 * 60e3) {
          if (this.stopReq) { why = 'user'; break; }
          const p = Date.now(); await waitVisible(stopFn); started += Date.now() - p;
          if (this.stopReq) { why = 'user'; break; }
          if (!isProfilePath(handle)) { why = 'away'; break; }
          const g = await scrollStep(seen, stopFn);
          if (this.stopReq) { why = 'user'; break; }
          if (g === null) continue;
          stagnant = g ? 0 : stagnant + 1;
          if (stagnant >= 8) { why = 'end'; break; }
        }
      } finally { this.running = false; }
      const added = Math.max(0, seen.size - before);
      this.msg = why === 'user' ? `已停止补全（新增 ${added} 条）` : why === 'end' ? `已经滚到底了，补全了 ${added} 条` : why === 'away' ? '离开了主页，已停止' : `补全了 ${added} 条`;
      catalogDirty = true; saveCatalog(); schedule(); refreshPanel();
    },
  };

  // ---------------- AI 味（用户点击才检测；只读页面已加载的回复；本地计算，不上传） ----------------
  const aiRun = { running: false, handle: '', msg: '', stopReq: false };
  function apiTweetsFor() {
    const out = [];
    for (const t of tweets.values()) out.push({ postId: t.id, handle: t.sn, text: t.text, inReplyToId: t.inReplyTo, inReplyToHandle: t.inReplyToSn });
    return out;
  }
  async function startAiCheck(handle) {
    if (aiRun.running) { aiRun.stopReq = true; return; }
    const path = `/${handle}/with_replies`;
    if (location.pathname.toLowerCase() !== path.toLowerCase()) {
      sessionStorage.setItem('xs_ai_autostart', handle);
      const link = document.querySelector(`a[href="${path}" i]`) || document.querySelector(`a[href="${path}"]`);
      if (link) link.click(); else location.assign(path);
      aiRun.handle = handle; aiRun.msg = '正在打开「回复」页…'; schedule();
      return;
    }
    aiRun.running = true; aiRun.handle = handle; aiRun.stopReq = false; aiRun.msg = '正在读取最近的回复…'; schedule(); refreshPanel();
    try {
      const seen = collectPostIds(), stopFn = () => aiRun.stopReq;
      let ev = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES);
      for (let step = 0; step < 20 && !(ev.replies.length >= AI_MAX_REPLIES && ev.enough) && !aiRun.stopReq; step++) {
        aiRun.msg = `已读到 ${ev.replies.length}/${AI_MAX_REPLIES} 条回复，继续向下加载…`; schedule();
        await waitVisible(stopFn);
        await scrollStep(seen, stopFn);
        await sleep(300);
        ev = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES);
      }
      if (!ev.enough) {
        aiRun.msg = `证据不足：只读到 ${ev.replies.length} 条回复、${ev.authors} 个不同对象（至少 ${AI_MIN_REPLIES} 条、${AI_MIN_AUTHORS} 人）`;
      } else {
        let res = judgeAi(handle, ev.replies);
        // 灰色地带（0.40–0.55）：再读一批取平均（上游服务端同策略）
        if (res.score >= AI_DECISION.suspect && res.score < AI_DECISION.strong) {
          let ev2 = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES * 2);
          for (let step = 0; step < 15 && ev2.replies.length < AI_MAX_REPLIES * 2 && !aiRun.stopReq; step++) {
            aiRun.msg = `结果在灰色地带，再读一批（${ev2.replies.length}/${AI_MAX_REPLIES * 2}）…`; schedule();
            await scrollStep(seen, stopFn); await sleep(300);
            ev2 = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES * 2);
          }
          const second = ev2.replies.slice(AI_MAX_REPLIES);
          if (second.length >= AI_MIN_REPLIES) {
            const r2 = judgeAi(handle, second), score = (res.score + r2.score) / 2;
            const verdict = aiDecide(score, res.rhythm);
            res = { ...res, score, verdict, flavor: flavorOf(score, verdict, res.rhythm, handle), replyCount: res.replyCount + second.length };
          }
        }
        const all = aiResults();
        all[handle.toLowerCase()] = { percent: res.flavor.percent, tone: res.flavor.tone, level: res.flavor.level, roast: res.flavor.roast, verdict: res.verdict, n: res.replyCount, rhythm: res.rhythm, features: res.features, at: Date.now(), sample: ev.replies.slice(0, 10) };
        const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
        for (const k of keys.slice(200)) delete all[k];
        LS.set('ai', all);
        aiRun.msg = `AI 味 ${res.flavor.percent}% · ${res.flavor.level}`;
        bumpRev();
      }
    } finally { aiRun.running = false; schedule(); openPanel('ai'); }
  }
  function aiAutostart() {
    const h = sessionStorage.getItem('xs_ai_autostart');
    if (!h || aiRun.running) return;
    if (location.pathname.toLowerCase() === `/${h}/with_replies`.toLowerCase() && document.querySelector('article[data-testid="tweet"]')) {
      sessionStorage.removeItem('xs_ai_autostart');
      startAiCheck(h);
    }
  }

  // ---------------- 发帖：草稿队列 + 节奏 + 定时（仅页面开着时） ----------------
  const getSched = () => normalizeSchedule(LS.get('sched', null));
  const getDrafts = () => LS.get('drafts', []);
  const saveDrafts = d => { LS.set('drafts', d.slice(0, 200)); refreshPanel(); };
  function addDraft(text) {
    const clean = text.split('\u0000').join('').trim().slice(0, 25000);
    if (!clean) return;
    saveDrafts([...getDrafts(), { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text: clean, createdAt: Date.now() }]);
  }
  function occupiedTimes(exceptId) { return getDrafts().filter(d => d.at && d.id !== exceptId).map(d => d.at).concat(LS.get('sent', []).map(s => s.at)); }
  function assignAll() {
    const ds = getDrafts(), s = getSched(), now = Date.now();
    const pendingIds = ds.filter(d => !d.at).map(d => d.id);
    const slots = nextFreeSlots(s, occupiedTimes(), now, pendingIds.length);
    let i = 0;
    for (const d of ds) if (!d.at && i < slots.length) d.at = slots[i++];
    saveDrafts(ds);
    return { assigned: i, wanted: pendingIds.length };
  }
  async function waitFor(sel, ms) { const end = Date.now() + ms; while (Date.now() < end) { const e = document.querySelector(sel); if (e) return e; await sleep(200); } return null; }
  function insertText(target, text) {
    target.focus();
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch {}
    if (!ok || !(target.textContent || '').trim()) {
      const dt = new DataTransfer(); dt.setData('text/plain', text);
      target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
  }
  /** 打开 X 发帖框并填入；autoSend 时点「发帖」。返回 'sent' | 'filled' | 失败原因 */
  async function fillComposer(text, autoSend) {
    let ta = document.querySelector('[role="dialog"] [data-testid="tweetTextarea_0"]');
    if (!ta) {
      const btn = document.querySelector('a[data-testid="SideNav_NewTweet_Button"]');
      if (btn) btn.click(); else { history.pushState({}, '', '/compose/post'); W.dispatchEvent(new PopStateEvent('popstate')); }
      ta = await waitFor('[data-testid="tweetTextarea_0"]', 10000);
    }
    if (!ta) return '没打开发帖框';
    if ((ta.textContent || '').trim()) return '发帖框里已有内容，未覆盖';
    insertText(ta, text);
    await sleep(900);
    if (!autoSend) return 'filled';
    const send = await waitFor('[data-testid="tweetButton"]:not([aria-disabled="true"])', 6000);
    if (!send) return '发帖按钮不可用（字数超限或内容为空）';
    send.click();
    for (let i = 0; i < 40; i++) { await sleep(250); if (!document.querySelector('[data-testid="tweetTextarea_0"]')) return 'sent'; }
    return '点了发帖但发帖框没关闭，请手动确认';
  }
  let posting = false;
  async function schedulerTick() {
    if (posting) return;
    const now = Date.now(), ds = getDrafts();
    const due = ds.filter(d => d.at && d.at <= now && !d.missed).sort((a, b) => a.at - b.at)[0];
    if (!due) return;
    if (now - due.at > 10 * 60e3) { due.missed = true; saveDrafts(ds); toast('有定时草稿已错过（页面当时没开），已在「发帖」里标出，不会自动补发', 5000); return; }
    const lock = LS.get('sendlock', 0);
    if (now - lock < 90e3) return; // 别的标签页正在发
    LS.set('sendlock', now);
    posting = true;
    try {
      const r = await fillComposer(due.text, !cfg.fillOnly);
      const left = getDrafts();
      const d = left.find(x => x.id === due.id);
      if (r === 'sent' || r === 'filled') {
        saveDrafts(left.filter(x => x.id !== due.id));
        const sent = LS.get('sent', []); sent.push({ at: due.at, done: Date.now(), text: due.text.slice(0, 60), mode: r }); LS.set('sent', sent.slice(-50));
        toast(r === 'sent' ? '定时草稿已发出' : '定时草稿已填入发帖框，请检查后点发帖', 4000);
      } else if (d) { d.missed = true; d.err = r; saveDrafts(left); toast('定时发帖未完成：' + r, 5000); }
    } finally { posting = false; LS.set('sendlock', 0); }
  }

  // ---------------- 文章编辑器：粘贴 Markdown 自动排版 + 本机备份（compose/article-editor.ts） ----------------
  const ART_PATH = /^\/compose\/articles\/edit\/(\d{1,25})/;
  const TITLE_SEL = 'textarea[name="文章标题"], [data-testid="twitter-article-title"] textarea, textarea[placeholder*="标题"], textarea[placeholder="Add a title"]';
  let plainUntil = 0, artObserved = null, artObserver = null, backupTimer = null, artRenderTimer = null;
  const artEditor = () => (ART_PATH.test(location.pathname) ? document.querySelector('[data-testid="composer"]') : null);
  const artTitle = () => document.querySelector(TITLE_SEL)?.value ?? '';
  function pasteHtml(editor, html, text) {
    const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', text);
    editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }
  function mdEscape(t) { return t.replace(/([\\`*_[\]])/g, '\\$1'); }
  function mdWrap(text, style) {
    if (!text.trim()) return text;
    const lead = /^\s*/.exec(text)[0], tail = /\s*$/.exec(text)[0];
    let core = text.slice(lead.length, text.length - tail.length);
    if (/line-through/.test(style)) core = `~~${core}~~`;
    if (/italic/.test(style)) core = `*${core}*`;
    if (/bold|font-weight:\s*[6-9]00/.test(style)) core = `**${core}**`;
    return lead + core + tail;
  }
  function inlineMd(node) {
    if (node.nodeType === 3) return mdEscape(node.textContent || '');
    if (!(node instanceof Element)) return '';
    if (node.tagName === 'A') { const href = node.getAttribute('href') || '', label = [...node.childNodes].map(inlineMd).join(''); return /^(https?:|mailto:)/i.test(href) ? `[${label}](${href})` : label; }
    if (node.matches('span[data-offset-key]') && node.querySelector('[data-text="true"]')) return mdWrap(mdEscape(node.textContent || ''), node.getAttribute('style') || '');
    return [...node.childNodes].map(inlineMd).join('');
  }
  function articleToMarkdown(editor, title = '') {
    const out = [];
    if (title.trim()) out.push(`# ${title.trim()}`);
    let prev = null, counter = 0;
    for (const block of editor.querySelectorAll('[data-block="true"]')) {
      const tag = block.tagName, cls = block.className || '';
      const kind = tag === 'H1' || /header-one/.test(cls) ? 'h1' : tag === 'H2' || /header-two/.test(cls) ? 'h2' : /unordered-list-item/.test(cls) ? 'ul' : /ordered-list-item/.test(cls) ? 'ol' : tag === 'BLOCKQUOTE' || /blockquote/.test(cls) ? 'quote' : 'p';
      const text = inlineMd(block).replace(/\u200b/g, '');
      if (kind !== 'ol') counter = 0;
      const indent = '  '.repeat(Number((/DraftStyleDefault-depth(\d)/.exec(cls) || [])[1] || 0));
      let line;
      if (kind === 'h1') line = `## ${text.trim()}`;
      else if (kind === 'h2') line = `### ${text.trim()}`;
      else if (kind === 'ul') line = `${indent}- ${text.trim()}`;
      else if (kind === 'ol') { counter++; line = `${indent}${counter}. ${text.trim()}`; }
      else if (kind === 'quote') line = text.split('\n').map(p => `> ${p}`).join('\n');
      else line = text.split('\n').join('  \n');
      if (kind === 'p' && !text.trim()) { prev = kind; continue; }
      out.push((kind === 'ul' || kind === 'ol') && prev === kind ? `\n${line}` : `\n\n${line}`);
      prev = kind;
    }
    return out.join('').replace(/^\n+/, '').trim() + '\n';
  }
  function scheduleBackup() {
    clearTimeout(backupTimer);
    backupTimer = setTimeout(() => {
      const ed = artEditor(), id = ART_PATH.exec(location.pathname)?.[1];
      if (!ed || !id) return;
      const list = LS.get('abk', []);
      const next = reduceBackups(list, id, { savedAt: Date.now(), title: artTitle(), markdown: articleToMarkdown(ed) });
      if (next !== list) LS.set('abk', next);
    }, 5000);
  }
  function fillTitle(title, ed) {
    const input = document.querySelector(TITLE_SEL);
    if (!input || input.value.trim() !== '') return;
    input.focus(); input.select();
    if (!document.execCommand('insertText', false, title)) input.value = title;
    ed.focus();
  }
  function convertAndPaste(ed, md) {
    const r = markdownToArticle(md);
    if (r.html) pasteHtml(ed, r.html, r.text);
    if (r.title) setTimeout(() => fillTitle(r.title, ed), 300);
  }
  function onArticlePaste(ev) {
    if (!cfg.articleHelper || !ev.isTrusted) return;
    const ed = ev.target?.closest?.('[data-testid="composer"]');
    if (!ed || !ART_PATH.test(location.pathname) || Date.now() < plainUntil) return;
    const d = ev.clipboardData;
    if (!d || d.files.length) return;
    const text = d.getData('text/plain'), html = d.getData('text/html');
    if (!looksLikeMarkdown(text) || (html && htmlHasStructure(html))) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    convertAndPaste(ed, text);
    toast('已按 Markdown 排版 · ⌘Z / Ctrl+Z 撤销；⌘⇧V 粘贴原文');
  }
  function renderArtPanel() {
    const ed = cfg.articleHelper ? artEditor() : null;
    let p = document.getElementById('xs-art');
    if (!ed) { p?.remove(); return; }
    if (!p) { p = el('div'); p.id = 'xs-art'; document.body.appendChild(p); }
    const text = [...ed.querySelectorAll('[data-block="true"]')].map(b => b.textContent || '').join('\n');
    const st = textStats(text);
    const outline = [...ed.querySelectorAll('h1[data-block="true"], h2[data-block="true"]')].map(e => ({ e, lv: e.tagName === 'H1' ? 1 : 2, t: (e.textContent || '').trim() })).filter(x => x.t);
    p.innerHTML = `<b>大纲</b> <span style="color:#8b98a5">${st.cjk} 字${st.words ? ' · ' + st.words + ' 词' : ''} · ${st.minutes} 分钟</span><br><button data-a="imp">导入 .md</button><button data-a="cp">复制为 Markdown</button><div style="color:#8b98a5">粘贴 Markdown 自动排版 · 内容每 5 秒本机备份</div><ol style="margin:4px 0;padding-left:16px">${outline.map((o, i) => `<li data-i="${i}" style="${o.lv === 2 ? 'padding-left:10px;color:#8b98a5' : ''}">${esc(o.t)}</li>`).join('')}</ol>`;
    p.querySelectorAll('li').forEach(li => { li.onclick = () => outline[+li.dataset.i]?.e.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    p.querySelector('[data-a="cp"]').onclick = () => navigator.clipboard.writeText(articleToMarkdown(ed, artTitle())).then(() => toast('已复制 Markdown'), () => toast('复制失败'));
    p.querySelector('[data-a="imp"]').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.md,.markdown,.txt,text/markdown,text/plain';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        const md = await f.text();
        ed.focus();
        const sel = getSelection(), range = document.createRange();
        const blocks = ed.querySelectorAll('[data-block="true"]'); const node = blocks[blocks.length - 1] || ed;
        range.selectNodeContents(node); range.collapse(false); sel.removeAllRanges(); sel.addRange(range);
        await sleep(60);
        convertAndPaste(ed, md); toast('已导入');
      };
      inp.click();
    };
  }
  function articleTick() {
    const ed = cfg.articleHelper ? artEditor() : null;
    if (ed !== artObserved) {
      artObserver?.disconnect(); artObserved = ed;
      if (ed) {
        artObserver = new MutationObserver(() => { scheduleBackup(); clearTimeout(artRenderTimer); artRenderTimer = setTimeout(renderArtPanel, 400); });
        artObserver.observe(ed, { childList: true, subtree: true, characterData: true });
        scheduleBackup();
      }
      renderArtPanel();
    }
  }

  // ---------------- 浮动面板 ----------------
  let pan = null, tab = LS.get('tab', 'clean');
  const TABS = [['clean', '清理'], ['hot', '热帖'], ['profile', '主页'], ['compose', '发帖'], ['ai', 'AI 味'], ['settings', '设置']];
  function openPanel(which) {
    if (which) { tab = which; LS.set('tab', tab); }
    if (!pan) buildPanel(); else refreshPanel();
  }
  function buildPanel() {
    pan = el('div'); pan.id = 'xs-pan';
    const pos = LS.get('pos', { left: 60, top: 80 });
    pan.style.left = Math.min(pos.left, innerWidth - 120) + 'px'; pan.style.top = Math.min(pos.top, innerHeight - 80) + 'px';
    pan.innerHTML = `<div class="xs-hd"><b>X滤</b><span class="xs-sm">v1.6.0</span><button class="xs-x" title="关闭">✕</button></div><div class="xs-tabs">${TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div><div class="xs-bd"></div>`;
    document.body.appendChild(pan);
    pan.querySelector('.xs-x').onclick = () => { pan.remove(); pan = null; };
    pan.querySelectorAll('.xs-tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.t; LS.set('tab', tab); refreshPanel(); }; });
    const hd = pan.querySelector('.xs-hd');
    hd.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.button > 0) return;
      e.preventDefault();
      const sx = e.clientX - pan.offsetLeft, sy = e.clientY - pan.offsetTop;
      try { hd.setPointerCapture(e.pointerId); } catch {}
      const mv = ev => { ev.preventDefault(); pan.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - sx)) + 'px'; pan.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - sy)) + 'px'; };
      const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); try { hd.releasePointerCapture(e.pointerId); } catch {} LS.set('pos', { left: pan.offsetLeft, top: pan.offsetTop }); };
      hd.addEventListener('pointermove', mv, { passive: false }); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    }, { passive: false });
    refreshPanel();
  }
  function refreshPanel() {
    if (!pan) return;
    pan.querySelectorAll('.xs-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const bd = pan.querySelector('.xs-bd');
    const keepScroll = bd.scrollTop;
    try { ({ clean: tabClean, hot: tabHot, profile: tabProfile, compose: tabCompose, ai: tabAi, settings: tabSettings })[tab](bd); }
    catch (e) { bd.textContent = '出错了：' + e.message; console.warn(e); }
    bd.scrollTop = keepScroll;
  }
  const on = (root, sel, ev, fn) => root.querySelectorAll(sel).forEach(n => n.addEventListener(ev, fn));

  // 清理
  function tabClean(bd) {
    const list = [...flagged.values()].filter(x => !blockedSet.has(x.uid)).sort((a, b) => b.at - a.at);
    const pause = LS.get('pause', 0);
    bd.innerHTML = `<div class="xs-note">今日已拉黑 ${todayBlocks().length}/400${pause > Date.now() ? ` · <span class="xs-warn">限流暂停到 ${new Date(pause).toLocaleTimeString()}</span>` : ''} · 社区名单 ${CL ? `v${esc(CL.v)}（${Object.keys(CL.rows).length} 个）` : '未同步'}</div>
<div class="xs-note">本次浏览中打了黄框的账号（${list.length}）。拉黑只在你点击时调用 X 原生接口，批量时每个间隔 2–4 秒，遇到 429 或人机验证立即停止。</div>
${list.length ? `<button class="xs-a red" data-a="all">${batchRunning ? '停止批量拉黑' : '全部拉黑（逐个）'}</button><span class="xs-sm" id="xs-bprog"></span>` : ''}
<div>${list.map(x => `<div class="xs-item"><a href="/${esc(x.sn)}">@${esc(x.sn)}</a> <span class="xs-sm">${esc(x.name)}</span><br><span class="xs-sm">${esc(x.reason)}</span><br><span class="xs-sm">${esc(x.text)}</span><br><button class="xs-a red" data-b="${esc(x.uid)}">拉黑</button><button class="xs-a gray" data-w="${esc(x.uid)}">误报</button></div>`).join('') || '<div class="xs-note">还没有发现可疑账号。</div>'}</div>`;
    on(bd, '[data-b]', 'click', async e => { const b = e.currentTarget; b.disabled = true; try { await block(b.dataset.b); b.textContent = '已拉黑'; schedule(); } catch (err) { b.textContent = err.message; b.disabled = false; } });
    on(bd, '[data-w]', 'click', e => { const w = LS.get('white', []); w.push(e.currentTarget.dataset.w); LS.set('white', w); flagged.delete(e.currentTarget.dataset.w); bumpRev(); refreshPanel(); });
    on(bd, '[data-a="all"]', 'click', () => {
      if (batchRunning) { batchStop = true; return; }
      if (!confirm(`确定逐个拉黑这 ${list.length} 个账号？`)) return;
      blockBatch(list, (n, err) => { const p = document.getElementById('xs-bprog'); if (p) p.textContent = ` 已拉黑 ${n}` + (err ? ` · ${err}` : ''); schedule(); }).then(() => refreshPanel());
      refreshPanel();
    });
  }

  // 热帖（我最近 2 小时刷到的；算法同上游 tweet-stats）
  let hotMembers = new Set();
  function hotItems() {
    const now = Date.now(), items = [];
    for (const t of tweets.values()) {
      if (now - t.lastSeenAt > 2 * 3600e3 || t.isRT) continue;
      const u = users.get(t.uid), age = ageHours(t.created, now), v = tweetVelocity(t);
      const br = u ? breakoutRatio(t.views, u.fol) : null;
      items.push({ t, u, v, age, br, heat: heatScore({ velocityPerHour: v, breakout: br, ageHours: age }), opp: replyOpportunity({ velocityPerHour: v, ageHours: age, replies: t.replies }), viral: viralScore({ views: t.views, likes: t.likes, retweets: t.rts, replies: t.replies, quotes: t.quotes, ageHours: age, followers: u?.fol }) });
    }
    const threshold = hotThreshold(items.map(i => i.v).filter(v => v !== null));
    const excluded = it => isHotListExcluded({ handle: it.u?.sn || '', displayName: it.u?.name, text: it.t.text, sensitive: it.t.sensitive }) || (it.u && spamOf(it.t, it.u, null));
    const hot = items.filter(it => it.heat !== null && it.v !== null && (it.v >= threshold || (hotMembers.has(it.t.id) && it.v >= threshold * HOT_EXIT_RATIO)) && !excluded(it));
    hotMembers = new Set(hot.map(i => i.t.id));
    const s = cfg.hotSort;
    const keyOf = it => (s === 'velocity' ? it.v : s === 'opportunity' ? (it.opp ? it.opp.score : -1) : s === 'recent' ? (it.t.seenAt || 0) : it.heat);
    return { list: hot.filter(it => (s !== 'opportunity' || it.opp) && (s !== 'recent' || it.t.seenAt)).sort((a, b) => keyOf(b) - keyOf(a) || b.heat - a.heat).slice(0, 30), threshold, total: items.length };
  }
  function tabHot(bd) {
    const { list, threshold, total } = hotItems();
    bd.innerHTML = `<div class="xs-note">最近 2 小时刷到 ${total} 条帖子，流速 ≥ ${fmt(threshold)}/h 的算热帖（门槛会按你的圈子自动下调，最低 300/h）。只用页面已加载的数据。</div>
排序 <select id="xs-hs">${[['heat', '热度'], ['velocity', '流速'], ['opportunity', '回复机会'], ['recent', '最近刷到']].map(([k, n]) => `<option value="${k}" ${cfg.hotSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
<ol>${list.map(it => `<li><b>${fmt(it.v)}/h</b> <span class="xs-sm">@${esc(it.u?.sn || '?')} · 预计24h ${fmt(projectedViews(it.t.views, it.age) || 0)} · 爆帖指数 ${it.viral ?? '-'}${it.br !== null && it.br >= 3 ? ' · 破圈×' + fmtX(it.br) : ''}${it.opp ? ` · 回复机会：还剩 ${Math.round(it.opp.hoursLeft)}h，约 ${fmt(it.opp.remainingViews)} 浏览，${it.opp.competition} 条回复` : ''}</span><br><a href="/${esc(it.u?.sn || 'i')}/status/${it.t.id}">${esc((it.t.text || '').slice(0, 90))}</a></li>`).join('') || '<li>最近 2 小时还没刷到够热的帖子</li>'}</ol>`;
    bd.querySelector('#xs-hs').onchange = e => { cfg.hotSort = e.target.value; LS.set('cfg', cfg); refreshPanel(); };
  }

  // 主页
  function tabProfile(bd) {
    const sn = profileHandle();
    if (!sn) { bd.innerHTML = '<div class="xs-note">打开一个博主的主页，这里显示 TA 每条帖子相对 TA 自己中位数的倍数、哪种形式和哪个时段表现最好。往下滚动主页，帖子会自动收进来；也可以点「补全这个博主」。</div>'; return; }
    const S = profileSummary(sn), an = S.an, now = Date.now();
    const posts = S.posts.filter(p => p.kind !== 'reply').map(p => ({ p, s: an?.scores.get(p.postId) })).sort((a, b) => (b.s?.multiple ?? -1) - (a.s?.multiple ?? -1));
    let html = `<div><b>@${esc(sn)}</b> <span class="xs-sm">已收 ${S.count} 条${an?.baseline ? ` · 基线 ${an.baseline.sample} 条满 24 小时的原创/引用 · 中位浏览 ${fmt(an.baseline.medianViews)}${an.outlierRate !== null ? ' · 爆款率 ' + pct(an.outlierRate) : ''}` : ''}</span></div>
<button class="xs-a" data-a="fill">${fill.running ? '停止补全' : '补全这个博主'}</button><span class="xs-sm">${esc(fill.msg)}</span>`;
    if (!an?.baseline) html += `<div class="xs-note">满 24 小时的原创帖子少于 ${PROFILE_MIN_SAMPLE} 条，暂不算倍数。</div>`;
    if (an?.formats.length) html += `<h4>内容形式（中位倍数）</h4>${an.formats.map(f => `${FORMAT_NAMES[f.format]} ×${fmtX(f.medianMultiple)} <span class="xs-sm">${f.count} 条</span>`).join(' · ')}`;
    if (an?.heatmap) {
      const c = an.heatmap.cells, n = an.heatmap.counts;
      html += `<h4>发帖时段（中位倍数，每格 4 小时，本地时间）</h4><table><tr><th></th>${Array.from({ length: 6 }, (_, s) => `<th>${s * 4}</th>`).join('')}</tr>${c.map((row, d) => `<tr><th>${'日一二三四五六'[d]}</th>${row.map((v, s) => `<td title="${n[d][s]} 条" style="background:${v === null ? 'transparent' : `rgba(212,160,23,${Math.min(0.85, 0.12 + Math.log2(1 + v) / 3)})`}">${v === null ? '·' : fmtX(v)}</td>`).join('')}</tr>`).join('')}</table>`;
      const best = bestSlots(c, 2);
      if (best.length) html += `<div class="xs-note">表现最好的时段：${best.map(b => `${SLOT_LABEL(b.slot)} ×${fmtX(b.score)}`).join('、')}</div>`;
    }
    html += `<h4>帖子倍数（按倍数排序，前 60）</h4><ol>${posts.slice(0, 60).map(({ p, s }) => {
      const t = tweets.get(p.postId);
      const m = s && s.multiple !== null ? `${s.estimated ? '≈' : ''}×${fmtX(s.multiple)}` : '-';
      return `<li><b style="color:${s?.multiple >= OUTLIER_MULTIPLE ? '#d4a017' : 'inherit'}">${m}</b> <span class="xs-sm">${fmt(p.views || 0)} 浏览 · ${FORMAT_NAMES[formatOf(p)]}${p.pinned ? ' · 置顶' : ''} · ${p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}</span><br><a href="/${esc(sn)}/status/${p.postId}">${esc((t?.text || '(文本未缓存)').slice(0, 70))}</a></li>`;
    }).join('')}</ol>`;
    bd.innerHTML = html;
    on(bd, '[data-a="fill"]', 'click', () => (fill.running ? fill.stop() : fill.run(sn)));
  }

  // 发帖
  function tabCompose(bd) {
    const s = getSched(), now = Date.now(), ds = getDrafts();
    const sum = capacitySummary(s, occupiedTimes(), now, 7);
    const me = myName();
    const myAn = me ? authorAnalysis(me) : null;
    const rec = myAn?.heatmap ? recommendTimes(myAn.heatmap.cells) : [];
    const backups = LS.get('abk', []);
    const DAYS = '日一二三四五六';
    bd.innerHTML = `<h4>发帖节奏</h4>
<div class="xs-note">在哪些天的哪些时段发、每小时最多几条。按这里生成名额，草稿排进空档。</div>
${s.windows.map((w, i) => `<div class="xs-item" data-w="${i}"><span class="xs-days">${[0, 1, 2, 3, 4, 5, 6].map(d => `<label><input type="checkbox" data-d="${d}" ${w.days.includes(d) ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</span><br>
<input type="time" data-k="start" value="${w.start}"> – <input type="text" data-k="end" value="${w.end}" size="5"> 每小时 <select data-k="perHour">${[1, 2, 3, 4].map(n => `<option ${w.perHour === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 条 <button class="xs-a gray" data-del="${i}">删除</button></div>`).join('')}
<button class="xs-a" data-a="addw">＋时段</button>
<div>相邻至少隔 <select data-g="minGapMinutes">${[0, 10, 15, 30, 60, 120].map(n => `<option ${s.minGapMinutes === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 分钟 · 最早 <select data-g="leadMinutes">${[0, 5, 10, 30, 60].map(n => `<option ${s.leadMinutes === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 分钟后 · 最多排 <select data-g="horizonDays">${[7, 14, 30].map(n => `<option ${s.horizonDays === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 天 · <label><input type="checkbox" data-g="randomize" ${s.randomize ? 'checked' : ''}>分钟随机</label></div>
<button class="xs-a" data-a="savew">保存节奏</button>${rec.length ? `<span class="xs-sm">按你主页的时段表现，推荐 ${rec.join('、')}</span>` : ''}
<h4>每小时容量（未来 7 天：共 ${sum.capacity} 个名额，已排 ${sum.used}，剩 ${sum.free}）</h4>
${sum.days.map(d => `<div class="xs-sm">${dayLabel(d.at, now)}：${d.hours.map(h => `${new Date(h.at).getHours()}时 ${h.used}/${h.capacity}`).join(' · ')}</div>`).join('') || '<div class="xs-note">没有设置时段。</div>'}
<h4>草稿队列（${ds.length}）</h4>
<div class="xs-warn">⚠ 定时发帖只在 x.com 页面开着时生效（任一标签页即可）：到点自动打开发帖框、填入草稿${cfg.fillOnly ? '，由你手动点发帖' : '并点「发帖」'}。页面关着时错过的不会补发，会标成「已错过」。草稿只存在本机 localStorage。</div>
<label><input type="checkbox" id="xs-fo" ${cfg.fillOnly ? 'checked' : ''}>到点只填入，不自动点发帖</label>
<textarea id="xs-dt" placeholder="写一条草稿…"></textarea><span class="xs-sm" id="xs-dl">0/280</span>
<button class="xs-a" data-a="add">加入队列</button><button class="xs-a" data-a="assign">未排的全部排进空档</button>
${ds.map((d, i) => `<div class="xs-item"><div style="white-space:pre-wrap">${esc(d.text.slice(0, 280))}${d.text.length > 280 ? '…' : ''}</div>
<span class="xs-sm">${tweetLength(d.text)}/280 · ${d.at ? (d.missed ? `<span class="xs-warn">已错过 ${slotLabel(d.at, now)}${d.err ? '（' + esc(d.err) + '）' : ''}</span>` : '定时 ' + slotLabel(d.at, now)) : '未排期'}</span><br>
<button class="xs-a" data-f="${i}">填入发帖框</button>${d.at ? `<button class="xs-a gray" data-un="${i}">取消定时</button>` : `<button class="xs-a" data-one="${i}">排进下一个空档</button>`}<button class="xs-a gray" data-up="${i}">↑</button><button class="xs-a gray" data-dn="${i}">↓</button><button class="xs-a gray" data-ed="${i}">编辑</button><button class="xs-a red" data-rm="${i}">删除</button></div>`).join('')}
<h4>文章本机备份（${backups.length}）</h4>
<div class="xs-note">在 X 文章编辑器里写作时，标题和正文（转成 Markdown）每 5 秒存一次，每篇留 5 个版本。在编辑器里直接粘贴 Markdown 会自动转换格式。<label><input type="checkbox" id="xs-ah" ${cfg.articleHelper ? 'checked' : ''}>启用文章编辑增强</label></div>
${backups.map((b, i) => `<div class="xs-item"><b>${esc(b.versions[0].title || '(无标题)')}</b> <span class="xs-sm">${new Date(b.versions[0].savedAt).toLocaleString()} · ${b.versions.length} 版</span><br>${b.versions.map((v, j) => `<button class="xs-a" data-bk="${i}:${j}">复制版本 ${j + 1}</button>`).join('')}<button class="xs-a red" data-bd="${i}">删除</button></div>`).join('')}`;
    const ta = bd.querySelector('#xs-dt'), dl = bd.querySelector('#xs-dl');
    ta.oninput = () => { const n = tweetLength(ta.value); dl.textContent = `${n}/280`; dl.style.color = n > 280 ? '#f4212e' : ''; };
    const readWindows = () => [...bd.querySelectorAll('[data-w]')].map((row, i) => ({ id: s.windows[i].id, days: [...row.querySelectorAll('[data-d]')].filter(c => c.checked).map(c => +c.dataset.d), start: row.querySelector('[data-k="start"]').value, end: row.querySelector('[data-k="end"]').value.trim(), perHour: +row.querySelector('[data-k="perHour"]').value }));
    const saveSched = windows => {
      const g = k => bd.querySelector(`[data-g="${k}"]`);
      LS.set('sched', normalizeSchedule({ windows, minGapMinutes: +g('minGapMinutes').value, leadMinutes: +g('leadMinutes').value, horizonDays: +g('horizonDays').value, randomize: g('randomize').checked }));
      refreshPanel();
    };
    on(bd, '[data-a="savew"]', 'click', () => { saveSched(readWindows()); toast('节奏已保存'); });
    on(bd, '[data-a="addw"]', 'click', () => saveSched([...readWindows(), { id: 'w' + Date.now().toString(36), days: [0, 1, 2, 3, 4, 5, 6], start: '20:00', end: '21:00', perHour: 1 }]));
    on(bd, '[data-del]', 'click', e => saveSched(readWindows().filter((_, i) => i !== +e.currentTarget.dataset.del)));
    on(bd, '[data-a="add"]', 'click', () => { addDraft(ta.value); });
    on(bd, '[data-a="assign"]', 'click', () => { const r = assignAll(); toast(r.assigned < r.wanted ? `排了 ${r.assigned}/${r.wanted} 条，时段名额不够` : `排了 ${r.assigned} 条`); });
    bd.querySelector('#xs-fo').onchange = e => { cfg.fillOnly = e.target.checked; LS.set('cfg', cfg); refreshPanel(); };
    bd.querySelector('#xs-ah').onchange = e => { cfg.articleHelper = e.target.checked; LS.set('cfg', cfg); articleTick(); };
    const mut = fn => e => { const list = getDrafts(); fn(list, +Object.values(e.currentTarget.dataset)[0]); saveDrafts(list); };
    on(bd, '[data-rm]', 'click', mut((l, i) => l.splice(i, 1)));
    on(bd, '[data-up]', 'click', mut((l, i) => { if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; }));
    on(bd, '[data-dn]', 'click', mut((l, i) => { if (i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]]; }));
    on(bd, '[data-un]', 'click', mut((l, i) => { delete l[i].at; delete l[i].missed; delete l[i].err; }));
    on(bd, '[data-one]', 'click', mut((l, i) => { const at = nextFreeSlots(getSched(), occupiedTimes(l[i].id), Date.now(), 1)[0]; if (at) l[i].at = at; else toast('设置的时段里没有空档了'); }));
    on(bd, '[data-ed]', 'click', mut((l, i) => { const t = prompt('编辑草稿', l[i].text); if (t !== null && t.trim()) l[i].text = t.trim(); }));
    on(bd, '[data-f]', 'click', async e => { const d = getDrafts()[+e.currentTarget.dataset.f]; if (!d) return; const r = await fillComposer(d.text, false); if (r !== 'filled') toast(r); });
    on(bd, '[data-bk]', 'click', e => { const [i, j] = e.currentTarget.dataset.bk.split(':').map(Number); const v = LS.get('abk', [])[i]?.versions[j]; if (v) navigator.clipboard.writeText((v.title ? `# ${v.title}\n\n` : '') + v.markdown).then(() => toast('已复制 Markdown')); });
    on(bd, '[data-bd]', 'click', e => { const l = LS.get('abk', []); l.splice(+e.currentTarget.dataset.bd, 1); LS.set('abk', l); refreshPanel(); });
  }

  // AI 味
  function tabAi(bd) {
    const sn = profileHandle(), all = aiResults();
    const cur = sn ? all[sn.toLowerCase()] : null;
    const recent = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
    const color = t => ({ ai: '#ff4d6d', mixed: '#ffb020', human: '#22d39b' }[t] || '#8b98a5');
    bd.innerHTML = `<div class="xs-note">只在你点击时检测：打开对方的「回复」页，读最近 10 条回复（同一原帖只取一条、至少回给 4 个不同的人），必要时自动向下滚动加载；全部在本机计算，不上传、不投票。</div>
<div class="xs-warn">说明：原项目的打分来自其服务端大模型；这里把同一份「AI 套路」清单做成本地特征（工整完整句、先肯定再升华的固定骨架、以提问结尾、长度均匀、少短句、回复间隔机械，口语毛边往真人方向扣分），再套用原项目的判定阈值和档位。结果只作参考。</div>
${sn ? `<button class="xs-a" data-a="go">${aiRun.running ? '停止检测' : `检测 @${esc(sn)} 的 AI 味`}</button>` : '<div class="xs-note">先打开一个账号的主页。</div>'}
<div class="xs-sm">${esc(aiRun.msg)}</div>
${cur ? `<div class="xs-item"><div style="font-size:22px;font-weight:700;color:${color(cur.tone)}">AI 味 ${cur.percent}% · ${esc(cur.level)}</div><div>${esc(cur.roast)}</div>
<div class="xs-sm">基于 ${cur.n} 条回复 · ≤90 秒间隔占比 ${pct(cur.rhythm.fast)} · ≤6 字短回复 ${pct(cur.rhythm.short)} · 长度变异系数 ${cur.rhythm.cv.toFixed(2)}</div>
<div class="xs-sm">特征：固定骨架 ${pct(cur.features.skeleton)} · 提问结尾 ${pct(cur.features.question)} · 工整完整句 ${pct(cur.features.complete)} · 口语毛边 ${pct(cur.features.casual)}</div>
<details><summary class="xs-sm">看用到的回复</summary><ol>${(cur.sample || []).map(r => `<li>${esc(r.text)}${r.parent ? `<br><span class="xs-sm">↳ 回复：${esc(r.parent)}</span>` : ''}</li>`).join('')}</ol></details></div>` : ''}
<h4>检测过的账号</h4>${recent.map(([h, r]) => `<div class="xs-sm"><a href="/${esc(h)}">@${esc(h)}</a> <b style="color:${color(r.tone)}">${r.verdict === 'insufficient' ? '证据不足' : r.percent + '%'}</b> ${esc(r.level)} · ${new Date(r.at).toLocaleDateString()}</div>`).join('') || '<div class="xs-note">还没有。</div>'}
${recent.length ? '<button class="xs-a gray" data-a="clr">清空记录</button>' : ''}`;
    on(bd, '[data-a="go"]', 'click', () => startAiCheck(sn));
    on(bd, '[data-a="clr"]', 'click', () => { LS.set('ai', {}); bumpRev(); refreshPanel(); });
  }

  // 设置
  function tabSettings(bd) {
    const kst = LS.get('kpst', {}), cst = LS.get('clst', {});
    const gmOk = typeof GM_xmlhttpRequest === 'function';
    bd.innerHTML = `<h4>词库（命中只打黄框，不会自动拉黑）</h4>
${PACK.packs.map(p => `<label><input type="checkbox" data-p="${esc(p.id)}" ${cfg.packs[p.id] ? 'checked' : ''}> ${esc(p.name)} <span class="xs-sm">${p.rules.length} 条</span></label><br>`).join('')}
<div class="xs-sm">词库版本 ${esc(PACK.v)}（${PACK.builtin ? '内置' : '已在线更新'}）${kst.at ? ` · 上次检查 ${new Date(kst.at).toLocaleString()}${kst.ok ? '' : ' · 失败：' + esc(kst.err) + '，已用内置词库'}` : ''}</div>
<button class="xs-a" data-a="kp">检查词库更新</button>
<h4>自定义关键词（一行一个，最多 80 个）</h4><textarea id="xs-kw"></textarea><button class="xs-a" data-a="kw">保存</button>
<h4>社区黑名单（只读）</h4>
<label><input type="checkbox" id="xs-cl" ${cfg.community ? 'checked' : ''}> 用公开社区黑名单标黄框（每 3 小时拉一次增量，只下载、不上传）</label>
<div class="xs-sm">${CL ? `版本 ${esc(CL.v)} · ${Object.keys(CL.rows).length} 个账号 · 白名单 ${WHITE.size}` : '尚未同步'}${cst.at ? ` · 上次 ${new Date(cst.at).toLocaleString()}${cst.ok ? '' : ' · 失败：' + esc(cst.err) + '（继续用本地缓存）'}` : ''}</div>
<button class="xs-a" data-a="cl">立即同步</button>
${gmOk ? '' : '<div class="xs-warn">当前脚本管理器没提供 GM_xmlhttpRequest，在线词库和社区名单不可用，已降级为内置词库。</div>'}
<h4>检测强度</h4>
<label><input type="radio" name="xs-st" value="0" ${cfg.deepClean ? '' : 'checked'}> 标准</label>
<label><input type="radio" name="xs-st" value="1" ${cfg.deepClean ? 'checked' : ''}> 大扫除（额外用社区话术指纹 / SimHash 变体匹配，标得更多也更容易误标）</label>
<h4>其他</h4>
<label><input type="checkbox" id="xs-sf" ${cfg.skipFollowing ? 'checked' : ''}> 不给我关注的人打框</label><br>
<label><input type="checkbox" id="xs-bg" ${cfg.badges ? 'checked' : ''}> 在帖子上显示量级 / 流速 / 破圈 / 倍数</label><br>
<label><input type="checkbox" id="xs-ad" ${cfg.hideAds ? 'checked' : ''}> 隐藏时间线和评论区的官方广告（推广帖）</label> <span class="xs-sm">本次已隐藏 ${adHidden} 条</span><br>
<label><input type="checkbox" id="xs-mk" ${cfg.hideMarketing ? 'checked' : ''}> 隐藏营销号引流帖（加微信 / 刷单兼职 / 博彩 / 带单 / 卖号等，组合判定防误伤）</label><br>
<label><input type="checkbox" id="xs-fs" ${cfg.foldSpam ? 'checked' : ''}> 折叠评论区里打黄框的引流 / 广告回复（保留黄条，可点展开）</label><br>
<label><input type="checkbox" id="xs-fa" ${cfg.foldAi ? 'checked' : ''}> 折叠评论区里疑似 AI 生成的回复（本地规则判断，可展开 / 标误报）</label> <span class="xs-sm">本次已折叠 ${aiFoldedIds.size} 条</span><br>
<label class="xs-sm">AI 评论判定 <select id="xs-at"><option value="0.5" ${cfg.aiThreshold == 0.5 ? 'selected' : ''}>宽松（折得多）</option><option value="0.6" ${cfg.aiThreshold == 0.6 ? 'selected' : ''}>默认</option><option value="0.75" ${cfg.aiThreshold == 0.75 ? 'selected' : ''}>严格（只折很像的）</option></select></label><br>
<div class="xs-sm">误报白名单 ${LS.get('white', []).length} 个 · 今日已拉黑 ${todayBlocks().length}/400</div><button class="xs-a gray" data-a="wc">清空误报白名单</button>
<h4>关于</h4><div class="xs-note">X滤：只读 X 已返回的数据，除你点击的功能外不滚动、不额外请求 X、不上传任何内容。检测与指标算法移植自 MIT 开源项目 github.com/realchendahuang/feedsieve，本脚本与原项目及其作者无关联。</div>`;
    bd.querySelector('#xs-kw').value = LS.get('custom', []).join('\n');
    on(bd, '[data-p]', 'change', e => { cfg.packs[e.currentTarget.dataset.p] = e.currentTarget.checked; saveCfg(); rebuildKeywords(); bumpRev(); });
    on(bd, '[data-a="kw"]', 'click', () => { LS.set('custom', bd.querySelector('#xs-kw').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 80)); rebuildKeywords(); bumpRev(); toast('已保存'); });
    on(bd, '[data-a="kp"]', 'click', async () => { toast('正在检查…'); await syncKeywordPack(true); refreshPanel(); });
    on(bd, '[data-a="cl"]', 'click', async () => { toast('正在同步社区名单…'); await syncCommunity(true); refreshPanel(); });
    bd.querySelector('#xs-cl').onchange = e => { cfg.community = e.target.checked; saveCfg(); if (cfg.community) syncCommunity(false); };
    on(bd, 'input[name="xs-st"]', 'change', e => { cfg.deepClean = e.currentTarget.value === '1'; saveCfg(); });
    bd.querySelector('#xs-sf').onchange = e => { cfg.skipFollowing = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-bg').onchange = e => { cfg.badges = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-ad').onchange = e => { cfg.hideAds = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-mk').onchange = e => { cfg.hideMarketing = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-fs').onchange = e => { cfg.foldSpam = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-fa').onchange = e => { cfg.foldAi = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-at').onchange = e => { cfg.aiThreshold = +e.target.value; saveCfg(); };
    on(bd, '[data-a="wc"]', 'click', () => { LS.set('white', []); bumpRev(); refreshPanel(); });
  }

  // ---------------- 启动 ----------------
  function ui() {
    const st = el('style'); st.textContent = css; document.head.appendChild(st);
    const toggle = () => { if (pan) { pan.remove(); pan = null; } else openPanel(); };
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('打开 / 关闭 X滤 面板', toggle); } catch {}
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('paste', onArticlePaste, true);
    document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'KeyV') plainUntil = Date.now() + 1000; }, true);
    document.addEventListener('input', e => { if (cfg.articleHelper && e.target?.matches?.(TITLE_SEL)) scheduleBackup(); }, true);
    setInterval(() => { schedulerTick(); aiAutostart(); if (pan && (tab === 'hot' || tab === 'clean') && !pan.matches(':hover')) refreshPanel(); }, 15000);
    setInterval(aiAutostart, 1500);
    setInterval(() => { if (!document.hidden) { syncCommunity(false); syncKeywordPack(false); } }, 10 * 60e3);
    setTimeout(() => { syncKeywordPack(false); syncCommunity(false); schedulerTick(); }, 8000);
    render();
  }
  if (document.body) ui(); else document.addEventListener('DOMContentLoaded', ui);

  // ======================================================================
  // 合并模块：X广告过滤 1.1.0（2027-01-02 并入 X滤 1.6.0，独立版 xads 仍在线）。
  // 广告信号与上面时间线广告互为兜底（接口推广标记 / 标签 / 披露行 / 蛮力扫描），
  // 新增营销号引流帖组合判定与矩阵复制文案判定。独立 IIFE 隔离同名函数。
  // ======================================================================
  try {
(() => {
  'use strict';
  // 1.0.3 防御重写：1.0.2 在用户手机上完全不拦。怀疑 @inject-into page + @sandbox 在手机脚本
  // 管理器下整段不跑、GM 持久化开关被存成「关」、document-start 时 head/documentElement 为空
  // 抛错中断。这一版：去掉 inject-into/sandbox、开关不持久化（每次加载默认开）、所有 GM/unsafeWindow
  // 用法包 try、初始化可重试、隐藏同时写内联样式、再加一层不依赖 article 选择器的蛮力文本扫描。
  // 开关接 X滤 设置：cfg.hideAds / cfg.hideMarketing（设置面板改，1 秒内生效；关掉会放出已隐藏的）
  const adOn = () => cfg.hideAds !== false;
  const mktOn = () => cfg.hideMarketing !== false;
  function unhide(sel) {
    document.querySelectorAll(sel).forEach(e => {
      e.classList.remove('xab-hide');
      try { e.removeAttribute('data-xab-reason'); } catch {}
      try { e.style.removeProperty('display'); } catch {}
    });
  }

  function ensureStyle() {
    try {
      if (document.querySelector('style[data-xab]')) return;
      const host = document.head || document.documentElement || document.body;
      if (!host) return;
      const st = document.createElement('style');
      st.setAttribute('data-xab', '1');
      st.textContent = '.xab-hide{display:none!important}';
      host.appendChild(st);
    } catch {}
  }
  function hide(el, reason) {
    if (!el || el === document.body || el === document.documentElement) return;
    try { el.classList.add('xab-hide'); } catch {}
    try { el.setAttribute('data-xab-reason', reason || 'ad'); } catch {}
    try { el.style.setProperty('display', 'none', 'important'); } catch {}
  }
  // 版本标记：每页只出现一次、显示 3 秒自动消失（确认脚本在跑+跑的是哪版，不常驻挡页面）
  let markerDone = false;
  function ensureMarker() {
    if (markerDone || !document.body) return;
    markerDone = true;
    try {
      const m = document.createElement('div');
      m.setAttribute('data-xab-marker', '1.6.0');
      m.textContent = 'X滤 v1.6.0';
      m.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:rgba(0,0,0,.72);color:#fff;font-size:12px;padding:4px 8px;border-radius:8px;pointer-events:none';
      document.body.appendChild(m);
      setTimeout(() => { try { m.remove(); } catch {} }, 3000);
    } catch {}
  }

  // ---------- 信号 1：接口数据里的推广标记（钩子失败不影响 DOM 扫描） ----------
  const adIds = new Set();
  function markAd(o, d) {
    if (!o || typeof o !== 'object' || d > 30) return;
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string') {
      adIds.add(o.rest_id);
      if (adIds.size > 3000) adIds.delete(adIds.values().next().value);
    }
    for (const k in o) markAd(o[k], d + 1);
  }
  function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 80) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    if (o.promotedMetadata || o.promoted_metadata || o.promotedContent ||
        (typeof o.entryId === 'string' && /promoted|-ad-|^ad-/i.test(o.entryId)) ||
        (typeof o.__typename === 'string' && /Promoted/i.test(o.__typename))) markAd(o, 0);
    for (const k in o) walk(o[k], depth + 1);
  }
  function onData(url, data) {
    if (!/\/graphql\//.test(url)) return;
    try { walk(typeof data === 'string' ? JSON.parse(data) : data, 0); scan(); } catch {}
  }
  try {
    const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
    const XO = W.XMLHttpRequest.prototype.open;
    W.XMLHttpRequest.prototype.open = function (m, u) {
      try {
        this.addEventListener('load', () => {
          try {
            if (this.responseType === '' || this.responseType === 'text') onData(String(u), this.responseText);
            else if (this.responseType === 'json') onData(String(u), this.response);
          } catch {}
        });
      } catch {}
      return XO.apply(this, arguments);
    };
    const F = W.fetch;
    W.fetch = function (...a) {
      const p = F.apply(this, a);
      try {
        const u = String((a[0] && a[0].url) || a[0]);
        if (/\/graphql\//.test(u)) p.then(r => { try { r.clone().text().then(t => onData(u, t)).catch(() => {}); } catch {} }).catch(() => {});
      } catch {}
      return p;
    };
  } catch {}

  // ---------- 信号 2/3：广告标签与披露行 ----------
  const AD_LABEL = /^(Ad|Ads|Promoted|広告|プロモーション|广告|推广|已推广|廣告|推廣|已推廣|광고)$/;
  const DOMAIN = String.raw`(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+`;
  const AD_FROM = new RegExp(String.raw`(?:来自|來自)\s*${DOMAIN}\s*的(?:广告|廣告)|\bAd from\s+${DOMAIN}`, 'i');
  const AD_FROM_EXACT = new RegExp(String.raw`^(?:来自|來自)\s*${DOMAIN}\s*的(?:广告|廣告)$|^Ad from\s+${DOMAIN}$`, 'i');
  const stripZW = s => (s || '').replace(/[​-‏⁠﻿]/g, '');
  function adLabelIn(a) {
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = stripZW(t.nodeValue).replace(/[·•]/g, '').trim();
      if (!tx || tx.length > 6 || !AD_LABEL.test(tx)) continue;
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      return true;
    }
    return false;
  }
  function textOutsideBody(a) {
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    let s = '';
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      s += t.nodeValue;
    }
    return stripZW(s);
  }
  function adFromIn(a) {
    if (AD_FROM.test(textOutsideBody(a))) return true;
    for (const el of a.querySelectorAll('*')) {
      const tx = stripZW(el.textContent || '').trim();
      if (tx.length <= 80 && AD_FROM_EXACT.test(tx)) return true;
    }
    return false;
  }
  function isAdArticle(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) {
      const m = (l.getAttribute('href') || '').match(/status\/(\d+)/);
      if (m && adIds.has(m[1])) return true;
    }
    if (adLabelIn(a)) return true;
    if (adFromIn(a)) return true;
    if (a.querySelector('time')) return false;
    if (AD_FROM.test(stripZW(a.textContent)) && a.querySelector('[data-testid="User-Name"]')) return true;
    if (a.querySelector('[data-testid="placementTracking"]') && a.querySelector('[data-testid="User-Name"]')) return true;
    return !!a.querySelector('[data-testid="User-Name"]') && !!a.querySelector('[data-testid="caret"]') && (a.textContent || '').length > 20;
  }

  // ---------- 信号 4：营销号引流帖（组合打分，单个弱词不隐藏，防误伤正常讨论） ----------
  // 强信号 3 分（任一命中即隐藏，长文/反诈讨论除外）；中信号 2 分；弱信号各 1 分；满 3 分隐藏。
  const MKT_STRONG = [
    /(?:加|私信|联系|扫码|添加).{0,6}(?:微信|vx|v信|qq|电报|telegram|whatsapp)/i,
    /(?:微信号|vx|v信|qq群|电报群|飞机群)\s*[:：]/i,
    /(?:t\.me|wa\.me)\//i,
    /日赚|月入过万|躺赚|稳赚不赔|刷单|兼职.{0,8}(?:日结|赚钱|招人|在家做)|招代理|代理加盟|招商加盟/,
    /带单|喊单|跟单赚钱|保证收益|保本高息|合约跟单/,
    /(?:免费领取|点击.{0,6}领取|私信领取).{0,10}(?:红包|现金|空投|福利|资料|课程)?/,
    /博彩|网赌|赌场优惠|上分下分|菠菜平台/,
    /约炮|同城约|附近妹妹|福利姬|裸聊/,
    /(?:出售|出).{0,6}(?:飞机号|电报号|推特号|老号|账号)|卖号|接码平台|代刷|刷粉|买粉|涨粉服务|代投广告/,
    /连接钱包.{0,6}领取|空投领取|claim\s+(?:your\s+)?(?:airdrop|free)|connect\s+(?:your\s+)?wallet\s+to\s+claim|guaranteed\s+profit|dm\s+me\s+to\s+earn/i,
  ];
  const MKT_MID = [
    /私信我|评论区扣\s*1|扣\s*1\s*领取|进群领取|扫码加入|名额有限.{0,10}(?:报名|私信|抢)/,
    /限时优惠.{0,12}(?:私信|点击|链接|下单)|副业赚钱|创业项目.{0,8}(?:加盟|代理|私信)/,
  ];
  const MKT_NAME = /营销|推广|赚钱|兼职|博彩|代理加盟|引流|带单|空投领取|刷单|卖号/;
  const MKT_WEAK_WORD = /优惠|折扣|限时|免费|赚钱|副业|课程报名|名额有限/;
  // 反诈/新闻/讨论语境：没有联系方式引流时不隐藏，避免误伤曝光帖
  const MKT_GUARD = /警惕|防范|诈骗曝光|被骗|警方|揭秘|套路曝光|不要相信|谨防/;
  // 矩阵号复制文案：同一正文被 >=3 条不同帖子、>=2 个账号发过，视为营销矩阵
  const copySeen = new Map();
  function authorOf(a) {
    try {
      const u = a.querySelector('[data-testid="User-Name"] a[href^="/"]');
      const h = u && (u.getAttribute('href') || '').split('/')[1];
      return h || '';
    } catch { return ''; }
  }
  function statusOf(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) {
      const m = (l.getAttribute('href') || '').match(/status\/(\d+)/);
      if (m) return m[1];
    }
    return '';
  }
  function isCopyMatrix(a, body) {
    const fp = body.replace(/\s+/g, '').slice(0, 200);
    if (fp.length < 20) return false;
    const sid = statusOf(a); if (!sid) return false;
    let m = copySeen.get(fp);
    if (!m) { m = new Map(); copySeen.set(fp, m); if (copySeen.size > 500) copySeen.delete(copySeen.keys().next().value); }
    m.set(sid, authorOf(a));
    if (m.size < 3) return false;
    return new Set(m.values()).size >= 2;
  }
  function isMarketingArticle(a) {
    const bodyEl = a.querySelector('[data-testid="tweetText"]');
    if (!bodyEl) return false;
    const body = stripZW(bodyEl.textContent || '').trim();
    if (body.length < 4) return false;
    const nameEl = a.querySelector('[data-testid="User-Name"]');
    const name = nameEl ? stripZW(nameEl.textContent || '') : '';
    let strong = 0;
    for (const re of MKT_STRONG) if (re.test(body)) strong++;
    const hasContact = MKT_STRONG[0].test(body) || MKT_STRONG[1].test(body) || MKT_STRONG[2].test(body);
    if (MKT_GUARD.test(body) && !hasContact) return false;
    if (body.length > 800 && strong < 2) return false; // 长文讨论不因单个词误伤
    let score = strong * 3;
    for (const re of MKT_MID) if (re.test(body)) score += 2;
    if (MKT_NAME.test(name)) score += 1;
    if (/https?:\/\/|t\.co\/|[a-z0-9-]+\.(?:com|cn|net|io|xyz|top|vip|cc|me)\b/i.test(body)) score += 1;
    if ((body.match(/#/g) || []).length >= 4) score += 1;
    if ((body.match(/@/g) || []).length >= 3) score += 1;
    if (MKT_WEAK_WORD.test(body)) score += 1;
    const copy = isCopyMatrix(a, body);
    return score >= 3 || copy;
  }

  // ---------- 蛮力兜底：不依赖 article/cell 选择器 ----------
  // 遍历全部文本节点，凡「的广告/Ad from」字样，向上找整体文本恰为披露行的祖先元素，
  // 再向上找帖子容器隐藏。防误伤：披露行在正文容器内且容器有 time（普通帖引用）则跳过。
  function containerOf(el) {
    try {
      const c = el.closest('article, [data-testid="cellInnerDiv"]');
      if (c) return c;
    } catch {}
    let cur = el.parentElement, best = null;
    for (let i = 0; i < 14 && cur && cur !== document.body; i++) {
      const len = (cur.textContent || '').length;
      if (len > 6000) break;
      if (cur.querySelector && cur.querySelector('[data-testid="User-Name"], [data-testid="caret"]')) { best = cur; break; }
      cur = cur.parentElement;
    }
    return best || (el.parentElement && el.parentElement.parentElement) || el.parentElement;
  }
  function bruteScan() {
    if (!document.body) return;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hits = [];
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = stripZW(t.nodeValue || '');
      if (!/(?:的(?:广告|廣告)|Ad from)/.test(tx)) continue;
      let el = t.parentElement, found = null;
      for (let i = 0; i < 8 && el; i++) {
        const et = stripZW(el.textContent || '').trim();
        if (et.length <= 80 && AD_FROM_EXACT.test(et)) { found = el; break; }
        if (et.length > 160) break;
        el = el.parentElement;
      }
      if (found) hits.push(found);
    }
    for (const found of hits) {
      const cell = containerOf(found);
      if (!cell || cell.classList.contains('xab-hide')) continue;
      const inBody = found.closest && found.closest('[data-testid="tweetText"], [data-testid="UserDescription"]');
      if (inBody && cell.querySelector && cell.querySelector('time')) continue; // 普通帖正文引用
      hide(cell);
    }
  }

  // ---------- 扫描 ----------
  function scan() {
    if (!document.body) return;
    ensureStyle();
    ensureMarker();
    if (!adOn()) unhide('[data-xab-reason="ad"]');
    if (!mktOn()) unhide('[data-xab-reason="mkt"]');
    if (!adOn() && !mktOn()) return;
    try {
      const arts = document.querySelectorAll('article, [data-testid="cellInnerDiv"]');
      for (const a of arts) {
        if (a.classList.contains('xab-hide')) continue;
        try {
          const isCellOnly = a.getAttribute('data-testid') === 'cellInnerDiv' && !a.querySelector('article');
          const ad = adOn() && (isCellOnly ? (adLabelIn(a) || adFromIn(a)) : isAdArticle(a));
          if (ad) { hide(a.closest('[data-testid="cellInnerDiv"]') || a, 'ad'); continue; }
          if (mktOn() && !isCellOnly && a.tagName === 'ARTICLE' && isMarketingArticle(a)) {
            hide(a.closest('[data-testid="cellInnerDiv"]') || a, 'mkt');
          }
        } catch {}
      }
    } catch {}
    if (adOn()) { try { bruteScan(); } catch {} }
  }
  let timer = 0;
  function schedule() { if (timer) return; timer = setTimeout(() => { timer = 0; scan(); }, 200); }
  function init() {
    ensureStyle();
    try {
      const root = document.documentElement || document.body;
      if (root) new MutationObserver(schedule).observe(root, { childList: true, subtree: true });
    } catch {}
    scan();
  }
  try { setInterval(scan, 1000); } catch {}
  if (document.readyState === 'loading') {
    try { document.addEventListener('DOMContentLoaded', init); } catch {}
    // document-start 时 DOM 还没长出来，轮询等 body 出现再初始化（observer 挂不上也不怕，有 1 秒定时扫描）
    const wait = setInterval(() => { if (document.body) { clearInterval(wait); init(); } }, 200);
    setTimeout(() => clearInterval(wait), 30000);
  } else init();
})();
  } catch (e) { try { console.warn('[X滤] 广告/营销过滤模块启动失败', e); } catch {} }
