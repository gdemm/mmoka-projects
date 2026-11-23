// Q版大乱斗2 UI helpers (visual only; ?noq disables everything here).
//  1. html[data-q-hero] mirrors the selected champion so CSS can show its chibi art (loading screen etc.).
//  2. Q scoreboard: the native sprite scoreboard (1526px canvas scaled down) is unreadable on a phone, so in Q mode the same
//     rows are drawn as a centred two-team card. Data comes from the exact rows NativeScoreboard.update receives
//     (scoreboardDisplayRows), nothing is computed or changed; the native board keeps running underneath (hidden by CSS),
//     so its open/close/Tab/tap logic, mute state and tooltips are reused untouched.
import {Q_ON} from './q-style.js';
import './q-theme.js';
import './q-hud-edit.js';
import {NativeScoreboard,scoreboardDisplayRows} from './native-scoreboard.js';
import {itemById} from './item-rules.js?v=shop-missiles-1';
import {augmentById} from './augment-rules.js?v=hextech-aram-3';
import {SUMMONERS} from './summoner-spells.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RARITY=['白银','黄金','棱彩'];

if(Q_ON&&typeof document!=='undefined'){
 /* 1. selected hero -> html[data-q-hero] */
 const syncHero=()=>{const a=document.getElementById('selectedArt');if(!a)return false;
  const m=/([A-Za-z]+)-loading\.jpg/.exec(a.getAttribute('src')||a.dataset.src||'');if(m&&document.documentElement.dataset.qHero!==m[1])document.documentElement.dataset.qHero=m[1];return true;};
 const hook=()=>{if(!syncHero())return;new MutationObserver(syncHero).observe(document.getElementById('selectedArt'),{attributes:true,attributeFilter:['src','data-src']});};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hook,{once:true});else hook();

 /* 2. Q scoreboard */
 const proto=NativeScoreboard.prototype,origUpdate=proto.update;
 proto.update=function(game,rows){
  const r=origUpdate.apply(this,arguments);
  try{qBoard(this,game,rows);}catch(e){console.warn('q scoreboard',e);}
  return r;
 };
}

function qBoard(nb,game,rows){
 let q=nb.qEl;
 if(!q){
  q=nb.qEl=document.createElement('div');q.className='q-sb';
  q.innerHTML='<div class="q-sb-head"></div><div class="q-sb-cols"><section class="q-sb-side q-blue"></section><section class="q-sb-side q-red"></section></div>';
  const x=document.createElement('button');x.type='button';x.className='q-sb-x';x.setAttribute('aria-label','关闭计分板');x.textContent='✕';
  x.addEventListener('click',e=>{e.stopPropagation();nb.onClose?.();});q.prepend(x);
  q.addEventListener('click',e=>{const b=e.target.closest('[data-qtip]');if(!b)return;e.stopPropagation();const [t,d]=b.dataset.qtip.split('\u0001');nb.showInfo(b,t,d,true);});
  q.addEventListener('click',e=>{const b=e.target.closest('[data-qmute]');if(!b)return;e.stopPropagation();nb.onMute(b.dataset.qmute);nb.hideInfo();});
  nb.board.append(q);nb.qKeys=['','',''];
 }
 const display=scoreboardDisplayRows(game,rows),me=game.player;
 const towers=t=>(game.units||[]).filter(u=>u.kind==='tower'&&u.team!==t&&!u.alive).length;
 const sec=Math.max(0,Math.floor(game.time||0)),clock=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
 const head=`<span class="q-sb-team q-blue"><i>蓝方</i><b>${game.score?.[0]??0}</b><em title="摧毁防御塔">🗼${towers(0)}</em></span><span class="q-sb-clock">${clock}</span><span class="q-sb-team q-red"><em title="摧毁防御塔">🗼${towers(1)}</em><b>${game.score?.[1]??0}</b><i>红方</i></span>`;
 if(head!==nb.qKeys[0]){nb.qKeys[0]=head;q.querySelector('.q-sb-head').innerHTML=head;}
 const online=Array.isArray(game.scoreboard);
 for(const team of [0,1]){
  const html=display.filter(r=>r.team===team).map(r=>row(r,game,me,online,nb)).join('')||'<div class="q-sb-empty">暂无玩家</div>';
  if(html!==nb.qKeys[team+1]){nb.qKeys[team+1]=html;q.querySelectorAll('.q-sb-side')[team].innerHTML=html;}
 }
}

function row(r,game,me,online,nb){
 const self=r.unitId===me?.id,dead=r.alive===false,ally=r.team===me?.team;
 const tip=(t,d)=>`data-qtip="${esc(t)}\u0001${esc(d||'')}"`;
 const items=[];for(let i=0;i<6;i++){const id=r.items?.[i],it=itemById(id),n=r.itemStacks?.[id]||1;
  items.push(it?`<button type="button" class="q-sb-it native-sb-hit" ${tip(it.name,it.description)}><img src="${esc(it.icon)}" alt="">${n>1?`<s>${n}</s>`:''}</button>`:'<span class="q-sb-it"></span>');}
 const augs=[];for(let i=0;i<4;i++){const a=augmentById(r.augments?.[i]);if(a)augs.push(`<button type="button" class="q-sb-aug r${a.rarity} native-sb-hit" ${tip(RARITY[a.rarity]+' · '+a.name,a.description)}><img src="${esc(a.icon)}" alt=""></button>`);}
 const spells=[0,1].map(k=>{const s=SUMMONERS[r.summoners?.[k]],cd=r.spellCooldowns?.[k];return s?`<button type="button" class="q-sb-sp native-sb-hit${cd>0?' cd':''}" ${tip(s.name,s.description)}><img src="${esc(s.icon)}" alt=""></button>`:'<span class="q-sb-sp"></span>';}).join('');
 const ult=!ally?'':r.alive&&r.ult!==undefined&&r.ult<=0?'<u class="q-sb-ult on" title="大招就绪"></u>':'<u class="q-sb-ult" title="大招冷却中"></u>';
 const status=r.connected===false?' · 断线':r.inGame===false?' · 未入场':'';
 const mute=online&&!self&&r.id!=null?`<button type="button" class="q-sb-mute native-sb-hit" data-qmute="${esc(r.id)}" title="${nb.isMuted(r.id)?'取消屏蔽聊天':'屏蔽聊天'}">${nb.isMuted(r.id)?'🔇':'💬'}</button>`:'';
 return `<div class="q-sb-row${self?' me':''}${dead?' dead':''}">`+
  `<button type="button" class="q-sb-pt native-sb-hit" ${tip(r.name,(r.heroLabel||r.hero||'')+status)}><img src="assets/q/${esc(r.hero)}-head.webp" onerror="this.onerror=null;this.src='assets/${esc(r.hero)}.png'" alt=""><b>${esc(r.level||'—')}</b>${dead&&r.respawn?`<i>${r.respawn}</i>`:''}${ult}</button>`+
  `<span class="q-sb-nm"><span>${esc(r.name)}${mute}</span><span class="q-sb-augs">${augs.join('')}</span></span>`+
  `<span class="q-sb-sps">${spells}</span>`+
  `<span class="q-sb-kda">${r.kills??0}/${r.deaths??0}/${r.assists??0}</span>`+
  `<span class="q-sb-cs" title="补刀">${r.creepScore??'—'}</span>`+
  `<span class="q-sb-its">${items.join('')}</span></div>`;
}
