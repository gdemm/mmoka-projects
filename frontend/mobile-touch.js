// Mobile touch layer: joystick, attack, QWER drag-aim, D/F, shop, stop, level-up, quality.
// Only runs on touch devices. Talks to game.js through the small bridge it passes in.
export const isTouch=()=>matchMedia('(pointer:coarse)').matches||'ontouchstart' in window;

export function qualityLevel(){
 const q=localStorage.getItem('aram_quality');
 if(q==='low'||q==='mid'||q==='high')return q;
 return isTouch()?'mid':'high';
}
// touch: high=2x, mid=1.5x, low=1x device pixels (never below 1x: below that everything smears)
export function qualityDpr(dev){if(!isTouch())return Math.min(dev,1.25);const q=qualityLevel();return Math.min(dev,q==='low'?1:q==='mid'?1.5:2);}

const CSS=`
#mt{position:fixed;inset:0;pointer-events:none;z-index:60;font-family:system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none}
#mt.off{display:none}
#mt .b{position:absolute;pointer-events:auto;border-radius:50%;display:grid;place-items:center;color:#f0e6d2;font-weight:800;
 background:radial-gradient(circle at 40% 35%,rgba(40,70,90,.85),rgba(8,20,30,.85));border:2px solid #c8aa6e;box-shadow:0 2px 8px #0008;touch-action:none}
#mt .b.on{filter:brightness(1.5)}
#mt .atk{width:84px;height:84px;right:calc(28px + env(safe-area-inset-right));bottom:calc(26px + env(safe-area-inset-bottom));font-size:15px}
#mt .sk{width:58px;height:58px;font-size:20px}
#mt .sm{width:44px;height:44px;font-size:14px;border-width:1px}
#mt .up{position:absolute;pointer-events:auto;width:26px;height:26px;border-radius:50%;background:#e8c35a;color:#222;font:900 18px/26px system-ui;text-align:center;display:none;touch-action:none}
#mt .joy{position:absolute;left:calc(30px + env(safe-area-inset-left));bottom:calc(30px + env(safe-area-inset-bottom));width:140px;height:140px;border-radius:50%;
 background:rgba(10,25,35,.35);border:2px solid rgba(200,170,110,.5);pointer-events:auto;touch-action:none}
#mt .knob{position:absolute;left:45px;top:45px;width:50px;height:50px;border-radius:50%;background:rgba(200,170,110,.75);pointer-events:none}
#mt .aim{position:fixed;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#ff5a5a;box-shadow:0 0 0 3px #ff5a5a55;display:none;pointer-events:none}
#mt .cx{position:absolute;pointer-events:none;color:#fff;font:700 13px system-ui;text-shadow:0 1px 2px #000;display:none}
#mtPortrait{position:fixed;inset:0;z-index:99999;background:#07131e;color:#d2b879;display:none;place-items:center;align-content:center;gap:18px;font:700 22px system-ui;letter-spacing:2px;text-align:center}#mtPortrait button{font:700 18px system-ui;padding:12px 26px;border-radius:10px;border:1px solid #d2b879;background:#14324a;color:#f0e2b6}#mtPortrait button.alt{background:transparent;color:#9fb3c2;border-color:#4a6577;font-size:15px}
@media (orientation:portrait){#mtPortrait.need{display:grid}}
#mt .shop{position:absolute;pointer-events:auto;left:calc(8px + env(safe-area-inset-left));top:calc(162px + env(safe-area-inset-top));height:30px;min-width:92px;padding:0 10px 0 4px;box-sizing:border-box;display:flex;align-items:center;gap:5px;
 background:linear-gradient(#10232d,#06121a);box-shadow:inset 0 0 0 1px #c89b3c55;border:1px solid #785a28;border-radius:3px;color:#f0e6d2;font:700 14px 'LoL CN',system-ui,sans-serif;text-shadow:0 1px 2px #000;touch-action:none}
#mt .shop i{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#e8b84a 45%,#8a5a12);box-shadow:0 0 0 1px #5b3c0c,0 0 4px #c89b3c99}#mt .shop.on{filter:brightness(1.4)}
#mtFsx{position:fixed;z-index:10001;top:calc(8px + env(safe-area-inset-top));right:calc(10px + env(safe-area-inset-right));padding:6px 12px;border:1px solid #785a28;border-radius:3px;background:#06121ae6;color:#f0e6d2;font:600 13px system-ui;display:none;touch-action:none;cursor:pointer}
#mtFsx.ingame{top:calc(48px + env(safe-area-inset-top));right:auto;left:calc(194px + env(safe-area-inset-left));font-size:12px;padding:5px 10px}
body.mt-touch .match-chat{top:calc(164px + env(safe-area-inset-top))!important;bottom:auto!important;left:calc(108px + env(safe-area-inset-left))!important;width:min(300px,38vw)!important}
body.mt-touch .match-chat-heading>span{display:none!important}body.mt-touch .chat-open{font-size:0!important}body.mt-touch .chat-open::after{content:'聊天';font-size:12px}
.mt-menu-btn{min-width:120px}
html,body{overscroll-behavior:none;touch-action:none}
body.mt-touch #minimap{top:calc(46px + env(safe-area-inset-top))!important;left:calc(8px + env(safe-area-inset-left))!important;right:auto!important;bottom:auto!important;width:112px!important;height:112px!important}
`;

export function installMobileTouch(br){
 if(!isTouch()||globalThis.__mtInstalled)return;globalThis.__mtInstalled=true;globalThis.__mtDbg=()=>{const p=br.game()?.player;return p&&{x:Math.round(p.x),y:Math.round(p.y),hp:p.hp,cd:[0,1,2,3].map(i=>p.skills?.[i]||0)};};
 document.body.classList.add('mt-touch');const st=document.createElement('style');st.textContent=CSS;document.head.append(st);
 const vp=document.querySelector('meta[name=viewport]');if(vp)vp.content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
 const pw=document.createElement('div');pw.id='mtPortrait';pw.className='need';pw.innerHTML='<div>横屏游玩效果最好</div><button id="mtLand">全屏横屏</button><button id="mtStay" class="alt">直接竖屏玩</button><div style="font-size:13px;color:#7f97a8;letter-spacing:0">打不开横屏？先关掉手机的方向锁定</div>';document.body.append(pw);
  pw.querySelector('#mtLand').onclick=async()=>{try{const el=document.documentElement;if(!document.fullscreenElement&&el.requestFullscreen)await el.requestFullscreen({navigationUI:'hide'});}catch(e){}try{if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock('landscape');}catch(e){}setTimeout(()=>{if(innerWidth<innerHeight)pw.querySelector('div').textContent='浏览器不支持自动横屏，请关方向锁后转屏，或直接竖屏玩';},600);};
  pw.querySelector('#mtStay').onclick=()=>{pw.classList.remove('need');try{dispatchEvent(new Event('resize'));}catch(e){}};
 for(const t of['gesturestart','gesturechange'])document.addEventListener(t,e=>e.preventDefault());
 document.addEventListener('dblclick',e=>e.preventDefault());

 const root=document.createElement('div');root.id='mt';root.className='off';document.body.append(root);
 const el=(cls,txt,css)=>{const d=document.createElement('div');d.className=cls;if(txt)d.textContent=txt;Object.assign(d.style,css||{});root.append(d);return d;};
 const R=n=>`calc(${n}px + env(safe-area-inset-right))`,B=n=>`calc(${n}px + env(safe-area-inset-bottom))`;

 // ---- helpers ----
 const g=()=>br.game();
 const me=()=>g()?.player;
 const enemies=()=>{const p=me();if(!p)return[];return(g().units||[]).filter(u=>u&&u!==p&&u.alive!==false&&!u.dead&&u.team!==p.team&&u.hp!==0&&Number.isFinite(u.x));};
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function nearest(range=1e9,heroFirst=true){const p=me();if(!p)return null;let best=null,bd=1e18;
  for(const u of enemies()){let d=dist(u,p);if(d>range)continue;if(heroFirst&&u.kind==='hero')d-=400;if(br.canHit&&!br.canHit(u))continue;if(d<bd){bd=d;best=u;}}return best;}
 // Screen drag (px) -> world offset. Use the game's own unproject so camera tilt is respected.
 function worldFromDrag(dx,dy,scale){const cx=innerWidth/2,cy=innerHeight/2;const a=br.unproject(cx,cy),b=br.unproject(cx+dx*scale,cy+dy*scale);return{x:b.x-a.x,y:b.y-a.y};}

 // ---- joystick ----
 const joy=el('joy');const knob=document.createElement('div');knob.className='knob';joy.append(knob);
 let jid=null,jv={x:0,y:0},jt=0;
 function joyMove(e){const r=joy.getBoundingClientRect();let dx=e.clientX-(r.left+70),dy=e.clientY-(r.top+70);const m=Math.hypot(dx,dy),max=50;if(m>max){dx*=max/m;dy*=max/m;}
  knob.style.transform=`translate(${dx}px,${dy}px)`;jv={x:dx/max,y:dy/max};}
 joy.addEventListener('pointerdown',e=>{e.preventDefault();jid=e.pointerId;joy.setPointerCapture(jid);joyMove(e);tickJoy(true);});
 joy.addEventListener('pointermove',e=>{if(e.pointerId===jid)joyMove(e);});
 const joyEnd=e=>{if(e.pointerId!==jid)return;jid=null;jv={x:0,y:0};knob.style.transform='';if(br.on())br.controls.stop();};
 joy.addEventListener('pointerup',joyEnd);joy.addEventListener('pointercancel',joyEnd);addEventListener('pointerup',joyEnd,true);addEventListener('pointercancel',joyEnd,true);addEventListener('touchend',e=>{if(jid!==null&&![...e.touches].some(t=>{const r=joy.getBoundingClientRect();return t.clientX<r.right+80&&t.clientY>r.top-80;}))joyEnd({pointerId:jid});},true);
 function tickJoy(force){if(jid===null||!br.on())return;const now=performance.now();if(!force&&now-jt<110)return;jt=now;
  if(Math.hypot(jv.x,jv.y)<.15)return;const p=me();if(!p)return;const off=worldFromDrag(jv.x,jv.y,260);const L=Math.hypot(off.x,off.y)||1;const k=420/L;
  br.controls.pointer(2,{x:p.x+off.x*k,y:p.y+off.y*k},null);}

 // ---- attack ----
 const atk=el('b atk','攻击');
 let atkHeld=false,atkT=0;
 function doAttack(){if(!br.on())return;const t=nearest(1400);if(t)br.controls.pointer(2,{x:t.x,y:t.y},t);else{const p=me();if(p)br.controls.attackMove&&(br.controls.attackMove(),br.controls.pointer(0,{x:p.x,y:p.y},null));}}
 atk.addEventListener('pointerdown',e=>{e.preventDefault();atkHeld=true;atk.classList.add('on');doAttack();atkT=performance.now();});
 const atkUp=()=>{atkHeld=false;atk.classList.remove('on');};atk.addEventListener('pointerup',atkUp);atk.addEventListener('pointercancel',atkUp);

 // ---- skills QWER (ring around attack), D F ----
 const aimDot=el('aim');
 const pos=[[118,20],[104,104],[22,122],[176,150]];// [right,bottom] offsets for Q W E R
 const keys=['Q','W','E','R'];const ups=[];const cds=[];
 keys.forEach((k,i)=>{const b=el('b sk',k,{right:R(pos[i][0]+28),bottom:B(pos[i][1]+26)});bindSkill(b,i,300);
  const u=el('up','+',{right:R(pos[i][0]+28-4),bottom:B(pos[i][1]+26+42)});u.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();br.upgrade(i);});ups.push(u);
  const c=el('cx','',{right:R(pos[i][0]+28+18),bottom:B(pos[i][1]+26-16)});cds.push(c);});
 const dB=el('b sm','D',{right:R(250),bottom:B(30)}),fB=el('b sm','F',{right:R(250),bottom:B(84)});bindSkill(dB,4,0);bindSkill(fB,5,0);

 function bindSkill(btn,i,aimScale){let id=null,sx=0,sy=0,drag=false;
  btn.addEventListener('pointerdown',e=>{e.preventDefault();if(!br.on())return;id=e.pointerId;btn.setPointerCapture(id);sx=e.clientX;sy=e.clientY;drag=false;btn.classList.add('on');});
  btn.addEventListener('pointermove',e=>{if(e.pointerId!==id||!aimScale)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.hypot(dx,dy)>18)drag=true;
   if(drag){const p=me();if(!p)return;aimDot.style.display='block';aimDot.style.left=(innerWidth/2+dx*2.2)+'px';aimDot.style.top=(innerHeight/2+dy*2.2)+'px';}});
  const end=e=>{if(e.pointerId!==id)return;id=null;btn.classList.remove('on');aimDot.style.display='none';
   if(e.type==='pointercancel')return;const dx=e.clientX-sx,dy=e.clientY-sy;
   if(drag&&Math.hypot(dx,dy)<14)return;// dragged back to centre = cancel
   castAt(i,drag?{dx,dy,scale:aimScale}:null);};
  btn.addEventListener('pointerup',end);btn.addEventListener('pointercancel',end);}

 function castAt(i,drag){const p=me();if(!p||!br.on())return;let aim,target=null;
  if(drag){const off=worldFromDrag(drag.dx,drag.dy,2.2);aim={x:p.x+off.x,y:p.y+off.y};let bd=500;for(const u of enemies()){const d=dist(u,aim);if(d<bd){bd=d;target=u;}}}
  else{target=nearest(1600);aim=target?{x:target.x,y:target.y}:{x:p.x,y:p.y};}
  br.setMouse(aim);
  const ok=br.controls.skill(i,aim,true);
  if(br.controls.pending)br.controls.pointer(0,aim,target);
  return ok;}

 // ---- shop (styled like the original gold/shop button), fullscreen exit; quality lives in the settings dialog ----
 const shopB=el('shop');const gi=document.createElement('i');const gt=document.createElement('span');gt.textContent='0';shopB.append(gi,gt);shopB.setAttribute('aria-label','装备商店');
 shopB.addEventListener('pointerdown',e=>{e.preventDefault();shopB.classList.add('on');br.shop();});const shopUp=()=>shopB.classList.remove('on');shopB.addEventListener('pointerup',shopUp);shopB.addEventListener('pointercancel',shopUp);
 const fsOn=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
 const exitFs=async()=>{try{screen.orientation?.unlock?.();}catch(e){}try{await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document);}catch(e){}};
 const enterFs=async()=>{try{const d=document.documentElement;await (d.requestFullscreen||d.webkitRequestFullscreen)?.call(d,{navigationUI:'hide'});}catch(e){}try{await screen.orientation?.lock?.('landscape');}catch(e){}};
 const fsx=document.createElement('div');fsx.id='mtFsx';fsx.textContent='退出全屏';document.body.append(fsx);fsx.addEventListener('pointerdown',e=>{e.preventDefault();exitFs();});
 const qName={high:'高',mid:'中',low:'低'};let qBtn=null,fBtn=null;
 const syncMenu=()=>{if(qBtn)qBtn.textContent='画质：'+qName[qualityLevel()];if(fBtn)fBtn.textContent=fsOn()?'退出全屏':'全屏';fsx.style.display=fsOn()?'block':'none';fsx.classList.toggle('ingame',!!lastVis);};
 function addMenuButtons(){const box=document.getElementById('nativeMenuExtras');if(!box||qBtn)return;
  qBtn=document.createElement('button');qBtn.type='button';qBtn.className='mt-menu-btn';qBtn.onclick=()=>{const n={high:'mid',mid:'low',low:'high'}[qualityLevel()];localStorage.setItem('aram_quality',n);localStorage.setItem('aram_quality_locked','1');br.applyQuality?.();syncMenu();};
  fBtn=document.createElement('button');fBtn.type='button';fBtn.className='mt-menu-btn';fBtn.onclick=()=>{fsOn()?exitFs():enterFs();};
  box.prepend(qBtn,fBtn);syncMenu();}
 document.addEventListener('fullscreenchange',syncMenu);document.addEventListener('webkitfullscreenchange',syncMenu);

 // ---- per-frame upkeep (cheap: only touches DOM when values change) ----
 let lastVis=null,fpsN=0,fpsT=performance.now(),slow=0,visSince=0;const upShown=[0,0,0,0],cdShown=['','','',''];
 function frame(){requestAnimationFrame(frame);
  const vis=!!br.on();if(vis!==lastVis){root.classList.toggle('off',!vis);lastVis=vis;syncMenu();visSince=performance.now();fpsN=0;fpsT=visSince;slow=0;}
  if(!vis)return;
  if(!qBtn)addMenuButtons();
  tickJoy(false);
  if(atkHeld&&performance.now()-atkT>350){atkT=performance.now();doAttack();}
  const p=me();const gold=Math.floor(g()?.gold||0)+'';if(gold!==gt.textContent)gt.textContent=gold;if(p){const pts=br.skillPoints?.()??0;for(let i=0;i<4;i++){const s=pts>0&&br.canUpgrade(i)?1:0;if(s!==upShown[i]){upShown[i]=s;ups[i].style.display=s?'block':'none';}
   const cd=br.cooldown(i);const t=cd>0.05?(cd>=1?Math.ceil(cd)+'':cd.toFixed(1)):'';if(t!==cdShown[i]){cdShown[i]=t;cds[i].textContent=t;cds[i].style.display=t?'block':'none';}}}
  // auto downgrade: skip first 10s (shader/asset warmup), then 3 windows in a row (~9s) under 30fps -> one step down; manual choice locks it
  fpsN++;const now=performance.now();if(now-fpsT>=3000){const fps=fpsN*1000/(now-fpsT);fpsN=0;fpsT=now;
   if(now-visSince>10000&&fps<30&&!localStorage.getItem('aram_quality_locked')){slow++;const q=qualityLevel();if(slow>=3&&q!=='low'){localStorage.setItem('aram_quality',q==='high'?'mid':'low');br.applyQuality?.();syncMenu();slow=0;}}else slow=0;}
 }
 requestAnimationFrame(frame);
}
