// Q版大乱斗2 自定义按键: touch HUD layout editor (landscape phones). Drag each control group, set 按键/计分栏 opacity.
// Positions are offsets (fraction of the viewport) applied as an inline `translate !important`, so they stack on top of
// whatever left/top/right/bottom the touch layer and the Q overrides set (incl. their !important rules) without touching them.
// Game code keeps working: every touch/minimap hit test uses getBoundingClientRect, which includes translate, and
// #nativeMinimapControls is re-placed from the minimap rect every frame, so it follows the minimap by itself.
// Portrait (body.mt-port) is left exactly as it was. ?noq: not loaded (Q only). Saved in localStorage hxq_hud_layout.
import {Q_ON} from './q-style.js';

const KEY='hxq_hud_layout';
const $$=s=>[...document.querySelectorAll(s)];
const at=(s,i)=>$$(s)[i];
const kl=on=>$$('#mt .b.sm.ic').filter(b=>!!b.querySelector('.kl')===on);
// group id -> [label, () => elements]
const GROUPS={
 joy:['摇杆',()=>$$('#mt .joy')],atk:['普攻',()=>$$('#mt .atk')],
 ...Object.fromEntries(['q','w','e','r'].map((k,i)=>[k,[k.toUpperCase(),()=>[at('#mt .b.sk',i),at('#mt .up',i),at('#mt .pips',i)]]])),
 d:['D',()=>[kl(true)[0]]],f:['F',()=>[kl(true)[1]]],act:['装备主动',()=>kl(false)],
 lh:['补兵',()=>$$('#mt .lh')],tw:['推塔',()=>$$('#mt .tw')],
 minimap:['小地图',()=>$$('#minimap,.chat-open')],shop:['商店',()=>$$('#mt .shop,#qhItems')],feed:['击杀',()=>$$('#qhFeed')],
};
const els=id=>GROUPS[id][1]().filter(Boolean);
const blank=()=>({v:1,off:{},btnOp:null,sbOp:null});
export function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&s.v===1)return {...blank(),...s,off:{...s.off}};}catch{}return blank();}
let cur=null;
const land=()=>innerWidth>=innerHeight&&!document.body?.classList.contains('mt-port');
const px=([fx,fy])=>[fx*innerWidth,fy*innerHeight];
function setOff(id,o){const v=o&&(o[0]||o[1])?`${Math.round(o[0])}px ${Math.round(o[1])}px`:'';
 for(const e of els(id)){if(v){if(e.style.getPropertyValue('translate')!==v||e.style.getPropertyPriority('translate')!=='important')e.style.setProperty('translate',v,'important');}else if(e.style.getPropertyValue('translate'))e.style.removeProperty('translate');}}
function setOp(st){const h=document.documentElement;
 for(const [k,c] of [['btnOp','q-hud-btnop'],['sbOp','q-hud-sbop']]){const v=st[k];const on=typeof v==='number'&&v>0;h.classList.toggle(c,on);if(on)h.style.setProperty('--'+c,String(Math.max(.2,Math.min(1,v))));else h.style.removeProperty('--'+c);}}
export function apply(st=cur||load()){if(!document.body?.classList.contains('mt-touch'))return;const L=land();
 for(const id in GROUPS){const o=st.off[id];setOff(id,L&&o?px(o):null);}setOp(st);}

// union rect of a group without its current translate
function baseRect(id,offPx){let r=null;for(const e of els(id)){const b=e.getBoundingClientRect();if(!b.width||!b.height)continue;
 r=r?{l:Math.min(r.l,b.left),t:Math.min(r.t,b.top),r:Math.max(r.r,b.right),b:Math.max(r.b,b.bottom)}:{l:b.left,t:b.top,r:b.right,b:b.bottom};}
 if(!r)return null;const [dx,dy]=offPx||[0,0];return {l:r.l-dx,t:r.t-dy,r:r.r-dx,b:r.b-dy};}
const clamp=(r,[dx,dy])=>[Math.max(-r.l,Math.min(innerWidth-r.r,dx)),Math.max(-r.t,Math.min(innerHeight-r.b,dy))];

export function openHudEditor(){
 if(document.getElementById('qHudEdit'))return;
 const d=document.createElement('dialog');d.id='qHudEdit';const h=document.documentElement;
 const saved=load(),work={...saved,off:{...saved.off}};
 const pct=v=>Math.round(v*100);
 const finish=save=>{if(save){try{localStorage.setItem(KEY,JSON.stringify(work));}catch{}cur=work;}else cur=load();
  h.classList.remove('q-hud-editing');try{d.close();}catch{}d.remove();apply(cur);};
 if(!land()){
  d.innerHTML='<div class="qhe-p"><div class="qhe-t">自定义按键</div><div class="qhe-tip">请把手机横过来后再自定义按键</div><div class="qhe-btns"><button type="button" data-a="x">关闭</button></div></div>';
  d.addEventListener('pointerdown',e=>e.stopPropagation());d.addEventListener('click',e=>{if(e.target.closest('[data-a]'))finish(false);});
  d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  document.body.append(d);try{d.showModal();}catch{d.setAttribute('open','');}document.getElementById('pauseDialog')?.close();return;}
 d.innerHTML=`<div class="qhe-hs"></div><div class="qhe-p"><div class="qhe-t">自定义按键 <small>拖动这里移动面板</small></div>
<label class="qhe-r"><span>按键透明度</span><input type="range" min="20" max="100" step="5" data-k="btnOp"><i></i></label>
<label class="qhe-r"><span>计分栏透明度</span><input type="range" min="20" max="100" step="5" data-k="sbOp"><i></i></label>
<div class="qhe-tip">拖动虚线框移动按键位置（只对横屏生效）</div>
<div class="qhe-btns"><button type="button" data-a="save">保存</button><button type="button" data-a="reset">恢复默认</button><button type="button" data-a="cancel">取消</button></div></div>`;
 const hs=d.querySelector('.qhe-hs'),panel=d.querySelector('.qhe-p');
 const DEF_OP={btnOp:1,sbOp:.55};
 const syncSliders=()=>{for(const inp of d.querySelectorAll('input[type=range]')){const k=inp.dataset.k,v=work[k]??DEF_OP[k];inp.value=pct(v);inp.nextElementSibling.textContent=pct(v)+'%';}};
 const handles=()=>{hs.replaceChildren();for(const id in GROUPS){const o=work.off[id]?px(work.off[id]):[0,0];const r=baseRect(id,o);if(!r)continue;
  const el=document.createElement('div');el.className='qhe-h';el.dataset.id=id;const lab=document.createElement('b');lab.textContent=GROUPS[id][0];el.append(lab);
  const place=off=>{el.style.left=(r.l+off[0]-4)+'px';el.style.top=(r.t+off[1]-4)+'px';el.style.width=(r.r-r.l+8)+'px';el.style.height=(r.b-r.t+8)+'px';};place(o);
  let pid=null,sx=0,sy=0,s0=o;
  el.addEventListener('pointerdown',e=>{e.preventDefault();pid=e.pointerId;el.setPointerCapture(pid);sx=e.clientX;sy=e.clientY;s0=work.off[id]?px(work.off[id]):[0,0];el.classList.add('on');});
  el.addEventListener('pointermove',e=>{if(e.pointerId!==pid)return;const off=clamp(r,[s0[0]+e.clientX-sx,s0[1]+e.clientY-sy]);work.off[id]=[off[0]/innerWidth,off[1]/innerHeight];setOff(id,off);place(off);});
  const up=e=>{if(e.pointerId!==pid)return;pid=null;el.classList.remove('on');};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  hs.append(el);}};
 // panel drag by its title
 {const t=panel.querySelector('.qhe-t');let pid=null,sx=0,sy=0,x0=0,y0=0;
  t.addEventListener('pointerdown',e=>{e.preventDefault();pid=e.pointerId;t.setPointerCapture(pid);const b=panel.getBoundingClientRect();sx=e.clientX;sy=e.clientY;x0=b.left;y0=b.top;});
  t.addEventListener('pointermove',e=>{if(e.pointerId!==pid)return;const b=panel.getBoundingClientRect();
   panel.style.left=Math.max(0,Math.min(innerWidth-b.width,x0+e.clientX-sx))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-b.height,y0+e.clientY-sy))+'px';panel.style.translate='none';});
  const up=e=>{if(e.pointerId===pid)pid=null;};t.addEventListener('pointerup',up);t.addEventListener('pointercancel',up);}
 d.addEventListener('input',e=>{const k=e.target.dataset?.k;if(!k)return;work[k]=+e.target.value/100;e.target.nextElementSibling.textContent=e.target.value+'%';setOp(work);});
 d.addEventListener('pointerdown',e=>e.stopPropagation());
 d.addEventListener('click',e=>{e.stopPropagation();const a=e.target.closest('button')?.dataset.a;
  if(a==='save')finish(true);else if(a==='cancel')finish(false);
  else if(a==='reset'){Object.assign(work,blank());apply(work);syncSliders();requestAnimationFrame(handles);}});
 d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
 // our dialog opens BEFORE the pause dialog closes: game.js recomputes `paused` from any open dialog on close, so the match stays paused
 h.classList.add('q-hud-editing');document.body.append(d);try{d.showModal();}catch{d.setAttribute('open','');}
 document.getElementById('pauseDialog')?.close();
 apply(work);syncSliders();requestAnimationFrame(()=>requestAnimationFrame(handles));
}

if(Q_ON&&typeof document!=='undefined'){
 globalThis.__qHud={open:openHudEditor,apply,load};
 const tick=()=>{try{
  if(!document.getElementById('qHudEdit'))apply();
  const box=document.getElementById('nativeMenuExtras');
  if(box&&document.body.classList.contains('mt-touch')&&!document.getElementById('qHudMenu')){const b=document.createElement('button');b.type='button';b.id='qHudMenu';b.className='mt-menu-btn';b.textContent='自定义按键';b.onclick=openHudEditor;box.append(b);}
 }catch(e){}};
 const later=()=>{tick();setTimeout(tick,250);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tick,{once:true});else tick();
 addEventListener('resize',()=>{if(!document.getElementById('qHudEdit'))later();});addEventListener('orientationchange',later);
 setInterval(tick,1000);
}
