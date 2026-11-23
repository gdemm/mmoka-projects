(function () {
  'use strict';
  var S = window.SM;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var wxSpan = function (ch) { var w = S.GAN_WX[ch] || S.ZHI_WX[ch] || ch; return '<span class="wx" style="color:' + (S.WX_COLOR[w] || 'inherit') + '">' + esc(ch) + '</span>'; };

  /* ---------- 通用 ---------- */
  // tabs
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    document.querySelectorAll('#tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    document.querySelectorAll('.pane').forEach(function (p) { p.classList.toggle('on', p.id === b.dataset.t); });
    location.hash = b.dataset.t;
    window.scrollTo(0, 0);
  });
  // city selects
  document.querySelectorAll('.citysel').forEach(function (sel) {
    var h = '<option value="">不选</option>';
    Object.keys(S.CITIES).forEach(function (c) { h += '<option value="' + c + '">' + c + '</option>'; });
    sel.innerHTML = h;
  });

  function parseDT(date, time) {
    var d = date.split('-').map(Number), t = (time || '12:00').split(':').map(Number);
    return { y: d[0], m: d[1], d: d[2], h: t[0], mi: t[1] || 0 };
  }
  // 真太阳时 = 北京时间 + (经度-120)×4分 + 均时差
  function trueSolar(dt, lon) {
    var base = Date.UTC(dt.y, dt.m - 1, dt.d, dt.h, dt.mi);
    var n = Math.floor((base - Date.UTC(dt.y, 0, 0)) / 864e5);
    var B = 2 * Math.PI * (n - 81) / 364;
    var eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    var corr = (lon - 120) * 4 + eot;
    var x = new Date(base + corr * 60000);
    return { dt: { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), h: x.getUTCHours(), mi: x.getUTCMinutes() }, corr: corr };
  }
  function adjTime(f) {
    var dt = parseDT(f.date.value, f.time.value);
    var lon = parseFloat((f.lon && f.lon.value) || '') || S.CITIES[f.city.value];
    if (f.tst.checked && lon) {
      var r = trueSolar(dt, lon);
      return { dt: r.dt, note: '真太阳时校正 ' + (r.corr >= 0 ? '+' : '') + r.corr.toFixed(1) + ' 分钟（东经 ' + lon + '°）→ ' + fmt(r.dt) };
    }
    return { dt: dt, note: f.tst.checked ? '未选城市/经度，按北京时间计算' : '按北京时间计算（未做真太阳时校正）' };
  }
  function fmt(dt) { var p = function (n) { return (n < 10 ? '0' : '') + n; }; return dt.y + '-' + p(dt.m) + '-' + p(dt.d) + ' ' + p(dt.h) + ':' + p(dt.mi); }

  /* ---------- 五行力量 ---------- */
  function wuxingScore(gans, zhis) {
    var sc = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    gans.forEach(function (g) { sc[S.GAN_WX[g]] += 1; });
    zhis.forEach(function (z, i) {
      var hs = S.HIDE[z], w = hs.length === 1 ? [1] : hs.length === 2 ? [0.7, 0.3] : [0.6, 0.3, 0.1];
      var k = i === 1 ? 2 : 1; // 月令加倍
      hs.forEach(function (h, j) { sc[S.GAN_WX[h]] += w[j] * k; });
    });
    var tot = 0; S.WX.forEach(function (w) { tot += sc[w]; });
    return { sc: sc, tot: tot };
  }
  function shengWo(w) { for (var k in S.SHENG) if (S.SHENG[k] === w) return k; }
  function keWo(w) { for (var k in S.KE) if (S.KE[k] === w) return k; }
  function strength(dayGan, ws) {
    var me = S.GAN_WX[dayGan], yin = shengWo(me);
    var ratio = (ws.sc[me] + ws.sc[yin]) / ws.tot;
    var lv = ratio >= 0.55 ? '偏强' : ratio >= 0.45 ? '中和' : '偏弱';
    var xi;
    if (lv === '偏强') xi = [S.SHENG[me], S.KE[me], keWo(me)].sort(function (a, b) { return ws.sc[a] - ws.sc[b]; });
    else if (lv === '偏弱') xi = [yin, me].sort(function (a, b) { return ws.sc[a] - ws.sc[b]; });
    else xi = S.WX.slice().sort(function (a, b) { return ws.sc[a] - ws.sc[b]; }).slice(0, 2);
    return { me: me, ratio: ratio, lv: lv, xi: xi };
  }
  function eightChar(dt) {
    var solar = Solar.fromYmdHms(dt.y, dt.m, dt.d, dt.h, dt.mi, 0);
    var lunar = solar.getLunar();
    return { solar: solar, lunar: lunar, ec: lunar.getEightChar() };
  }

  /* ---------- 八字 ---------- */
  $('#fBazi').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, a = adjTime(f), sex = +f.sex.value;
    var o = eightChar(a.dt), ec = o.ec, lunar = o.lunar;
    var cols = [['年柱', 'Year'], ['月柱', 'Month'], ['日柱', 'Day'], ['时柱', 'Time']];
    var gans = [], zhis = [];
    var h = '<div class="card"><h3>四柱</h3><p class="meta">' + esc(a.note) + '<br>农历 ' + esc(lunar.toString()) + ' · 生肖' + esc(lunar.getYearShengXiao()) + '</p>';
    h += '<table class="pillars"><tr><th></th>' + cols.map(function (c) { return '<th>' + c[0] + '</th>'; }).join('') + '</tr>';
    var row = function (label, fn) { return '<tr><td class="lab">' + label + '</td>' + cols.map(function (c) { return '<td>' + fn(c[1]) + '</td>'; }).join('') + '</tr>'; };
    h += row('十神', function (k) { return k === 'Day' ? '<em>日主</em>' : esc(ec['get' + k + 'ShiShenGan']()); });
    h += row('天干', function (k) { var g = ec['get' + k + 'Gan'](); gans.push(g); return '<b class="big">' + wxSpan(g) + '</b>'; });
    h += row('地支', function (k) { var z = ec['get' + k + 'Zhi'](); zhis.push(z); return '<b class="big">' + wxSpan(z) + '</b>'; });
    h += row('藏干', function (k) { var hg = ec['get' + k + 'HideGan'](), ss = ec['get' + k + 'ShiShenZhi'](); return hg.map(function (g, i) { return wxSpan(g) + '<small>' + esc(ss[i]) + '</small>'; }).join('<br>'); });
    h += row('纳音', function (k) { return '<small>' + esc(ec['get' + k + 'NaYin']()) + '</small>'; });
    h += row('长生', function (k) { return '<small>' + esc(ec['get' + k + 'DiShi']()) + '</small>'; });
    h += '</table><p class="meta">日空亡 ' + esc(ec.getDayXunKong()) + ' · 胎元 ' + esc(ec.getTaiYuan()) + ' · 命宫 ' + esc(ec.getMingGong()) + '</p></div>';

    // 五行
    var ws = wuxingScore(gans, zhis), st = strength(gans[2], ws);
    h += '<div class="card"><h3>五行强弱</h3><div class="bars">';
    S.WX.forEach(function (w) {
      var p = ws.sc[w] / ws.tot * 100;
      h += '<div class="bar"><span style="color:' + S.WX_COLOR[w] + '">' + w + '</span><i><b style="width:' + p.toFixed(1) + '%;background:' + S.WX_COLOR[w] + '"></b></i><em>' + p.toFixed(0) + '%</em></div>';
    });
    h += '</div><p>日主 <b>' + wxSpan(gans[2]) + st.me + '</b>，生于' + esc(zhis[1]) + '月。同党（比劫+印）约占 <b>' + (st.ratio * 100).toFixed(0) + '%</b>，判为<b>' + st.lv + '</b>。';
    h += '参考喜用：<b>' + st.xi.map(function (w) { return '<span style="color:' + S.WX_COLOR[w] + '">' + w + '</span>'; }).join('、') + '</b>。</p>';
    h += '<p class="hint">算法：天干各计 1 分，地支按藏干本气/中气/余气分配，月令加倍；只是粗估，格局、调候、合冲会改变结论（得令为重，见《滴天髓》旺衰论）。</p></div>';

    // 日主简评：穷通宝鉴
    var qt = window.QIONGTONG[gans[2] + zhis[1]];
    h += '<div class="card"><h3>日主简评</h3>';
    h += '<p>' + dayGanText(gans[2], st) + '</p>';
    var ssCount = {};
    ['Year', 'Month', 'Time'].forEach(function (k) { var s = ec['get' + k + 'ShiShenGan'](); ssCount[s] = (ssCount[s] || 0) + 1; });
    var top = Object.keys(ssCount).sort(function (a, b) { return ssCount[b] - ssCount[a]; });
    h += '<p>天干透出十神：' + top.map(function (s) { return '<b>' + s + '</b>（' + esc(S.SHISHEN[s] || '') + '）'; }).join('；') + '。</p>';
    if (qt) {
      h += '<details open><summary>《穷通宝鉴》· ' + esc(qt.s) + '</summary>' + qt.p.slice(0, 2).map(function (t) { return '<blockquote>' + esc(t) + '</blockquote>'; }).join('') + '</details>';
    }
    h += '</div>';

    // 大运流年
    var yun = ec.getYun(sex);
    var dys = yun.getDaYun(10);
    var nowY = new Date().getFullYear();
    h += '<div class="card"><h3>大运</h3><p class="meta">' + (sex ? '男' : '女') + '命，' + yun.getStartYear() + ' 年 ' + yun.getStartMonth() + ' 个月 ' + yun.getStartDay() + ' 天起运（交运约 ' + esc(yun.getStartSolar().toYmd()) + '），' + (yun.isForward() ? '顺排' : '逆排') + '</p><div class="dayun">';
    var cur = null;
    dys.slice(1, 9).forEach(function (d) {
      var on = nowY >= d.getStartYear() && nowY <= d.getEndYear();
      if (on) cur = d;
      var gz = d.getGanZhi();
      h += '<div class="dy' + (on ? ' on' : '') + '"><b>' + wxSpan(gz[0]) + wxSpan(gz[1]) + '</b><small>' + d.getStartAge() + '岁</small><small>' + d.getStartYear() + '</small></div>';
    });
    h += '</div>';
    if (cur) {
      h += '<h3>流年（当前大运 ' + esc(cur.getGanZhi()) + '）</h3><div class="dayun">';
      cur.getLiuNian().forEach(function (ln) {
        var on = ln.getYear() === nowY;
        h += '<div class="dy' + (on ? ' on' : '') + '"><b>' + wxSpan(ln.getGanZhi()[0]) + wxSpan(ln.getGanZhi()[1]) + '</b><small>' + ln.getYear() + '</small><small>' + ln.getAge() + '岁</small></div>';
      });
      h += '</div>';
      var lnNow = Solar.fromYmd(nowY, 7, 1).getLunar().getYearInGanZhi();
      h += '<p>' + nowY + ' 年流年 <b>' + esc(lnNow) + '</b>：' + liunianText(gans[2], lnNow, zhis[2], st) + '</p>';
    }
    h += '</div>';
    $('#oBazi').innerHTML = h;
    $('#oBazi').scrollIntoView({ behavior: 'smooth' });
  });

  var DAYGAN = {
    甲: '甲木如参天大树，正直向上、有担当，喜庚金修剪、丙火照暖。', 乙: '乙木如花草藤萝，柔韧灵活、善于依附与变通。',
    丙: '丙火如太阳，热情开朗、光明磊落，喜壬水相辅。', 丁: '丁火如烛火灯光，细腻温和、内敛有思想，喜甲木引燃。',
    戊: '戊土如高山城墙，厚重守信、稳健包容。', 己: '己土如田园之土，柔和细致、善于积累与滋养。',
    庚: '庚金如刀剑顽铁，刚毅果断、讲义气，喜丁火锻炼成器。', 辛: '辛金如珠玉首饰，精致敏感、重颜面与品位，喜壬水淘洗。',
    壬: '壬水如江河大海，聪明豁达、志向远大、好动。', 癸: '癸水如雨露泉水，细腻多思、善谋略、润物无声。'
  };
  function dayGanText(g, st) {
    var t = DAYGAN[g];
    if (st.lv === '偏强') t += '身偏强，精力足、主见强，宜以所长输出（食伤）、求财或受约束（官杀）来发挥。';
    else if (st.lv === '偏弱') t += '身偏弱，宜借力：多学习、得贵人长辈（印）或同伴合作（比劫）相助，量力而行。';
    else t += '日主中和，五行相对平衡，顺势而为即可。';
    return t;
  }
  function liunianText(dayGan, gz, dayZhi, st) {
    var w = S.GAN_WX[gz[0]], me = S.GAN_WX[dayGan], rel;
    if (w === me) rel = '比劫之年，同伴与竞争并存';
    else if (S.SHENG[w] === me) rel = '印星之年，利学习、得助';
    else if (S.SHENG[me] === w) rel = '食伤之年，利表达、创作';
    else if (S.KE[me] === w) rel = '财星之年，财务与机会较多';
    else rel = '官杀之年，压力与责任加重';
    var good = st.xi.indexOf(w) >= 0 ? '，流年天干为参考喜用，整体偏顺' : '';
    var zc = S.pair(S.CHONG, gz[1], dayZhi) ? '；流年地支冲日支，留意家庭与感情变动' : S.pair(S.LIUHE, gz[1], dayZhi) ? '；流年地支合日支，人际与感情有助力' : '';
    return rel + good + zc + '。';
  }

  /* ---------- 紫微 ---------- */
  var ZW_POS = { 巳: [1, 1], 午: [1, 2], 未: [1, 3], 申: [1, 4], 辰: [2, 1], 酉: [2, 4], 卯: [3, 1], 戌: [3, 4], 寅: [4, 1], 丑: [4, 2], 子: [4, 3], 亥: [4, 4] };
  $('#fZiwei').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, a = adjTime(f), dt = a.dt;
    var ti = dt.h === 0 ? 0 : dt.h === 23 ? 12 : Math.floor((dt.h + 1) / 2);
    var as;
    try { as = iztro.astro.bySolar(dt.y + '-' + dt.m + '-' + dt.d, ti, f.sex.value, true, 'zh-CN'); }
    catch (err) { $('#oZiwei').innerHTML = '<div class="card err">起盘失败：' + esc(err.message) + '</div>'; return; }
    var h = '<div class="card"><h3>命盘十二宫</h3><p class="meta">' + esc(a.note) + '</p><div class="zw">';
    var ming = null;
    as.palaces.forEach(function (p) {
      var pos = ZW_POS[p.earthlyBranch];
      if (p.name === '命宫') ming = p;
      var stars = p.majorStars.map(function (s) {
        return '<b class="ms">' + esc(s.name) + (s.brightness ? '<sup>' + esc(s.brightness) + '</sup>' : '') + (s.mutagen ? '<i class="hua">' + esc(s.mutagen) + '</i>' : '') + '</b>';
      }).join('');
      var minor = p.minorStars.map(function (s) { return esc(s.name) + (s.mutagen ? '<i class="hua">' + esc(s.mutagen) + '</i>' : ''); }).join(' ');
      h += '<div class="zp' + (p.name === '命宫' ? ' ming' : '') + '" style="grid-row:' + pos[0] + ';grid-column:' + pos[1] + '">' +
        '<div class="zs">' + (stars || '<span class="empty">空宫</span>') + '</div><div class="zm">' + minor + '</div>' +
        '<div class="zr">' + (p.decadal ? p.decadal.range.join('-') + '岁' : '') + '</div>' +
        '<div class="zf"><span>' + esc(p.heavenlyStem + p.earthlyBranch) + '</span><b>' + esc(p.name) + (p.isBodyPalace ? '·身' : '') + '</b></div></div>';
    });
    h += '<div class="zc"><b>' + esc(as.fiveElementsClass) + '</b><span>斗数干支 ' + esc(as.chineseDate) + '</span><span>农历 ' + esc(as.lunarDate) + '</span><span>命主 ' + esc(as.soul) + ' · 身主 ' + esc(as.body) + '</span><span>' + esc(as.zodiac) + ' · ' + esc(as.sign) + '</span></div>';
    h += '</div></div>';
    // 命宫解读
    var names = ming.majorStars.map(function (s) { return s.name; });
    var borrowed = false;
    if (!names.length) {
      var opp = as.palaces[(as.palaces.indexOf(ming) + 6) % 12];
      names = opp.majorStars.map(function (s) { return s.name; }); borrowed = true;
    }
    h += '<div class="card"><h3>命宫主星</h3>';
    if (borrowed) h += '<p class="hint">命宫无主星，借对宫（迁移宫）主星参看。</p>';
    names.forEach(function (n) { if (S.ZW_STAR[n]) h += '<p><b>' + n + '</b>：' + S.ZW_STAR[n] + '</p>'; });
    var hua = [];
    as.palaces.forEach(function (p) { p.majorStars.concat(p.minorStars).forEach(function (s) { if (s.mutagen) hua.push(s.name + '化' + s.mutagen + '入' + p.name); }); });
    h += '<p class="meta">生年四化：' + esc(hua.join('、')) + '</p>';
    h += '<p class="hint">排盘由 iztro 完成；星曜简述为本工具自写摘要，仅作入门参考。</p></div>';
    $('#oZiwei').innerHTML = h;
    $('#oZiwei').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- 奇门 ---------- */
  (function initQ() {
    var n = new Date(Date.now() + 8 * 3600e3), f = $('#fQimen'), p = function (x) { return (x < 10 ? '0' : '') + x; };
    f.date.value = n.getUTCFullYear() + '-' + p(n.getUTCMonth() + 1) + '-' + p(n.getUTCDate());
    f.time.value = p(n.getUTCHours()) + ':' + p(n.getUTCMinutes());
  })();
  var DOOR_JX = { 开门: '吉', 休门: '吉', 生门: '吉', 景门: '平', 杜门: '平', 伤门: '凶', 惊门: '凶', 死门: '凶' };
  $('#fQimen').addEventListener('submit', function (e) {
    e.preventDefault();
    var dt = parseDT(e.target.date.value, e.target.time.value);
    var c = QIMEN.chart(Solar, dt.y, dt.m, dt.d, dt.h, dt.mi);
    var h = '<div class="card"><h3>' + esc(c.dun + c.ju + '局') + ' · ' + esc(c.jieqi + c.yuan) + '</h3>';
    h += '<p class="meta">' + c.gz.map(esc).join(' ') + '｜旬首 ' + esc(c.xun) + '（遁' + esc(c.hidden) + '）· 空亡 ' + esc(c.kong) + '<br>值符 ' + esc(c.zhifu) + ' 落' + QIMEN.INFO[c.zhifuPalace][0] + '宫 · 值使 ' + esc(c.zhishi) + ' 落' + QIMEN.INFO[c.zhishiPalace][0] + '宫</p><div class="qm">';
    [4, 9, 2, 3, 5, 7, 8, 1, 6].forEach(function (n) {
      var p = c.palaces[n];
      if (n === 5) { h += '<div class="qp mid"><b>中五</b><span>地 ' + esc(p.earth) + '</span><small>寄坤二</small></div>'; return; }
      h += '<div class="qp"><div class="qg">' + esc(p.god) + '</div><div class="qs">' + esc(p.star) + '</div><div class="qd ' + (DOOR_JX[p.door] === '吉' ? 'ji' : DOOR_JX[p.door] === '凶' ? 'xiong' : '') + '">' + esc(p.door) + '</div>' +
        '<div class="qst"><span>天 ' + esc(p.sky) + '</span><span>地 ' + esc(p.earth) + '</span></div><div class="qn">' + esc(p.gua + n + ' ' + p.dir) + '</div></div>';
    });
    h += '</div>';
    var good = [];
    [1, 2, 3, 4, 6, 7, 8, 9].forEach(function (n) { var p = c.palaces[n]; if (DOOR_JX[p.door] === '吉' && /[乙丙丁]/.test(p.sky)) good.push(p.dir + '（' + p.door + '+' + p.sky + '奇）'); });
    h += '<p>' + (good.length ? '本时吉方参考：<b>' + esc(good.join('、')) + '</b>——三奇配吉门。' : '本时没有三奇配吉门的宫位，宜守不宜急进。') + '</p>';
    h += '<p class="hint">起局规则参照 Numerologist_skills 的时家转盘主线规则，本工具自写 JS 实现，并与该仓库 Python 排盘脚本 40 组时间逐宫比对一致。只提供盘面，不做具体事项断语。</p></div>';
    $('#oQimen').innerHTML = h;
    $('#oQimen').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- 合婚 ---------- */
  function person(date, time) {
    var o = eightChar(parseDT(date, time || '12:00')), ec = o.ec;
    var gans = [ec.getYearGan(), ec.getMonthGan(), ec.getDayGan(), ec.getTimeGan()];
    var zhis = [ec.getYearZhi(), ec.getMonthZhi(), ec.getDayZhi(), ec.getTimeZhi()];
    var ws = wuxingScore(gans, zhis);
    return { ec: ec, gans: gans, zhis: zhis, ws: ws, st: strength(gans[2], ws), sx: S.SX[S.ZHI.indexOf(zhis[0])], nayin: ec.getYearNaYin() };
  }
  function zhiRel(a, b) {
    if (S.pair(S.LIUHE, a, b)) return ['六合', 1];
    for (var i = 0; i < S.SANHE.length; i++) { var g = S.SANHE[i]; if (a !== b && g.indexOf(a) >= 0 && g.indexOf(b) >= 0 && g.indexOf(a) < 3 && g.indexOf(b) < 3) return ['三合（' + g[3] + '局）', 0.85]; }
    if (S.pair(S.CHONG, a, b)) return ['六冲', 0.2];
    if (S.pair(S.HAI, a, b)) return ['六害', 0.45];
    if (S.pair(S.XING, a, b) || (a === b && '辰午酉亥'.indexOf(a) >= 0)) return ['相刑', 0.5];
    if (a === b) return ['同支', 0.7];
    return ['无合冲', 0.65];
  }
  function wxRel(a, b) {
    if (a === b) return ['比和', 0.7];
    if (S.SHENG[a] === b || S.SHENG[b] === a) return ['相生', 0.9];
    return ['相克', 0.4];
  }
  $('#fHehun').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, A = person(f.d1.value, f.t1.value), B = person(f.d2.value, f.t2.value);
    var items = [];
    // 天干 15
    var tg = 0.5, tgt = [];
    if (S.GANHE[A.gans[2]] === B.gans[2]) { tg = 1; tgt.push('日干五合（' + A.gans[2] + B.gans[2] + '合）'); }
    else if (S.GANHE[A.gans[0]] === B.gans[0]) { tg = 0.85; tgt.push('年干五合'); }
    else tgt.push('年/日干无五合');
    items.push(['天干', 15, tg, tgt.join('，')]);
    var yr = zhiRel(A.zhis[0], B.zhis[0]);
    var isHe = /^(六合|三合)/.test(yr[0]), isBad = /^(六冲|六害|相刑)$/.test(yr[0]);
    var hePart = isHe ? yr[1] : 0.5;
    items.push(['年支合局', 20, hePart, A.sx + ' × ' + B.sx + '：' + yr[0]]);
    items.push(['年支冲害', 15, isBad ? yr[1] : 1, isBad ? '有' + yr[0] + '，需多包容' : '无冲害']);
    var dr = wxRel(A.st.me, B.st.me), dz = zhiRel(A.zhis[2], B.zhis[2]);
    var dayS = (S.GANHE[A.gans[2]] === B.gans[2] ? 1 : dr[1]) * 0.6 + dz[1] * 0.4;
    items.push(['日柱配合', 25, dayS, '日主 ' + A.gans[2] + A.st.me + ' 与 ' + B.gans[2] + B.st.me + ' ' + dr[0] + '；日支 ' + A.zhis[2] + B.zhis[2] + ' ' + dz[0]]);
    var weakA = S.WX.slice().sort(function (x, y) { return A.ws.sc[x] - A.ws.sc[y]; })[0];
    var weakB = S.WX.slice().sort(function (x, y) { return B.ws.sc[x] - B.ws.sc[y]; })[0];
    var helpA = B.ws.sc[weakA] / B.ws.tot, helpB = A.ws.sc[weakB] / A.ws.tot;
    var comp = Math.min(1, (helpA + helpB) / 0.5);
    items.push(['五行互补', 15, comp, '甲方最缺「' + weakA + '」，乙方占 ' + (helpA * 100).toFixed(0) + '%；乙方最缺「' + weakB + '」，甲方占 ' + (helpB * 100).toFixed(0) + '%']);
    var na = wxRel(A.nayin.slice(-1), B.nayin.slice(-1));
    items.push(['纳音', 10, na[1], A.nayin + ' × ' + B.nayin + '：' + na[0]]);
    var total = 0; items.forEach(function (it) { total += it[1] * it[2]; });
    total = Math.round(total);
    var lv = total >= 90 ? ['上上之配', '底子极好，珍惜彼此。'] : total >= 75 ? ['良缘', '基础很好，用心经营可以长久。'] : total >= 60 ? ['中平', '有缘也有磨合，多沟通、多体谅。'] : total >= 45 ? ['需用心经营', '差异较大，但差异也可以互补，关键在相处方式。'] : ['缘分偏浅', '天然摩擦较多，若真心在一起，要付出更多耐心。'];
    var h = '<div class="card"><h3>合婚结果</h3><div class="score"><b>' + total + '</b><span>' + lv[0] + '</span></div><p>' + lv[1] + '</p>';
    h += '<table class="mini"><tr><th>甲方</th><td>' + A.gans.map(function (g, i) { return wxSpan(g) + wxSpan(A.zhis[i]); }).join(' ') + '</td></tr><tr><th>乙方</th><td>' + B.gans.map(function (g, i) { return wxSpan(g) + wxSpan(B.zhis[i]); }).join(' ') + '</td></tr></table>';
    h += '<ul class="items">' + items.map(function (it) { return '<li><b>' + it[0] + '</b><i style="--p:' + (it[2] * 100) + '%"></i><span>' + Math.round(it[1] * it[2]) + '/' + it[1] + '</span><small>' + esc(it[3]) + '</small></li>'; }).join('') + '</ul>';
    h += '<p class="hint">评分维度（天干、年支合与冲害、日柱、五行互补、纳音）参考 yinyuan-skills 的合婚规则；权重与文字为本工具自写。分数只是参考，感情靠经营。</p></div>';
    $('#oHehun').innerHTML = h;
    $('#oHehun').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- 风水 八宅 ---------- */
  var NUM_GUA = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
  var GUA_DIR = { 坎: '北', 坤: '西南', 震: '东', 巽: '东南', 乾: '西北', 兑: '西', 艮: '东北', 离: '南' };
  var BZ_ORDER = ['乾', '坎', '艮', '震', '巽', '离', '坤', '兑'];
  // 游年歌诀《八宅明镜》，转录自 fengshui.skill lib/kanyu/bazhai.py（MIT）
  var SONG = { 乾: '六天五祸绝延生', 坎: '五天生延绝祸六', 艮: '六绝祸生延天五', 震: '延生祸绝五天六', 巽: '天五六祸生绝延', 离: '六五绝延祸生天', 坤: '天延绝生祸五六', 兑: '生祸延绝六五天' };
  var YN = { 生: '生气', 延: '延年', 天: '天医', 祸: '祸害', 六: '六煞', 五: '五鬼', 绝: '绝命' };
  var YN_ORDER = ['生气', '延年', '天医', '伏位', '祸害', '六煞', '五鬼', '绝命'];
  var YN_NOTE = { 生气: '上吉 · 贪狼木', 延年: '上吉 · 武曲金', 天医: '中吉 · 巨门土', 伏位: '小吉 · 辅弼木', 祸害: '小凶 · 禄存土', 六煞: '次凶 · 文曲水', 五鬼: '大凶 · 廉贞火', 绝命: '大凶 · 破军金' };
  var YN_USE = { 生气: '宜大门、主卧、书房', 延年: '宜主卧、客厅', 天医: '宜卧室、餐厅', 伏位: '宜书房、神位', 祸害: '宜卫浴、储物', 六煞: '宜厨房、卫浴', 五鬼: '宜卫浴、杂物间', 绝命: '宜卫浴、储藏' };
  function younian(g) {
    var i = BZ_ORDER.indexOf(g), t = { 伏位: g };
    for (var k = 1; k < 8; k++) t[YN[SONG[g][k - 1]]] = BZ_ORDER[(i + k) % 8];
    return t;
  }
  function east(g) { return '坎离震巽'.indexOf(g) >= 0; }
  $('#fFeng').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, dt = parseDT(f.date.value, '12:00');
    var ec = eightChar(dt).ec, yg = ec.getYear();
    var y = dt.y; // 按立春换年
    if (S.GAN[(y - 4) % 10] + S.ZHI[(y - 4) % 12] !== yg) y -= 1;
    var raw = f.sex.value === 'm' ? ((11 - y % 9) % 9 || 9) : ((y % 9 + 4) % 9 || 9);
    var num = raw === 5 ? (f.sex.value === 'm' ? 2 : 8) : raw, gua = NUM_GUA[num];
    var t = younian(gua);
    var h = '<div class="card"><h3>命卦</h3><div class="score"><b>' + gua + '</b><span>' + (east(gua) ? '东四命' : '西四命') + '</span></div>';
    h += '<p class="meta">按立春分年：' + y + ' 年（' + esc(yg) + '）· 命卦数 ' + num + (raw === 5 ? '（五数' + (f.sex.value === 'm' ? '男寄坤' : '女寄艮') + '）' : '') + '</p>';
    h += '<div class="bagua">';
    var pos = { 西北: 'nw', 北: 'n', 东北: 'ne', 西: 'w', 东: 'e', 西南: 'sw', 南: 's', 东南: 'se' };
    YN_ORDER.forEach(function (n) {
      var g = t[n], d = GUA_DIR[g], ji = YN_ORDER.indexOf(n) < 4;
      h += '<div class="bg ' + pos[d] + (ji ? ' ji' : ' xiong') + '"><b>' + d + '</b><span>' + n + '</span><small>' + YN_NOTE[n] + '</small></div>';
    });
    h += '<div class="bg c">' + gua + '<small>' + (east(gua) ? '东四' : '西四') + '</small></div></div>';
    h += '<p class="hint">上方为“上北下南”方位。吉方：' + YN_ORDER.slice(0, 4).map(function (n) { return n + '在' + GUA_DIR[t[n]]; }).join('，') + '。</p>';
    h += '<ul class="plain">' + YN_ORDER.map(function (n) { return '<li><b>' + n + '（' + GUA_DIR[t[n]] + '）</b>' + YN_NOTE[n] + '，' + YN_USE[n] + '</li>'; }).join('') + '</ul></div>';
    if (f.zuo.value) {
      var zg = f.zuo.value, same = east(zg) === east(gua), zt = younian(zg);
      h += '<div class="card"><h3>宅卦：' + zg + '宅（坐' + GUA_DIR[zg] + '）</h3><p>此宅属<b>' + (east(zg) ? '东四宅' : '西四宅') + '</b>，与你的' + (east(gua) ? '东四命' : '西四命') + (same ? '<b class="ok">相配</b>，命宅同组，较为理想。' : '<b class="no">不同组</b>，可把大门、主卧、床头尽量放在个人吉方来调整。') + '</p>';
      h += '<p class="meta">宅中吉方：' + YN_ORDER.slice(0, 4).map(function (n) { return n + '·' + GUA_DIR[zt[n]]; }).join('，') + '；凶方：' + YN_ORDER.slice(4).map(function (n) { return n + '·' + GUA_DIR[zt[n]]; }).join('，') + '</p></div>';
    }
    h += '<p class="hint pad">命卦公式与游年歌诀依《八宅明镜》，参照 fengshui.skill（MIT）的 bazhai 实现。</p>';
    $('#oFeng').innerHTML = h;
    $('#oFeng').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- 塔罗 ---------- */
  var DECK = [];
  S.TAROT_MAJOR.forEach(function (c, i) { DECK.push({ name: c[0], major: true, n: i, up: c[1], rev: c[2], el: '' }); });
  var MAJOR_EL = '风风水土火土风水火土火风水水火土火风水火火土'.split('');
  DECK.forEach(function (c, i) { c.el = MAJOR_EL[i]; });
  Object.keys(S.TAROT_SUIT).forEach(function (s) {
    S.TAROT_RANK.forEach(function (r) {
      var su = S.TAROT_SUIT[s];
      DECK.push({ name: s + r[0], major: false, suit: s, rank: r[0], el: su[0], up: su[1] + '领域的' + r[1], rev: su[1] + '领域的' + r[1] + '受到' + S.TAROT_REV });
    });
  });
  var ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
  var SUIT_MARK = { 权杖: '杖', 圣杯: '杯', 宝剑: '剑', 星币: '币' };
  function rnd() { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
  // 抽牌规则仿 tarot-skill scripts/draw.py：无放回、关键位大牌加权、时段元素微调、正逆位概率
  function draw(spread) {
    var hr = new Date(Date.now() + 8 * 3600e3).getUTCHours();
    var boost = hr >= 6 && hr < 12 ? ['火', '风'] : hr >= 6 && hr < 18 ? ['水', '土'] : ['major'];
    var pool = DECK.slice(), out = [];
    spread.forEach(function (pos) {
      var ws = pool.map(function (c) {
        var b = pos.key && c.major ? 60 / 28 : 1;
        var hit = (boost.indexOf('major') >= 0 && c.major) || boost.indexOf(c.el) >= 0;
        return b * (hit ? 1.08 : 1);
      });
      var sum = ws.reduce(function (a, b) { return a + b; }, 0), r = rnd() * sum, i = 0;
      while (r >= ws[i] && i < ws.length - 1) { r -= ws[i]; i++; }
      var c = pool.splice(i, 1)[0];
      out.push({ pos: pos.name, card: c, upright: rnd() < (pos.up ? 0.7 : 0.6) });
    });
    return out;
  }
  function cardHTML(d, i) {
    var c = d.card;
    var face = c.major ? '<div class="tn">' + ROMAN[c.n] + '</div><div class="ts">' + c.el + '</div>' : '<div class="tn">' + esc(c.rank) + '</div><div class="ts">' + SUIT_MARK[c.suit] + '</div>';
    return '<div class="tc" style="animation-delay:' + (i * 0.15) + 's"><div class="tpos">' + esc(d.pos) + '</div><div class="tface ' + (c.major ? 'maj' : 'min s-' + c.suit) + (d.upright ? '' : ' rev') + '">' + face + '<div class="tname">' + esc(c.name) + '</div></div>' +
      '<div class="tinfo"><b>' + esc(c.name) + ' · ' + (d.upright ? '正位' : '逆位') + '</b><p>' + esc(d.upright ? c.up : c.rev) + '</p></div></div>';
  }
  function showTarot(spread) {
    var q = $('#tq').value.trim(), res = draw(spread);
    var h = '<div class="card">' + (q ? '<p class="meta">问：' + esc(q) + '</p>' : '') + '<div class="tarot t' + res.length + '">' + res.map(cardHTML).join('') + '</div>';
    var maj = res.filter(function (d) { return d.card.major; }).length, rev = res.filter(function (d) { return !d.upright; }).length;
    h += '<p class="hint">' + (res.length > 1 ? '大牌 ' + maj + ' 张' + (maj >= 2 ? '，事情分量较重、与人生阶段有关' : '') + '；逆位 ' + rev + ' 张' + (rev >= 2 ? '，能量多有阻塞或延迟' : '') + '。' : '') + '用随机数安全接口洗牌；小牌牌义按“花色×数字”规则组合（tarot-skill，MIT）。</p></div>';
    $('#oTarot').innerHTML = h;
  }
  $('#tOne').addEventListener('click', function () { showTarot([{ name: '当前指引', key: 1, up: 0 }]); });
  $('#tThree').addEventListener('click', function () { showTarot([{ name: '过去', key: 0, up: 0 }, { name: '现在', key: 1, up: 0 }, { name: '未来', key: 0, up: 1 }]); });

  /* ---------- 佛语 ---------- */
  function showFo() {
    var Q = window.FO_QUOTES, q = Q[Math.floor(rnd() * Q.length)];
    $('#oFo').innerHTML = '<p class="qq">' + esc(q.q) + '</p><p class="qs">—— ' + esc(q.src.replace(/[【】]/g, '')) + '</p><p class="qt">' + esc(q.t) + ' · ' + esc(q.m) + ' 常引</p>';
  }
  $('#foNext').addEventListener('click', showFo);
  showFo();

  // hash 直达
  var tab = location.hash.slice(1);
  if (tab) { var b = document.querySelector('#tabs button[data-t="' + tab + '"]'); if (b) b.click(); }
})();
