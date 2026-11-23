/* 时家转盘奇门（拆补法）— 自写实现，规则参照 Numerologist_skills/qimen-dunjia 的 mainline 规则说明 */
(function (root) {
  var JIAZI = [];
  var G = '甲乙丙丁戊己庚辛壬癸', Z = '子丑寅卯辰巳午未申酉戌亥';
  for (var i = 0; i < 60; i++) JIAZI.push(G[i % 10] + Z[i % 12]);
  var YANG = ['冬至','小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种'];
  var JU = {
    '冬至':[1,7,4],'小寒':[2,8,5],'大寒':[3,9,6],'立春':[8,5,2],'雨水':[9,6,3],'惊蛰':[1,7,4],
    '春分':[3,9,6],'清明':[4,1,7],'谷雨':[5,2,8],'立夏':[4,1,7],'小满':[5,2,8],'芒种':[6,3,9],
    '夏至':[9,3,6],'小暑':[8,2,5],'大暑':[7,1,4],'立秋':[2,5,8],'处暑':[1,4,7],'白露':[9,3,6],
    '秋分':[7,1,4],'寒露':[6,9,3],'霜降':[5,8,2],'立冬':[6,9,3],'小雪':[5,8,2],'大雪':[4,7,1]
  };
  var STEMS = ['戊','己','庚','辛','壬','癸','丁','丙','乙'];
  var RING = [1,8,3,4,9,2,7,6];
  var STAR = ['天蓬','天任','天冲','天辅','天英','天芮','天柱','天心'];
  var DOOR = ['休门','生门','伤门','杜门','景门','死门','惊门','开门'];
  var GOD_YANG = ['值符','螣蛇','太阴','六合','白虎','玄武','九地','九天'];
  var GOD_YIN = ['值符','九天','九地','玄武','白虎','六合','太阴','螣蛇'];
  var HIDE = {'甲子':'戊','甲戌':'己','甲申':'庚','甲午':'辛','甲辰':'壬','甲寅':'癸'};
  var INFO = {1:['坎','北'],2:['坤','西南'],3:['震','东'],4:['巽','东南'],5:['中','中'],6:['乾','西北'],7:['兑','西'],8:['艮','东北'],9:['离','南']};
  function host(p) { return p === 5 ? 2 : p; }

  function chart(Solar, y, m, d, h, mi) {
    var lunar = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar();
    var jq = lunar.getPrevJieQi(false).getName();
    var dun = YANG.indexOf(jq) >= 0 ? '阳遁' : '阴遁';
    var dayGz = lunar.getDayInGanZhiExact(), timeGz = lunar.getTimeInGanZhi();
    var yuanIdx = Math.floor(JIAZI.indexOf(dayGz) / 5) % 3;
    var ju = JU[jq][yuanIdx];
    // 地盘：阳顺阴逆
    var earth = {};
    for (var k = 0; k < 9; k++) {
      var p = dun === '阳遁' ? ((ju - 1 + k) % 9) + 1 : ((ju - 1 - k + 18) % 9) + 1;
      earth[p] = STEMS[k];
    }
    var ti = JIAZI.indexOf(timeGz);
    var xun = JIAZI[ti - (ti % 10)];
    var hidden = HIDE[xun];
    var stemPal = function (s) { for (var q in earth) if (earth[q] === s) return +q; };
    var xunRaw = stemPal(hidden), xunPal = host(xunRaw);
    var zhifuStar = STAR[RING.indexOf(xunPal)];
    var zhishiDoor = DOOR[RING.indexOf(xunPal)];
    var tStem = timeGz[0] === '甲' ? hidden : timeGz[0];
    var target = host(stemPal(tStem));
    var off = (RING.indexOf(target) - RING.indexOf(xunPal) + 8) % 8;
    var pal = {};
    for (var j = 1; j <= 9; j++) pal[j] = { palace: j, gua: INFO[j][0], dir: INFO[j][1], earth: earth[j], sky: '', star: '', door: '', god: '' };
    RING.forEach(function (home, idx) {
      var to = RING[(idx + off) % 8];
      pal[to].star = STAR[idx];
      pal[to].sky = earth[home] + (home === 2 ? earth[5] : '');
      if (home === 2) pal[to].star += '·禽';
    });
    var steps = ti % 10;
    var stepDir = dun === '阳遁' ? 1 : -1;
    var doorRaw = ((xunRaw - 1 + stepDir * steps) % 9 + 9) % 9 + 1;
    var doorTo = host(doorRaw);
    var doff = (RING.indexOf(doorTo) - RING.indexOf(xunPal) + 8) % 8;
    RING.forEach(function (home, idx) { pal[RING[(idx + doff) % 8]].door = DOOR[idx]; });
    var gods = dun === '阳遁' ? GOD_YANG : GOD_YIN;
    var start = RING.indexOf(target);
    for (var g = 0; g < 8; g++) pal[RING[(start + g) % 8]].god = gods[g];
    return {
      jieqi: jq, dun: dun, yuan: ['上元','中元','下元'][yuanIdx], ju: ju,
      gz: [lunar.getYearInGanZhiExact(), lunar.getMonthInGanZhiExact(), dayGz, timeGz],
      xun: xun, hidden: hidden, zhifu: zhifuStar, zhifuPalace: target, zhishi: zhishiDoor, zhishiPalace: doorTo,
      kong: lunar.getTimeXunKong(), palaces: pal
    };
  }
  var api = { chart: chart, INFO: INFO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QIMEN = api;
})(this);
