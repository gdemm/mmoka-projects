function chickenGame(){openM(`<h2 style="margin-bottom:4px">🍗 吃鸡大逃杀</h2><div id="cg-hud" style="font-size:14px;font-weight:700;margin-bottom:6px">准备跳伞…</div><div style="position:relative"><canvas id="cg" style="width:100%;height:440px;border-radius:16px;display:block;touch-action:none;background:#7BC46A"></canvas><button id="cg-fire" style="position:absolute;right:12px;bottom:14px;width:78px;height:78px;border-radius:50%;border:0;background:#E5677B;color:#fff;font:bold 15px sans-serif;box-shadow:0 5px 0 rgba(0,0,0,.25);touch-action:none">💦<br>开火</button><div id="cg-feed" style="position:absolute;left:8px;top:8px;font:12px sans-serif;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none"></div></div><div style="font-size:12px;color:#8A6A50;margin:6px 0">左边拖动走路，按「开火」自动瞄准最近的对手。捡 📦 拿装备，留在白圈里！</div><button class="x-big x-close">退出</button>`);
 const cv=sheet.querySelector('#cg'),ctx=cv.getContext('2d'),hud=sheet.querySelector('#cg-hud'),feed=sheet.querySelector('#cg-feed'),fireB=sheet.querySelector('#cg-fire');
 const dp=Math.min(devicePixelRatio||1,2),CW=cv.clientWidth,CH=440;cv.width=CW*dp;cv.height=CH*dp;ctx.scale(dp,dp);
 const M=1500,me={x:0,y:0,hp:100,ar:0,e:{ham:'🐹',cat:'🐱',dog:'🐶'}[SP]||'🐹',name:'你',gun:0,cool:0,alive:1,kills:0};
 const GUNS=[['泡泡枪',.45,12,230],['水枪',.25,10,260],['喷射水炮',.12,8,280],['狙击水枪',.9,40,420]];
 const BE=['🐰','🐻','🐼','🦊','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐧','🦝','🐺','🦔'];
 const bots=BE.map((e,i)=>({x:rnd(80,M-80),y:rnd(80,M-80),hp:100,ar:0,e,name:e,gun:0,cool:rnd(0,1),alive:1,bot:1,tx:rnd(0,M),ty:rnd(0,M),think:0,kills:0}));
 const all=[me,...bots];
 const crates=[];for(let i=0;i<34;i++)crates.push({x:rnd(60,M-60),y:rnd(60,M-60)});
 const trees=[];for(let i=0;i<70;i++)trees.push({x:rnd(0,M),y:rnd(0,M),e:['🌳','🌲','🪨','🌳','🏚️'][i%5]});
 const Z={x:M/2+rnd(-150,150),y:M/2+rnd(-150,150),r:M*.8,t:0},bul=[];me.x=Z.x+rnd(-300,300);me.y=Z.y+rnd(-300,300);for(const b of bots)if(Math.hypot(b.x-me.x,b.y-me.y)<260){b.x=(b.x+600)%M;b.y=(b.y+600)%M}let on=true,last=performance.now(),drop=2.2,fire=0,joy=null,end=0,tt=0;
 const say=t=>{const d=document.createElement('div');d.textContent=t;feed.prepend(d);setTimeout(()=>d.remove(),3500);while(feed.children.length>4)feed.lastChild.remove()};
 sheet.querySelector('.x-close').onclick=()=>{on=false;closeM()};
 const fd=e=>{e.preventDefault();fire=1;fireB.style.transform='translateY(3px)'},fu=()=>{fire=0;fireB.style.transform=''};fireB.addEventListener('pointerdown',fd);fireB.addEventListener('pointerup',fu);fireB.addEventListener('pointerleave',fu);
 cv.addEventListener('pointerdown',e=>{const r=cv.getBoundingClientRect();joy={id:e.pointerId,ox:e.clientX-r.left,oy:e.clientY-r.top,dx:0,dy:0};cv.setPointerCapture(e.pointerId)});
 cv.addEventListener('pointermove',e=>{if(!joy||e.pointerId!==joy.id)return;const r=cv.getBoundingClientRect();joy.dx=e.clientX-r.left-joy.ox;joy.dy=e.clientY-r.top-joy.oy});
 const ju=e=>{if(joy&&e.pointerId===joy.id)joy=null};cv.addEventListener('pointerup',ju);cv.addEventListener('pointercancel',ju);
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),near=(a)=>{let b=null,bd=1e9;for(const o of all)if(o!==a&&o.alive){const d=dist(a,o);if(d<bd){bd=d;b=o}}return[b,bd]};
 function shoot(a,t,spread){const g=GUNS[a.gun];if(a.cool>0)return;a.cool=g[1];const ang=Math.atan2(t.y-a.y,t.x-a.x)+rnd(-spread,spread);bul.push({x:a.x,y:a.y,vx:Math.cos(ang)*520,vy:Math.sin(ang)*520,o:a,d:g[2],life:g[3]/520});SFX.pop&&a===me&&SFX.pop()}
 function hurt(t,d,by){if(!t.alive)return;const ab=Math.min(t.ar,d*.6);t.ar-=ab;t.hp-=d-ab;if(t.hp<=0){t.alive=0;if(by){by.kills++;say(`${by.name} 淘汰了 ${t.name}`)}else say(`${t.name} 被毒圈淘汰`);if(t!==me)crates.push({x:t.x,y:t.y,drop:1})}}
 function loot(a){for(let i=crates.length-1;i>=0;i--){const c=crates[i];if(Math.hypot(a.x-c.x,a.y-c.y)<26){crates.splice(i,1);const r=Math.random();if(r<.4){const g=Math.min(3,a.gun+1+(Math.random()<.2?1:0));if(g>a.gun){a.gun=g;if(a===me)say('🔫 捡到 '+GUNS[g][0])}else{a.hp=Math.min(100,a.hp+30);if(a===me)say('💊 回血 +30')}}else if(r<.7){a.ar=Math.min(75,a.ar+40);if(a===me)say('🛡️ 护甲 +40')}else{a.hp=Math.min(100,a.hp+40);if(a===me)say('💊 回血 +40')}}}}
 function step(dt){tt+=dt;if(drop>0){drop-=dt;return}
  Z.t+=dt;const tr=Math.max(50,M*.8-Math.max(0,Z.t-15)*8);Z.r+=(tr-Z.r)*Math.min(1,dt*.8);
  for(const a of all){if(!a.alive)continue;a.cool-=dt;if(dist(a,Z)>Z.r)hurt(a,5*dt,null)}
  if(me.alive){let mx=0,my=0;if(joy){const l=Math.hypot(joy.dx,joy.dy);if(l>6){mx=joy.dx/Math.max(l,40);my=joy.dy/Math.max(l,40)}}const sp=170;me.x=Math.max(10,Math.min(M-10,me.x+mx*sp*dt));me.y=Math.max(10,Math.min(M-10,me.y+my*sp*dt));if(mx)me.dir=mx>0?1:-1;loot(me);
   if(fire){const [t,d]=near(me);if(t&&d<GUNS[me.gun][3]+20)shoot(me,t,.05)}}
  for(const b of bots){if(!b.alive)continue;b.think-=dt;const [t,d]=near(b);
   if(b.think<=0){b.think=rnd(.6,1.4);if(dist(b,Z)>Z.r*.85){b.tx=Z.x+rnd(-Z.r*.5,Z.r*.5);b.ty=Z.y+rnd(-Z.r*.5,Z.r*.5)}else if(t&&d<300){const k=d>150?1:-.6;b.tx=b.x+(t.x-b.x)*k*.5+rnd(-60,60);b.ty=b.y+(t.y-b.y)*k*.5+rnd(-60,60)}else{let c=null,cd=1e9;for(const cr of crates){const q=Math.hypot(cr.x-b.x,cr.y-b.y);if(q<cd){cd=q;c=cr}}if(c&&cd<500){b.tx=c.x;b.ty=c.y}else{b.tx=b.x+rnd(-200,200);b.ty=b.y+rnd(-200,200)}}}
   const dx=b.tx-b.x,dy=b.ty-b.y,l=Math.hypot(dx,dy);if(l>4){b.x+=dx/l*125*dt;b.y+=dy/l*125*dt;b.dir=dx>0?1:-1}b.x=Math.max(10,Math.min(M-10,b.x));b.y=Math.max(10,Math.min(M-10,b.y));loot(b);
   if(t&&d<GUNS[b.gun][3]&&Math.random()<dt*(t===me?1.1:1.8))shoot(b,t,t===me?.28:.16)}
  for(let i=bul.length-1;i>=0;i--){const u=bul[i];u.x+=u.vx*dt;u.y+=u.vy*dt;u.life-=dt;let hit=0;for(const a of all){if(a===u.o||!a.alive)continue;if(Math.hypot(a.x-u.x,a.y-u.y)<18){hurt(a,u.d,u.o);hit=1;break}}if(hit||u.life<=0)bul.splice(i,1)}
  const alive=all.filter(a=>a.alive).length;if(!end&&(!me.alive||alive===1)){end=1;setTimeout(()=>finish(me.alive?1:alive+1),900)}}
 function draw(){const cx=me.x-CW/2,cy=me.y-CH/2;ctx.fillStyle='#7BC46A';ctx.fillRect(0,0,CW,CH);ctx.save();ctx.translate(-cx,-cy);
  ctx.strokeStyle='rgba(255,255,255,.08)';ctx.lineWidth=1;for(let x=0;x<=M;x+=100){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,M);ctx.stroke();ctx.beginPath();ctx.moveTo(0,x);ctx.lineTo(M,x);ctx.stroke()}
  ctx.strokeStyle='#5A3A22';ctx.lineWidth=6;ctx.strokeRect(0,0,M,M);ctx.textAlign='center';ctx.textBaseline='middle';
  for(const t of trees){if(Math.abs(t.x-me.x)>CW||Math.abs(t.y-me.y)>CH)continue;ctx.font=`34px ${EMO}`;ctx.fillText(t.e,t.x,t.y)}
  for(const c of crates){ctx.font=`22px ${EMO}`;ctx.fillText(c.drop?'🎁':'📦',c.x,c.y)}
  for(const u of bul){ctx.fillStyle=u.o===me?'#5AD0FF':'#FFFFFF';ctx.beginPath();ctx.arc(u.x,u.y,4,0,7);ctx.fill()}
  for(const a of all){if(!a.alive){ctx.font=`18px ${EMO}`;ctx.globalAlpha=.6;ctx.fillText('💫',a.x,a.y);ctx.globalAlpha=1;continue}const fly=drop>0;ctx.font=`${a===me?32:28}px ${EMO}`;ctx.fillText(fly?'🪂':a.e,a.x,a.y);if(fly)continue;
   ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(a.x-16,a.y-26,32,5);ctx.fillStyle=a===me?'#4CE07A':'#FF6B6B';ctx.fillRect(a.x-16,a.y-26,32*a.hp/100,5);if(a.ar>0){ctx.fillStyle='#7BB8FF';ctx.fillRect(a.x-16,a.y-31,32*a.ar/75,3)}}
  ctx.fillStyle='rgba(120,40,160,.32)';ctx.beginPath();ctx.rect(-500,-500,M+1000,M+1000);ctx.arc(Z.x,Z.y,Z.r,0,7,true);ctx.fill('evenodd');ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(Z.x,Z.y,Z.r,0,7);ctx.stroke();ctx.restore();
  const mm=78,mx0=CW-mm-8,my0=8,k=mm/M;ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(mx0,my0,mm,mm);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(mx0+Z.x*k,my0+Z.y*k,Z.r*k,0,7);ctx.stroke();ctx.fillStyle='#FFE27A';ctx.beginPath();ctx.arc(mx0+me.x*k,my0+me.y*k,3,0,7);ctx.fill();
  if(joy){ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(joy.ox,joy.oy,40,0,7);ctx.stroke();ctx.fillStyle='rgba(255,255,255,.7)';const l=Math.min(40,Math.hypot(joy.dx,joy.dy)),a=Math.atan2(joy.dy,joy.dx);ctx.beginPath();ctx.arc(joy.ox+Math.cos(a)*l,joy.oy+Math.sin(a)*l,16,0,7);ctx.fill()}
  if(drop>0){ctx.fillStyle='rgba(0,0,0,.45)';ctx.fillRect(0,CH/2-26,CW,52);ctx.fillStyle='#fff';ctx.font='bold 20px sans-serif';ctx.fillText('🪂 跳伞中… '+Math.ceil(drop),CW/2,CH/2)}
  const alive=all.filter(a=>a.alive).length;hud.textContent=`❤️ ${Math.max(0,Math.ceil(me.hp))}　🛡️ ${Math.ceil(me.ar)}　🔫 ${GUNS[me.gun][0]}　👥 剩余 ${alive}　💥 淘汰 ${me.kills}`+(dist(me,Z)>Z.r?'　⚠️ 在圈外！':'')}
 function finish(rank){on=false;let sd,msg;if(rank===1){sd=60;msg='🍗 大吉大利，今晚吃鸡！';hearts(10);confetti&&confetti();SFX.chime&&SFX.chime()}else{sd=Math.max(2,(17-rank)*2);msg=`第 ${rank} 名，下次一定吃鸡！`}sd+=me.kills*3;S.seeds=(S.seeds||0)+sd;add('happy',15);save&&save();ui();
  openM(`<h2>${msg}</h2><div style="font-size:16px;margin:10px 0">排名 #${rank} / 16 · 淘汰 ${me.kills} 人<br>奖励 ${sd} 🌻</div><button class="x-big" id="cg-again">再来一局（5 🌻）</button> <button class="x-big x-close">关闭</button>`);
  sheet.querySelector('#cg-again').onclick=()=>{if((S.seeds||0)<5){toast('瓜子不够哦',1400);return}S.seeds-=5;ui();chickenGame()};sheet.querySelector('.x-close').onclick=()=>{SFX.click&&SFX.click();closeM()}}
