/* ===== 落地窗 + 天气系统 glue (Hark) ===== */
(function(){if(typeof WX==='undefined')return;
let _wl=performance.now();
WX.onThunder=function(){try{tone(70,1.1,'sawtooth',35,.13);tone(110,.6,'triangle',50,.08,.05)}catch(e){}};
/* 落地窗位置（世界坐标） */
function fwList(){if(S.fl===0)return[W*3.1,W*7.3];if(S.fl===1)return[WW2*.84];return[]}
function fwRect(x){const top=L.wt+14*s,bot=L.floor-8*s,w=Math.min(170*s,W*.42);return{x:x-w/2,y:top,w:w,h:bot-top}}
function drawFW(c,x){const r=fwRect(x);
 WX.drawView(c,r.x,r.y,r.w,r.h,s,T);
 /* 玻璃反光 */
 c.save();c.globalAlpha=.18;c.fillStyle='#fff';c.beginPath();c.moveTo(r.x+r.w*.12,r.y);c.lineTo(r.x+r.w*.32,r.y);c.lineTo(r.x+r.w*.12,r.y+r.h*.45);c.lineTo(r.x,r.y+r.h*.45);c.lineTo(r.x,r.y+r.h*.15);c.closePath();c.fill();c.restore();
 /* 窗框 */
 c.strokeStyle='#FFFFFF';c.lineWidth=7*s;rr(c,r.x,r.y,r.w,r.h,6*s);c.stroke();
 c.lineWidth=5*s;c.beginPath();c.moveTo(r.x+r.w/2,r.y);c.lineTo(r.x+r.w/2,r.y+r.h);c.moveTo(r.x,r.y+r.h*.3);c.lineTo(r.x+r.w,r.y+r.h*.3);c.stroke();
 c.strokeStyle='rgba(150,100,110,.35)';c.lineWidth=1.5*s;rr(c,r.x-4*s,r.y-4*s,r.w+8*s,r.h+8*s,8*s);c.stroke();
 /* 窗帘 */
 const sw=Math.sin(T*.8)*3*s;for(const sd of[-1,1]){const ex=sd<0?r.x:r.x+r.w;c.beginPath();c.moveTo(ex-sd*-18*s,r.y-16*s);c.quadraticCurveTo(ex+sd*(18*s)+sw,r.y+r.h*.5,ex+sd*(6*s),r.y+r.h+4*s);c.lineTo(ex+sd*30*s,r.y+r.h+4*s);c.lineTo(ex+sd*30*s,r.y-16*s);c.closePath();c.fillStyle=S.fl?'#A9C8F5':'#FFB3C8';c.fill();
  c.strokeStyle='rgba(255,255,255,.45)';c.lineWidth=2*s;c.beginPath();c.moveTo(ex+sd*16*s,r.y-10*s);c.lineTo(ex+sd*18*s,r.y+r.h);c.stroke()}
 rr(c,r.x-38*s,r.y-22*s,r.w+76*s,9*s,4*s);c.fillStyle=S.fl?'#7FA6DE':'#E29BB0';c.fill();
 /* 窗台 */
 rr(c,r.x-10*s,r.y+r.h-2*s,r.w+20*s,8*s,3*s);c.fillStyle='#F2C084';c.fill();
 if(WX.k==='snow'){c.fillStyle='rgba(255,255,255,.95)';rr(c,r.x+4*s,r.y+r.h-9*s,r.w-8*s,6*s,3*s);c.fill()}}
/* 小窗也显示天气 */
function drawSmallWins(c){for(const fx of[.23,.54,.88]){const x=WW*fx,y=WY(.42),w=120*s,h=90*s;
 WX.drawView(c,x-w/2,y-h/2,w,h,s,T);
 c.lineWidth=6*s;c.strokeStyle='#FFFFFF';rr(c,x-w/2,y-h/2,w,h,8*s);c.stroke();c.lineWidth=4*s;c.beginPath();c.moveTo(x,y-h/2);c.lineTo(x,y+h/2);c.moveTo(x-w/2,y);c.lineTo(x+w/2,y);c.stroke()}}
const _w1=drawWallDecor;drawWallDecor=function(c){_w1(c);try{if(!S.sleeping)drawSmallWins(c);for(const x of fwList())if(x>camX-260*s&&x<camX+W+260*s)drawFW(c,x)}catch(e){console.warn(e)}};
const _w2=drawWallDecor2;drawWallDecor2=function(c){_w2(c);try{for(const x of fwList())if(x>camX-260*s&&x<camX+W+260*s)drawFW(c,x)}catch(e){console.warn(e)}};
/* 每帧更新 + 户外天气 + 小伞 + 天气牌 */
const _ho=homeOverlay;homeOverlay=function(c){const nw=performance.now(),dt=Math.min(.1,(nw-_wl)/1000);_wl=nw;try{WX.update(dt)}catch(e){}
 const G=S.fl>=2?GF[S.fl]:null;
 if(G&&(G.out||G.sky)){try{WX.drawOverlay(c,W,H,s,T)}catch(e){}
  if(G.out&&(WX.k==='rain'||WX.k==='storm')&&!S.job){const r=hr();c.font=`${46*s}px ${EMO}`;c.textAlign='center';c.textBaseline='middle';c.fillText('☂️',ham.x-camX+r*.2,ham.y-(ham.z||0)-r*2.4+Math.sin(T*2)*2*s)}}
 _ho(c);
 {const tx=WX.label();c.font=`bold ${13*s}px sans-serif`;const w=c.measureText(tx).width+18*s,y=(L.wt||100)+8*s;rr(c,8*s,y,w,24*s,12*s);c.fillStyle='rgba(255,255,255,.85)';c.fill();c.fillStyle='#6B4A2B';c.textAlign='left';c.textBaseline='middle';c.fillText(tx,17*s,y+12*s);c.textBaseline='alphabetic'}};
/* 点落地窗：宠物走过去看窗外 */
let lastLook=0;
function lookOut(x){const r=fwRect(x);goTo(x,L.gy0+8*s,()=>{ham.dir=1;startM('stand',3.2,()=>{add('happy',8);if(Date.now()-lastLook>60000){lastLook=Date.now();reward(null,1)}idle(1)});setTimeout(()=>ftext(WX.msg(),ham.x,ham.y-hr()*2.6,'#4A78B8'),200);emit({k:'e',e:WX.label().split(' ')[0],x:x,y:r.y+r.h*.35,vy:-30*s,r:18*s,life:1.4})})}
const _hf=hitFac;hitFac=function(wx,wy){const f=_hf(wx,wy);if(f)return f;if(S.fl===0||S.fl===1){for(const x of fwList()){const r=fwRect(x);if(wx>r.x&&wx<r.x+r.w&&wy>r.y&&wy<r.y+r.h)return()=>lookOut(x)}}return null};
/* 天气菜单 */
window.wxMenu=function(){openM(`<h2>🌦️ 天气</h2><div style="text-align:center;color:#8A6A50;margin:-4px 0 10px">现在：${WX.label()} · 天气会自己变，也可以点下面换</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${WX.KINDS.map(k=>`<button data-k="${k.k}" style="height:64px;border:0;border-radius:14px;font-size:15px;background:${k.k===WX.k?'#FFE3A3':'#FFF3E6'}"><div style="font-size:26px">${k.e}</div>${k.n}</button>`).join('')}</div><button class="x-big" id="wx-ok" style="margin-top:12px">好的</button>`);
 sheet.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{WX.set(b.dataset.k);SFX.chime&&SFX.chime();wxMenu()});$('#wx-ok').onclick=closeM};
window.__h=window.__h||{};window.WX=WX;window.wxMenu=wxMenu;Object.assign(window.__h,{WX,lookOut,fwList,setCam:v=>{camX=v;followT=99},setFl:f=>{S.fl=f;WW=WWf(f)},gy0:()=>L.gy0,WW:()=>WW,W:()=>W});
})();
