function chickenGame(){
 if(typeof closeM==='function')closeM();
 const R=(a,b)=>a+Math.random()*(b-a),RI=(a,b)=>Math.floor(R(a,b+1)),pick=a=>a[Math.floor(Math.random()*a.length)];
 const BTN='position:absolute;border:0;border-radius:14px;background:rgba(0,0,0,.5);color:#fff;font:bold 14px sans-serif;padding:8px 10px;touch-action:none;';
 const root=document.createElement('div');
 root.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#2b4a22;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;font-family:sans-serif';
 root.innerHTML=`<canvas id="cgc" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none"></canvas>
<button id="cgx" style="${BTN}left:8px;top:calc(env(safe-area-inset-top) + 8px)">✖ 退出</button>
<div id="cgh" style="position:absolute;left:84px;right:128px;top:calc(env(safe-area-inset-top) + 8px);color:#fff;font:bold 13px/1.5 sans-serif;background:rgba(0,0,0,.45);padding:4px 8px;border-radius:12px;pointer-events:none;text-align:center"></div>
<canvas id="cgm" style="position:absolute;right:8px;top:calc(env(safe-area-inset-top) + 8px);width:112px;height:112px;border-radius:10px;border:2px solid rgba(255,255,255,.8)"></canvas>
<div id="cgf" style="position:absolute;left:8px;top:calc(env(safe-area-inset-top) + 64px);font:bold 13px sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;max-width:60%"></div>
<canvas id="cgb" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:14px;border:3px solid #fff;display:none"></canvas>
<button id="cgfire" style="${BTN}right:18px;bottom:calc(env(safe-area-inset-bottom) + 64px);width:86px;height:86px;border-radius:50%;background:#E5677B;font-size:15px;box-shadow:0 5px 0 rgba(0,0,0,.3)">💦<br>开火</button>
<div style="position:absolute;right:16px;bottom:calc(env(safe-area-inset-bottom) + 162px);display:flex;flex-direction:column;gap:8px;align-items:flex-end">
<button id="cgcar" style="${BTN}position:static;display:none">🚗 上车</button>
<button id="cgdr" style="${BTN}position:static">🥤 0</button>
<button id="cgmed" style="${BTN}position:static">💊 0</button>
<button id="cgbd" style="${BTN}position:static">🩹 0</button>
<button id="cgsw" style="${BTN}position:static">🔁 换枪</button></div>
<div id="cggun" style="position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 14px);display:flex;gap:6px"></div>
<button id="cgjump" style="${BTN}left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 70px);font-size:18px;padding:12px 22px;background:#F2A33A">🪂 跳伞</button>`;
 document.body.appendChild(root);
 const $=s=>root.querySelector(s),cv=$('#cgc'),ctx=cv.getContext('2d'),mmC=$('#cgm'),mctx=mmC.getContext('2d'),bmC=$('#cgb'),bctx=bmC.getContext('2d');
 const hudEl=$('#cgh'),feedEl=$('#cgf'),fireBtn=$('#cgfire'),carBtn=$('#cgcar'),drBtn=$('#cgdr'),medBtn=$('#cgmed'),bdBtn=$('#cgbd'),swBtn=$('#cgsw'),gunBar=$('#cggun'),jumpBtn=$('#cgjump');
 let CW=0,CH=0,DPR=1,BM=0;
 function resize(){DPR=Math.min(devicePixelRatio||1,2);CW=innerWidth;CH=innerHeight;cv.width=CW*DPR;cv.height=CH*DPR;mmC.width=112*DPR;mmC.height=112*DPR;BM=Math.min(CW,CH)-30;bmC.style.width=BM+'px';bmC.style.height=BM+'px';bmC.width=BM*DPR;bmC.height=BM*DPR}
 resize();addEventListener('resize',resize);

 // ===== 常量与地图 =====
 const M=4000;
 const GUNS=[['泡泡手枪',.4,14,300,600,1,.05],['水枪冲锋枪',.11,9,320,650,1,.12],['霰弹水枪',.8,10,220,600,6,.35],['水炮步枪',.16,15,450,750,1,.06],['狙击水枪',1.2,70,800,1100,1,.01]];
 const ARM=[0,.3,.45,.6],HELM=[0,.1,.15,.2];
 const ZR=[[2900,1800,40,30,2],[1800,1100,35,25,4],[1100,600,30,20,7],[600,300,25,15,10],[300,0,20,15,15]];
 const roads=[{x:0,y:1250,w:M,h:60},{x:0,y:2850,w:M,h:60},{x:1350,y:0,w:60,h:M},{x:3050,y:0,w:60,h:M}];
 const river={x:2600,y:0,w:120,h:M};
 const TN=['蘑菇镇','瓜子村','胡萝卜屯','奶酪港','松果镇','向日葵谷'];
 const TC=[[700,650],[1950,650],[3350,800],[750,2450],[2000,2200],[3350,3250]];
 const towns=TC.map((c,i)=>({x:c[0]+R(-120,120),y:c[1]+R(-120,120),name:TN[i]}));
 const houses=[],walls=[],rocks=[],trees=[];
 const inRect=(x,y,o,m=0)=>x>o.x-m&&x<o.x+o.w+m&&y>o.y-m&&y<o.y+o.h+m;
 const ovl=(a,b,m)=>a.x<b.x+b.w+m&&a.x+a.w+m>b.x&&a.y<b.y+b.h+m&&a.y+a.h+m>b.y;
 for(const t of towns){const n=RI(4,6);let made=0;for(let k=0;k<60&&made<n;k++){const w=R(150,200),h=R(110,150),hx=t.x+R(-360,360)-w/2,hy=t.y+R(-360,360)-h/2,hs={x:hx,y:hy,w,h,door:RI(0,3)};
  if(hx<40||hy<40||hx+w>M-40||hy+h>M-40)continue;if(ovl(hs,river,30))continue;if(houses.some(o=>ovl(hs,o,50)))continue;if(roads.some(r=>ovl(hs,r,10)))continue;houses.push(hs);made++}}
 const T=8,DG=46;
 for(const h of houses){const sides=[[h.x,h.y,h.w,T,0],[h.x+h.w-T,h.y,T,h.h,1],[h.x,h.y+h.h-T,h.w,T,2],[h.x,h.y,T,h.h,3]];
  for(const s of sides){const [x,y,w,hh,i]=s;if(i!==h.door){walls.push({x,y,w,h:hh});continue}
   if(w>hh){const g=x+w/2-DG/2;walls.push({x,y,w:g-x,h:hh});walls.push({x:g+DG,y,w:x+w-(g+DG),h:hh})}else{const g=y+hh/2-DG/2;walls.push({x,y,w,h:g-y});walls.push({x,y:g+DG,w,h:y+hh-(g+DG)})}}}
 const freeSpot=(m)=>{for(let k=0;k<50;k++){const x=R(60,M-60),y=R(60,M-60);if(inRect(x,y,river,10))continue;if(houses.some(h=>inRect(x,y,h,m)))continue;if(rocks.some(r=>Math.hypot(r.x-x,r.y-y)<50))continue;return{x,y}}return{x:R(60,M-60),y:R(60,M-60)}};
 for(let i=0;i<80;i++){const p=freeSpot(40);if(!roads.some(r=>inRect(p.x,p.y,r,20)))rocks.push(p)}
 for(let i=0;i<170;i++){const p=freeSpot(20);trees.push({x:p.x,y:p.y,e:pick(['🌳','🌲','🌳','🌿'])})}

 // ===== 实体 =====
 const PE={ham:'🐹',cat:'🐱',dog:'🐶'}[typeof SP!=='undefined'?SP:'ham']||'🐹';
 const BE=['🐰','🐻','🐼','🦊','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐧','🦝','🐺','🦔'];
 const mk=(e,name,bot)=>({x:0,y:0,hp:100,arm:0,armHp:0,helm:0,guns:[-1,-1],cur:0,cool:0,alive:1,kills:0,name,e,bot,phase:'plane',fallT:0,band:0,med:0,drink:0,ammo:0,useT:0,useK:null,boostT:0,car:null,dir:1,tx:0,ty:0,think:0,jumpAt:R(1,9.5),tgt:null,airdrop:null,rank:0});
 const me=mk(PE,'你',0);me.band=1;
 const all=[me];for(let i=0;i<49;i++){const e=BE[i%BE.length];all.push(mk(e,e+(i+1),1))}
 const items=[];
 const randItem=()=>{const r=Math.random();if(r<.3){const q=Math.random();return{k:'gun',v:q<.3?0:q<.55?1:q<.75?2:q<.93?3:4}}if(r<.42)return{k:'arm',v:Math.random()<.6?1:Math.random()<.75?2:3};if(r<.54)return{k:'helm',v:Math.random()<.6?1:Math.random()<.75?2:3};if(r<.76)return{k:'band',n:RI(2,4)};if(r<.86)return{k:'med',n:1};return{k:'drink',n:1}};
 for(let i=0;i<420;i++){let p;if(Math.random()<.6&&houses.length){const h=pick(houses);p={x:R(h.x+20,h.x+h.w-20),y:R(h.y+20,h.y+h.h-20)}}else p=freeSpot(20);items.push(Object.assign(p,randItem()))}
 const cars=[];for(let i=0;i<12;i++){const r=pick(roads);const p=r.w>r.h?{x:R(100,M-100),y:r.y+r.h/2}:{x:r.x+r.w/2,y:R(100,M-100)};if(inRect(p.x,p.y,river,30)){i--;continue}cars.push({x:p.x,y:p.y,a:r.w>r.h?0:Math.PI/2,hp:300,e:pick(['🚗','🚙','🛻']),c:pick(['#E5677B','#4A90D9','#F2C14E','#5CB85C','#9B59B6']),driver:null,v:0})}
 const drops=[],bul=[],booms=[];
 const Z={x:M/2,y:M/2,r:ZR[0][0],nx:0,ny:0,nr:0,round:0,state:'wait',timer:ZR[0][2],sx:0,sy:0,sr:0,on:0};
 const nextCircle=()=>{const i=Z.round,nr=ZR[i][1],a=R(0,6.283),d=R(0,Math.max(0,Z.r-nr)*.8);Z.nx=clampN(Z.x+Math.cos(a)*d,nr*.3+100,M-nr*.3-100);Z.ny=clampN(Z.y+Math.sin(a)*d,nr*.3+100,M-nr*.3-100);Z.nr=nr};
 const clampN=(v,a,b)=>a>b?(a+b)/2:Math.max(a,Math.min(b,v));
 nextCircle();
 const vert=Math.random()<.5,pa=R(500,3500),pb=R(500,3500);
 const plane=vert?{x0:pa,y0:-300,x1:pb,y1:M+300,t:0,dur:10}:{x0:-300,y0:pa,x1:M+300,y1:pb,t:0,dur:10};
 const planePos=()=>{const k=Math.min(1,plane.t/plane.dur);return{x:plane.x0+(plane.x1-plane.x0)*k,y:plane.y0+(plane.y1-plane.y0)*k}};
 let on=true,last=performance.now(),joy=null,fire=0,end=0,bigMap=0,camZ=.45,uiT=0;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const rectHit=(x,y,r,o)=>{const cx=Math.max(o.x,Math.min(x,o.x+o.w)),cy=Math.max(o.y,Math.min(y,o.y+o.h));return(x-cx)*(x-cx)+(y-cy)*(y-cy)<r*r};
 const hitWall=(x,y,r)=>{for(const w of walls)if(rectHit(x,y,r,w))return true;for(const o of rocks)if(Math.hypot(o.x-x,o.y-y)<18+r)return true;return false};
 const los=(a,b)=>{const d=dist(a,b),n=Math.ceil(d/22);for(let i=1;i<n;i++){const k=i/n;if(hitWall(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,1))return false}return true};
 const inHouse=(x,y)=>{for(const h of houses)if(inRect(x,y,h))return h;return null};
 const say=t=>{const d=document.createElement('div');d.textContent=t;feedEl.prepend(d);setTimeout(()=>d.remove(),3500);while(feedEl.children.length>4)feedEl.lastChild.remove()};
 const gun=a=>a.guns[a.cur]>=0?GUNS[a.guns[a.cur]]:null;
 const aliveN=()=>{let n=0;for(const a of all)if(a.alive)n++;return n};
 const onRoad=(x,y)=>roads.some(r=>inRect(x,y,r));

 // ===== 移动/毒圈/拾取 =====
 function zoneStep(dt){if(!Z.on)return;Z.timer-=dt;const i=Math.min(Z.round,4);
  if(Z.state==='wait'){if(Z.timer<=0){Z.state='shrink';Z.timer=ZR[i][3];Z.sx=Z.x;Z.sy=Z.y;Z.sr=Z.r;spawnDrop()}}
  else if(Z.state==='shrink'){const k=1-Math.max(0,Z.timer)/ZR[i][3];Z.x=Z.sx+(Z.nx-Z.sx)*k;Z.y=Z.sy+(Z.ny-Z.sy)*k;Z.r=Z.sr+(Z.nr-Z.sr)*k;
   if(Z.timer<=0){Z.round++;if(Z.round<5){Z.state='wait';Z.timer=ZR[Z.round][2];nextCircle()}else{Z.state='end';Z.timer=0}}}
  const dmg=ZR[Math.min(Z.round,4)][4];for(const a of all)if(a.alive&&a.phase==='ground'&&dist(a,Z)>Z.r)hurt(a,dmg*dt,null)}
 function moveActor(a,mx,my,sp,dt){if(inRect(a.x,a.y,river)&&!onRoad(a.x,a.y))sp*=.5;const nx=a.x+mx*sp*dt,ny=a.y+my*sp*dt;
  if(!hitWall(nx,a.y,12))a.x=nx;if(!hitWall(a.x,ny,12))a.y=ny;a.x=Math.max(10,Math.min(M-10,a.x));a.y=Math.max(10,Math.min(M-10,a.y));if(Math.abs(mx)>.1)a.dir=mx>0?1:-1}
 const useful=(a,it)=>{if(it.k==='gun'){if(a.guns.includes(it.v))return false;if(a.guns.includes(-1))return true;return it.v>Math.min(a.guns[0],a.guns[1])}
  if(it.k==='arm')return it.v>a.arm||(it.v===a.arm&&a.armHp<50);if(it.k==='helm')return it.v>a.helm;if(it.k==='band')return a.band<10;if(it.k==='med')return a.med<5;if(it.k==='drink')return a.drink<5;if(it.k==='ammo')return true;return false};
 function pickUp(a){for(let i=items.length-1;i>=0;i--){const it=items[i];if(Math.abs(it.x-a.x)>30||Math.abs(it.y-a.y)>30)continue;if(!useful(a,it))continue;items.splice(i,1);
   if(it.k==='gun'){let s=a.guns.indexOf(-1);if(s<0){s=a.guns[0]<a.guns[1]?0:1;items.push({x:a.x+R(-20,20),y:a.y+R(-20,20),k:'gun',v:a.guns[s]})}a.guns[s]=it.v;if(gun(a)===null||a.guns[a.cur]<it.v)a.cur=s;if(a===me){say('🔫 捡到 '+GUNS[it.v][0]);SFX&&SFX.pop&&SFX.pop()}}
   else if(it.k==='arm'){a.arm=it.v;a.armHp=100;if(a===me)say('🦺 '+it.v+' 级护甲')}
   else if(it.k==='helm'){a.helm=it.v;if(a===me)say('⛑️ '+it.v+' 级头盔')}
   else if(it.k==='ammo'){a.ammo+=(it.n||60);if(a===me)say('💧 大量水弹已装填 +'+(it.n||60))}
   else{a[it.k]=Math.min(it.k==='band'?10:5,a[it.k]+(it.n||1));if(a===me)say({band:'🩹 绷带',med:'💊 医疗包',drink:'🥤 能量饮料'}[it.k]+' +'+(it.n||1))}}}
 function useItem(a,k){if(a.useT>0||a[k]<=0||!a.alive||a.phase!=='ground')return;if(k==='band'&&a.hp>=75){if(a===me)toast&&toast('绷带最多回到 75 血',1200);return}if(k==='med'&&a.hp>=100)return;a.useK=k;a.useT=k==='band'?2:k==='med'?5:1.5}
 function medStep(a,dt){if(a.boostT>0){a.boostT-=dt;a.hp=Math.min(100,a.hp+2*dt)}if(a.useT>0){a.useT-=dt;if(a.useT<=0){const k=a.useK;a.useK=null;if(a[k]<=0)return;a[k]--;if(k==='band')a.hp=Math.min(75,a.hp+15);else if(k==='med')a.hp=100;else a.boostT=20;if(a===me)say({band:'🩹 +15 血',med:'💊 血量回满',drink:'🥤 持续回血 20 秒'}[k])}}}
 function carStep(dt){for(const c of cars){if(c.hp<=0)continue;const d=c.driver;if(!d){c.v*=.9;continue}
   let mx=0,my=0;if(d===me&&joy){const l=Math.hypot(joy.dx,joy.dy);if(l>8){mx=joy.dx/l;my=joy.dy/l}}
   const tv=(mx||my)?520*Math.min(1,Math.hypot(joy.dx,joy.dy)/50):0;if(mx||my){const ta=Math.atan2(my,mx);let da=ta-c.a;while(da>Math.PI)da-=6.283;while(da<-Math.PI)da+=6.283;c.a+=Math.max(-4*dt,Math.min(4*dt,da))}
   c.v+=(tv-c.v)*Math.min(1,dt*2.5);let sp=c.v;if(inRect(c.x,c.y,river)&&!onRoad(c.x,c.y))sp*=.5;
   const nx=c.x+Math.cos(c.a)*sp*dt,ny=c.y+Math.sin(c.a)*sp*dt;if(hitWall(nx,ny,20)){if(c.v>300){c.hp-=20}c.v=0}else{c.x=Math.max(20,Math.min(M-20,nx));c.y=Math.max(20,Math.min(M-20,ny))}
   d.x=c.x;d.y=c.y;
   for(const a of all){if(a===d||!a.alive||a.phase!=='ground'||a.car)continue;if(Math.abs(c.v)>250&&dist(a,c)<26){hurt(a,40,d);a.x+=Math.cos(c.a)*30;a.y+=Math.sin(c.a)*30}}}}
 function exitCar(a){if(!a.car)return;const c=a.car;c.driver=null;a.car=null;for(const o of [[0,40],[0,-40],[40,0],[-40,0],[50,50]]){if(!hitWall(c.x+o[0],c.y+o[1],12)){a.x=c.x+o[0];a.y=c.y+o[1];break}}}
 function carBoom(c){c.hp=0;booms.push({x:c.x,y:c.y,t:1.2});const d=c.driver;if(d){exitCar(d);hurt(d,60,null);if(d===me)say('💥 车爆炸了！')}}

 // ===== 战斗 =====
 function nearestEnemy(a,range){const c=[];for(const o of all){if(o===a||!o.alive||o.phase!=='ground')continue;const d=dist(a,o);if(d<range)c.push([o,d])}c.sort((p,q)=>p[1]-q[1]);for(let i=0;i<Math.min(3,c.length);i++)if(los(a,c[i][0]))return c[i];return null}
 function shoot(a,tx,ty,extra){const g=gun(a);if(!g||a.cool>0||a.car||a.useT>0)return;a.cool=g[1]*(a.bot?1.7:1);const base=Math.atan2(ty-a.y,tx-a.x);
  for(let k=0;k<g[5];k++){const an=base+R(-1,1)*(g[6]+(extra||0));bul.push({x:a.x,y:a.y,vx:Math.cos(an)*g[4],vy:Math.sin(an)*g[4],o:a,d:g[2],life:g[3]/g[4]})}
  if(a===me&&SFX&&SFX.pop)SFX.pop()}
 function bulletStep(dt){for(let i=bul.length-1;i>=0;i--){const u=bul[i];u.x+=u.vx*dt;u.y+=u.vy*dt;u.life-=dt;let hit=u.life<=0||hitWall(u.x,u.y,2);
   if(!hit)for(const a of all){if(a===u.o||!a.alive||a.phase!=='ground')continue;if(Math.abs(a.x-u.x)<(a.car?22:16)&&Math.abs(a.y-u.y)<(a.car?22:16)){hurt(a,u.d,u.o);hit=true;break}}
   if(!hit)for(const c of cars){if(c.hp<=0||c.driver)continue;if(Math.abs(c.x-u.x)<22&&Math.abs(c.y-u.y)<16){c.hp-=u.d;if(c.hp<=0)carBoom(c);hit=true;break}}
   if(hit)bul.splice(i,1)}}
 function hurt(t,d,by){if(!t.alive)return;if(t.car){t.car.hp-=d*.5;d*=.5;if(t.car.hp<=0){carBoom(t.car)}}
  if(by&&t.arm&&t.armHp>0){const ab=d*ARM[t.arm];t.armHp-=ab;d-=ab;if(t.armHp<=0){t.arm=0;t.armHp=0;if(t===me)say('🦺 护甲坏了')}}
  if(by)d*=1-HELM[t.helm];t.hp-=d;if(t.bot&&by&&by!==t)t.tgt=by;
  if(t.hp<=0){t.hp=0;t.alive=0;if(t.car)exitCar(t);t.rank=aliveN()+1;if(by&&by!==t){by.kills++;say(`${by===me?'你':by.name} 淘汰了 ${t===me?'你':t.name}`)}else say(`${t===me?'你':t.name} 被毒圈淘汰`);dropLoot(t)}}
 function dropLoot(t){const s=()=>({x:t.x+R(-25,25),y:t.y+R(-25,25)});for(const g of t.guns)if(g>=0)items.push(Object.assign(s(),{k:'gun',v:g,box:1}));if(t.arm)items.push(Object.assign(s(),{k:'arm',v:t.arm,box:1}));if(t.helm)items.push(Object.assign(s(),{k:'helm',v:t.helm,box:1}));
  for(const k of ['band','med','drink'])if(t[k]>0)items.push(Object.assign(s(),{k,n:t[k],box:1}))}
 function airdropSpot(){const cx=Z.nx,cy=Z.ny,sr=Math.max(0,Z.nr-90);for(let k=0;k<60;k++){const a=R(0,6.283),d=Math.sqrt(Math.random())*sr,x=clampN(cx+Math.cos(a)*d,80,M-80),y=clampN(cy+Math.sin(a)*d,80,M-80);if(Math.hypot(x-cx,y-cy)>Z.nr)continue;if(houses.some(h=>inRect(x,y,h,35)))continue;if(inRect(x,y,river,18)&&!onRoad(x,y))continue;if(rocks.some(o=>Math.hypot(o.x-x,o.y-y)<45))continue;return{x,y}}return{x:clampN(cx,80,M-80),y:clampN(cy,80,M-80)}}
 function dropPlanePos(p){const k=Math.max(0,Math.min(1,p.planeT/p.planeDur));return{x:p.x0+(p.x1-p.x0)*k,y:p.y0+(p.y1-p.y0)*k,k}}
 function spawnDrop(){const s=airdropSpot(),bend=R(-520,520),horizontal=Math.random()<.5;let x0,y0,x1,y1;if(horizontal){x0=-420;y0=s.y+bend;x1=M+420;y1=s.y-bend}else{x0=s.x+bend;y0=-420;x1=s.x-bend;y1=M+420}if(Math.random()<.5){const tx=x0,ty=y0;x0=x1;y0=y1;x1=tx;y1=ty}
  const p={x:s.x,y:s.y,x0,y0,x1,y1,planeT:0,planeDur:8,releaseAt:.43,released:0,state:'plane',fallT:6,fallDur:6,boxX:s.x,boxY:s.y,alt:0,smoke:0,smokeT:0,openT:0,contents:[{k:'gun',v:4},{k:'arm',v:3},{k:'helm',v:3},{k:'ammo',n:120},{k:'med',n:3},{k:'band',n:4},{k:'drink',n:2}]};drops.push(p);
  const raiders=all.filter(a=>a.bot&&a.alive&&a.phase==='ground').sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,RI(5,8));for(const b of raiders){b.airdrop=p;b.tx=p.x;b.ty=p.y}say('✈️ 空投飞机来了！红色标记处有高级物资')}
 function openAirdrop(a,p){if(p.state!=='landed')return;p.state='opened';p.openT=16;p.smokeT=10;for(let i=0;i<p.contents.length;i++){const it=p.contents[i],an=i/p.contents.length*6.283,rr=8+(i%2)*10;items.push(Object.assign({x:p.x+Math.cos(an)*rr,y:p.y+Math.sin(an)*rr,air:1},it))}if(a===me){say('📦 打开空投：狙击水枪、三级甲、大量水弹、医疗包！');SFX&&SFX.pop&&SFX.pop()}else say('🤖 '+a.name+' 正在抢空投！')}
 function airdropStep(dt){for(let i=drops.length-1;i>=0;i--){const p=drops[i];if(p.planeT<p.planeDur)p.planeT=Math.min(p.planeDur,p.planeT+dt);const pp=dropPlanePos(p);if(!p.released&&pp.k>=p.releaseAt){p.released=1;p.state='fall';p.releaseX=pp.x;p.releaseY=pp.y;p.boxX=pp.x;p.boxY=pp.y;p.fallT=p.fallDur;say('🪂 补给箱已投下，正在缓慢降落')}
   if(p.state==='fall'){p.fallT-=dt;const k=1-Math.max(0,p.fallT)/p.fallDur,e=1-(1-k)*(1-k);p.boxX=p.releaseX+(p.x-p.releaseX)*e;p.boxY=p.releaseY+(p.y-p.releaseY)*e;p.alt=(1-k)*170;if(p.fallT<=0){p.boxX=p.x;p.boxY=p.y;p.alt=0;p.state='landed';p.smoke=0;say('🔴 空投落地！跟着红色信号烟走')}}
   if(p.state==='landed'){p.smoke+=dt;let opener=null,od=52;for(const a of all)if(a.alive&&a.phase==='ground'&&!a.car){const d=dist(a,p);if(d<od){od=d;opener=a}}if(opener)openAirdrop(opener,p)}
   else if(p.state==='opened'){p.smoke+=dt;p.smokeT-=dt;p.openT-=dt;if(p.openT<=0){for(const b of all)if(b.airdrop===p)b.airdrop=null;drops.splice(i,1)}}}}

 // ===== AI 与调度 =====
 function botStep(b,dt){b.cool-=dt;if(b.phase==='fall'){const dx=b.tx-b.x,dy=b.ty-b.y,l=Math.hypot(dx,dy);if(l>5){b.x+=dx/l*260*dt;b.y+=dy/l*260*dt}return}
  b.think-=dt;if(b.think<=0){b.think=R(.3,.7);const g=gun(b),e=nearestEnemy(b,g?Math.min(g[3],450):220);b.tgt=e?e[0]:(b.tgt&&b.tgt.alive&&dist(b,b.tgt)<300&&los(b,b.tgt)?b.tgt:null);let ad=b.airdrop;if(ad&&(!drops.includes(ad)||(ad.state==='opened'&&ad.openT<=0))){b.airdrop=null;ad=null}
   if(b.hp<45&&!e&&(b.med||b.band))useItem(b,b.med?'med':'band');
   const zr=Z.state==='wait'?Z.nr:Z.r,zx=Z.state==='wait'?Z.nx:Z.x,zy=Z.state==='wait'?Z.ny:Z.y;
   if(Z.on&&Math.hypot(b.x-zx,b.y-zy)>zr*.85){const a=R(0,6.283),d=R(0,zr*.5);b.tx=zx+Math.cos(a)*d;b.ty=zy+Math.sin(a)*d}
   else if(b.tgt&&g){const d=dist(b,b.tgt),k=d>g[3]*.7?.6:-.4;b.tx=b.x+(b.tgt.x-b.x)*k*.4+R(-80,80);b.ty=b.y+(b.tgt.y-b.y)*k*.4+R(-80,80)}
   else if(b.tgt&&!g){b.tx=b.x-(b.tgt.x-b.x);b.ty=b.y-(b.tgt.y-b.y)}
   else if(ad){b.tx=ad.x+R(-14,14);b.ty=ad.y+R(-14,14)}
   else{let best=null,bd=500;for(const it of items){const d=(Math.abs(it.x-b.x)+Math.abs(it.y-b.y))*(it.air ? .35 : 1);if(d<bd&&useful(b,it)){bd=d;best=it}}if(best){b.tx=best.x;b.ty=best.y}else if(Math.hypot(b.tx-b.x,b.ty-b.y)<20){b.tx=b.x+R(-300,300);b.ty=b.y+R(-300,300)}}}
  const dx=b.tx-b.x,dy=b.ty-b.y,l=Math.hypot(dx,dy);if(l>6&&b.useT<=0){const ox=b.x,oy=b.y;moveActor(b,dx/l,dy/l,150,dt);if(Math.abs(b.x-ox)+Math.abs(b.y-oy)<.5){b.tx=b.x+R(-200,200);b.ty=b.y+R(-200,200)}}
  pickUp(b);
  if(b.tgt&&b.tgt.alive){const g=gun(b);if(g&&dist(b,b.tgt)<g[3])shoot(b,b.tgt.x,b.tgt.y,b.tgt===me?.18:.06)}}
 function step(dt){if(end)return;
  if(plane.t<plane.dur){plane.t+=dt;const p=planePos();for(const a of all)if(a.phase==='plane'){a.x=Math.max(30,Math.min(M-30,p.x));a.y=Math.max(30,Math.min(M-30,p.y));
    if((a.bot&&plane.t>=a.jumpAt)||plane.t>=plane.dur){jumpOut(a)}}}
  else{for(const a of all)if(a.phase==='plane')jumpOut(a);Z.on=1}
  for(const a of all){if(a.phase==='fall'){a.fallT-=dt;if(a.fallT<=0){a.phase='ground';while(hitWall(a.x,a.y,12)){a.x+=R(-30,30);a.y+=R(-30,30)}}}}
  zoneStep(dt);
  if(me.alive){me.cool-=dt;let mx=0,my=0;if(joy){const l=Math.hypot(joy.dx,joy.dy);if(l>6){const k=Math.min(1,l/45);mx=joy.dx/l*k;my=joy.dy/l*k}}
   if(me.phase==='fall'){me.x=Math.max(10,Math.min(M-10,me.x+mx*260*dt));me.y=Math.max(10,Math.min(M-10,me.y+my*260*dt))}
   else if(me.phase==='ground'&&!me.car){moveActor(me,mx,my,190,dt);pickUp(me);
    if(fire){const g=gun(me);if(!g){if(me.cool<=0){me.cool=1;toast&&toast('还没有枪，先去捡 🔫',1000)}}else{const e=nearestEnemy(me,g[3]+20);if(e)shoot(me,e[0].x,e[0].y,0);else{const a=mx||my?Math.atan2(my,mx):(me.dir>0?0:Math.PI);shoot(me,me.x+Math.cos(a)*100,me.y+Math.sin(a)*100,0)}}}}}
  for(const a of all)if(a.alive)medStep(a,dt);
  carStep(dt);
  for(const a of all)if(a.bot&&a.alive&&a.phase!=='plane')botStep(a,dt);
  bulletStep(dt);airdropStep(dt);
  for(let i=booms.length-1;i>=0;i--){booms[i].t-=dt;if(booms[i].t<=0)booms.splice(i,1)}
  const n=aliveN();if(!me.alive||n<=1){end=1;const rk=me.alive?1:me.rank;setTimeout(()=>finish(rk),900)}}
 function jumpOut(a){a.phase='fall';a.fallT=4;if(a.bot){if(Math.random()<.65){const t=pick(towns);a.tx=t.x+R(-300,300);a.ty=t.y+R(-300,300)}else{a.tx=a.x+R(-700,700);a.ty=a.y+R(-700,700)}a.tx=Math.max(50,Math.min(M-50,a.tx));a.ty=Math.max(50,Math.min(M-50,a.ty))}if(a===me){say('🪂 跳伞！拖动左边控制方向');jumpBtn.style.display='none'}}

 // ===== 画世界 =====
 const IE={gun:'🔫',arm:'🦺',helm:'⛑️',band:'🩹',med:'💊',drink:'🥤',ammo:'💧'};
 const doorInfo=h=>{if(h.door===0)return{x:h.x+h.w/2,y:h.y,a:0,ex:0,ey:-1,icon:'▼'};if(h.door===1)return{x:h.x+h.w,y:h.y+h.h/2,a:Math.PI/2,ex:1,ey:0,icon:'◀'};if(h.door===2)return{x:h.x+h.w/2,y:h.y+h.h,a:Math.PI,ex:0,ey:1,icon:'▲'};return{x:h.x,y:h.y+h.h/2,a:-Math.PI/2,ex:-1,ey:0,icon:'▶'}};
 function drawDoor(h){const d=doorInfo(h),hot=me.alive&&me.phase==='ground'&&Math.hypot(me.x-d.x,me.y-d.y)<115,pulse=.5+.5*Math.sin(performance.now()/170);ctx.save();ctx.translate(d.x,d.y);ctx.rotate(d.a);if(hot){ctx.shadowColor='#FFF36A';ctx.shadowBlur=12+8*pulse}
  ctx.fillStyle=hot?'#FFF2A8':'#C69B67';ctx.fillRect(-DG/2-8,-11,DG+16,14);ctx.fillStyle=hot?'#E95745':'#8B3E2F';ctx.fillRect(-DG*.38,-29,DG*.76,17);ctx.strokeStyle=hot?'#FFF7B2':'#E7C98A';ctx.lineWidth=3;ctx.strokeRect(-DG*.38,-29,DG*.76,17);
  ctx.fillStyle='#3A2118';ctx.fillRect(-DG/2,-5,DG,16);ctx.fillStyle=hot?'#FFF36A':'#F6D77A';ctx.fillRect(-DG/2-6,-8,8,21);ctx.fillRect(DG/2-2,-8,8,21);ctx.fillRect(-DG/2-6,-8,DG+12,5);
  ctx.save();ctx.translate(-DG/2+4,5);ctx.rotate(-.72);ctx.fillStyle='#552A19';ctx.fillRect(0,-5,DG*.78,11);ctx.strokeStyle='#2E160F';ctx.lineWidth=2;ctx.strokeRect(0,-5,DG*.78,11);ctx.strokeStyle='#9A5A36';ctx.beginPath();ctx.moveTo(7,-2);ctx.lineTo(DG*.68,-2);ctx.moveTo(7,3);ctx.lineTo(DG*.68,3);ctx.stroke();ctx.restore();ctx.restore();
  const ix=d.x+d.ex*40,iy=d.y+d.ey*40;ctx.save();if(hot){ctx.shadowColor='#FFF36A';ctx.shadowBlur=15}ctx.fillStyle=hot?'#FFF36A':'rgba(45,28,20,.82)';ctx.beginPath();ctx.arc(ix,iy,13+hot*pulse*2,0,7);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=hot?'#5A321E':'#fff';ctx.font='bold 18px sans-serif';ctx.fillText(d.icon,ix,iy+1);if(hot){ctx.font='bold 13px sans-serif';ctx.strokeStyle='rgba(0,0,0,.75)';ctx.lineWidth=4;ctx.strokeText('门口',ix+d.ex*29,iy+d.ey*29);ctx.fillStyle='#FFF7B2';ctx.fillText('门口',ix+d.ex*29,iy+d.ey*29)}ctx.restore()}
 function drawWorld(){const tz=me.phase==='plane'?.45:me.phase==='fall'?.6:me.car?.62:.85;camZ+=(tz-camZ)*.06;const z=camZ,cx=me.x,cy=me.y;
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#2b4a22';ctx.fillRect(0,0,CW,CH);
  ctx.setTransform(DPR*z,0,0,DPR*z,DPR*(CW/2-cx*z),DPR*(CH/2-cy*z));
  const hw=CW/2/z+80,hh=CH/2/z+80,vis=(x,y)=>Math.abs(x-cx)<hw&&Math.abs(y-cy)<hh;
  ctx.fillStyle='#7BC46A';ctx.fillRect(0,0,M,M);
  ctx.strokeStyle='rgba(255,255,255,.07)';ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<=M;x+=200){ctx.moveTo(x,0);ctx.lineTo(x,M);ctx.moveTo(0,x);ctx.lineTo(M,x)}ctx.stroke();
  ctx.fillStyle='#4FA3D9';ctx.fillRect(river.x,river.y,river.w,river.h);
  ctx.fillStyle='#D8C08A';for(const r of roads)ctx.fillRect(r.x,r.y,r.w,r.h);
  ctx.strokeStyle='rgba(255,255,255,.5)';ctx.setLineDash([30,30]);ctx.lineWidth=3;ctx.beginPath();for(const r of roads){if(r.w>r.h){ctx.moveTo(0,r.y+r.h/2);ctx.lineTo(M,r.y+r.h/2)}else{ctx.moveTo(r.x+r.w/2,0);ctx.lineTo(r.x+r.w/2,M)}}ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle='#5A3A22';ctx.lineWidth=10;ctx.strokeRect(0,0,M,M);
  const myH=me.phase==='ground'?inHouse(me.x,me.y):null;
  for(const h of houses){if(!vis(h.x+h.w/2,h.y+h.h/2))continue;ctx.fillStyle='#E3CFA8';ctx.fillRect(h.x,h.y,h.w,h.h)}
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const it of items){if(!vis(it.x,it.y))continue;if(it.air){ctx.fillStyle='rgba(255,220,60,.55)';ctx.beginPath();ctx.arc(it.x,it.y,20,0,7);ctx.fill()}else if(it.box){ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.arc(it.x,it.y,15,0,7);ctx.fill()}
   ctx.font=`22px ${EMO}`;ctx.fillText(IE[it.k],it.x,it.y);if(it.k==='gun'||it.k==='arm'||it.k==='helm'){ctx.font='bold 11px sans-serif';ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=3;const tx=it.k==='gun'?GUNS[it.v][0].slice(0,2):'Lv'+it.v;ctx.strokeText(tx,it.x,it.y+17);ctx.fillText(tx,it.x,it.y+17)}}
  ctx.fillStyle='#6B4A2E';for(const w of walls)if(vis(w.x,w.y))ctx.fillRect(w.x,w.y,w.w,w.h);
  for(const c of cars){if(!vis(c.x,c.y))continue;ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.a);if(c.hp<=0){ctx.fillStyle='#333';ctx.fillRect(-26,-15,52,30);ctx.restore();ctx.font=`22px ${EMO}`;ctx.fillText('🔥',c.x,c.y);continue}
   ctx.fillStyle=c.c;ctx.fillRect(-26,-15,52,30);ctx.fillStyle='rgba(255,255,255,.6)';ctx.fillRect(4,-11,14,22);ctx.fillStyle='#222';for(const p of [[-18,-17],[10,-17],[-18,13],[10,13]])ctx.fillRect(p[0],p[1],10,4);ctx.restore();
   if(c.driver){ctx.font=`20px ${EMO}`;ctx.fillText(c.driver.e,c.x,c.y-2)}ctx.fillStyle='rgba(0,0,0,.4)';ctx.fillRect(c.x-22,c.y-26,44,4);ctx.fillStyle='#FFB84D';ctx.fillRect(c.x-22,c.y-26,44*c.hp/300,4)}
  for(const o of rocks)if(vis(o.x,o.y)){ctx.font=`32px ${EMO}`;ctx.fillText('🪨',o.x,o.y)}
  for(const a of all){if(!a.alive||a.phase==='plane'||a.car||!vis(a.x,a.y))continue;if(a.phase==='fall'){ctx.font=`30px ${EMO}`;ctx.fillText('🪂',a.x,a.y-22)}
   ctx.font=`${a===me?32:28}px ${EMO}`;ctx.save();if(a.dir<0){ctx.translate(a.x,a.y);ctx.scale(-1,1);ctx.fillText(a.e,0,0)}else ctx.fillText(a.e,a.x,a.y);ctx.restore();
   if(a===me){ctx.strokeStyle='#FFE27A';ctx.lineWidth=3;ctx.beginPath();ctx.arc(a.x,a.y,22,0,7);ctx.stroke()}
   if(a.phase==='ground'){ctx.fillStyle='rgba(0,0,0,.4)';ctx.fillRect(a.x-17,a.y-28,34,5);ctx.fillStyle=a===me?'#4CE07A':'#FF6B6B';ctx.fillRect(a.x-17,a.y-28,34*a.hp/100,5);if(a.arm){ctx.fillStyle='#7BB8FF';ctx.fillRect(a.x-17,a.y-33,34*a.armHp/100,3)}
    if(a.useT>0){ctx.font=`16px ${EMO}`;ctx.fillText(IE[a.useK],a.x+20,a.y-20)}}}
  for(const t of trees)if(vis(t.x,t.y)){ctx.font=`40px ${EMO}`;ctx.fillText(t.e,t.x,t.y)}
  for(const h of houses){if(h===myH||!vis(h.x+h.w/2,h.y+h.h/2))continue;ctx.fillStyle='rgba(150,72,48,.95)';ctx.fillRect(h.x-4,h.y-4,h.w+8,h.h+8);ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(h.x,h.y+h.h/2);ctx.lineTo(h.x+h.w,h.y+h.h/2);ctx.stroke();ctx.font=`30px ${EMO}`;ctx.fillText('🏠',h.x+h.w/2,h.y+h.h/2)}
  for(const h of houses)if(vis(h.x+h.w/2,h.y+h.h/2))drawDoor(h);
  for(const t of towns)if(vis(t.x,t.y)){ctx.font='bold 34px sans-serif';ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillText(t.name,t.x,t.y-420)}
  for(const u of bul){ctx.fillStyle=u.o===me?'#5AD0FF':'#fff';ctx.beginPath();ctx.arc(u.x,u.y,4,0,7);ctx.fill()}
  for(const p of drops){if(p.state!=='opened'&&vis(p.x,p.y)){const pulse=28+5*Math.sin(performance.now()/180);ctx.fillStyle='rgba(220,35,35,.16)';ctx.beginPath();ctx.arc(p.x,p.y,pulse,0,7);ctx.fill();ctx.strokeStyle='#FF3B30';ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.x,p.y,pulse,0,7);ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.strokeStyle='rgba(80,0,0,.8)';ctx.lineWidth=4;ctx.strokeText('空投',p.x,p.y+42);ctx.fillText('空投',p.x,p.y+42)}
   if(p.planeT<p.planeDur){const ap=dropPlanePos(p);if(vis(ap.x,ap.y)){ctx.save();ctx.translate(ap.x,ap.y);ctx.rotate(Math.atan2(p.y1-p.y0,p.x1-p.x0)+Math.PI/4);ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=8;ctx.font=`58px ${EMO}`;ctx.fillText('✈️',0,0);ctx.restore()}}
   if(p.state==='fall'&&vis(p.boxX,p.boxY)){const sy=p.boxY-p.alt;ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.arc(p.x,p.y,18+20*(p.alt/170),0,7);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.boxX-15,sy-9);ctx.lineTo(p.boxX-7,sy+16);ctx.moveTo(p.boxX+15,sy-9);ctx.lineTo(p.boxX+7,sy+16);ctx.stroke();ctx.font=`42px ${EMO}`;ctx.fillText('🪂',p.boxX,sy-18);ctx.font=`30px ${EMO}`;ctx.fillText('📦',p.boxX,sy+20)}
   const smokeOn=p.state==='landed'||(p.state==='opened'&&p.smokeT>0);if(smokeOn&&vis(p.x,p.y)){const fade=p.state==='opened'?Math.max(0,Math.min(1,p.smokeT/4)):1;for(let q=0;q<9;q++){const rise=(p.smoke*30+q*17)%130,wiggle=Math.sin(p.smoke*2+q*1.7)*(9+rise*.09);ctx.globalAlpha=fade*(.58-rise/260);ctx.fillStyle=q%2?'#D71920':'#FF4A3D';ctx.beginPath();ctx.arc(p.x+wiggle,p.y-27-rise,10+rise*.09,0,7);ctx.fill()}ctx.globalAlpha=1}
   if((p.state==='landed'||p.state==='opened')&&vis(p.x,p.y)){ctx.fillStyle=p.state==='opened'?'#6F3428':'#B8202A';ctx.fillRect(p.x-25,p.y-19,50,38);ctx.fillStyle='#E8C35A';ctx.fillRect(p.x-4,p.y-19,8,38);ctx.fillRect(p.x-25,p.y-3,50,7);ctx.strokeStyle='#4A1B18';ctx.lineWidth=3;ctx.strokeRect(p.x-25,p.y-19,50,38);if(p.state==='opened'){ctx.save();ctx.translate(p.x-22,p.y-20);ctx.rotate(-.3);ctx.fillStyle='#8F3D31';ctx.fillRect(0,-8,48,9);ctx.restore()}ctx.font='bold 12px sans-serif';ctx.fillStyle='#fff';ctx.fillText(p.state==='opened'?'已开启':'靠近开启',p.x,p.y+31)}}
  for(const b of booms){ctx.globalAlpha=Math.min(1,b.t);ctx.font=`${60+(1.2-b.t)*40}px ${EMO}`;ctx.fillText('💥',b.x,b.y);ctx.globalAlpha=1}
  ctx.fillStyle='rgba(120,40,160,.33)';ctx.beginPath();ctx.rect(-3000,-3000,M+6000,M+6000);ctx.arc(Z.x,Z.y,Math.max(1,Z.r),0,7,true);ctx.fill('evenodd');
  ctx.strokeStyle='#BFE6FF';ctx.lineWidth=6;ctx.beginPath();ctx.arc(Z.x,Z.y,Math.max(1,Z.r),0,7);ctx.stroke();
  if(Z.state==='wait'&&Z.round<5){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.setLineDash([20,16]);ctx.beginPath();ctx.arc(Z.nx,Z.ny,Math.max(1,Z.nr),0,7);ctx.stroke();ctx.setLineDash([])}
  if(plane.t<plane.dur){ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=6;ctx.setLineDash([40,30]);ctx.beginPath();ctx.moveTo(plane.x0,plane.y0);ctx.lineTo(plane.x1,plane.y1);ctx.stroke();ctx.setLineDash([]);const p=planePos();ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(plane.y1-plane.y0,plane.x1-plane.x0)+Math.PI/4);ctx.font=`80px ${EMO}`;ctx.fillText('✈️',0,0);ctx.restore()}}

 // ===== UI =====
 const fmt=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
 function drawMap(c,S0,big){c.setTransform(DPR,0,0,DPR,0,0);const k=S0/M;c.fillStyle='#6FAF5E';c.fillRect(0,0,S0,S0);c.fillStyle='#4FA3D9';c.fillRect(river.x*k,0,river.w*k,S0);c.fillStyle='#D8C08A';for(const r of roads)c.fillRect(r.x*k,r.y*k,Math.max(1,r.w*k),Math.max(1,r.h*k));
  c.fillStyle='#96483A';for(const h of houses)c.fillRect(h.x*k,h.y*k,Math.max(2,h.w*k),Math.max(2,h.h*k));
  if(big){c.font='bold 13px sans-serif';c.fillStyle='#fff';c.textAlign='center';for(const t of towns)c.fillText(t.name,t.x*k,t.y*k-22);for(const ca of cars)if(ca.hp>0){c.fillStyle='#FFE27A';c.fillRect(ca.x*k-2,ca.y*k-2,4,4)}}
  c.strokeStyle='#BFE6FF';c.lineWidth=2;c.beginPath();c.arc(Z.x*k,Z.y*k,Math.max(.5,Z.r*k),0,7);c.stroke();if(Z.state==='wait'&&Z.round<5){c.strokeStyle='#fff';c.setLineDash([4,3]);c.beginPath();c.arc(Z.nx*k,Z.ny*k,Math.max(.5,Z.nr*k),0,7);c.stroke();c.setLineDash([])}
  if(plane.t<plane.dur){c.strokeStyle='rgba(255,255,255,.9)';c.setLineDash([5,4]);c.beginPath();c.moveTo(plane.x0*k,plane.y0*k);c.lineTo(plane.x1*k,plane.y1*k);c.stroke();c.setLineDash([])}
  for(const p of drops){if(p.state==='opened')continue;const px=p.x*k,py=p.y*k,rr=big?7:4.5;c.fillStyle='#E3262E';c.strokeStyle='#fff';c.lineWidth=big?2:1.5;c.beginPath();c.arc(px,py,rr,0,7);c.fill();c.stroke();c.strokeStyle='rgba(227,38,46,.75)';c.lineWidth=1.5;c.beginPath();c.arc(px,py,rr+4,0,7);c.stroke();if(big){c.font='bold 13px sans-serif';c.textAlign='center';c.fillStyle='#fff';c.strokeStyle='rgba(90,0,0,.85)';c.lineWidth=3;c.strokeText('📦 空投',px,py-11);c.fillText('📦 空投',px,py-11)}if(p.planeT<p.planeDur){const ap=dropPlanePos(p),ax=ap.x*k,ay=ap.y*k;c.save();c.translate(ax,ay);c.rotate(Math.atan2(p.y1-p.y0,p.x1-p.x0));c.fillStyle='#fff';c.font=`bold ${big?15:10}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('✈',0,0);c.restore()}}
  c.fillStyle='#FFE27A';c.strokeStyle='#000';c.lineWidth=1.5;c.beginPath();c.arc(me.x*k,me.y*k,big?6:3.5,0,7);c.fill();c.stroke()}
 function drawUI(dt){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.textAlign='center';ctx.textBaseline='middle';
  if(me.alive&&me.phase==='ground'&&dist(me,Z)>Z.r){const g=ctx.createRadialGradient(CW/2,CH/2,Math.min(CW,CH)*.35,CW/2,CH/2,Math.max(CW,CH)*.7);g.addColorStop(0,'rgba(140,40,200,0)');g.addColorStop(1,'rgba(140,40,200,.55)');ctx.fillStyle=g;ctx.fillRect(0,0,CW,CH);ctx.font='bold 18px sans-serif';ctx.fillStyle='#fff';ctx.fillText('⚠️ 在毒圈外！快跑进白圈',CW/2,CH*.28)}
  if(me.phase==='plane'){ctx.fillStyle='rgba(0,0,0,.45)';ctx.fillRect(0,CH*.62-24,CW,48);ctx.fillStyle='#fff';ctx.font='bold 17px sans-serif';ctx.fillText(`✈️ 飞机上 · ${Math.ceil(plane.dur-plane.t)} 秒后自动跳`,CW/2,CH*.62)}
  if(me.phase==='fall'){ctx.fillStyle='#fff';ctx.font='bold 17px sans-serif';ctx.fillText(`🪂 下落中… ${Math.ceil(me.fallT)}`,CW/2,CH*.3)}
  if(me.useT>0){ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillRect(CW/2-80,CH*.66,160,26);ctx.fillStyle='#fff';ctx.font='bold 14px sans-serif';ctx.fillText(`${IE[me.useK]} 使用中 ${me.useT.toFixed(1)}s`,CW/2,CH*.66+13)}
  const closeDrop=drops.find(p=>p.state==='landed'&&dist(me,p)<145);if(closeDrop){ctx.fillStyle='rgba(120,15,15,.78)';ctx.fillRect(CW/2-102,CH*.38-18,204,36);ctx.strokeStyle='#FFDF66';ctx.lineWidth=2;ctx.strokeRect(CW/2-102,CH*.38-18,204,36);ctx.fillStyle='#fff';ctx.font='bold 15px sans-serif';ctx.fillText('📦 靠近空投箱自动开启',CW/2,CH*.38)}
  if(joy){ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(joy.ox,joy.oy,45,0,7);ctx.stroke();const l=Math.min(45,Math.hypot(joy.dx,joy.dy)),a=Math.atan2(joy.dy,joy.dx);ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.arc(joy.ox+Math.cos(a)*l,joy.oy+Math.sin(a)*l,18,0,7);ctx.fill()}
  drawMap(mctx,112,0);if(bigMap)drawMap(bctx,BM,1);
  uiT-=dt;if(uiT>0)return;uiT=.15;
  const zs=!Z.on?'⏱ 准备':Z.state==='wait'?`⏱ 缩圈 ${fmt(Z.timer)}`:Z.state==='shrink'?`⏱ 缩圈中 ${fmt(Z.timer)}`:'⏱ 决赛';
  hudEl.textContent=`❤️${Math.ceil(me.hp)} 🦺${me.arm?me.arm+'级':'无'} ⛑️${me.helm?me.helm+'级':'无'} 👥${aliveN()} 💥${me.kills} ${zs}`;
  const st=(b,n,lbl)=>{b.textContent=lbl+' '+n;b.style.opacity=n>0?'1':'.4'};st(bdBtn,me.band,'🩹');st(medBtn,me.med,'💊');st(drBtn,me.drink,'🥤');
  swBtn.style.opacity=me.guns[1-me.cur]>=0?'1':'.4';
  let nc=null;if(me.alive&&me.phase==='ground'&&!me.car)for(const c of cars)if(c.hp>0&&!c.driver&&dist(me,c)<60){nc=c;break}
  carBtn.style.display=me.car||nc?'block':'none';carBtn.textContent=me.car?'🚶 下车':'🚗 上车';fireBtn.style.opacity=me.car||me.phase!=='ground'?'.4':'1';
  gunBar.innerHTML=me.guns.map((g,i)=>`<div data-s="${i}" style="background:${i===me.cur?'rgba(242,163,58,.9)':'rgba(0,0,0,.5)'};color:#fff;font:bold 13px sans-serif;padding:7px 10px;border-radius:12px;white-space:nowrap">${g>=0?'🔫 '+GUNS[g][0]:'空枪位'}</div>`).join('')}

 // ===== 事件 =====
 cv.addEventListener('pointerdown',e=>{if(e.clientX>CW*.6||joy)return;joy={id:e.pointerId,ox:e.clientX,oy:e.clientY,dx:0,dy:0};try{cv.setPointerCapture(e.pointerId)}catch(_){}});
 cv.addEventListener('pointermove',e=>{if(!joy||e.pointerId!==joy.id)return;joy.dx=e.clientX-joy.ox;joy.dy=e.clientY-joy.oy});
 const ju=e=>{if(joy&&e.pointerId===joy.id)joy=null};cv.addEventListener('pointerup',ju);cv.addEventListener('pointercancel',ju);
 const fd=e=>{e.preventDefault();fire=1;fireBtn.style.transform='translateY(3px)'},fu=()=>{fire=0;fireBtn.style.transform=''};
 fireBtn.addEventListener('pointerdown',fd);fireBtn.addEventListener('pointerup',fu);fireBtn.addEventListener('pointerleave',fu);fireBtn.addEventListener('pointercancel',fu);
 jumpBtn.onclick=()=>{if(me.phase==='plane')jumpOut(me)};
 bdBtn.onclick=()=>useItem(me,'band');medBtn.onclick=()=>useItem(me,'med');drBtn.onclick=()=>useItem(me,'drink');
 swBtn.onclick=()=>{if(me.guns[1-me.cur]>=0){me.cur=1-me.cur;say('🔁 '+GUNS[me.guns[me.cur]][0])}};
 gunBar.addEventListener('click',e=>{const d=e.target.closest('[data-s]');if(!d)return;const s=+d.dataset.s;if(me.guns[s]>=0)me.cur=s});
 carBtn.onclick=()=>{if(me.car){exitCar(me);return}for(const c of cars)if(c.hp>0&&!c.driver&&dist(me,c)<60){c.driver=me;me.car=c;me.useT=0;say('🚗 上车！拖动左边开车');return}};
 mmC.addEventListener('click',()=>{bigMap=!bigMap;bmC.style.display=bigMap?'block':'none'});bmC.addEventListener('click',()=>{bigMap=0;bmC.style.display='none'});
 $('#cgx').onclick=()=>{if(confirm('退出这局？不会有奖励'))cleanup()};
 function cleanup(){on=false;removeEventListener('resize',resize);root.remove()}
 function finish(rank){cleanup();let sd,msg;if(rank===1){sd=60;msg='🍗 大吉大利，今晚吃鸡！';hearts&&hearts(10);typeof confetti==='function'&&confetti();SFX&&SFX.chime&&SFX.chime()}else{sd=Math.max(2,Math.round((51-rank)*.6));msg=`第 ${rank} 名，下次一定吃鸡！`}
  sd+=me.kills*3;S.seeds=(S.seeds||0)+sd;add&&add('happy',15);typeof save==='function'&&save();ui();
  openM(`<h2>${msg}</h2><div style="font-size:16px;margin:10px 0">排名 #${rank} / 50 · 淘汰 ${me.kills} 人<br>奖励 ${sd} 🌻</div><button class="x-big" id="cg-again">再来一局（5 🌻）</button> <button class="x-big x-close">关闭</button>`);
  sheet.querySelector('#cg-again').onclick=()=>{if((S.seeds||0)<5){toast('瓜子不够哦',1400);return}S.seeds-=5;ui();chickenGame()};sheet.querySelector('.x-close').onclick=()=>{SFX&&SFX.click&&SFX.click();closeM()}}
 function loop(t){if(!on)return;const dt=Math.min(.05,(t-last)/1000);last=t;step(dt);if(!on)return;drawWorld();drawUI(dt);requestAnimationFrame(loop)}
 if(typeof window!=='undefined')window.__cg={me,all,Z,plane,items,cars,drops,houses,jump:()=>jumpOut(me),step};
 requestAnimationFrame(loop);
}
