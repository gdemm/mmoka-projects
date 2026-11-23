// Q版大乱斗2 配色 (colour scheme). Visual only; ?noq disables it (Q_ON false).
// A theme is 3 base colours + 3-stop background; q-ui.css derives every panel/button/scrim colour from the CSS variables
// set here on <html> (--q-p primary, --q-a accent/buttons, --q-bg1..3 background, --q-ink outline, --q-hue sprite tint).
// Saved in localStorage: q_theme = {id, c:{p,a,b}} (choice), q_theme_vars = the resolved variables, which the inline script
// in index.html applies before first paint so there is no flash of the default colours.
import {Q_ON} from './q-style.js';

export const Q_THEMES=[
 {id:'candy',name:'糖果紫',p:'#6c4fe0',a:'#3cc3ff',bg:['#7ad8ff','#a8a2ff','#ff9fd0'],ink:'#2a1b4d'},
 {id:'mint',name:'薄荷绿',p:'#1fa67a',a:'#2fc6d6',bg:['#b8f5dc','#7fdcc0','#d4f07c'],ink:'#123a2e'},
 {id:'sakura',name:'樱花粉',p:'#e0569b',a:'#ff8cb6',bg:['#ffe0ec','#ffb5d3','#ffc9a6'],ink:'#4d1b35'},
 {id:'sky',name:'天空蓝',p:'#3a7de0',a:'#2fc3ff',bg:['#c2ecff','#8ec9ff','#b6c2ff'],ink:'#14284d'},
 {id:'orange',name:'橘子橙',p:'#ee7a1c',a:'#ffb21a',bg:['#ffe9ac','#ffc27a','#ff9f8a'],ink:'#4d2410'},
 {id:'night',name:'夜间深色',p:'#41447a',a:'#5b6cf0',bg:['#1a1c31','#24264a','#3a2552'],ink:'#0a0b18'},
];
const DEF=Q_THEMES[0];

const hx=h=>{h=h.replace('#','');if(h.length===3)h=[...h].map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));};
const toHex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const x=hx(a),y=hx(b);return toHex(x.map((v,i)=>v+(y[i]-v)*t));};
const hue=h=>{const [r,g,b]=hx(h).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 250;
 let H=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return (H*60+360)%360;};
const okHex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);

// resolved CSS variables for a preset or a custom {p,a,b}
export function themeVars(choice){
 let t=Q_THEMES.find(x=>x.id===choice?.id);
 if(choice?.id==='custom'){const c=choice.c||{},p=okHex(c.p)?c.p:DEF.p,a=okHex(c.a)?c.a:DEF.a,b=okHex(c.b)?c.b:DEF.bg[1];
  t={p,a,bg:[mix(b,'#ffffff',.3),b,mix(b,a,.3)],ink:mix(p,'#0b0814',.72)};}
 t=t||DEF;
 return {'--q-p':t.p,'--q-a':t.a,'--q-bg1':t.bg[0],'--q-bg2':t.bg[1],'--q-bg3':t.bg[2],'--q-ink':t.ink,'--q-hue':Math.round(hue(t.p)-40)+'deg'};
}
export function loadTheme(){try{const v=JSON.parse(localStorage.getItem('q_theme')||'null');if(v&&v.id)return v;}catch{}return {id:DEF.id};}
export function applyTheme(choice,save=true){
 const vars=themeVars(choice),st=document.documentElement.style;
 for(const k in vars)st.setProperty(k,vars[k]);
 document.documentElement.dataset.qTheme=choice.id;
 if(save)try{localStorage.setItem('q_theme',JSON.stringify(choice));localStorage.setItem('q_theme_vars',JSON.stringify(vars));}catch{}
}

export function openThemeDialog(){
 if(document.getElementById('qTheme'))return;
 let cur=loadTheme();const custom=cur.id==='custom'?{...cur.c}:{p:DEF.p,a:DEF.a,b:DEF.bg[1]};
 const d=document.createElement('dialog');d.id='qTheme';
 const sw=t=>`<button type="button" class="qt-sw" data-id="${t.id}" style="--s1:${t.bg[0]};--s2:${t.bg[1]};--s3:${t.bg[2]};--sp:${t.p};--sa:${t.a}"><i></i><span>${t.name}</span></button>`;
 const pick=(k,l)=>`<label>${l}<input type="color" data-k="${k}" value="${custom[k]}"></label>`;
 d.innerHTML=`<div class="qt-box"><div class="qt-hd"><b>配色</b><button type="button" class="qt-x" data-a="close">完成</button></div>
<div class="qt-grid">${Q_THEMES.map(sw).join('')}<button type="button" class="qt-sw qt-cu" data-id="custom"><i></i><span>自定义</span></button></div>
<div class="qt-custom">${pick('p','主色')}${pick('a','强调色')}${pick('b','背景色')}</div>
<div class="qt-tip">点一下立即预览，自动保存在本机</div></div>`;
 const mark=()=>{for(const b of d.querySelectorAll('.qt-sw'))b.classList.toggle('on',b.dataset.id===cur.id);
  const cu=d.querySelector('.qt-cu');cu.style.cssText=`--s1:${mix(custom.b,'#ffffff',.3)};--s2:${custom.b};--s3:${mix(custom.b,custom.a,.3)};--sp:${custom.p};--sa:${custom.a}`;};
 const set=c=>{cur=c;applyTheme(c);mark();};
 d.addEventListener('click',e=>{const a=e.target.closest('button');
  if(a?.dataset.a==='close'||e.target===d){close();return;}
  if(a?.dataset.id)set(a.dataset.id==='custom'?{id:'custom',c:{...custom}}:{id:a.dataset.id});});
 d.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;custom[k]=e.target.value;set({id:'custom',c:{...custom}});});
 d.addEventListener('pointerdown',e=>e.stopPropagation());
 const close=()=>{try{d.close();}catch{}d.remove();};
 d.addEventListener('cancel',e=>{e.preventDefault();close();});
 mark();document.body.append(d);try{d.showModal();}catch{d.setAttribute('open','');}
}

if(Q_ON&&typeof document!=='undefined'){
 applyTheme(loadTheme(),false);
 globalThis.__qTheme={apply:applyTheme,open:openThemeDialog,themes:Q_THEMES}; // console/test hook
 // entry points: 🎨 in the lobby top bar (next to 联网) and a 配色 button in the pause menu (#nativeMenuExtras)
 const ensure=()=>{
  const top=document.querySelector('#lobby .lobby-top');
  if(top&&!document.getElementById('qThemeBtn')){const b=document.createElement('button');b.type='button';b.id='qThemeBtn';b.textContent='🎨 配色';b.onclick=openThemeDialog;
   top.style.display='flex';top.style.alignItems='center';top.append(b);}
  const tb=document.getElementById('qThemeBtn'),net=document.getElementById('hxNet');
  if(tb){if(net&&tb.previousElementSibling!==net)net.after(tb);tb.style.marginLeft=net?'6px':'auto';}
  const box=document.getElementById('nativeMenuExtras');
  if(box&&!document.getElementById('qThemeMenu')){const b=document.createElement('button');b.type='button';b.id='qThemeMenu';b.className='mt-menu-btn';b.textContent='配色';b.onclick=openThemeDialog;box.append(b);}
 };
 const tick=()=>{try{ensure();}catch{}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tick,{once:true});else tick();
 setInterval(tick,1000);
}
