  // ======================================================================
  // 纯函数库：指标 / 检测 / Markdown / 发帖节奏 / AI 味。
  // 算法移植自开源项目 github.com/realchendahuang/feedsieve（MIT License，
  // Copyright (c) 2026 FeedSieve contributors）。此处不依赖 DOM，可在 node 里测试。
  // ======================================================================

  // ---------------- 指标（packages/metrics） ----------------
  const HOUR_MS = 3600e3, DAY_MS = 864e5, MINUTE_MS = 60e3;
  const MCFG = {
    velocityMaxAgeHours: 48, velocityMinGapMs: 10 * 60e3, decayHalfLifeHours: 8, decayFloorHours: 0.5,
    projectionWindowHours: 24, velocityShowAtLeast: 10, velocityHotPerHour: 1000, velocityRocketPerHour: 10000,
    breakoutMinFollowers: 100, breakoutShowAtLeast: 3, heatDecayHours: 12, heatDecayPower: 1.5,
    heatBreakoutWeight: 0.5, heatBreakoutLogCap: 2,
    engagementWeights: { like: 0.66, reply: 5, retweet: 1, quote: 5 },
    viralCaps: { projectedViews: 1e6, weightedEngagement: 0.05, breakout: 10 },
    viralWeights: { projectedViews: 45, weightedEngagement: 35, breakout: 20 },
    replyWindowHours: 24, replyCompetitionSmoothing: 20,
    coldStartFollowerCap: 50000, coldStartMaxAgeHours: 2, coldStartImpressions: 200,
    tierFollowerFloors: [100, 1e3, 5e3, 1e4, 3e4, 1e5, 3e5, 1e6, 5e6],
  };
  const isCount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const LAMBDA = Math.LN2 / MCFG.decayHalfLifeHours;
  function ageHours(createdAt, now) {
    if (!isCount(createdAt) || !Number.isFinite(now) || now < createdAt) return null;
    return (now - createdAt) / HOUR_MS;
  }
  const elapsedShare = age => 1 - Math.exp(-LAMBDA * Math.max(age, MCFG.decayFloorHours));
  function projectedViews(views, age) {
    if (!isCount(views) || age === null || age === undefined) return null;
    if (age >= MCFG.projectionWindowHours) return views;
    const sat = 1 - Math.exp(-LAMBDA * MCFG.projectionWindowHours);
    return Math.max(views, (views * sat) / elapsedShare(age));
  }
  /** 当前流速（浏览/小时）：有间隔够长的前一次观测用差分，否则按衰减模型 V'(t)。 */
  function velocityPerHour({ createdAt, views, now, previous }) {
    const age = ageHours(createdAt, now);
    if (age === null || !isCount(views) || age > MCFG.velocityMaxAgeHours) return null;
    if (previous && isCount(previous.views) && isCount(previous.at) &&
        now - previous.at >= MCFG.velocityMinGapMs && views >= previous.views)
      return (views - previous.views) / ((now - previous.at) / HOUR_MS);
    const t = Math.max(age, MCFG.decayFloorHours);
    const total = views / elapsedShare(age);
    return total * LAMBDA * Math.exp(-LAMBDA * t);
  }
  function velocityLevel(v) {
    if (v === null || v === undefined) return 'none';
    return v >= MCFG.velocityRocketPerHour ? 'rocket' : v >= MCFG.velocityHotPerHour ? 'hot' : 'none';
  }
  function breakoutRatio(views, followers) {
    if (!isCount(views) || !isCount(followers)) return null;
    return views / Math.max(followers, MCFG.breakoutMinFollowers);
  }
  function engagementRate(p) {
    if (!isCount(p.views) || p.views === 0) return null;
    const w = MCFG.engagementWeights, n = v => (isCount(v) ? v : 0);
    return (w.like * n(p.likes) + w.reply * n(p.replies) + w.retweet * n(p.retweets) + w.quote * n(p.quotes)) / p.views;
  }
  function heatScore({ velocityPerHour: v, breakout, ageHours: age }) {
    if (v === null || v === undefined || age === null || age === undefined) return null;
    const vt = Math.log10(1 + Math.max(0, v));
    const bt = 1 + MCFG.heatBreakoutWeight * Math.min(Math.log10(1 + Math.max(0, breakout || 0)), MCFG.heatBreakoutLogCap);
    const decay = 1 / Math.pow(1 + Math.max(0, age) / MCFG.heatDecayHours, MCFG.heatDecayPower);
    return vt * bt * decay;
  }
  function viralScore(p) {
    if (!isCount(p.views) || p.views === 0) return null;
    const caps = MCFG.viralCaps, w = MCFG.viralWeights, clamp = x => Math.min(Math.max(x, 0), 1);
    const proj = projectedViews(p.views, p.ageHours) ?? p.views;
    const vp = clamp((Math.log10(Math.max(proj, 1)) - 3) / (Math.log10(caps.projectedViews) - 3));
    const ep = clamp((engagementRate(p) ?? 0) / caps.weightedEngagement);
    const b = breakoutRatio(p.views, p.followers);
    const bp = b === null ? 0 : clamp(b / caps.breakout);
    return Math.min(100, Math.round(vp * w.projectedViews + ep * w.weightedEngagement + bp * w.breakout));
  }
  function replyOpportunity({ velocityPerHour: v, ageHours: age, replies }) {
    if (v === null || v === undefined || age === null || age === undefined) return null;
    const hoursLeft = MCFG.replyWindowHours - age;
    if (hoursLeft <= 0) return null;
    const remainingViews = (Math.max(0, v) / LAMBDA) * (1 - Math.exp(-LAMBDA * hoursLeft));
    const competition = isCount(replies) ? replies : 0;
    return { hoursLeft, remainingViews, competition, score: remainingViews / (competition + MCFG.replyCompetitionSmoothing) };
  }
  function isColdStartWindow({ followers, ageHours: age, views }) {
    return isCount(followers) && followers <= MCFG.coldStartFollowerCap && age !== null && age !== undefined &&
      age <= MCFG.coldStartMaxAgeHours && isCount(views) && views < MCFG.coldStartImpressions;
  }
  const TIER_NAMES = ['', '微光', '新芽', '新锐', '星火', '人气', '达人', '知名', '影响力', '头部', '顶流'];
  function accountTier(followers) {
    if (!isCount(followers)) return null;
    let t = 1;
    for (const f of MCFG.tierFollowerFloors) if (followers >= f) t += 1;
    return Math.min(t, 10);
  }
  function followRatio(following, followers) {
    if (!isCount(following) || !isCount(followers)) return null;
    return following / Math.max(followers, 1);
  }
  /** 中文紧凑计数：12345 → 1.2万 */
  function formatCountZh(value) {
    if (!Number.isFinite(value) || value < 0) return '';
    const trim = v => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    if (value < 10000) return String(Math.round(value));
    const wan = value / 10000;
    const ws = wan >= 100 ? Math.round(wan) : Math.floor(wan * 10) / 10;
    if (ws < 10000) return trim(ws) + '万';
    const yi = value / 1e8;
    return trim(yi >= 100 ? Math.round(yi) : Math.max(1, Math.floor(yi * 10) / 10)) + '亿';
  }
  // 热帖门槛（自适应）
  const HOT_EXIT_RATIO = 0.7, ADAPTIVE_FLOOR_PER_HOUR = 300;
  function hotThreshold(velocities, base = MCFG.velocityHotPerHour) {
    if (velocities.length < 20) return base;
    if (velocities.filter(v => v >= base).length >= 5) return base;
    const s = [...velocities].sort((a, b) => a - b);
    return Math.min(base, Math.max(ADAPTIVE_FLOOR_PER_HOUR, s[Math.floor(s.length * 0.9)]));
  }

  // ---------------- 主页洞察（packages/metrics/profile.ts） ----------------
  const PROFILE_MIN_SAMPLE = 10, PROFILE_MATURE_HOURS = 24, OUTLIER_MULTIPLE = 3, BOOST_VIEWS_MULTIPLE = 5;
  const PROFILE_GROUP_MIN = 5, HEATMAP_SLOT_HOURS = 4, HEATMAP_SLOTS = 6;
  function median(values) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function quantile(values, q) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(s.length * q))];
  }
  const isBaselinePost = p => p.kind !== 'reply' && isCount(p.views) && isCount(p.createdAt);
  const isMature = (p, now) => { const a = ageHours(p.createdAt, now); return a !== null && a >= PROFILE_MATURE_HOURS; };
  function profileBaseline(posts, now) {
    const mature = posts.filter(p => isBaselinePost(p) && isMature(p, now));
    if (mature.length < PROFILE_MIN_SAMPLE) return null;
    const medianViews = median(mature.map(p => p.views));
    if (medianViews <= 0) return null;
    return { medianViews, medianLikes: median(mature.map(p => (isCount(p.likes) ? p.likes : 0))), sample: mature.length };
  }
  function outlierMultiple(post, baseline, now) {
    if (!baseline || !isCount(post.views)) return null;
    const age = ageHours(post.createdAt, now);
    if (age === null) return null;
    if (age >= PROFILE_MATURE_HOURS) return { value: post.views / baseline.medianViews, estimated: false };
    const proj = projectedViews(post.views, age) ?? post.views;
    return { value: proj / baseline.medianViews, estimated: true };
  }
  function formatOf(p) {
    if (p.kind === 'quote') return 'quote';
    if (p.media === 'photo') return 'photo';
    if (p.media === 'video' || p.media === 'gif' || p.media === 'mixed') return 'video';
    return 'text';
  }
  const FORMAT_NAMES = { text: '纯文字', photo: '图片', video: '视频', quote: '引用' };
  function analyzeProfile(posts, now, localParts = ts => { const d = new Date(ts); return { day: d.getDay(), hour: d.getHours() }; }) {
    const baseline = profileBaseline(posts, now);
    const scores = new Map();
    const mature = posts.filter(p => isBaselinePost(p) && isMature(p, now));
    for (const p of posts) {
      const r = outlierMultiple(p, baseline, now);
      scores.set(p.postId, { multiple: r ? r.value : null, estimated: r ? r.estimated : false });
    }
    if (!baseline) return { baseline, scores, outlierRate: null, formats: [], heatmap: null };
    const organic = mature;
    const outliers = organic.filter(p => scores.get(p.postId).multiple >= OUTLIER_MULTIPLE);
    const outlierRate = organic.length ? outliers.length / organic.length : null;
    const byFormat = new Map();
    for (const p of organic) { const f = formatOf(p); byFormat.set(f, [...(byFormat.get(f) || []), scores.get(p.postId).multiple]); }
    const formats = [...byFormat.entries()].filter(([, v]) => v.length >= PROFILE_GROUP_MIN)
      .map(([format, v]) => ({ format, count: v.length, medianMultiple: median(v) }))
      .sort((a, b) => b.medianMultiple - a.medianMultiple);
    const grid = Array.from({ length: 7 }, () => Array.from({ length: HEATMAP_SLOTS }, () => []));
    for (const p of organic) {
      const { day, hour } = localParts(p.createdAt);
      grid[day]?.[Math.floor(hour / HEATMAP_SLOT_HOURS)]?.push(scores.get(p.postId).multiple);
    }
    const counts = grid.map(r => r.map(c => c.length));
    const cells = grid.map(r => r.map(c => (c.length >= 2 ? median(c) : null)));
    const colored = cells.flat().filter(c => c !== null).length;
    return { baseline, scores, outlierRate, formats, heatmap: colored >= 4 ? { cells, counts } : null };
  }
  function highLikesThreshold(baseline) {
    const raw = baseline ? baseline.medianLikes * 5 : 0;
    if (raw < 10) return 10;
    const mag = 10 ** Math.floor(Math.log10(raw));
    return Math.round(raw / mag) * mag;
  }
  /** 热力图里表现最好的几个时段（跨 7 天取各段平均中位倍数），供「哪个时段最好」。 */
  function bestSlots(cells, count = 2) {
    const out = [];
    for (let s = 0; s < HEATMAP_SLOTS; s++) {
      const v = cells.map(r => r[s]).filter(x => typeof x === 'number');
      if (v.length) out.push({ slot: s, score: v.reduce((a, b) => a + b, 0) / v.length, days: v.length });
    }
    return out.sort((a, b) => b.score - a.score || a.slot - b.slot).slice(0, count);
  }
  const TWITTER_EPOCH = 1288834974657;
  function snowflakeMs(id) {
    if (!/^\d{1,20}$/.test(String(id))) return null;
    try { const ms = Number((BigInt(id) >> 22n) + BigInt(TWITTER_EPOCH)); return ms > TWITTER_EPOCH ? ms : null; } catch { return null; }
  }

  // ---------------- 检测（packages/detector + extension keyword-rules） ----------------
  const DCFG = {
    garbledHandle: { minLetterRun: 12, trailingDigits: 2, rareLetterCount: 2, maxConsonantRun: 4 },
    digitAnchorWeights: { digitCluster5: 2, alternation: 3, digitRatio: 1, minLength12: 1, noVowelLetters: 2, threshold: 3 },
    wordSalad: { minTokens: 5, maxTokens: 9, strongMinWords: 4, weakMinTokens: 4, weakMinWords: 2, weakMinSymbols: 2, weakMaxTokens: 12 },
    combo: { minNameEmoji: 2 },
    freshAccount: { maxAgeDays: 30, maxFollowers: 50, followRatio: 10 },
  };
  function applyDetectorConfig(raw) { // 词库包附带的 detector_config 覆写（只接受已知数字字段）
    if (!raw || typeof raw !== 'object') return;
    for (const [sec, vals] of Object.entries(raw)) {
      if (!DCFG[sec] || !vals || typeof vals !== 'object') continue;
      for (const [k, v] of Object.entries(vals)) if (k in DCFG[sec] && Number.isInteger(v) && v >= 0 && v <= 1e6) DCFG[sec][k] = v;
    }
  }
  const normalizeHandle = h => String(h || '').trim().replace(/^@+/, '').toLowerCase();

  // 变体映射：confusable → 部首正字 → 简体（后者覆盖前者，与上游 Map 写入顺序一致）
  const VARIANT = new Map();
  (function buildVariant() {
    const chars = Array.from(XS_DATA.variants.pairs);
    for (let i = 0; i + 1 < chars.length; i += 2) VARIANT.set(chars[i].codePointAt(0), chars[i + 1]);
    for (const [k, v] of Object.entries(XS_DATA.variants.multi)) VARIANT.set(k.codePointAt(0), v);
  })();
  function applyVariantMaps(value) {
    let prev = value;
    for (let r = 0; r < 3; r++) {
      let m = '';
      for (const ch of prev) m += VARIANT.get(ch.codePointAt(0)) ?? ch;
      if (m === prev) break;
      prev = m;
    }
    return prev;
  }
  const NORM_CACHE = new Map();
  function normalizeKeywordPhrase(value) {
    const c = NORM_CACHE.get(value);
    if (c !== undefined) return c;
    const out = applyVariantMaps(applyVariantMaps(value.trim()).normalize('NFKC').replace(/[\p{Cf}\u{FE00}-\u{FE0F}]/gu, ''))
      .replace(/[\p{Mn}\u{3164}\u{115F}\u{1160}]/gu, '').toLocaleLowerCase();
    if (NORM_CACHE.size >= 2048) NORM_CACHE.clear();
    NORM_CACHE.set(value, out);
    return out;
  }
  const textForMatch = v => normalizeKeywordPhrase(v).replace(/[\p{P}\p{S}\s]+/gu, '');
  function asciiWordRegExp(phrase) {
    const n = normalizeKeywordPhrase(phrase);
    if (!/^[a-z0-9][a-z0-9'&\-\s]*$/.test(n)) return null;
    const body = n.split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\W+');
    return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'i');
  }
  /** 关键词规则：{id, phrase, source:'official'|'custom', category, terms?, maxGap?} → 带预编译匹配器 */
  function compileKeywordRules(rules) {
    return rules.map(r => {
      const needles = r.terms && r.terms.length ? r.terms.map(textForMatch) : null;
      return { ...r, needles, phraseText: textForMatch(r.phrase), ascii: needles ? null : asciiWordRegExp(r.phrase) };
    }).filter(r => r.needles || r.ascii || r.phraseText);
  }
  function orderedMatch(haystack, needles, maxGap) {
    let ends = [];
    let i = haystack.indexOf(needles[0]);
    while (i >= 0) { ends.push(i + needles[0].length); i = haystack.indexOf(needles[0], i + 1); }
    for (const n of needles.slice(1)) {
      const next = new Set();
      for (const pe of ends) {
        let j = haystack.indexOf(n, pe);
        while (j >= 0 && j - pe <= maxGap) { next.add(j + n.length); j = haystack.indexOf(n, j + 1); }
      }
      if (!next.size) return false;
      ends = [...next];
    }
    return ends.length > 0;
  }
  const FIELD_LABELS = ['昵称', '账号', '正文', '简介'];
  /** 返回首个命中的 {rule, field}；字段顺序昵称/账号/正文/简介，与上游一致 */
  function matchKeywords(input, compiled) {
    const fields = [input.displayName, input.handle, input.text, input.bio];
    const prepared = fields.map(v => {
      if (!v) return null;
      const normalized = normalizeKeywordPhrase(v);
      return { normalized, compact: normalized.replace(/[\p{P}\p{S}\s]+/gu, '') };
    });
    for (const rule of compiled) {
      for (let f = 0; f < 4; f++) {
        const p = prepared[f];
        if (!p) continue;
        const hit = rule.needles ? orderedMatch(p.compact, rule.needles, rule.maxGap ?? 12)
          : rule.ascii ? rule.ascii.test(p.normalized) : p.compact.includes(rule.phraseText);
        if (hit) {
          // 官方短词（≤2 字）首个命中在简介里不算（上游 0.18 降误伤）
          if (f === 3 && rule.source === 'official' && rule.phraseText.length <= 2) break;
          return { rule, field: f };
        }
      }
    }
    return null;
  }

  // --- 启发式（heuristics.ts） ---
  const WORD_SALAD_TOKEN_RE = /^[a-z]{2,12}$/;
  const WORD_SALAD_SYMBOL_RE = /^[\p{S}]{1,3}$/u;
  const WORD_SALAD_TRAFFIC_HINT_RE = /主页|简介|牵线|福利|同城|上门|全国|空降|约炮|约啪|私信|私聊|私我/i;
  function wordSaladShapeStrength(text) {
    const t = text?.trim();
    if (!t) return null;
    const tokens = t.split(/\s+/).filter(Boolean);
    const c = DCFG.wordSalad;
    if (tokens.length < c.weakMinTokens || tokens.length > c.weakMaxTokens) return null;
    let words = 0, symbols = 0;
    for (const tok of tokens) {
      if (WORD_SALAD_TOKEN_RE.test(tok)) { words++; continue; }
      if (WORD_SALAD_SYMBOL_RE.test(tok)) { symbols++; continue; }
      return null;
    }
    if (words >= c.strongMinWords && symbols >= 1 && tokens.length <= c.maxTokens) return 'strong';
    if (words >= c.weakMinWords && symbols >= c.weakMinSymbols) return 'weak';
    return null;
  }
  const isWordSaladShape = t => wordSaladShapeStrength(t) === 'strong';
  function maxConsonantRun(h) { let max = 0, run = 0; for (const ch of h) { if (/[aeiou]/.test(ch)) run = 0; else { run++; max = Math.max(max, run); } } return max; }
  function isGarbledBatchHandle(handle) {
    const n = normalizeHandle(handle), g = DCFG.garbledHandle;
    if (!new RegExp(`^[a-z]{${g.minLetterRun},}\\d{0,${g.trailingDigits}}$`).test(n)) return false;
    const rare = (n.match(/[jqvxz]/g) || []).length;
    return rare >= g.rareLetterCount && maxConsonantRun(n) >= g.maxConsonantRun;
  }
  function isDigitPatternBatchHandle(handle) {
    const n = normalizeHandle(handle);
    if (!n || !/\d/.test(n)) return false;
    const w = DCFG.digitAnchorWeights;
    let s = 0;
    const clusters = n.match(/\d+/g) || [];
    if (Math.max(...clusters.map(d => d.length)) >= 5) s += w.digitCluster5;
    if (/^(?:[a-z]\d){4,}$|^(?:\d[a-z]){4,}$/.test(n)) s += w.alternation;
    if (clusters.reduce((a, d) => a + d.length, 0) / n.length > 0.45) s += w.digitRatio;
    if (n.length >= 12) s += w.minLength12;
    const letters = n.replace(/\d+/g, '');
    if (letters.length >= 5 && !/[aeiou]/.test(letters)) s += w.noVowelLetters;
    return s >= w.threshold;
  }
  const hasBatchHandleAnchor = h => isGarbledBatchHandle(h) || isDigitPatternBatchHandle(h);
  const PORN_BAIT_FU_RE = /福不黑|(?:批评|评价|点评|看看|欣赏|指导)(?:一下)?我的福|我的福(?:嘛|呢)|福利(?:在主页|在简介|已备好|自取)/;
  const EROGENOUS_MARKERS = [
    [/涩|色色/, '涩'], [/没[我她你他]骚|比[我她你他][^。]{0,8}骚/, '骚'], [/玩[得的]{1,2}更?开/, '玩得开'],
    [/顶不住/, '顶不住'], [/主页能打/, '主页能打'], [/🍑|🍒|🍆|💧|💋|🌹|✈️/u, '擦边emoji'],
  ];
  const EMOJI_CHAR_RE = /\p{Extended_Pictographic}/gu;
  const EMOJI_SEQUENCE_RE = /\p{Extended_Pictographic}[\u{FE0E}\u{FE0F}\u{200D}]*/gu;
  const LEFTOVER_SYMBOL_RE = /[\p{S}\u{200B}-\u{200F}\u{2060}\u{FEFF}\s]/gu;
  const URL_STRIP_RE = /https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)+\/\S*/gi;
  const REPEATED_CHAR_RE = /([^\s\p{P}\p{S}])\1{3,}/u;
  const countEmoji = t => (t.match(EMOJI_CHAR_RE) || []).length;
  const isPureEmojiText = t => countEmoji(t) > 0 && t.replace(EMOJI_SEQUENCE_RE, '').replace(LEFTOVER_SYMBOL_RE, '').trim() === '';
  const hasRepeatedChars = t => REPEATED_CHAR_RE.test(t.replace(URL_STRIP_RE, ' '));
  const fieldsOf = input => [input.text, input.bio].filter(v => typeof v === 'string' && v.length > 0);

  const H = {};
  H.pornBaitZh = { id: 'porn-bait-zh', check(input) {
    const text = [input.text, input.bio].filter(Boolean).join('\n');
    if (!text) return null;
    if (PORN_BAIT_FU_RE.test(text)) return '「福利」引流域黄推话术';
    const hits = [];
    for (const [re, label] of EROGENOUS_MARKERS) if (re.test(text)) { hits.push(label); if (hits.length >= 2) return `擦边引流组合话术（${hits.join('+')}）`; }
    return null;
  } };
  H.weakSignalCombo = { id: 'weak-signal-combo', check(input) {
    if (!hasBatchHandleAnchor(input.handle)) return null;
    const ev = [], fields = fieldsOf(input);
    if (fields.length) {
      const marker = EROGENOUS_MARKERS.find(([re]) => fields.some(f => re.test(f)));
      if (marker) ev.push(`擦边特征（${marker[1]}）`); else if (fields.some(isPureEmojiText)) ev.push('纯 emoji 正文');
      if (fields.some(isWordSaladShape)) ev.push('英文单词沙拉形状');
      else if (fields.some(f => wordSaladShapeStrength(f) === 'weak')) ev.push('英文单词沙拉弱形状');
      if (fields.some(hasRepeatedChars)) ev.push('重复灌水字符');
    }
    const ne = countEmoji(input.displayName?.trim() ?? '');
    if (ev.length && ne >= DCFG.combo.minNameEmoji) ev.push(`装饰昵称（${ne} 个 emoji）`);
    return ev.length ? `批量注册特征 + ${ev.join(' + ')}` : null;
  } };
  function isFreshThrowawayAccount(author, observedAt) {
    const c = DCFG.freshAccount;
    if (!author || typeof author.createdAt !== 'number' || typeof author.followers !== 'number') return null;
    const ageDays = (observedAt - author.createdAt) / DAY_MS;
    if (ageDays < 0 || ageDays > c.maxAgeDays || author.followers > c.maxFollowers) return null;
    const followHeavy = typeof author.following === 'number' && author.following >= c.followRatio * Math.max(author.followers, 1);
    if (author.defaultAvatar !== true && !followHeavy) return null;
    return { ageDays: Math.floor(ageDays), followers: author.followers };
  }
  H.freshAccountCombo = { id: 'fresh-account-combo', check(input) {
    if (hasBatchHandleAnchor(input.handle)) return null;
    const anchor = isFreshThrowawayAccount(input.author, input.observedAt ?? Date.now());
    if (!anchor) return null;
    const ev = [], fields = fieldsOf(input);
    const marker = EROGENOUS_MARKERS.find(([re]) => fields.some(f => re.test(f)));
    if (marker) ev.push(`擦边特征（${marker[1]}）`); else if (fields.some(isPureEmojiText)) ev.push('纯 emoji 正文');
    if (fields.some(isWordSaladShape)) ev.push('英文单词沙拉形状');
    const pt = [input.displayName, input.bio].filter(Boolean).join('\n');
    if (pt && WORD_SALAD_TRAFFIC_HINT_RE.test(pt)) ev.push('昵称 / 简介引流隐语');
    return ev.length ? `新注册小号（${anchor.ageDays} 天、${anchor.followers} 粉丝）+ ${ev.join(' + ')}` : null;
  } };
  const PAYLOAD_DIGITS_RE = /(?<![\d.])\d{11,}(?![\d.])/;
  const CONTACT_HINT_RE = /看我简介|看简介|我主页|私信|加我|威信|微信|薇信|vx|vx号|wx|tg|telegram|看头像/i;
  const normalizedContactPayload = v => v.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(URL_STRIP_RE, ' ').replace(/(?<=\d)[\s\p{P}\p{S}]*(?=\d)/gu, '');
  H.contactNumberBait = { id: 'contact-number-bait', check(input) {
    if (!PAYLOAD_DIGITS_RE.test(normalizedContactPayload(input.text ?? ''))) return null;
    const hints = [input.text, input.bio, input.displayName].filter(Boolean).join('\n').normalize('NFKC').replace(/\p{Cf}/gu, '');
    return CONTACT_HINT_RE.test(hints) ? '正文数字载荷（≥11 位）+ 简介钩子话术' : null;
  } };
  H.profileInvitation = { id: 'keyword:profile:adult-invitation', check(input) {
    const raw = input.displayName;
    if (!raw || raw.length > 160) return null;
    const name = normalizeKeywordPhrase(raw).replace(/[\p{P}\p{S}\s]+/gu, '');
    if (/警惕|谨防|举报|曝光|辟谣|反诈|不要信|别信|不要看|别看|拒绝|不找|不约|不招/.test(name)) return null;
    const cta = /(?:看|见)(?:我)?(?:简介|主页|置顶)/.test(name);
    const partner = /(?:找|招|寻|约)(?:个|位)?单(?:男|女)/.test(name);
    const coded = /🈷/u.test(raw);
    let pair = null;
    if (partner && cta) pair = '招揽单男/单女 + 资料导流';
    else if (coded && /(?:真实|线下)(?:约见|见面)/.test(name)) pair = '🈷暗号 + 真实/线下约见';
    else if (coded && cta && /(?:想|求)月|月主人|真实月|线下月/.test(name)) pair = '🈷招揽组合 + 资料导流';
    return pair ? `命中官方规则：${pair} · 昵称` : null;
  } };
  H.mentionInvitation = { id: 'keyword:profile:mention-invitation', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 240 || /[“”「」『』«»"‘’]/u.test(raw)) return null;
    const text = raw.normalize('NFKC');
    const mentions = [...text.matchAll(/(?<![a-z0-9_@])@([a-z0-9_]{1,15})(?![a-z0-9_])/gi)];
    if (!mentions.some(m => m[1].toLowerCase() !== String(input.handle).toLowerCase())) return null;
    const body = normalizeKeywordPhrase(text.replace(/(?<![a-z0-9_@])@[a-z0-9_]{1,15}(?![a-z0-9_])/gi, '')).replace(/[\p{P}\p{S}\s]/gu, '');
    if (/引用|这句话|话术|广告|垃圾|举报|反诈|骗子|别信|不要信|谎称|造谣|辟谣/.test(body)) return null;
    if (!/^(?:她|他)(?:也|真)?太[涩色骚]了[a-z0-9]{0,6}我(?:真|真的|实在)?(?:顶不住|受不了)[a-z0-9]{0,6}$/u.test(body)) return null;
    return '命中官方规则：擦边招徕表述 + 第三方账号提及 · 正文';
  } };
  // 站外引流评论：推某平台某博主/作品（例：「都上热搜了，这姑娘快 手叫《xx》作品全是…真6啊」）
  const SEP = '[\\s\\p{P}\\p{S}\\p{Cf}]{0,3}';
  const PLAT_SPACED_RE = new RegExp(['快手', '抖音', '斗音', '抖阴', '小红书', '红薯', '视频号', '某音', '某手', 'b站'].map(w => [...w].join('[\\s\\p{P}\\p{S}\\p{Cf}]{1,3}')).join('|'), 'iu');
  const PLAT_RE = new RegExp(['快手', '抖音', '斗音', '抖阴', '某音', '某手', '小红书', '红薯', '视频号', 'b站', '哔哩', '微博', '推特外', '🎵'].map(w => [...w].join(SEP)).join('|'), 'iu');
  const DRAIN_NAME_RE = /《[^》]{1,20}》|(?:叫|(?<!热)搜索?|账号|id[:：]?)\s*[「“"']?[\p{L}\p{N}]{2,12}|作品|主页|直播间/iu;
  const DRAIN_HYPE_RE = /热搜|真6|真牛|太6|绝了|太顶|顶不住|这姑娘|这妹子|小姐姐|这女的|主人|遥控|任务|剧情|尺度|福利|全集|合集|一期|每期|大胆|刺激|上头/u;
  const DRAIN_SKIP_RE = /举报|骗子|反诈|别信|不要信|广告号|引流号|水军|拉黑|屏蔽/u;
  H.offsiteDrain = { id: 'offsite-drain', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 280) return null;
    const t = raw.normalize('NFKC');
    if (DRAIN_SKIP_RE.test(t) || !PLAT_RE.test(t)) return null;
    const spaced = PLAT_SPACED_RE.test(t);
    const name = DRAIN_NAME_RE.test(t), hype = (t.match(new RegExp(DRAIN_HYPE_RE.source, 'gu')) || []).length;
    if ((spaced && (name || hype)) || (name && hype >= 1 && /《|叫|(?<!热)搜/.test(t)) || (name && hype >= 2)) return '站外平台引流（推博主/作品' + (spaced ? '，平台名拆字躲审核' : '') + '）';
    return null;
  } };
  // 评论区 @第三方 引流模板（例：「比她好看的没她听话，比她听话的没她好看 @ChangRosy382152」）
  const MENTION_RE = /(?<![a-z0-9_@])@([a-z0-9_]{1,15})(?![a-z0-9_])/gi;
  const replySkeleton = t => String(t || '').normalize('NFKC').replace(URL_STRIP_RE, ' ').replace(MENTION_RE, ' ').replace(/[\p{P}\p{S}\p{Cf}\s\p{Extended_Pictographic}]/gu, '').toLowerCase();
  const isNameDigitsHandle = h => /^[a-z]{4,15}\d{4,8}$/.test(normalizeHandle(h));
  const COMPARE_TEMPLATE_RE = /比(?:她|他|我|你)[\p{L}]{1,6}的没(?:她|他|我|你)[\p{L}]{1,6}/u;
  const PRAISE_LURE_RE = /(?:她|他|这个|这位|这妹|姐姐|妹妹|宝宝)[\p{L}]{0,6}(?:好看|漂亮|好美|真美|乖|听话|身材|骚|涩|色|可爱|顶|绝)/u;
  H.mentionTemplate = { id: 'mention-template', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 200) return null;
    const t = raw.normalize('NFKC');
    const self = String(input.handle || '').toLowerCase();
    const all = [...t.matchAll(MENTION_RE)].map(m => m[1].toLowerCase());
    const others = all.filter(h => h !== self && h !== String(input.replyTo || '').toLowerCase());
    const body = replySkeleton(t);
    if (!body || body.length > 40 || DRAIN_SKIP_RE.test(body)) return null;
    if (COMPARE_TEMPLATE_RE.test(body) && (others.length || all.includes(self))) return '评论区 @第三方账号 引流模板（「比她…的没她…」）';
    if (others.length && isNameDigitsHandle(input.handle) && body.length <= 24 && PRAISE_LURE_RE.test(body)) return '批量号（名字+数字）+ 夸人短句 @第三方账号 引流';
    return null;
  } };
  const RUNTIME_HEURISTICS = [H.weakSignalCombo, H.freshAccountCombo, H.contactNumberBait, H.offsiteDrain, H.mentionTemplate];
  const HOT_LIST_HEURISTICS = [H.pornBaitZh, H.contactNumberBait];

  // --- 社区指纹（fingerprint.ts / simhash.ts） ---
  const FP_URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)+(?:\/\S*)?/gi;
  const normalizeForFingerprint = t => t.toLowerCase().replace(FP_URL_RE, 'fsurl').replace(/@[A-Za-z0-9_]{1,15}/g, 'fsmention').replace(/[^\p{L}\p{N}]/gu, '');
  const STOP_CHARS = new Set('的了是在我你他她它们有和就都而及与着或也不很还没什吗嘛啊吧呢');
  const STOP_WORDS_EN = new Set('a an am is are was were be been being the and or of to for with in on at by from it he she we you me my your this that these those not so but as if then than'.split(' '));
  const isStopOnly = g => STOP_WORDS_EN.has(g) || [...g].every(ch => STOP_CHARS.has(ch));
  function ngramsOf(n) { const g = []; for (let k = 2; k <= 4; k++) for (let i = 0; i <= n.length - k; i++) g.push(n.slice(i, i + k)); return g; }
  const MASK_64 = 0xffffffffffffffffn;
  function hashTokenLegacy(tok) { let h = 0x35b5e5a7n; for (let i = 0; i < tok.length; i++) { h ^= BigInt(tok.charCodeAt(i)) * 0x100000001b3n; h = (h >> 8n) | (h << 56n); } return h & MASK_64; }
  function hashTokenV1(tok) {
    let h = 0xcbf29ce484222325n;
    for (let i = 0; i < tok.length; i++) { h ^= BigInt(tok.charCodeAt(i)); h = (h * 0x100000001b3n) & MASK_64; }
    h = ((h ^ (h >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
    h = ((h ^ (h >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
    return (h ^ (h >> 31n)) & MASK_64;
  }
  function voteBits(tokens, hash) {
    if (!tokens.length) return null;
    const counts = new Map();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    const bits = new Array(64).fill(0);
    for (const [tok, c] of counts) {
      const w = Math.min(c, 8), h = hash(tok);
      for (let b = 0; b < 64; b++) bits[b] += ((h >> BigInt(b)) & 1n) ? w : -w;
    }
    let r = 0n;
    for (let b = 63; b >= 0; b--) r = (r << 1n) | (bits[b] > 0 ? 1n : 0n);
    return r;
  }
  function fingerprintText(text) {
    const n = normalizeForFingerprint(text);
    if (n.length < 12) return null;
    const v = voteBits(ngramsOf(n), hashTokenLegacy);
    return v === null ? null : v.toString(16).padStart(16, '0');
  }
  function fingerprintTextV1(text) {
    const n = normalizeForFingerprint(text.normalize('NFKC'));
    if (n.length < 8) return null;
    const grams = ngramsOf(n).filter(g => !isStopOnly(g));
    if (grams.length < 12) return null;
    const v = voteBits(grams, hashTokenV1);
    return v === null ? null : ((v & 0x0fffffffffffffffn) | (3n << 60n)).toString(16).padStart(16, '0');
  }
  function hamming(a, b) { let d = a ^ b, c = 0; while (d) { d &= d - 1n; c++; } return c; }
  /** fpIndex: {set:Set<hex>, bits:[[BigInt, hex, isV1]]} */
  function matchFingerprint(text, fpIndex) {
    if (!text || !fpIndex || !fpIndex.set.size) return null;
    const v0 = fingerprintText(text), v1 = fingerprintTextV1(text);
    if (v0 && fpIndex.set.has(v0)) return { hex: v0, exact: true };
    if (v1 && fpIndex.set.has(v1)) return { hex: v1, exact: true };
    const b0 = v0 ? BigInt('0x' + v0) : null, b1 = v1 ? BigInt('0x' + v1) : null;
    if (b0 === null && b1 === null) return null;
    for (const [bits, hex, isV1] of fpIndex.bits) {
      const local = isV1 ? b1 : b0;
      if (local !== null && hamming(local, bits) <= 2) return { hex, exact: false };
    }
    return null;
  }
  function buildFpIndex(hexes) {
    const set = new Set(hexes.filter(h => /^[0-9a-f]{16}$/i.test(h)));
    return { set, bits: [...set].map(h => [BigInt('0x' + h), h, h.startsWith('3')]) };
  }

  /**
   * 统一检测（对齐上游 detection-pipeline 的运行时分层）：
   * 白名单豁免 → 社区名单（handle / x_user_id）→ 社区指纹（仅「大扫除」）→ 关键词词库 → 组合层启发式。
   * 返回 {reason, ruleId, source} 或 null。
   */
  function detectSpam(input, ctx) {
    const handle = normalizeHandle(input.handle);
    if (!handle) return null;
    if (ctx.whitelist && ctx.whitelist.has(handle)) return null;
    if (ctx.list) {
      const hit = ctx.list.byHandle.get(handle) || (input.uid && ctx.list.byUid.get(String(input.uid)));
      if (hit) return { source: 'community-list', ruleId: 'list', reason: '社区名单命中' + (hit.cat ? `（${CATEGORY_NAMES[hit.cat] || hit.cat}）` : '') };
    }
    if (ctx.deepClean && ctx.fp) {
      const text = input.text?.trim() ? input.text : input.bio;
      const m = matchFingerprint(text, ctx.fp);
      if (m) return { source: 'fingerprint', ruleId: m.exact ? 'community-fingerprint' : 'community-fingerprint-sim', reason: m.exact ? '已知垃圾模板 · 社区指纹命中' : '已知垃圾模板 · 话术变体（SimHash）' };
    }
    const full = { ...input, handle };
    if (ctx.keywords && ctx.keywords.length) {
      const m = matchKeywords(full, ctx.keywords);
      if (m) {
        const base = m.rule.source === 'custom' ? `命中你的关键词：${m.rule.phrase}` : `命中官方规则：${m.rule.phrase}`;
        return { source: 'heuristic', ruleId: 'keyword:' + m.rule.id, reason: `${base} · ${FIELD_LABELS[m.field]}` };
      }
    }
    const extra = ctx.adult ? [H.profileInvitation, H.mentionInvitation] : [];
    for (const rule of [...extra, ...RUNTIME_HEURISTICS]) {
      let r = null;
      try { r = rule.check(full); } catch (e) { r = null; }
      if (r) return { source: 'heuristic', ruleId: rule.id, reason: rule.id.startsWith('keyword:') ? r : `启发式：${r}` };
    }
    return null;
  }
  const CATEGORY_NAMES = { copy_paste: '复制粘贴/模板号', other: '其他', scam_phishing: '诈骗钓鱼', adult_gray_traffic: '黄推引流', bot_spam: '机器人', ai_slop: 'AI 灌水' };
  function isHotListExcluded(input) {
    if (input.sensitive) return true;
    for (const r of HOT_LIST_HEURISTICS) if (r.check({ ...input, handle: normalizeHandle(input.handle) })) return true;
    return false;
  }

  // ---------------- Markdown → X 文章（compose/markdown-article.ts） ----------------
  const MD_CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  const escapeHtml = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function mdSafeUrl(raw) { const u = raw.trim().replace(/^<|>$/g, ''); return /^(https?:\/\/|mailto:)/i.test(u) ? u : null; }
  function inlineFormat(html) {
    return html
      .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>')
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w])/g, '$1<em>$2</em>');
  }
  function inlineToHtml(source, onLocalImage) {
    const slots = [];
    const hold = html => { slots.push(html); return `\ue000${slots.length - 1}\ue001`; };
    let text = source.replace(/[\ue000\ue001]/g, '');
    text = text.replace(/`([^`]+)`/g, (_m, code) => hold(escapeHtml(code)));
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, src) => {
      const url = mdSafeUrl(src), label = `🖼 ${alt.trim() || '图片'}`;
      if (url) return hold(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`);
      return hold(escapeHtml(onLocalImage ? onLocalImage(alt, src) : label));
    });
    text = text.replace(/!\[\[([^\]]+)\]\]/g, (_m, raw) => {
      const parts = raw.split('|'), src = (parts[0] || '').trim(), alt = (parts[1] || '').trim();
      if (!/\.(?:png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(src)) return _m;
      if (onLocalImage) return hold(escapeHtml(onLocalImage(alt, src)));
      return hold(escapeHtml(`🖼 ${alt || src.split(/[\\/]/).pop() || '图片'}`));
    });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label, href) => {
      const url = mdSafeUrl(href), inner = inlineFormat(escapeHtml(label));
      return hold(url ? `<a href="${escapeHtml(url)}">${inner}</a>` : inner);
    });
    text = text.replace(/<(https?:\/\/[^>\s]+)>/g, (_m, href) => hold(`<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>`));
    let html = inlineFormat(escapeHtml(text));
    return html.replace(/\ue000(\d+)\ue001/g, (_m, i) => slots[Number(i)] ?? '');
  }
  const mdPlain = html => html.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  function joinLines(lines) {
    let out = '';
    for (const raw of lines) {
      const hard = /( {2,}|\\)$/.test(raw);
      const line = raw.replace(/( {2,}|\\)$/, '').trim();
      if (!out) out = line;
      else if (out.endsWith('\n')) out += line;
      else if (MD_CJK.test(out.slice(-1)) || MD_CJK.test(line.charAt(0))) out += line;
      else out += ` ${line}`;
      if (hard) out += '\n';
    }
    return out;
  }
  const mdParagraph = (lines, cb) => joinLines(lines).split('\n').map(p => inlineToHtml(p, cb)).join('<br>');
  const MD_FENCE = /^\s{0,3}(`{3,}|~{3,})/, MD_HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, MD_HR = /^\s{0,3}((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/;
  const MD_QUOTE = /^\s{0,3}>\s?(.*)$/, MD_LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, MD_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const mdSplitRow = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  function stripFrontmatter(lines) {
    if (lines[0]?.trim() !== '---') return { title: null, rest: lines };
    const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end < 0) return { title: null, rest: lines };
    let title = null;
    for (const l of lines.slice(1, end)) { const m = /^title\s*:\s*(.+)$/i.exec(l.trim()); if (m) title = m[1].trim().replace(/^["']|["']$/g, ''); }
    return { title, rest: lines.slice(end + 1) };
  }
  function markdownToArticle(source) {
    const all = source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    const front = stripFrontmatter(all);
    let title = front.title;
    const lines = front.rest, blocks = [], images = [];
    const collect = (alt, src) => { images.push({ index: images.length + 1, src: src.trim(), alt: alt.trim() }); return `🖼 图片 ${images.length}：${src.trim()}${alt.trim() ? ' · ' + alt.trim() : ''}`; };
    let i = 0, sawContent = false;
    const isBlank = l => l === undefined || l.trim() === '';
    const startsBlock = (l, next) => MD_FENCE.test(l) || MD_HEADING.test(l) || MD_HR.test(l) || MD_QUOTE.test(l) || MD_LIST.test(l) || (l.includes('|') && next !== undefined && MD_TABLE_SEP.test(next));
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }
      const fence = MD_FENCE.exec(line);
      if (fence) {
        const marker = fence[1], code = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(marker)) code.push(lines[i++]);
        i++;
        const indent = Math.min(...code.filter(l => l.trim()).map(l => /^ */.exec(l)[0].length));
        const body = code.map(l => l.slice(Number.isFinite(indent) ? indent : 0)).map(l => {
          const lead = /^ */.exec(l)[0].length;
          return '&nbsp;'.repeat(lead) + escapeHtml(l.slice(lead));
        }).join('<br>');
        if (body.trim()) blocks.push(`<blockquote>${body}</blockquote>`);
        sawContent = true; continue;
      }
      const heading = MD_HEADING.exec(line);
      if (heading) {
        const level = heading[1].length, text = heading[2];
        i++;
        if (level === 1 && !sawContent && title === null) { title = mdPlain(inlineToHtml(text)).trim(); continue; }
        const inner = inlineToHtml(text, collect);
        blocks.push(level <= 2 ? `<h1>${inner}</h1>` : level === 3 ? `<h2>${inner}</h2>` : `<p><strong>${inner}</strong></p>`);
        sawContent = true; continue;
      }
      if (MD_HR.test(line)) { blocks.push('<p>———</p>'); i++; sawContent = true; continue; }
      if (MD_QUOTE.test(line)) {
        const groups = [[]];
        while (i < lines.length && MD_QUOTE.test(lines[i])) {
          const inner = MD_QUOTE.exec(lines[i])[1];
          if (inner.trim() === '') groups.push([]); else groups[groups.length - 1].push(inner.replace(/^#{1,6}\s+/, ''));
          i++;
        }
        for (const g of groups) if (g.length) blocks.push(`<blockquote>${mdParagraph(g, collect)}</blockquote>`);
        sawContent = true; continue;
      }
      if (MD_LIST.test(line)) {
        const ordered = /\d/.test(MD_LIST.exec(line)[2]), items = [];
        while (i < lines.length) {
          const cur = lines[i], item = MD_LIST.exec(cur);
          if (item) {
            if (/\d/.test(item[2]) !== ordered && items.length > 0 && item[1].length === 0) break;
            items.push([item[3].replace(/^\[ \]\s+/, '☐ ').replace(/^\[[xX]\]\s+/, '☑ ')]);
            i++;
          } else if (!isBlank(cur) && /^\s{2,}/.test(cur) && items.length) { items[items.length - 1].push(cur); i++; }
          else if (isBlank(cur) && MD_LIST.test(lines[i + 1] ?? '')) i++;
          else break;
        }
        const tag = ordered ? 'ol' : 'ul';
        blocks.push(`<${tag}>${items.map(it => `<li>${mdParagraph(it, collect)}</li>`).join('')}</${tag}>`);
        sawContent = true; continue;
      }
      if (line.includes('|') && MD_TABLE_SEP.test(lines[i + 1] ?? '')) {
        const head = mdSplitRow(line);
        i += 2;
        blocks.push(`<p><strong>${head.map(c => inlineToHtml(c, collect)).join(' | ')}</strong></p>`);
        while (i < lines.length && lines[i].includes('|') && !isBlank(lines[i])) { blocks.push(`<p>${mdSplitRow(lines[i]).map(c => inlineToHtml(c, collect)).join(' | ')}</p>`); i++; }
        sawContent = true; continue;
      }
      const para = [];
      while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) { para.push(lines[i]); i++; }
      blocks.push(`<p>${mdParagraph(para, collect)}</p>`);
      sawContent = true;
    }
    return { title: title && title.length ? title.slice(0, 100) : null, html: blocks.join(''), text: blocks.map(mdPlain).join('\n'), images };
  }
  function looksLikeMarkdown(text) {
    if (!text || text.length > 200000) return false;
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let block = 0;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (MD_HEADING.test(l) || MD_FENCE.test(l) || MD_QUOTE.test(l) || /^\s*([-*+]|\d{1,9}[.)])\s+\S/.test(l) || (l.includes('|') && MD_TABLE_SEP.test(lines[i + 1] ?? ''))) block++;
    }
    if (block >= 1 && lines.length >= 2) return true;
    if (MD_HEADING.test(lines[0] ?? '') || MD_FENCE.test(lines[0] ?? '')) return true;
    return /\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*\n]+\*\*|~~[^~\n]+~~/.test(text);
  }
  const htmlHasStructure = html => /<(h[1-6]|ul|ol|li|blockquote|strong|b|em|i|a\s|table)\b/i.test(html);
  function textStats(text) {
    const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const words = (text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9][\w'’-]*/g) || []).length;
    return { cjk, words, minutes: Math.max(1, Math.round(cjk / 400 + words / 200)) };
  }
  /** 文章本机备份：同一篇 10 分钟内覆盖最新版，每篇 5 版，最多 30 篇（schedule-store.reduceBackups） */
  function reduceBackups(list, id, version) {
    const markdown = version.markdown.slice(0, 200000);
    if (!markdown.trim() && !version.title.trim()) return list;
    const cur = list.find(b => b.id === id);
    const versions = cur ? [...cur.versions] : [];
    const latest = versions[0];
    if (latest && latest.markdown === markdown && latest.title === version.title) return list;
    const entry = { ...version, markdown };
    if (latest && version.savedAt - latest.savedAt < 10 * 60e3) versions[0] = entry; else versions.unshift(entry);
    return [{ id, versions: versions.slice(0, 5) }, ...list.filter(b => b.id !== id)].slice(0, 30);
  }
  /** X 计字（twitter-text v3 简化版）：CJK/emoji 算 2，链接 23，上限 280 */
  function tweetLength(text) {
    let len = 0;
    const rest = text.replace(/https?:\/\/\S+/g, () => { len += 23; return ''; });
    for (const ch of rest) {
      const c = ch.codePointAt(0);
      len += (c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247)) ? 1 : 2;
    }
    return len;
  }

  // ---------------- 发帖节奏（compose/schedule-slots.ts） ----------------
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const DEFAULT_SCHEDULE = {
    windows: [
      { id: 'w1', days: ALL_DAYS, start: '09:00', end: '10:00', perHour: 1 },
      { id: 'w2', days: ALL_DAYS, start: '12:00', end: '13:00', perHour: 1 },
      { id: 'w3', days: ALL_DAYS, start: '18:00', end: '19:00', perHour: 1 },
      { id: 'w4', days: ALL_DAYS, start: '21:00', end: '22:00', perHour: 1 },
    ],
    minGapMinutes: 15, leadMinutes: 10, randomize: true, horizonDays: 14,
  };
  function parseClock(v) {
    if (typeof v !== 'string') return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h > 23 || mi > 59 ? null : h * 60 + mi;
  }
  const parseClockEnd = v => (v === '24:00' ? 1440 : parseClock(v));
  const pad2 = n => String(n).padStart(2, '0');
  const formatClock = m => (m >= 1440 ? '24:00' : `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`);
  function normalizeSchedule(raw) {
    const b = DEFAULT_SCHEDULE;
    if (!raw || typeof raw !== 'object') return JSON.parse(JSON.stringify(b));
    const pick = (v, opts, f) => (opts.includes(Number(v)) ? Number(v) : f);
    const ids = new Set();
    const windows = (Array.isArray(raw.windows) ? raw.windows : b.windows).map((w, i) => {
      const s = parseClock(w?.start), e = parseClockEnd(w?.end);
      if (s === null || e === null || e <= s) return null;
      let id = typeof w.id === 'string' && w.id ? w.id : `w${i + 1}`;
      for (let n = 2; ids.has(id); n++) id = `${w.id || 'w'}-${n}`;
      ids.add(id);
      const days = Array.isArray(w.days) ? [...new Set(w.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : ALL_DAYS;
      return { id, days, start: formatClock(s), end: formatClock(e), perHour: Math.min(4, Math.max(1, Math.round(Number(w.perHour) || 1))) };
    }).filter(Boolean);
    return {
      windows,
      minGapMinutes: pick(raw.minGapMinutes, [0, 10, 15, 30, 60, 120], b.minGapMinutes),
      leadMinutes: pick(raw.leadMinutes, [0, 5, 10, 30, 60], b.leadMinutes),
      randomize: typeof raw.randomize === 'boolean' ? raw.randomize : b.randomize,
      horizonDays: pick(raw.horizonDays, [7, 14, 30], b.horizonDays),
    };
  }
  const startOfLocalDay = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const localDayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function windowMinutes(w) { const s = parseClock(w.start), e = parseClockEnd(w.end); return s === null || e === null || e <= s ? null : { start: s, end: e }; }
  function mergeRanges(ranges) {
    const out = [];
    for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
      const last = out[out.length - 1];
      if (last && r.start <= last.end) last.end = Math.max(last.end, r.end); else out.push({ ...r });
    }
    return out;
  }
  function usedInHour(plan, occupied) {
    const used = new Set();
    for (const at of occupied) {
      if (at < plan.at || at >= plan.at + HOUR_MS) continue;
      const m = Math.floor((at - plan.at) / MINUTE_MS);
      if (plan.ranges.some(r => m >= r.start && m < r.end)) used.add(at);
    }
    return used.size;
  }
  function capacityBetween(settings, occupied, from, until) {
    if (until <= from) return [];
    const out = [], day = startOfLocalDay(from);
    for (let g = 0; day.getTime() < until && g < 400; g++, day.setDate(day.getDate() + 1)) {
      const wd = day.getDay();
      const wins = settings.windows.filter(w => w.days.includes(wd)).map(w => ({ w, r: windowMinutes(w) })).filter(x => x.r);
      if (!wins.length) continue;
      for (let h = 0; h < 24; h++) {
        const hourAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
        if (hourAt + HOUR_MS <= from || hourAt >= until) continue;
        const ranges = [], wids = [];
        let cap = 0;
        for (const { w, r } of wins) {
          const s = Math.max(r.start, h * 60), e = Math.min(r.end, (h + 1) * 60);
          if (e <= s) continue;
          ranges.push({ start: s - h * 60, end: e - h * 60 }); wids.push(w.id); cap = Math.max(cap, w.perHour);
        }
        if (!cap) continue;
        const plan = { at: hourAt, capacity: cap, used: 0, free: cap, ranges: mergeRanges(ranges), windows: [...new Set(wids)] };
        plan.used = usedInHour(plan, occupied);
        plan.free = Math.max(0, plan.capacity - plan.used);
        out.push(plan);
      }
    }
    return out;
  }
  const isOccupied = (at, occupied, gap) => occupied.some(t => Math.abs(t - at) < Math.max(gap, 1) * MINUTE_MS);
  function pickSlotInHour(plan, settings, occupied, now, random = Math.random) {
    const earliest = now + settings.leadMinutes * MINUTE_MS, cand = [];
    for (const r of plan.ranges) for (let m = r.start; m < r.end; m++) {
      const at = plan.at + m * MINUTE_MS;
      if (at < earliest || isOccupied(at, occupied, settings.minGapMinutes)) continue;
      cand.push(at);
    }
    if (!cand.length) return null;
    if (!settings.randomize) {
      if (usedInHour(plan, occupied) === 0) return cand[0];
      const total = plan.ranges.reduce((a, r) => a + (r.end - r.start), 0), first = plan.ranges[0] ? plan.ranges[0].start : 0;
      const free = new Set(cand.map(at => (at - plan.at) / MINUTE_MS)), cap = Math.max(1, plan.capacity);
      for (let k = 0; k < cap; k++) {
        const target = first + Math.floor((k * total) / cap);
        if (free.has(target)) return plan.at + target * MINUTE_MS;
      }
      return cand[0];
    }
    return cand[Math.min(cand.length - 1, Math.floor(random() * cand.length))];
  }
  function nextFreeSlots(settings, occupied, now, count = 1, random = Math.random) {
    if (count <= 0 || !settings.windows.length) return [];
    const from = now + settings.leadMinutes * MINUTE_MS;
    const plans = capacityBetween(settings, occupied, from, from + settings.horizonDays * DAY_MS);
    const out = [];
    for (const plan of plans) {
      while (out.length < count) {
        const taken = [...occupied, ...out];
        if (usedInHour(plan, taken) >= plan.capacity) break;
        const at = pickSlotInHour(plan, settings, taken, now, random);
        if (at === null) break;
        out.push(at);
      }
      if (out.length >= count) break;
    }
    return out;
  }
  function capacitySummary(settings, occupied, now, days = 7) {
    const until = startOfLocalDay(now).getTime() + days * DAY_MS;
    const map = new Map();
    for (const plan of capacityBetween(settings, occupied, now, until)) {
      const k = localDayKey(plan.at);
      let d = map.get(k);
      if (!d) { d = { at: startOfLocalDay(plan.at).getTime(), hours: [], capacity: 0, used: 0, free: 0 }; map.set(k, d); }
      d.hours.push(plan); d.capacity += plan.capacity; d.used += plan.used; d.free += plan.free;
    }
    const list = [...map.values()].sort((a, b) => a.at - b.at);
    return { capacity: list.reduce((s, d) => s + d.capacity, 0), used: list.reduce((s, d) => s + d.used, 0), free: list.reduce((s, d) => s + d.free, 0), days: list };
  }
  function recommendTimes(cells, slotHours = HEATMAP_SLOT_HOURS, count = 3) {
    const scored = [];
    for (let s = 0; s < (cells[0]?.length ?? 0); s++) {
      const v = cells.map(r => r[s]).filter(x => typeof x === 'number');
      if (v.length) scored.push({ slot: s, score: v.reduce((a, b) => a + b, 0) / v.length });
    }
    return scored.sort((a, b) => b.score - a.score || a.slot - b.slot).slice(0, count).map(({ slot }) => formatClock((slot * slotHours + 1) * 60)).sort();
  }
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function dayLabel(at, now) {
    const diff = Math.round((startOfLocalDay(at).getTime() - startOfLocalDay(now).getTime()) / DAY_MS);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === 2) return '后天';
    const d = new Date(at);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  }
  const slotLabel = (at, now) => { const d = new Date(at); return `${dayLabel(at, now)} ${formatClock(d.getHours() * 60 + d.getMinutes())}`; };

  // ---------------- AI 味（ai-check/evidence + shared/ai-flavor） ----------------
  const AI_MAX_REPLIES = 10, AI_MIN_REPLIES = 6, AI_MIN_AUTHORS = 4, AI_MAX_PER_AUTHOR = 2;
  const AI_DECISION = { strong: 0.55, weak: 0.45, suspect: 0.4, fast: 0.6, maxShort: 0.05, maxCv: 0.45 };
  const TCO = /https:\/\/t\.co\/\S+/g, LEADING_MENTIONS = /^(@\w+\s+)+/;
  const aiCut = (v, max) => [...v.replace(TCO, '').trim()].slice(0, max).join('').trim();
  /** 账号回复证据收集（对齐上游 ReplyCollector.observeApi）：tweets 为 {postId, handle, text, inReplyToId, inReplyToHandle} */
  function collectReplies(handle, tweets, limit = AI_MAX_REPLIES) {
    const owner = handle.toLowerCase(), known = new Map();
    for (const t of tweets) if (t.postId && t.text) known.set(t.postId, { text: t.text, handle: (t.handle || '').toLowerCase() });
    const replies = [], parents = new Set(), perAuthor = new Map(), authorOf = new Map();
    const own = tweets.filter(t => (t.handle || '').toLowerCase() === owner && t.inReplyToId && t.postId && t.text)
      .sort((a, b) => (snowflakeMs(b.postId) ?? 0) - (snowflakeMs(a.postId) ?? 0));
    const seen = new Set();
    for (const t of own) {
      if (replies.length >= limit) break;
      if (seen.has(t.postId)) continue;
      const author = (t.inReplyToHandle || known.get(t.inReplyToId)?.handle || '').toLowerCase();
      if (!author || author === owner) continue;
      if (parents.has(t.inReplyToId)) continue;
      if ((perAuthor.get(author) || 0) >= AI_MAX_PER_AUTHOR) continue;
      const text = aiCut(t.text.replace(LEADING_MENTIONS, ''), 200);
      if (!text) continue;
      const pt = known.get(t.inReplyToId)?.text;
      parents.add(t.inReplyToId); seen.add(t.postId);
      perAuthor.set(author, (perAuthor.get(author) || 0) + 1);
      authorOf.set(t.postId, author);
      replies.push({ id: t.postId, parent: pt ? aiCut(pt, 80) || null : null, text });
    }
    const authors = new Set(replies.map(r => authorOf.get(r.id))).size;
    return { replies, authors, enough: replies.length >= AI_MIN_REPLIES && authors >= AI_MIN_AUTHORS };
  }
  function gapsFromIds(replies) {
    const at = replies.map(r => snowflakeMs(r.id)).filter(Boolean).sort((a, b) => a - b);
    return at.slice(1).map((x, i) => Math.round((x - at[i]) / 1000));
  }
  function rhythmFromReplies(replies, gaps) {
    const lens = replies.map(r => [...r.text.replace(LEADING_MENTIONS, '').replace(TCO, '').trim()].length);
    const n = Math.max(lens.length, 1), mean = lens.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(lens.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
    return { fast: gaps.filter(g => g <= 90).length / Math.max(gaps.length, 1), short: lens.filter(v => v <= 6).length / n, cv: mean ? sd / mean : 0 };
  }
  function aiDecide(score, r) {
    if (score >= AI_DECISION.strong) return 'ai';
    const mech = r.fast >= AI_DECISION.fast && r.short <= AI_DECISION.maxShort && r.cv <= AI_DECISION.maxCv;
    if (score >= AI_DECISION.weak && mech) return 'ai';
    return score >= AI_DECISION.suspect ? 'suspect' : 'human';
  }
  /**
   * 本地 AI 味分数（0–1）。上游这一步由服务端大模型按「AI 套路」清单打分（question.json），
   * 浏览器里没有模型，这里把同一份清单逐条做成可解释的本地特征：
   * 工整完整句、固定骨架（先肯定/复述再升华「…才是关键」）、以提问结尾、长度均匀、少短句、回复间隔机械；
   * 口语毛边（哈哈/笑死/卧槽/重复标点/纯表情）往真人方向扣分。
   */
  const AI_SKELETON_HEAD = /^(确实|的确|说得好|说得对|太对了|很有道理|有道理|非常认同|完全同意|很赞同|赞同|这个观点|这个思路|这个角度|这个分享|这篇|感谢分享|谢谢分享|好问题|great point|totally agree|absolutely|exactly|so true|this is (so|such|a)|love this|well said|interesting (take|point))/i;
  const AI_SKELETON_BODY = /才是(关键|核心|重点|根本|王道)|关键在于|本质上|归根结底|值得(深思|思考|关注)|不仅.{1,20}(更|还)|不是.{1,24}而是|换句话说|说到底|核心是|真正的|the key is|at the end of the day|it's not .{1,30} it's|what matters/i;
  const AI_CASUAL = /哈哈|笑死|卧槽|我靠|草{2,}|绷不住|乐了|233|hhh|lol|lmao|wtf|xswl|yyds|？{2,}|\?{2,}|！{2,}|!{2,}|。。|\.\.\.\.|[啊呀哇嘿]{2,}/i;
  function aiLocalScore(replies, rhythm) {
    const n = Math.max(replies.length, 1);
    const frac = pred => replies.filter(pred).length / n;
    const texts = replies.map(r => r.text.replace(LEADING_MENTIONS, '').replace(TCO, '').trim());
    const complete = texts.filter(t => [...t].length >= 15 && /[。！？.!?」”)]$/.test(t)).length / n;
    const question = texts.filter(t => /[？?]\s*$/.test(t)).length / n;
    const skeleton = texts.filter(t => AI_SKELETON_HEAD.test(t) || AI_SKELETON_BODY.test(t)).length / n;
    const casual = texts.filter(t => AI_CASUAL.test(t) || isPureEmojiText(t)).length / n;
    const uniform = 1 - Math.min(rhythm.cv / 0.6, 1);
    const noShort = 1 - Math.min(rhythm.short / 0.3, 1);
    const features = { skeleton, question, complete, uniform, noShort, fast: rhythm.fast, casual };
    const raw = 0.08 + 0.26 * skeleton + 0.14 * question + 0.16 * complete + 0.14 * uniform + 0.1 * noShort + 0.12 * rhythm.fast - 0.3 * casual;
    void frac;
    return { score: Math.min(1, Math.max(0, raw)), features };
  }
  const FLAVOR_TIERS = [
    { min: 0.8, tone: 'ai', pool: 'aiMax', zh: 'AI 感爆棚' }, { min: 0.55, tone: 'ai', pool: 'aiStrong', zh: 'AI 味很冲' },
    { min: 0.45, tone: 'mixed', pool: 'aiBit', zh: '有点 AI 味' }, { min: 0.4, tone: 'mixed', pool: 'unsure', zh: '人机难辨' },
    { min: 0.2, tone: 'human', pool: 'humanMostly', zh: '人味为主' }, { min: 0, tone: 'human', pool: 'humanMax', zh: '活人感爆棚' },
  ];
  function fnv(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function pickRoast(pool, seed) { const lines = XS_DATA.roasts[pool] || ['']; return seed ? lines[fnv(`${seed.toLowerCase()}:${pool}`) % lines.length] : lines[0]; }
  function flavorOf(score, verdict, rhythm, seed) {
    const c = Math.min(1, Math.max(0, score));
    const percent = Math.round((c * 100) / 5) * 5;
    let tier = FLAVOR_TIERS.find(t => c >= t.min) || FLAVOR_TIERS[FLAVOR_TIERS.length - 1];
    if (verdict === 'ai' && tier.tone !== 'ai') tier = FLAVOR_TIERS[1];
    if (verdict === 'human' && tier.tone === 'ai') tier = FLAVOR_TIERS[2];
    let pool = tier.pool;
    if (tier.tone !== 'human' && rhythm) { if (rhythm.fast >= 0.6) pool = 'clockwork'; else if (rhythm.short <= 0.05 && rhythm.cv <= 0.3) pool = 'uniform'; }
    return { percent, tone: tier.tone, level: tier.zh, roast: pickRoast(pool, seed) };
  }
  function judgeAi(handle, replies) {
    const gaps = gapsFromIds(replies);
    const rhythm = rhythmFromReplies(replies, gaps);
    const { score, features } = aiLocalScore(replies, rhythm);
    const verdict = replies.length < AI_MIN_REPLIES ? 'insufficient' : aiDecide(score, rhythm);
    return { handle, score, verdict, rhythm, features, flavor: flavorOf(score, verdict, rhythm, handle), replyCount: replies.length };
  }
  /** 单条回复的 AI 味（0–1）：只看这一条文本的模板特征，短回复和口语回复不判，宁漏勿误。 */
  const AI_LIST_MARK = /(首先|其次|再次|最后|第[一二三四]|^\s*\d[.、)]|\n\s*\d[.、)]|[•·]\s)/gm;
  const AI_SUMUP = /——|一句话[:：]|总之|总的来说|综上|简单来说|简而言之|in short|in summary|tl;dr/i;
  const AI_STOCK = /说得太对|值得一提|不得不说|非常有价值|很有价值|受益匪浅|深有同感|很有启发|学到了|干货满满|感谢分享|great insight|thanks for sharing|this is a great|couldn't agree more|spot on|game.?changer/i;
  function aiReplyScore(text) {
    const t = String(text || '').replace(LEADING_MENTIONS, '').replace(TCO, '').trim();
    const len = [...t].length;
    if (len < 20) return { score: 0, reasons: [] };
    let s = 0; const why = [];
    const head = AI_SKELETON_HEAD.test(t), body = AI_SKELETON_BODY.test(t);
    if (head) { s += 0.3; why.push('先肯定再展开'); }
    if (body) { s += 0.3; why.push(/不是.{1,24}而是|it's not/i.test(t) ? '不是…而是…句式' : '升华总结'); }
    if (head && body) s += 0.1;
    if (/[？?]\s*$/.test(t) && len >= 30) { s += 0.15; why.push('结尾反问'); }
    if (/[。！.!]\s*$/.test(t) && len >= 40) { s += 0.1; why.push('工整长句'); }
    const marks = (t.match(AI_LIST_MARK) || []).length;
    if (marks >= 2 || (t.match(/[、]/g) || []).length >= 3) { s += 0.15; why.push('分点排比'); }
    if (AI_SUMUP.test(t)) { s += 0.1; why.push('总结口吻'); }
    if (AI_STOCK.test(t)) { s += 0.15; why.push('套话'); }
    if (AI_CASUAL.test(t) || isPureEmojiText(t)) s *= 0.3;
    return { score: Math.min(1, Math.max(0, s)), reasons: why };
  }
