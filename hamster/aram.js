function aramGame(){
 if(typeof closeM==='function')closeM();
 const R=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)],cl=(v,a,b)=>v<a?a:v>b?b:v;
 const BTN='position:absolute;border:0;border-radius:14px;background:rgba(0,0,0,.5);color:#fff;font:bold 14px sans-serif;padding:8px 10px;touch-action:none;';
 const SK='position:absolute;border:3px solid #7FE3FF;border-radius:50%;background:rgba(20,30,60,.75);color:#fff;font:bold 22px sans-serif;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;padding:0;';
 const root=document.createElement('div');
 root.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#223047;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;font-family:sans-serif';
 const sb=(id,r,b,s,t)=>`<button id="${id}" style="${SK}right:${r}px;bottom:calc(env(safe-area-inset-bottom) + ${b}px);width:${s}px;height:${s}px">${t}</button>`;
 root.innerHTML=`<style>.ae{font-family:${EMO}}</style><canvas id="arc" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none"></canvas>
<button id="arx" style="${BTN}left:8px;top:calc(env(safe-area-inset-top) + 8px)">✖ 退出</button>
<button id="arshop" style="${BTN}left:8px;top:calc(env(safe-area-inset-top) + 56px);background:rgba(200,160,60,.85)"><span class=ae>🛒</span> <span id="argold">0</span></button>
<div id="arh" style="position:absolute;left:84px;right:76px;top:calc(env(safe-area-inset-top) + 8px);color:#fff;font:bold 13px/1.5 sans-serif;background:rgba(0,0,0,.45);padding:4px 8px;border-radius:12px;pointer-events:none;text-align:center"></div>
<canvas id="arm" style="position:absolute;right:8px;top:calc(env(safe-area-inset-top) + 8px);width:58px;height:240px;border-radius:8px;border:2px solid rgba(255,255,255,.8)"></canvas>
<div id="arf" style="position:absolute;left:8px;top:calc(env(safe-area-inset-top) + 104px);font:bold 13px sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;max-width:62%"></div>
${sb('ara',16,36,86,'<span class=ae>⚔️</span><span style="font-size:13px;margin-top:3px">攻击</span>')}
${sb('artw',14,206,46,'<span class=ae style="font-size:18px">🗼</span><span style="font-size:10px">推塔</span>')}${sb('armn',196,146,46,'<span class=ae style="font-size:18px">👾</span><span style="font-size:10px">补刀</span>')}${sb('arq',112,22,58,'Q')}${sb('arw',122,94,58,'W')}${sb('are',76,150,58,'E')}${sb('arr',12,140,58,'R')}
${sb('arfl',186,26,48,'<span class=ae>⚡</span>')}${sb('arsn',196,86,48,'<span class=ae>❄️</span>')}
<div id="arpop" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55)"><div id="arpopin" style="background:#fff;color:#333;border-radius:18px;padding:16px;width:min(92vw,380px);max-height:80vh;overflow:auto;font-size:15px"></div></div>`;
 document.body.appendChild(root);
 const $=s=>root.querySelector(s),cv=$('#arc'),ctx=cv.getContext('2d'),mmC=$('#arm'),mctx=mmC.getContext('2d');
 const hud=$('#arh'),feed=$('#arf'),pop=$('#arpop'),popin=$('#arpopin'),goldEl=$('#argold');
 const SB={q:$('#arq'),w:$('#arw'),e:$('#are'),r:$('#arr'),fl:$('#arfl'),sn:$('#arsn')};
 let CW=0,CH=0,DPR=1;
 function resize(){DPR=Math.min(devicePixelRatio||1,2);CW=innerWidth;CH=innerHeight;cv.width=CW*DPR;cv.height=CH*DPR;mmC.width=58*DPR;mmC.height=240*DPR}
 resize();addEventListener('resize',resize);

 // ===== 地图 =====
 const W=700,H=3000,LX0=90,LX1=610;
 const bushes=[{x:LX0,y:1170,w:150,h:170},{x:LX1-150,y:1170,w:150,h:170},{x:LX0,y:1660,w:150,h:170},{x:LX1-150,y:1660,w:150,h:170}];
 const packs=[{x:130,y:1430,cd:0},{x:570,y:1430,cd:0},{x:130,y:1570,cd:0},{x:570,y:1570,cd:0}];
 const FT=[{x:350,y:2900},{x:350,y:100}];
 const deco=[];for(let i=0;i<70;i++){const s=Math.random()<.5;deco.push({x:s?R(10,LX0-15):R(LX1+15,W-10),y:R(0,H),e:pick(['🌲','❄️','🌲','🪨','⛄'])})}
 // ===== 英雄 =====
 const HEROES=[
  {n:'熊战士',e:'🐻',hp:820,atk:42,rg:75,as:.9,spd:175,d:'近战 · 冲锋晕人',sk:[{n:'冲锋',i:'💨',k:'dash',dist:240,dmg:90,stun:.6,cd:6},{n:'铁壁',i:'🛡️',k:'shield',v:220,cd:12},{n:'旋风斩',i:'🌀',k:'spin',dur:3,r:130,dmg:40,cd:10},{n:'正义斩',i:'⚔️',k:'exec',rg:320,dmg:220,cd:40}]},
  {n:'狐法师',e:'🦊',hp:520,atk:30,rg:300,as:1,spd:165,proj:'#B08CFF',d:'远程 · 法术爆发',sk:[{n:'奥术弹',i:'✨',k:'shot',rg:540,dmg:125,cd:4.5,col:'#C9A6FF'},{n:'冰霜阵',i:'❄️',k:'zone',rg:460,r:130,dmg:95,slow:2,delay:.4,cd:8},{n:'禁锢',i:'⛓️',k:'shot',rg:480,dmg:60,stun:1.3,cd:10,col:'#7FE3FF'},{n:'陨星',i:'☄️',k:'zone',rg:520,r:200,dmg:330,delay:1,cd:40}]},
  {n:'兔射手',e:'🐰',hp:560,atk:48,rg:330,as:.75,spd:170,proj:'#FFD27A',d:'远程 · 持续输出',sk:[{n:'穿透箭',i:'🎯',k:'shot',rg:580,dmg:105,pierce:1,cd:5,col:'#FFD27A'},{n:'狂热',i:'🔥',k:'haste',dur:4,cd:12},{n:'翻滚',i:'↩️',k:'dash',dist:230,dmg:0,cd:8,free:1},{n:'贯日箭',i:'🌟',k:'shot',rg:1600,dmg:330,stun:1,w:34,cd:45,col:'#FFF08A'}]},
  {n:'熊猫坦克',e:'🐼',hp:1050,atk:32,rg:75,as:1,spd:165,d:'近战 · 抗伤控制',sk:[{n:'泰山压顶',i:'💥',k:'dash',dist:260,dmg:70,stun:1,cd:8},{n:'金钟罩',i:'🛡️',k:'shield',v:360,cd:12},{n:'震地',i:'🌊',k:'zone',self:1,r:170,dmg:75,slow:2,delay:0,cd:7},{n:'镇山河',i:'⛰️',k:'zone',self:1,r:240,dmg:180,stun:1.3,delay:0,cd:40}]},
  {n:'猫刺客',e:'🐱',hp:620,atk:50,rg:75,as:.8,spd:190,d:'近战 · 突进收割',sk:[{n:'影袭',i:'🗡️',k:'dash',dist:290,dmg:135,cd:5},{n:'疾风',i:'💨',k:'haste',dur:3,cd:10},{n:'刀舞',i:'🌀',k:'spin',dur:1,r:120,dmg:75,cd:8},{n:'绝命',i:'💀',k:'exec',rg:360,dmg:270,cd:35}]},
  {n:'考拉辅助',e:'🐨',hp:620,atk:28,rg:280,as:1.1,spd:170,proj:'#8CFFB0',d:'远程 · 治疗护盾',sk:[{n:'治愈',i:'💚',k:'heal',v:150,r:320,cd:7},{n:'庇护',i:'🛡️',k:'shield',v:190,aoe:1,cd:10},{n:'缠藤',i:'🌿',k:'shot',rg:480,dmg:85,slow:2,cd:6,col:'#8CFFB0'},{n:'生命之泉',i:'🌈',k:'heal',v:360,r:650,sh:150,cd:45}]}];
 // 装备：[图标,名称,合成费,属性,配方,阶,被动说明]  阶 1 基础 2 进阶 3 传说（每种限 1 件）
 const ITEMS=[['🗡️','长剑',350,{atk:12}],['🔹','短剑',300,{as:.12}],['📕','魔法书',400,{ap:.12}],['💗','红水晶',400,{hp:150}],['👟','草鞋',300,{spd:.08}],['🔷','蓝宝石',350,{cdr:.06}],['🧥','布甲',300,{arm:.06}],['🥊','拳套',400,{crit:.12}],
  ['⚔️','暴风大剑',400,{atk:30},[0,0],2],['🩸','吸血鬼刃',300,{atk:18,ls:.1},[0],2],['🏹','狂热短弓',300,{as:.25,crit:.12},[1,7],2],['🔮','爆裂魔杖',350,{ap:.3},[2,2],2],['⛓️','锁子甲',350,{arm:.14},[6,6],2],['💎','巨人腰带',350,{hp:380},[3,3],2],['⏳','恶魔法典',300,{cdr:.1,ap:.15},[5,2],2],['👢','疾行之靴',400,{spd:.16},[4],2],
  ['🔱','无尽之刃',650,{atk:55,crit:.25,critx:.45},[8,7,0],3,'暴击伤害 175%→220%'],['🧛','饮血剑',600,{atk:50,ls:.2},[8,9],3],['💜','鬼索之刃',550,{as:.45,atk:20,oh:20},[10,1],3,'普攻额外 +20 伤害'],['🎩','灭世之帽',700,{ap:.75},[11,11],3],
  ['🔥','日炎斗篷',550,{hp:450,arm:.12,burn:35},[13,12],3,'每秒灼烧身边敌人 35'],['⌛','中娅沙漏',600,{ap:.45,arm:.15},[11,12],3],['🌟','三相之力',700,{atk:30,as:.25,hp:250,cdr:.1},[8,13,1],3],['❄️','冰霜之心',600,{arm:.22,cdr:.15},[12,5,5],3],
  ['🌙','卢登回声',600,{ap:.4,cdr:.15},[14,11],3],['💚','狂徒铠甲',650,{hp:800,regen:.02},[13,13],3,'每秒回复 2% 生命'],['👻','幻影之舞',550,{as:.4,crit:.25,spd:.08},[10,1,4],3]];
 const SN={atk:v=>`+${v} 攻击`,as:v=>`+${Math.round(v*100)}% 攻速`,ap:v=>`+${Math.round(v*100)}% 技能`,hp:v=>`+${v} 生命`,spd:v=>`+${Math.round(v*100)}% 移速`,cdr:v=>`-${Math.round(v*100)}% 冷却`,arm:v=>`+${Math.round(v*100)}% 减伤`,crit:v=>`+${Math.round(v*100)}% 暴击`,ls:v=>`吸血 ${Math.round(v*100)}%`};
 ITEMS.forEach(it=>{it.tier=it[5]||1;it.pas=it[6]||'';it.desc=Object.entries(it[3]).filter(([k])=>SN[k]).map(([k,v])=>SN[k](v)).join(' ');it.cost=it[2];it.st=it[3];it.rc=it[4]||null});
 const total=i=>ITEMS[i].cost+(ITEMS[i].rc||[]).reduce((a,c)=>a+total(c),0);
 // LoL 式合成：身上已有的配件（含配件的配件）自动抵扣，只补差价
 function plan(u,i){const inv=u.items.slice(),used=[],miss=[];
  const need=(j,top)=>{if(!top){const k=inv.indexOf(j);if(k>=0){inv.splice(k,1);used.push(j);return 0}}let c=ITEMS[j].cost;for(const x of (ITEMS[j].rc||[])){const cc=need(x,false);if(top&&cc>0)miss.push(x);c+=cc}return c};
  const cost=need(i,true);const uniq=ITEMS[i].tier===3&&inv.includes(i);return {cost,inv,used,miss,uniq}}
 function buy(u,i){const p=plan(u,i);if(p.uniq||u.gold<p.cost||p.inv.length>=6)return false;u.gold-=p.cost;p.inv.push(i);u.items=p.inv;recalc(u);return true}
 function sell(u,k){const i=u.items[k];if(i===undefined)return;u.gold+=Math.floor(total(i)*.7);u.items.splice(k,1);recalc(u)}
 // ===== 单位 =====
 const units=[];
 const mkS=(team,kind,y,hp)=>{const s={team,kind,x:350,y,hp,mhp:hp,r:kind==='nexus'?46:34,alive:1,cool:0,tgt:null,ramp:0};units.push(s);return s};
 const ST=[[mkS(0,'tower',1900,2500),mkS(0,'tower',2400,3000),mkS(0,'nexus',2650,4000)],[mkS(1,'tower',1100,2500),mkS(1,'tower',600,3000),mkS(1,'nexus',350,4000)]];
 const vul=s=>{const a=ST[s.team],i=a.indexOf(s);return i<=0||!a[i-1].alive};
 const BN=['小白','阿福','豆豆','球球','布丁','可乐','糯米','芝麻','汤圆'];
 function mkH(team,hi,player){const h=HEROES[hi];const u={team,kind:'hero',hi,h,name:player?'你':BN.shift()||'电脑',player,e:h.e,x:350+R(-60,60),y:FT[team].y+(team?40:-40),r:22,alive:1,lv:3,xp:0,gold:1400,items:[],kills:0,deaths:0,assists:0,cd:[0,0,0,0],fl:0,sn:0,snT:null,snMark:0,cool:0,stunT:0,slowT:0,hasteT:0,spinT:0,spinTick:0,shield:0,shT:0,dash:null,revealT:0,respawn:0,dmgBy:new Map(),aggroT:0,think:0,tgt:null,dir:1,mode:'lane'};
  u.mhp=0;recalc(u);u.hp=u.mhp;units.push(u);return u}
 function stat(u,k){let v=0;for(const it of u.items)v+=ITEMS[it].st[k]||0;return v}
 function recalc(u){const m=Math.round(u.h.hp*Math.pow(1.08,u.lv-1)+stat(u,'hp'));if(u.mhp)u.hp+=Math.max(0,m-u.mhp);u.mhp=m;if(u.hp>m)u.hp=m}
 const atkOf=u=>u.kind==='hero'?u.h.atk*Math.pow(1.06,u.lv-1)+stat(u,'atk'):u.atk;
 const asOf=u=>u.kind==='hero'?u.h.as/(1+stat(u,'as')+(u.hasteT>0?.4:0)):u.as;
 const spdOf=u=>{let s=u.kind==='hero'?u.h.spd*(1+stat(u,'spd')):u.spd;if(u.hasteT>0)s*=1.25;if(u.slowT>0)s*=.6;return s};
 const rgOf=u=>u.kind==='hero'?u.h.rg:u.rg;
 let ph=0,pick2=1,me=null,on=true,started=false,end=0,time=0,wave=0,nextWave=15,score=[0,0],joy=null,atkHold=0,camZ=1,uiT=0;
 const fx=[],projs=[],zones=[];
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const say=t=>{const d=document.createElement('div');d.textContent=t;feed.prepend(d);setTimeout(()=>d.remove(),3500);while(feed.children.length>4)feed.lastChild.remove()};
 const inBush=u=>{for(let i=0;i<bushes.length;i++){const b=bushes[i];if(u.x>b.x&&u.x<b.x+b.w&&u.y>b.y&&u.y<b.y+b.h)return i}return -1};
 const visTo=(team,u)=>{if(u.team===team||u.kind!=='hero'||u.revealT>0)return true;const b=inBush(u);if(b<0)return true;for(const o of units)if(o.alive&&o.team===team&&o.kind!=='tower'&&o.kind!=='nexus'&&inBush(o)===b)return true;return false};
 const targetable=(a,t)=>t.alive&&t.team!==a.team&&(t.kind==='tower'||t.kind==='nexus'?vul(t):true)&&visTo(a.team,t);
 const mult=u=>(1+stat(u,'ap'))*(1+.06*(u.lv-1));

 // ===== 伤害 =====
 function hurt(t,d,src){if(!t.alive||d<=0)return;if((t.kind==='tower'||t.kind==='nexus')&&!vul(t))return;
  if(t.kind==='hero'){const ar=Math.min(.5,stat(t,'arm'));if(ar>0)d*=1-ar}if(t.shield>0){const a=Math.min(t.shield,d);t.shield-=a;d-=a}t.hp-=d;
  if(src&&src.kind==='hero'){src.revealT=1.2;if(t.kind==='hero'){t.dmgBy.set(src,time);src.aggroT=2}const ls=stat(src,'ls');if(ls)src.hp=Math.min(src.mhp,src.hp+d*ls)}
  if(t.hp<=0)die(t,src)}
 function giveXP(u,x){if(!u.alive&&u.respawn>0){}u.xp+=x;while(u.lv<18&&u.xp>=100+u.lv*60){u.xp-=100+u.lv*60;u.lv++;recalc(u);if(u===me){say('⬆️ 升到 '+u.lv+' 级'+(u.lv===6?'，大招解锁！':''))}}}
 function die(t,src){t.hp=0;t.alive=0;
  if(t.kind==='hero'){t.deaths++;t.respawn=6+t.lv*1.3;t.dash=null;t.spinT=0;score[1-t.team]++;
   const kh=src&&src.kind==='hero'?src:null;if(kh){kh.kills++;kh.gold+=300;giveXP(kh,160)}
   for(const [h,tm] of t.dmgBy)if(h!==kh&&h.team!==t.team&&time-tm<10){h.assists++;h.gold+=150;giveXP(h,110)}t.dmgBy.clear();
   say(`${kh?(kh===me?'你':kh.e+kh.name):'防御塔'} 击杀了 ${t===me?'你':t.e+t.name}`)}
  else if(t.kind==='minion'){if(src&&src.kind==='hero')src.gold+=t.gold;for(const u of units)if(u.kind==='hero'&&u.alive&&u.team!==t.team&&dist(u,t)<650)giveXP(u,34)}
  else if(t.kind==='tower'){for(const u of units)if(u.kind==='hero'&&u.team!==t.team)u.gold+=150;fx.push({k:'boom',x:t.x,y:t.y,t:1.2});say((t.team===0?'我方':'敌方')+'防御塔被摧毁')}
  else if(t.kind==='nexus'){fx.push({k:'boom',x:t.x,y:t.y,t:2});if(!end){end=1;setTimeout(()=>finish(t.team===1),1200)}}}
 // ===== 攻击 =====
 function basic(a,t){if(a.cool>0||a.stunT>0||a.dash)return false;const d=dist(a,t);if(d>rgOf(a)+t.r+a.r)return false;a.cool=asOf(a);a.dir=t.x>a.x?1:-1;let dm=atkOf(a);if(a.kind==='hero'){dm+=stat(a,'oh');const cr=Math.min(1,stat(a,'crit'));if(cr>0&&Math.random()<cr){dm*=1.75+stat(a,'critx');fx.push({k:'txt',x:t.x,y:t.y-34,t:.6,s:'暴击!',col:'#FFB020'})}}
  const ranged=a.kind==='hero'?a.h.rg>150:a.kind==='minion'?a.rg>150:true;
  if(ranged)projs.push({x:a.x,y:a.y,tg:t,sp:a.kind==='tower'?700:800,d:dm,o:a,col:a.kind==='tower'?(a.team?'#FF7070':'#70B8FF'):a.kind==='hero'?(a.h.proj||'#fff'):(a.team?'#FFB0B0':'#B0D8FF'),r:a.kind==='tower'?9:5});
  else{hurt(t,dm,a);fx.push({k:'hit',x:t.x,y:t.y,t:.2})}
  if(a.kind==='hero')a.revealT=1.2;return true}
 function nearestTarget(a,range,heroFirst){let best=null,bd=1e9,bh=null,bhd=1e9;for(const t of units){if(!targetable(a,t))continue;const d=dist(a,t)-t.r;if(d>range)continue;if(t.kind==='hero'){if(d<bhd){bhd=d;bh=t}}else{let sc=d+(t.kind==='minion'?0:60)+(t.kind==='minion'?t.hp*.1:0);if(sc<bd){bd=sc;best=t}}}return heroFirst?(bh||best):(best||bh)}
 const nearestHero=(a,range)=>{let b=null,bd=range;for(const t of units){if(t.kind!=='hero'||!targetable(a,t))continue;const d=dist(a,t);if(d<bd){bd=d;b=t}}return b};
 // ===== 技能 =====
 function cast(a,i,tgt){const s=a.h.sk[i];if(a.cd[i]>0||a.stunT>0||!a.alive||a.dash)return false;if(i===3&&a.lv<6){if(a===me)toast&&toast('6 级解锁大招',1000);return false}
  const range=s.rg||s.dist||300;let t=tgt||nearestHero(a,range+40)||nearestTarget(a,range,false);let px,py;
  if(t){px=t.x;py=t.y}else{const ang=a===me&&joy&&Math.hypot(joy.dx,joy.dy)>8?Math.atan2(joy.dy,joy.dx):(a.team===0?-Math.PI/2:Math.PI/2);px=a.x+Math.cos(ang)*range;py=a.y+Math.sin(ang)*range}
  const ang=Math.atan2(py-a.y,px-a.x),m=mult(a);a.dir=Math.cos(ang)>=0?1:-1;
  if(s.k==='shot')projs.push({x:a.x,y:a.y,vx:Math.cos(ang)*950,vy:Math.sin(ang)*950,life:s.rg/950,d:s.dmg*m,o:a,col:s.col||'#fff',r:s.w||13,stun:s.stun,slow:s.slow,pierce:s.pierce,hit:new Set(),skill:1});
  else if(s.k==='zone'){let zx=px,zy=py;if(s.self){zx=a.x;zy=a.y}else{const d=Math.min(dist(a,{x:px,y:py}),s.rg);zx=a.x+Math.cos(ang)*d;zy=a.y+Math.sin(ang)*d}zones.push({x:zx,y:zy,r:s.r,t:s.delay||0,T:s.delay||.01,d:s.dmg*m,slow:s.slow,stun:s.stun,o:a})}
  else if(s.k==='dash'&&s.free){let fa;const jl=a===me&&joy&&Math.hypot(joy.dx,joy.dy)>8;if(jl)fa=Math.atan2(joy.dy,joy.dx);else{const eh=nearestHero(a,700);fa=eh?Math.atan2(a.y-eh.y,a.x-eh.x):(a.team===0?-Math.PI/2:Math.PI/2)}a.dir=Math.cos(fa)>=0?1:-1;a.dash={vx:Math.cos(fa)*1300,vy:Math.sin(fa)*1300,t:s.dist/1300,d:0,hit:new Set()}}
  else if(s.k==='dash'){const d=Math.min(s.dist,t?Math.max(0,dist(a,t)-20):s.dist);a.dash={vx:Math.cos(ang)*1300,vy:Math.sin(ang)*1300,t:d/1300,d:s.dmg*m,stun:s.stun,hit:new Set()}}
  else if(s.k==='shield'){const v=s.v*(1+.05*a.lv);a.shield=v;a.shT=3;if(s.aoe)for(const o of units)if(o!==a&&o.kind==='hero'&&o.alive&&o.team===a.team&&dist(o,a)<350){o.shield=v;o.shT=3}fx.push({k:'ring',x:a.x,y:a.y,r:40,t:.4,col:'#FFF'})}
  else if(s.k==='haste'){a.hasteT=s.dur}
  else if(s.k==='heal'){for(const o of units)if(o.kind==='hero'&&o.alive&&o.team===a.team&&dist(o,a)<s.r){o.hp=Math.min(o.mhp,o.hp+s.v*m);if(s.sh){o.shield=s.sh;o.shT=3}fx.push({k:'txt',x:o.x,y:o.y-30,t:.8,s:'+'+Math.round(s.v*m),col:'#5CFF8A'})}fx.push({k:'ring',x:a.x,y:a.y,r:s.r,t:.5,col:'#5CFF8A'})}
  else if(s.k==='spin'){a.spinT=s.dur;a.spinTick=0}
  else if(s.k==='exec'){if(!t||t.kind!=='hero'||dist(a,t)>s.rg+30)return false;hurt(t,s.dmg*m+(t.mhp-t.hp)*.3,a);fx.push({k:'sword',x:t.x,y:t.y,t:.7})}
  a.cd[i]=s.cd*(1-Math.min(.4,stat(a,'cdr')));a.revealT=1.2;return true}
 function pickTarget(a,mode){const rg=rgOf(a)+60;if(mode===1)return nearestTarget(a,rg,true);let best=null,bd=1e9;for(const t of units){if(!targetable(a,t))continue;const want=mode===2?(t.kind==='tower'||t.kind==='nexus'):t.kind==='minion';if(!want)continue;const d=dist(a,t)-t.r;if(d>(mode===2?rg+260:rg+40))continue;const sc=mode===3?t.hp:d;if(sc<bd){bd=sc;best=t}}return best||nearestTarget(a,rg,false)}
 function flash(a){if(a.fl>0||!a.alive||a.stunT>0)return;let ang=a.team===0?-Math.PI/2:Math.PI/2;if(a===me&&joy&&Math.hypot(joy.dx,joy.dy)>8)ang=Math.atan2(joy.dy,joy.dx);else if(a!==me&&a.flTo)ang=a.flTo;
  fx.push({k:'ring',x:a.x,y:a.y,r:30,t:.3,col:'#FFE27A'});a.x=cl(a.x+Math.cos(ang)*200,LX0+20,LX1-20);a.y=cl(a.y+Math.sin(ang)*200,20,H-20);a.fl=40;fx.push({k:'ring',x:a.x,y:a.y,r:30,t:.3,col:'#FFE27A'})}
 function snow(a){if(!a.alive||a.stunT>0)return;if(a.snMark>0&&a.snT&&a.snT.alive){const t=a.snT,ang=Math.atan2(t.y-a.y,t.x-a.x);a.dash={vx:Math.cos(ang)*1500,vy:Math.sin(ang)*1500,t:Math.max(0,dist(a,t)-30)/1500,d:0,hit:new Set()};a.snMark=0;a.snT=null;return}
  if(a.sn>0)return;const t=nearestHero(a,620);const ang=t?Math.atan2(t.y-a.y,t.x-a.x):(a.team===0?-Math.PI/2:Math.PI/2);projs.push({x:a.x,y:a.y,vx:Math.cos(ang)*1000,vy:Math.sin(ang)*1000,life:.62,d:25,o:a,col:'#E8F6FF',r:12,hit:new Set(),skill:1,snow:1});a.sn=30}
 // ===== 小兵 =====
 function spawnWave(){wave++;const k=1+wave*.04;for(let team=0;team<2;team++){const y=team?ST[1][2].y+70:ST[0][2].y-70;for(let i=0;i<5;i++){const rgd=i>=3;units.push({team,kind:'minion',x:350+(i-2)*34,y:y+(team?-1:1)*(rgd?40:0),r:14,alive:1,hp:(rgd?300:460)*k,mhp:(rgd?300:460)*k,atk:(rgd?22:13)*k,rg:rgd?220:48,as:rgd?1.5:1.2,spd:95,cool:R(0,.5),gold:rgd?15:21,rgd,tgt:null,think:0})}}}
 function minionStep(m,dt){m.cool-=dt;if(m.stunT>0)return;m.think-=dt;if(m.think<=0||!m.tgt||!targetable(m,m.tgt)){m.think=.35;m.tgt=nearestTarget(m,280,false)}
  const t=m.tgt;if(t&&targetable(m,t)){const d=dist(m,t);if(d>m.rg+t.r+m.r)mv(m,t.x-m.x,t.y-m.y,spdOf(m),dt);else basic(m,t)}
  else mv(m,(350-m.x)*.02,m.team?1:-1,spdOf(m),dt)}
 function mv(u,dx,dy,sp,dt){const l=Math.hypot(dx,dy);if(l<1e-3)return;u.x=cl(u.x+dx/l*sp*dt,LX0+u.r,LX1-u.r);u.y=cl(u.y+dy/l*sp*dt,15,H-15);if(Math.abs(dx/l)>.2)u.dir=dx>0?1:-1}
 // ===== 塔 =====
 function towerStep(s,dt){if(s.kind!=='tower')return;s.cool-=dt;const RG=300;if(s.tgt&&(!s.tgt.alive||dist(s,s.tgt)>RG+s.tgt.r||!visTo(s.team,s.tgt)))s.tgt=null;
  let agg=null;for(const u of units)if(u.kind==='hero'&&u.alive&&u.team!==s.team&&u.aggroT>0&&dist(u,s)<RG){for(const o of units)if(o.kind==='hero'&&o.team===s.team&&o.alive&&dist(o,s)<RG+200){agg=u;break}}if(agg)s.tgt=agg;
  if(!s.tgt){let b=null,bd=1e9;for(const u of units){if(!u.alive||u.team===s.team||u.kind==='tower'||u.kind==='nexus'||!visTo(s.team,u))continue;const d=dist(u,s);if(d>RG)continue;const sc=d+(u.kind==='hero'?1000:0);if(sc<bd){bd=sc;b=u}}s.tgt=b;s.ramp=0}
  if(s.tgt&&s.cool<=0){s.cool=1;const t=s.tgt;s.atk=t.kind==='hero'?150*(1+s.ramp):t.mhp*.42;if(t.kind==='hero')s.ramp+=.4;s.rg=RG+40;basic(s,t)}}
 // ===== 英雄 AI =====
 const front=team=>{let y=team?0:H;let f=null;for(const u of units)if(u.alive&&u.kind==='minion'&&u.team===team){if(team?u.y>y:u.y<y){y=u.y;f=u}}return f};
 const enemyTowerNear=(a)=>{for(const s of ST[1-a.team])if(s.alive&&s.kind==='tower'&&dist(a,s)<330)return s;return null};
 function botStep(a,dt){a.think-=dt;
  if(a.think<=0){a.think=R(.25,.5);
   if(a.hp<a.mhp*.28&&a.mode!=='home'){a.mode='home';if(a.fl<=0&&nearestHero(a,250)&&Math.random()<.5){a.flTo=a.team?-Math.PI/2:Math.PI/2;flash(a)}}
   if(a.mode==='home'&&a.hp>a.mhp*.92&&dist(a,FT[a.team])<260){a.mode='lane'}
   a.tgt=null;
   if(a.mode==='lane'){const eh=nearestHero(a,rgOf(a)+260);const tw=enemyTowerNear(a);let safe=true;if(tw&&vul(tw)){let mine=0;for(const u of units)if(u.alive&&u.kind==='minion'&&u.team===a.team&&dist(u,tw)<300)mine++;safe=mine>=2||tw.hp<500}
    if(eh&&(!tw||safe||dist(eh,tw)>320))a.tgt=eh;else{const t=nearestTarget(a,rgOf(a)+150,false);if(t&&(t.kind!=='tower'||safe))a.tgt=t}
    if(!safe&&tw){a.retreatTw=tw}else a.retreatTw=null;
    for(let i=0;i<4;i++){if(a.cd[i]>0||(i===3&&a.lv<6))continue;const s=a.h.sk[i];if(Math.random()<.4)continue;
     if(s.k==='heal'){let low=false;for(const o of units)if(o.kind==='hero'&&o.alive&&o.team===a.team&&dist(o,a)<s.r&&o.hp<o.mhp*.6)low=true;if(low)cast(a,i)}
     else if(s.k==='shield'){if(eh&&a.hp<a.mhp*.8)cast(a,i)}
     else if(s.k==='haste'){if(eh)cast(a,i)}
     else if(s.k==='exec'){if(eh&&dist(a,eh)<s.rg&&eh.hp<eh.mhp*.45)cast(a,i,eh)}
     else if(eh){const rr=s.rg||s.dist||s.r||200;if(dist(a,eh)<rr*(s.self?1:.95)&&(!tw||safe||dist(eh,tw)>300))cast(a,i,eh)}}
    if(a.sn<=0&&eh&&Math.random()<.15)snow(a)}}
  if(a.stunT>0||a.dash)return;
  if(a.mode==='home'){const f=FT[a.team];if(dist(a,f)>60)mv(a,f.x-a.x,f.y-a.y,spdOf(a),dt);if(dist(a,f)<260)botShop(a);const t=nearestTarget(a,rgOf(a),true);if(t)basic(a,t);return}
  const t=a.tgt;
  if(t&&targetable(a,t)){const d=dist(a,t);if(d>rgOf(a)+t.r+a.r-5)mv(a,t.x-a.x,t.y-a.y,spdOf(a),dt);else{basic(a,t);if(a.h.rg>150&&d<rgOf(a)*.6)mv(a,a.x-t.x,a.y-t.y,spdOf(a)*.5,dt)}}
  else{const f=front(a.team);let ty=f?f.y+(a.team?-80:80):(a.team?ST[1][0].y+150:ST[0][0].y-150);if(a.retreatTw)ty=a.retreatTw.y+(a.team?-380:380);const tx=350+((a.hi*37)%140-70);if(Math.abs(a.y-ty)>30||Math.abs(a.x-tx)>40)mv(a,tx-a.x,ty-a.y,spdOf(a),dt)}}
 const BUILDS=[[15,22,17,20,23,25],[15,19,24,21,23,25],[15,16,18,26,17,25],[15,20,23,25,22,21],[15,17,16,22,26,23],[15,24,21,23,25,20]];
 function botBuy(a,w,dep){if(buy(a,w))return 2;if(dep>3)return 0;const p=plan(a,w);if(p.uniq)return 2;for(const c of p.miss){const r=botBuy(a,c,dep+1);if(r)return 1}return 0}
 function botShop(a){const pref=BUILDS[a.hi]||BUILDS[0];a.bi=a.bi||0;for(let g=0;g<10;g++){if(a.bi>=pref.length)return;const r=botBuy(a,pref[a.bi],0);if(r===2){a.bi++;continue}if(!r)return}}
 // ===== 主循环 =====
 function heroCommon(a,dt){a.cool-=dt;for(let i=0;i<4;i++)a.cd[i]=Math.max(0,a.cd[i]-dt);a.fl=Math.max(0,a.fl-dt);a.sn=Math.max(0,a.sn-dt);a.snMark=Math.max(0,a.snMark-dt);a.stunT=Math.max(0,a.stunT-dt);a.slowT=Math.max(0,a.slowT-dt);a.hasteT=Math.max(0,a.hasteT-dt);a.revealT=Math.max(0,a.revealT-dt);a.aggroT=Math.max(0,a.aggroT-dt);
  if(a.shT>0){a.shT-=dt;if(a.shT<=0)a.shield=0}
  if(a.alive){const rg=stat(a,'regen');if(rg)a.hp=Math.min(a.mhp,a.hp+a.mhp*rg*dt);const bn=stat(a,'burn');if(bn){a.burnT=(a.burnT||0)-dt;if(a.burnT<=0){a.burnT=1;for(const t of units)if(t.alive&&t.team!==a.team&&(t.kind==='hero'||t.kind==='minion')&&dist(a,t)<160)hurt(t,bn*(1+.05*a.lv),a);fx.push({k:'ring',x:a.x,y:a.y,r:160,t:.3,col:'#FF8A3D'})}}}
  if(a.dash){const d=a.dash,st=Math.min(dt,d.t);a.x=cl(a.x+d.vx*st,LX0+20,LX1-20);a.y=cl(a.y+d.vy*st,15,H-15);d.t-=dt;if(d.d>0)for(const t of units){if(t.alive&&t.team!==a.team&&(t.kind==='hero'||t.kind==='minion')&&!d.hit.has(t)&&dist(a,t)<a.r+t.r+10){d.hit.add(t);hurt(t,d.d,a);if(d.stun)t.stunT=Math.max(t.stunT,d.stun);fx.push({k:'hit',x:t.x,y:t.y,t:.25})}}if(d.t<=0)a.dash=null}
  if(a.spinT>0){a.spinT-=dt;a.spinTick-=dt;if(a.spinTick<=0){a.spinTick=.5;const s=a.h.sk[2];for(const t of units)if(t.alive&&t.team!==a.team&&(t.kind==='hero'||t.kind==='minion')&&dist(a,t)<s.r)hurt(t,s.dmg*mult(a),a)}}
  const f=FT[a.team],e=FT[1-a.team];if(dist(a,f)<260)a.hp=Math.min(a.mhp,a.hp+a.mhp*.15*dt);if(dist(a,e)<260)hurt(a,1000*dt,null);
  for(const p of packs)if(p.cd<=0&&dist(a,p)<34){p.cd=40;a.hp=Math.min(a.mhp,a.hp+a.mhp*.25);fx.push({k:'txt',x:a.x,y:a.y-30,t:.8,s:'+血',col:'#5CFF8A'})}
  a.gold+=4*dt}
 function step(dt){if(!started||end===2)return;time+=dt;
  if(time>=nextWave){spawnWave();nextWave+=25}
  for(const p of packs)p.cd=Math.max(0,p.cd-dt);
  for(const u of units){if(u.kind!=='hero')continue;if(!u.alive){u.respawn-=dt;u.gold+=4*dt;if(u.respawn<=0){u.alive=1;u.hp=u.mhp;u.x=350+R(-50,50);u.y=FT[u.team].y;u.mode='lane';if(u.bot!==false&&!u.player)botShop(u);if(u===me)say('✨ 复活了')}continue}heroCommon(u,dt)}
  if(me.alive&&me.stunT<=0&&!me.dash){let mx=0,my=0;if(joy){const l=Math.hypot(joy.dx,joy.dy);if(l>6){const k=Math.min(1,l/45);mx=joy.dx/l*k;my=joy.dy/l*k}}if(mx||my){me.x=cl(me.x+mx*spdOf(me)*dt,LX0+me.r,LX1-me.r);me.y=cl(me.y+my*spdOf(me)*dt,15,H-15);if(Math.abs(mx)>.15)me.dir=mx>0?1:-1}
   if(atkHold){const t=pickTarget(me,atkHold);if(t){if(dist(me,t)>rgOf(me)+t.r+me.r)mv(me,t.x-me.x,t.y-me.y,spdOf(me),dt);else basic(me,t)}}}
  for(const u of units){if(!u.alive)continue;if(u.kind==='hero'&&!u.player)botStep(u,dt);else if(u.kind==='minion'){u.stunT=Math.max(0,(u.stunT||0)-dt);u.slowT=Math.max(0,(u.slowT||0)-dt);minionStep(u,dt)}else if(u.kind==='tower')towerStep(u,dt)}
  // 分离
  for(let i=0;i<units.length;i++){const a=units[i];if(!a.alive||a.kind==='tower'||a.kind==='nexus')continue;for(let j=i+1;j<units.length;j++){const b=units[j];if(!b.alive||b.kind==='tower'||b.kind==='nexus')continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),m=a.r+b.r-6;if(d>0&&d<m){const p=(m-d)/2/d;a.x-=dx*p;a.y-=dy*p;b.x+=dx*p;b.y+=dy*p}}}
  for(const s of [...ST[0],...ST[1]])if(s.alive)for(const u of units)if(u.alive&&(u.kind==='minion'||u.kind==='hero')){const d=dist(u,s),m=s.r+u.r;if(d>0&&d<m){u.x=s.x+(u.x-s.x)/d*m;u.y=s.y+(u.y-s.y)/d*m}}
  for(let i=projs.length-1;i>=0;i--){const p=projs[i];let done=false;
   if(p.tg){const t=p.tg;if(!t.alive){projs.splice(i,1);continue}const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy);if(d<p.sp*dt+t.r*.5){hurt(t,p.d,p.o);fx.push({k:'hit',x:t.x,y:t.y,t:.15});done=true}else{p.x+=dx/d*p.sp*dt;p.y+=dy/d*p.sp*dt}}
   else{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(p.life<=0)done=true;else for(const t of units){if(!t.alive||t.team===p.o.team||p.hit.has(t)||(t.kind!=='hero'&&t.kind!=='minion'))continue;if(t.kind==='hero'&&!visTo(p.o.team,t)&&inBush(t)<0)continue;if(dist(p,t)<t.r+p.r){p.hit.add(t);hurt(t,p.d,p.o);if(p.stun)t.stunT=Math.max(t.stunT||0,p.stun);if(p.slow)t.slowT=Math.max(t.slowT||0,p.slow);if(p.snow&&t.kind==='hero'){p.o.snT=t;p.o.snMark=3;if(p.o===me)say('❄️ 命中！再按雪球冲过去')}fx.push({k:'hit',x:t.x,y:t.y,t:.25});if(!p.pierce){done=true;break}}}}
   if(done)projs.splice(i,1)}
  for(let i=zones.length-1;i>=0;i--){const z=zones[i];z.t-=dt;if(z.t<=0){for(const t of units)if(t.alive&&t.team!==z.o.team&&(t.kind==='hero'||t.kind==='minion')&&dist(t,z)<z.r+t.r){hurt(t,z.d,z.o);if(z.stun)t.stunT=Math.max(t.stunT||0,z.stun);if(z.slow)t.slowT=Math.max(t.slowT||0,z.slow)}fx.push({k:'ring',x:z.x,y:z.y,r:z.r,t:.4,col:'#FFB347'});zones.splice(i,1)}}
  for(let i=fx.length-1;i>=0;i--){fx[i].t-=dt;if(fx[i].t<=0)fx.splice(i,1)}
  for(let i=units.length-1;i>=0;i--)if(!units[i].alive&&units[i].kind==='minion')units.splice(i,1)}
 // ===== 画 =====
 function drawWorld(){const tz=CW/640;camZ+=(tz-camZ)*.1;const z=camZ;const cx=W/2,cy=cl(me.y,CH/2/z-120,H-CH/2/z+120);
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#223047';ctx.fillRect(0,0,CW,CH);
  ctx.setTransform(DPR*z,0,0,DPR*z,DPR*(CW/2-cx*z),DPR*(CH/2-cy*z));const vy0=cy-CH/2/z-80,vy1=cy+CH/2/z+80,vis=y=>y>vy0&&y<vy1;
  ctx.fillStyle='#3B4D66';ctx.fillRect(-200,-200,W+400,H+400);ctx.fillStyle='#BFD3E6';ctx.fillRect(LX0,0,LX1-LX0,H);
  ctx.strokeStyle='rgba(90,120,160,.25)';ctx.lineWidth=2;ctx.beginPath();for(let y=Math.floor(vy0/70)*70;y<vy1;y+=70){ctx.moveTo(LX0,y);ctx.lineTo(LX1,y)}for(let x=LX0;x<=LX1;x+=65){ctx.moveTo(x,vy0);ctx.lineTo(x,vy1)}ctx.stroke();
  ctx.fillStyle='#2A374A';ctx.fillRect(LX0-14,0,14,H);ctx.fillRect(LX1,0,14,H);
  ctx.fillStyle='rgba(80,140,255,.22)';ctx.beginPath();ctx.arc(FT[0].x,FT[0].y,260,0,7);ctx.fill();ctx.fillStyle='rgba(255,80,80,.22)';ctx.beginPath();ctx.arc(FT[1].x,FT[1].y,260,0,7);ctx.fill();
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const d of deco)if(vis(d.y)){ctx.font=`34px ${EMO}`;ctx.fillText(d.e,d.x,d.y)}
  for(const t of [0,1]){ctx.font=`60px ${EMO}`;ctx.fillText('⛲',FT[t].x,FT[t].y)}
  for(const b of bushes)if(vis(b.y)){ctx.fillStyle=inBush(me)>=0&&bushes[inBush(me)]===b?'rgba(60,170,90,.45)':'rgba(50,150,80,.85)';ctx.beginPath();ctx.roundRect?ctx.roundRect(b.x,b.y,b.w,b.h,30):ctx.rect(b.x,b.y,b.w,b.h);ctx.fill();ctx.font=`26px ${EMO}`;for(let i=0;i<4;i++)ctx.fillText('🌿',b.x+25+(i%2)*90,b.y+35+Math.floor(i/2)*95)}
  for(const p of packs)if(p.cd<=0&&vis(p.y)){ctx.fillStyle='rgba(90,255,140,.35)';ctx.beginPath();ctx.arc(p.x,p.y,20,0,7);ctx.fill();ctx.font=`24px ${EMO}`;ctx.fillText('💚',p.x,p.y)}
  for(const s of [...ST[0],...ST[1]]){if(!vis(s.y))continue;const col=s.team?'#E5677B':'#4A90D9';if(!s.alive){ctx.font=`40px ${EMO}`;ctx.globalAlpha=.5;ctx.fillText('🪨',s.x,s.y);ctx.globalAlpha=1;continue}
   if(s.kind==='tower'){ctx.strokeStyle=col;ctx.globalAlpha=.25;ctx.lineWidth=3;ctx.setLineDash([12,10]);ctx.beginPath();ctx.arc(s.x,s.y,300,0,7);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1}
   ctx.fillStyle=col;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,7);ctx.fill();ctx.font=`${s.kind==='nexus'?64:50}px ${EMO}`;ctx.fillText(s.kind==='nexus'?'💎':'🗼',s.x,s.y-6);
   if(!vul(s)){ctx.font=`20px ${EMO}`;ctx.fillText('🔒',s.x+s.r,s.y-s.r)}bar(s.x,s.y-s.r-16,80,8,s.hp/s.mhp,col)}
  for(const z of zones){ctx.strokeStyle='rgba(255,140,60,.9)';ctx.fillStyle='rgba(255,140,60,.18)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,7);ctx.fill();ctx.stroke();ctx.fillStyle='rgba(255,140,60,.3)';ctx.beginPath();ctx.arc(z.x,z.y,z.r*(1-z.t/z.T),0,7);ctx.fill()}
  for(const u of units){if(!u.alive||u.kind!=='minion'||!vis(u.y))continue;ctx.fillStyle=u.team?'#E5677B':'#4A90D9';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();if(u.rgd){ctx.moveTo(u.x,u.y-15);ctx.lineTo(u.x+14,u.y+11);ctx.lineTo(u.x-14,u.y+11);ctx.closePath()}else ctx.arc(u.x,u.y,u.r,0,7);ctx.fill();ctx.stroke();bar(u.x,u.y-22,30,4,u.hp/u.mhp,u.team?'#FF6B6B':'#5AB0FF')}
  for(const u of units){if(!u.alive||u.kind!=='hero'||!vis(u.y))continue;if(!visTo(0,u))continue;const col=u.team?'#E5677B':'#4A90D9';const hid=u.team===0&&inBush(u)>=0;ctx.globalAlpha=hid?.55:1;
   ctx.fillStyle=u===me?'rgba(90,255,120,.35)':(u.team?'rgba(229,103,123,.35)':'rgba(74,144,217,.35)');ctx.beginPath();ctx.ellipse(u.x,u.y+18,24,9,0,0,7);ctx.fill();
   if(u.spinT>0){ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=4;ctx.beginPath();ctx.arc(u.x,u.y,u.h.sk[2].r,time*12%6.28,time*12%6.28+4);ctx.stroke()}
   ctx.fillStyle='#fff';ctx.font=`44px ${EMO}`;ctx.save();ctx.translate(u.x,u.y);if(u.dir<0)ctx.scale(-1,1);ctx.fillText(u.e,0,0);ctx.restore();
   if(u===me){ctx.strokeStyle='#5CFF8A';ctx.lineWidth=3;ctx.beginPath();ctx.arc(u.x,u.y,28,0,7);ctx.stroke()}
   if(u.stunT>0){ctx.font=`18px ${EMO}`;ctx.fillText('💫',u.x,u.y-32)}if(u.shield>0){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(u.x,u.y,30,0,7);ctx.stroke()}
   ctx.globalAlpha=1;const bw=58,bx=u.x-bw/2+9,by=u.y-46;ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(bx-1,by-1,bw+2,9);ctx.fillStyle=u===me?'#4CE07A':u.team?'#FF5A5A':'#4AA8FF';ctx.fillRect(bx,by,bw*u.hp/u.mhp,7);if(u.shield>0){ctx.fillStyle='#fff';ctx.fillRect(bx+bw*u.hp/u.mhp,by,Math.min(bw*(1-u.hp/u.mhp),bw*u.shield/u.mhp),7)}
   ctx.strokeStyle='rgba(0,0,0,.4)';ctx.lineWidth=1;for(let k=1;k<u.mhp/200;k++){const xx=bx+bw*k*200/u.mhp;ctx.beginPath();ctx.moveTo(xx,by);ctx.lineTo(xx,by+7);ctx.stroke()}
   ctx.fillStyle='#1B2433';ctx.beginPath();ctx.arc(bx-9,by+3,10,0,7);ctx.fill();ctx.fillStyle='#FFE27A';ctx.font='bold 11px sans-serif';ctx.fillText(u.lv,bx-9,by+4);
   ctx.font='bold 12px sans-serif';ctx.fillStyle='#fff';ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=3;ctx.strokeText(u.name,u.x,by-9);ctx.fillText(u.name,u.x,by-9)}
  for(const p of projs){ctx.fillStyle=p.col;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();if(p.skill){ctx.globalAlpha=.35;ctx.beginPath();ctx.arc(p.x-(p.vx||0)*.03,p.y-(p.vy||0)*.03,p.r*.8,0,7);ctx.fill();ctx.globalAlpha=1}}
  for(const f of fx){if(f.k==='hit'){ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.arc(f.x,f.y,10+(.25-f.t)*40,0,7);ctx.fill()}else if(f.k==='ring'){ctx.strokeStyle=f.col;ctx.globalAlpha=Math.min(1,f.t*2.5);ctx.lineWidth=5;ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,7);ctx.stroke();ctx.globalAlpha=1}else if(f.k==='boom'){ctx.globalAlpha=Math.min(1,f.t);ctx.font=`${90+(2-f.t)*30}px ${EMO}`;ctx.fillText('💥',f.x,f.y);ctx.globalAlpha=1}else if(f.k==='sword'){ctx.font=`${70}px ${EMO}`;ctx.fillText('⚔️',f.x,f.y-40*f.t)}else if(f.k==='txt'){ctx.font='bold 18px sans-serif';ctx.fillStyle=f.col;ctx.fillText(f.s,f.x,f.y-(.8-f.t)*30)}}}
 function bar(x,y,w,h,k,c){ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillRect(x-w/2-1,y-1,w+2,h+2);ctx.fillStyle=c;ctx.fillRect(x-w/2,y,w*Math.max(0,k),h)}
 const fmt=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
 function drawMini(){const c=mctx;c.setTransform(DPR,0,0,DPR,0,0);const kx=58/W,ky=240/H;c.fillStyle='#3B4D66';c.fillRect(0,0,58,240);c.fillStyle='#BFD3E6';c.fillRect(LX0*kx,0,(LX1-LX0)*kx,240);c.fillStyle='rgba(50,150,80,.9)';for(const b of bushes)c.fillRect(b.x*kx,b.y*ky,b.w*kx,b.h*ky);
  for(const s of [...ST[0],...ST[1]])if(s.alive){c.fillStyle=s.team?'#E5677B':'#4A90D9';c.fillRect(s.x*kx-4,s.y*ky-4,8,8)}
  for(const u of units)if(u.alive&&u.kind==='minion'){c.fillStyle=u.team?'#FFAAAA':'#AAD4FF';c.fillRect(u.x*kx-1,u.y*ky-1,2,2)}
  for(const u of units)if(u.alive&&u.kind==='hero'&&visTo(0,u)){c.fillStyle=u===me?'#5CFF8A':u.team?'#FF4040':'#3A8CFF';c.beginPath();c.arc(u.x*kx,u.y*ky,u===me?4:3,0,7);c.fill()}
  const z=camZ,vh=CH/z;c.strokeStyle='#fff';c.lineWidth=1;const cy=cl(me.y,CH/2/z-120,H-CH/2/z+120);c.strokeRect(1,(cy-vh/2)*ky,56,vh*ky)}
 function drawUI(dt){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.textAlign='center';ctx.textBaseline='middle';
  if(!me.alive){ctx.fillStyle='rgba(30,30,40,.5)';ctx.fillRect(0,0,CW,CH);ctx.fillStyle='#fff';ctx.font='bold 22px sans-serif';ctx.fillText(`阵亡 · ${Math.ceil(me.respawn)} 秒后复活`,CW/2,CH*.32);ctx.font='15px sans-serif';ctx.fillText('可以点左上 🛒 买装备',CW/2,CH*.32+30)}
  if(started&&time<nextWave&&wave===0){ctx.fillStyle='#fff';ctx.font='bold 18px sans-serif';ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=4;const t=`${Math.ceil(nextWave-time)} 秒后第一波小兵出发`;ctx.strokeText(t,CW/2,CH*.24);ctx.fillText(t,CW/2,CH*.24)}
  if(joy){ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(joy.ox,joy.oy,45,0,7);ctx.stroke();const l=Math.min(45,Math.hypot(joy.dx,joy.dy)),a=Math.atan2(joy.dy,joy.dx);ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.arc(joy.ox+Math.cos(a)*l,joy.oy+Math.sin(a)*l,18,0,7);ctx.fill()}
  drawMini();uiT-=dt;if(uiT>0)return;uiT=.15;
  hud.innerHTML=`<span style="color:#7FC3FF">🔵 ${score[0]}</span> : <span style="color:#FF9AA8">${score[1]} 🔴</span> ⏱${fmt(time)}<br>Lv${me.lv} · ${me.kills}/${me.deaths}/${me.assists}`;goldEl.textContent=Math.floor(me.gold);
  const keys=['q','w','e','r'];keys.forEach((k,i)=>{const s=me.h.sk[i],b=SB[k],cdv=me.cd[i],lock=i===3&&me.lv<6;b.innerHTML=`<span class=ae>${s.i}</span><span style="font-size:10px;margin-top:2px">${lock?'6级':cdv>0?Math.ceil(cdv)+'s':s.n}</span>`;b.style.opacity=cdv>0||lock?'.45':'1'});
  SB.fl.innerHTML=me.fl>0?`<span style="font-size:13px">${Math.ceil(me.fl)}</span>`:'<span class=ae>⚡</span>';SB.fl.style.opacity=me.fl>0?'.45':'1';
  SB.sn.innerHTML=me.snMark>0?'<span class=ae>💨</span>':me.sn>0?`<span style="font-size:13px">${Math.ceil(me.sn)}</span>`:'<span class=ae>❄️</span>';SB.sn.style.opacity=me.sn>0&&me.snMark<=0?'.45':'1';
  if(pop.dataset.k==='shop')shopRefresh()}
 // ===== 商店 / 选英雄 =====
 const canShop=()=>!me.alive||dist(me,FT[0])<260;
 let shopTab=3,shopSel=null;const TN={1:'基础',2:'进阶',3:'传说'};
 function ownedSet(){const inv=me.items.slice();return j=>{const k=inv.indexOf(j);if(k>=0){inv.splice(k,1);return true}return false}}
 function treeHTML(i){const has=ownedSet();const row=(j,d,top)=>{const it=ITEMS[j];const own=!top&&has(j);let h=`<div data-t="${j}" style="display:flex;align-items:center;gap:5px;margin:2px 0 2px ${d*16}px;padding:3px 6px;border-radius:8px;background:${own?'#DDF5E3':j===shopSel?'#FFF3D6':'#f4f4f8'};font-size:12px">${d?'<span style="color:#bbb">└</span>':''}<span class=ae style="font-size:17px">${it[0]}</span><b>${it[1]}</b><span style="margin-left:auto;color:${own?'#2a8':'#888'}">${own?'✓ 已有':total(j)}</span></div>`;if(!own)for(const c of (it.rc||[]))h+=row(c,d+1,false);return h};return row(i,0,true)}
 function renderShop(){const list=ITEMS.map((it,i)=>i).filter(i=>ITEMS[i].tier===shopTab);
  const cell=i=>{const it=ITEMS[i];return `<button data-i="${i}" style="border:0;border-radius:10px;padding:6px 2px;font-family:inherit;color:#333;display:flex;flex-direction:column;align-items:center;gap:1px;outline:${i===shopSel?'2px solid #F5A623':'none'}"><span class=ae style="font-size:24px">${it[0]}</span><span style="font-size:11px;font-weight:bold;white-space:nowrap">${it[1]}</span><span style="font-size:10px;color:#a70" data-c="${i}"></span></button>`};
  const it=shopSel!=null?ITEMS[shopSel]:null;
  popin.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px"><span class=ae>🛒</span> 商店</b><b><span class=ae>💰</span> <span id="arsg"></span></b></div>
  <div id="arsok" style="margin:4px 0;font-size:12px"></div>
  <div style="display:flex;gap:4px">${[0,1,2,3,4,5].map(i=>`<button data-s="${i}" class=ae style="width:44px;height:44px;border:0;border-radius:8px;background:#eef;font-size:22px;padding:0">${me.items[i]!==undefined?ITEMS[me.items[i]][0]:''}</button>`).join('')}</div>
  <div style="font-size:11px;color:#999;margin:3px 0 6px">点格子卖出，返还 70%</div>
  ${it?`<div style="border:1px solid #eee;border-radius:12px;padding:8px;margin-bottom:8px"><div style="display:flex;align-items:center;gap:6px"><span class=ae style="font-size:28px">${it[0]}</span><div><b style="font-size:15px">${it[1]}</b> <span style="font-size:11px;color:#fff;background:${['','#8a8','#59c','#c7a23a'][it.tier]};border-radius:6px;padding:1px 5px">${TN[it.tier]}</span><div style="font-size:12px">${it.desc}</div>${it.pas?`<div style="font-size:12px;color:#b07000">被动：${it.pas}</div>`:''}</div></div>
   ${it.rc?`<div style="font-size:11px;color:#999;margin:6px 0 2px">合成路线（点配件可单独买）</div>${treeHTML(shopSel)}`:''}
   <button id="arbuy" style="margin-top:8px;width:100%;border:0;border-radius:10px;padding:9px;font:bold 15px sans-serif;color:#fff"></button></div>`:`<div style="font-size:12px;color:#999;margin-bottom:6px">点装备看合成路线</div>`}
  <div style="display:flex;gap:4px;margin-bottom:6px">${[3,2,1].map(t=>`<button data-tab="${t}" style="flex:1;border:0;border-radius:10px;padding:7px;font:bold 13px sans-serif;background:${t===shopTab?'#4A90D9':'#eef'};color:${t===shopTab?'#fff':'#557'}">${TN[t]}</button>`).join('')}</div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">${list.map(cell).join('')}</div>
  <button id="arsc" style="margin-top:10px;width:100%;border:0;border-radius:12px;padding:10px;background:#888;color:#fff;font:bold 15px sans-serif">关闭</button>`;
  popin.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{shopTab=+b.dataset.tab;renderShop()});
  popin.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{shopSel=+b.dataset.i;renderShop()});
  popin.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{shopSel=+b.dataset.t;renderShop()});
  const bb=popin.querySelector('#arbuy');if(bb)bb.onclick=()=>{const i=shopSel;if(!canShop()){toast&&toast('回泉水才能买',1000);return}const p=plan(me,i);if(p.uniq){toast&&toast('传说装每种只能带 1 件',1200);return}if(buy(me,i)){say(ITEMS[i][0]+(p.used.length?' 合成了 ':' 买了 ')+ITEMS[i][1]);renderShop()}else toast&&toast(p.inv.length>=6?'格子满了，先卖一件':'金币不够',1200)};
  popin.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const k=+b.dataset.s;if(me.items[k]===undefined)return;if(!canShop()){shopSel=me.items[k];renderShop();return}const i=me.items[k];sell(me,k);say(ITEMS[i][0]+' 卖了 '+ITEMS[i][1]);renderShop()});
  popin.querySelector('#arsc').onclick=()=>{pop.style.display='none';pop.dataset.k=''};shopRefresh()}
 function shopRefresh(){const ok=canShop(),g=popin.querySelector('#arsg');if(!g)return;g.textContent=Math.floor(me.gold);const o=popin.querySelector('#arsok');o.textContent=ok?'在泉水或阵亡时可以买':'回到泉水（或阵亡时）才能买';o.style.color=ok?'#2a8':'#c55';
  popin.querySelectorAll('[data-i]').forEach(b=>{const i=+b.dataset.i,p=plan(me,i),can=ok&&!p.uniq&&me.gold>=p.cost&&p.inv.length<6;b.style.background=can?'#FFF3D6':'#eee';b.style.opacity=can?1:.6;const c=b.querySelector('[data-c]');c.textContent=p.uniq?'已拥有':'💰'+p.cost;c.style.color=p.used.length?'#2a8':'#a70'});
  const bb=popin.querySelector('#arbuy');if(bb&&shopSel!=null){const p=plan(me,shopSel),can=ok&&!p.uniq&&me.gold>=p.cost&&p.inv.length<6;bb.textContent=p.uniq?'已拥有（传说装限 1 件）':`${p.used.length?'合成':'购买'} 💰${p.cost}${p.used.length?`（原价 ${total(shopSel)}）`:''}`;bb.style.background=can?'#F5A623':'#bbb'}}
 $('#arshop').onclick=()=>{pop.dataset.k='shop';pop.style.display='flex';renderShop()};
 let myHi=Math.floor(Math.random()*HEROES.length);
 function renderPick(){const h=HEROES[myHi];popin.innerHTML=`<div style="text-align:center"><div style="font-size:15px;color:#888">极地大乱斗 · 随机英雄</div><div class=ae style="font-size:70px">${h.e}</div><b style="font-size:22px">${h.n}</b><div style="color:#666;margin:4px 0 10px">${h.d}</div></div>
  ${h.sk.map((s,i)=>`<div style="padding:4px 0;font-size:14px">${'QWER'[i]} <span class=ae>${s.i}</span> <b>${s.n}</b>${i===3?'（6级）':''} · 冷却 ${s.cd}s</div>`).join('')}
  <div style="font-size:13px;color:#888;margin:6px 0">另有 ⚡闪现、❄️雪球（命中后再按冲过去）。推掉敌方 2 座塔再打爆 💎 水晶就赢。</div>
  <div style="display:flex;gap:8px;margin-top:10px"><button id="arre" style="flex:1;border:0;border-radius:12px;padding:12px;background:${pick2>0?'#F2A33A':'#ccc'};color:#fff;font:bold 15px sans-serif"><span class=ae>🎲</span> 重抽（${pick2}）</button><button id="argo" style="flex:1;border:0;border-radius:12px;padding:12px;background:#4CAF50;color:#fff;font:bold 15px sans-serif">开始！</button></div>`;
  popin.querySelector('#arre').onclick=()=>{if(pick2<=0)return;pick2--;let n;do{n=Math.floor(Math.random()*HEROES.length)}while(n===myHi);myHi=n;renderPick()};
  popin.querySelector('#argo').onclick=()=>{pop.style.display='none';pop.dataset.k='';startMatch()}}
 function startMatch(){me=mkH(0,myHi,1);const pool0=[0,1,2,3,4,5].filter(i=>i!==myHi).sort(()=>Math.random()-.5);for(let i=0;i<4;i++)mkH(0,pool0[i],0);const pool1=[0,1,2,3,4,5].sort(()=>Math.random()-.5);for(let i=0;i<5;i++)mkH(1,pool1[i],0);
  for(const u of units)if(u.kind==='hero'&&!u.player)botShop(u);started=true;say('欢迎来到极地大乱斗！');say('先点 🛒 买装备')}
 // 预览用：未开始时先放个占位英雄
 me={x:350,y:2900,alive:1,lv:3,kills:0,deaths:0,assists:0,cd:[0,0,0,0],fl:0,sn:0,snMark:0,h:HEROES[myHi],gold:1400,items:[],r:22};
 pop.dataset.k='pick';pop.style.display='flex';renderPick();
 // ===== 事件 =====
 cv.addEventListener('pointerdown',e=>{if(e.clientX>CW*.55||joy)return;joy={id:e.pointerId,ox:e.clientX,oy:e.clientY,dx:0,dy:0};try{cv.setPointerCapture(e.pointerId)}catch(_){}});
 cv.addEventListener('pointermove',e=>{if(!joy||e.pointerId!==joy.id)return;joy.dx=e.clientX-joy.ox;joy.dy=e.clientY-joy.oy});
 const ju=e=>{if(joy&&e.pointerId===joy.id)joy=null};cv.addEventListener('pointerup',ju);cv.addEventListener('pointercancel',ju);
 const ab=$('#ara');ab.addEventListener('pointerdown',e=>{e.preventDefault();atkHold=1;ab.style.transform='scale(.94)'});const au=()=>{atkHold=0;ab.style.transform=''};ab.addEventListener('pointerup',au);ab.addEventListener('pointerleave',au);ab.addEventListener('pointercancel',au);
 [['#artw',2],['#armn',3]].forEach(([id,m])=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();atkHold=m;b.style.transform='scale(.92)'});const u=()=>{if(atkHold===m)atkHold=0;b.style.transform=''};b.addEventListener('pointerup',u);b.addEventListener('pointerleave',u);b.addEventListener('pointercancel',u)});
 ['q','w','e','r'].forEach((k,i)=>SB[k].addEventListener('pointerdown',e=>{e.preventDefault();if(started&&me.alive)cast(me,i)}));
 SB.fl.addEventListener('pointerdown',e=>{e.preventDefault();if(started)flash(me)});SB.sn.addEventListener('pointerdown',e=>{e.preventDefault();if(started)snow(me)});
 $('#arx').onclick=()=>{if(!started||end||confirm('退出这局？不会有奖励'))cleanup()};
 function cleanup(){on=false;removeEventListener('resize',resize);root.remove()}
 function finish(win){end=2;cleanup();let sd=win?60:10;sd+=me.kills*2;S.seeds=(S.seeds||0)+sd;add&&add('happy',15);if(win){hearts&&hearts(10);typeof confetti==='function'&&confetti()}typeof save==='function'&&save();ui();
  openM(`<h2>${win?'🏆 胜利！':'💔 失败'}</h2><div style="font-size:16px;margin:10px 0">${me.e} ${me.h.n} · ${me.kills}/${me.deaths}/${me.assists} · ${fmt(time)}<br>比分 ${score[0]} : ${score[1]}<br>奖励 ${sd} 🌻</div><button class="x-big" id="ar-again">再来一局（5 🌻）</button> <button class="x-big x-close">关闭</button>`);
  sheet.querySelector('#ar-again').onclick=()=>{if((S.seeds||0)<5){toast('瓜子不够哦',1400);return}S.seeds-=5;ui();aramGame()};sheet.querySelector('.x-close').onclick=()=>{SFX&&SFX.click&&SFX.click();closeM()}}
 let last=performance.now();
 function loop(t){if(!on)return;const dt=Math.min(.05,(t-last)/1000);last=t;if(started)step(dt);if(!on)return;drawWorld();drawUI(dt);requestAnimationFrame(loop)}
 window.__ar={get me(){return me},units,ST,step:d=>step(d),get time(){return time},score,start:()=>{if(!started){pop.style.display='none';pop.dataset.k='';startMatch()}}};
 requestAnimationFrame(loop);
}
