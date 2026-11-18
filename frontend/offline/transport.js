// Online toggle: localStorage hx_net=1 -> talk to the real server instead of the local worker.
const HX_SERVER='https://hx-server.go.altare.global';
const NET=(()=>{try{return localStorage.getItem('hx_net')==='1';}catch(e){return false;}})();
const addNetToggle=()=>{const top=document.querySelector('#lobby .lobby-top');if(!top||document.getElementById('hxNet'))return;const b=document.createElement('button');b.type='button';b.id='hxNet';b.textContent=NET?'联网：开':'联网：关';b.style.cssText='margin-left:auto;padding:4px 12px;font-size:12px;color:'+(NET?'#0b1a12;background:#7fd68f':'#f0e6d2;background:#1e2d3a')+';border:1px solid #c8aa6e;border-radius:3px;cursor:pointer';b.onclick=()=>{try{localStorage.setItem('hx_net',NET?'0':'1');}catch(e){}location.reload();};top.style.display='flex';top.style.alignItems='center';top.append(b);};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',addNetToggle):addNetToggle();
if(NET){globalThis.__ARAM_GAME_API_ORIGIN__=HX_SERVER;document.documentElement.classList.add('hx-net');}
if(!NET){
// Offline mode: replaces the game's WebSocket and /api/rooms with a local Web Worker.
const worker=new Worker('offline-worker.js');
let current=null,reqId=0;const pending=new Map();
worker.onmessage=({data})=>{
 if(data.t==='rooms'){pending.get(data.id)?.(data.rooms);pending.delete(data.id);return;}
 if(data.t==='msg'&&current&&current.readyState===1)current._emit('message',{data:data.data});
};
const NativeWS=globalThis.WebSocket;
class OfflineSocket extends EventTarget{
 constructor(url){super();this.url=url;this.readyState=0;this.bufferedAmount=0;this.protocol='';this.extensions='';this.binaryType='blob';
  if(current&&current.readyState===1)current.close(4001);current=this;
  setTimeout(()=>{this.readyState=1;this._emit('open',{});},0);}
 _emit(type,init){const e=Object.assign(new Event(type),init);this['on'+type]?.(e);this.dispatchEvent(e);}
 send(data){if(this.readyState!==1)return;worker.postMessage({t:'msg',data:typeof data==='string'?data:new TextDecoder().decode(data)});}
 close(code=1000,reason=''){if(this.readyState>=2)return;this.readyState=3;if(current===this){worker.postMessage({t:'close'});current=null;}
  setTimeout(()=>this._emit('close',{code,reason,wasClean:true}),0);}
}
Object.assign(OfflineSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3});
globalThis.WebSocket=function(url,...rest){return /\/ws(\?|$)/.test(String(url))?new OfflineSocket(url):new NativeWS(url,...rest);};
Object.assign(globalThis.WebSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3});
const nativeFetch=globalThis.fetch.bind(globalThis);
globalThis.fetch=(input,init)=>{const u=String(input?.url||input);
 if(/\/api\/rooms(\?|$)/.test(u)){const id=++reqId;return new Promise(r=>{pending.set(id,rooms=>r(new Response(JSON.stringify(rooms),{headers:{'Content-Type':'application/json'}})));worker.postMessage({t:'rooms',id});});}
 if(/\/(healthz|api\/idle-leave)(\?|$)/.test(u))return Promise.resolve(new Response('{"ok":true}',{headers:{'Content-Type':'application/json'}}));
 return nativeFetch(input,init);};
if(navigator.sendBeacon){const nb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>/idle-leave/.test(String(u))?true:nb(u,d);}
globalThis.__ARAM_OFFLINE__=true;
// Offline mode picker: 单人 / 3v3 / 5v5 -> create a local room and fill it with bots.
let hxBots=null;
const origSend=OfflineSocket.prototype.send;
OfflineSocket.prototype.send=function(data){origSend.call(this,data);if(!hxBots)return;try{if(JSON.parse(data).type!=='create')return;}catch(e){return;}
 const n=hxBots;hxBots=null;for(let i=0;i<n-1;i++)worker.postMessage({t:'msg',data:JSON.stringify({type:'addBot',team:0})});for(let i=0;i<n&&n>1;i++)worker.postMessage({t:'msg',data:JSON.stringify({type:'addBot',team:1})});};
const addModes=()=>{const step=document.querySelector('#lobby .online-room-step');if(!step||document.getElementById('hxModes'))return;
 const row=document.createElement('div');row.id='hxModes';row.className='online-row';
 row.innerHTML='<span class="online-step-label">选择模式</span>'+[[1,'单人练习','只有你','Ashe'],[3,'3v3','2 人机队友 · 3 人机对手','Garen'],[5,'5v5','4 人机队友 · 5 人机对手','Jinx']].map(([n,t,d,h])=>`<button type="button" class="hx-mode${n===5?' on':''}" data-n="${n}"><b>${t}</b><small>${d}</small></button>`).join('')+'<button type="button" id="hxConfirm">确认</button>';
 row.onclick=e=>{const m=e.target.closest('.hx-mode');if(m){row.querySelectorAll('.hx-mode').forEach(x=>x.classList.toggle('on',x===m));return;}if(!e.target.closest('#hxConfirm'))return;const b=row.querySelector('.hx-mode.on');const create=document.getElementById('onlineCreate');if(!b||create.disabled)return;const n=+b.dataset.n;
  hxBots=n;document.getElementById('onlineMaxPlayers').innerHTML=`<option value="${Math.max(2,n*2)}" selected></option>`;document.getElementById('onlineRoomName').value=n===1?'单人练习':n+'v'+n;create.click();};
 step.before(row);
 const fix=()=>{if(document.getElementById('lobby')?.dataset.onlineStage!=='browser')return;const t=document.getElementById('lobbyStepTitle'),n=document.getElementById('lobbyStepNote');if(t&&t.textContent!=='单机对战')t.textContent='单机对战';if(n&&n.textContent!=='选一个模式，进房后选英雄开打。')n.textContent='选一个模式，进房后选英雄开打。';};new MutationObserver(fix).observe(document.getElementById('lobby'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-online-stage']});fix();
 const st=document.createElement('style');st.textContent='#lobby .online-room-step,#lobby .online-room-list{display:none!important}#hxModes{gap:10px;flex-wrap:wrap}#hxModes .hx-mode{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:150px;height:auto;padding:10px 18px}#hxModes .hx-mode b{font-size:17px}#hxModes .hx-mode small{font-size:11px;opacity:.75;font-weight:400}#lobby[data-online-stage="room"] #hxModes{display:none!important}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-panel{max-width:820px;margin:auto}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-top span{letter-spacing:.08em!important}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-flow-heading{padding:10px 0 6px!important}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-flow-heading h2{font-size:24px!important;margin:0!important}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-flow-heading p{font-size:12px!important;margin:2px 0 0!important;opacity:.7}#lobby[data-online-stage="browser"]:has(#hxModes) .online-name-step{display:flex!important;justify-content:center;align-items:center;gap:10px;padding:8px 0!important}#lobby[data-online-stage="browser"]:has(#hxModes) .online-name-step input{width:220px!important;flex:0 0 220px!important;height:34px;font-size:15px}#lobby[data-online-stage="browser"]:has(#hxModes) #onlineConnect{display:none!important}#lobby #hxModes{display:grid!important;grid-template-columns:repeat(3,1fr);gap:10px!important;padding:6px 18px 10px!important}#lobby #hxModes .online-step-label{display:none}#lobby #hxModes .hx-mode{position:relative;min-width:0!important;height:150px!important;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;letter-spacing:0!important;padding:8px!important;background-size:cover!important;background-position:center 18%!important;border:2px solid #463714!important;border-radius:0;color:#f0e6d2;filter:saturate(.55) brightness(.75);transition:filter .15s,border-color .15s}#lobby #hxModes .hx-mode.on{border-color:#c8aa6e!important;filter:none;box-shadow:0 0 14px rgba(200,170,110,.55),inset 0 0 0 1px #f0e6d2}#lobby #hxModes .hx-mode[data-n="1"]{background:linear-gradient(180deg,rgba(1,10,19,0) 35%,rgba(1,10,19,.95) 88%),url(assets/Ashe-loading.jpg)!important}#lobby #hxModes .hx-mode[data-n="3"]{background:linear-gradient(180deg,rgba(1,10,19,0) 35%,rgba(1,10,19,.95) 88%),url(assets/Garen-loading.jpg)!important}#lobby #hxModes .hx-mode[data-n="5"]{background:linear-gradient(180deg,rgba(1,10,19,0) 35%,rgba(1,10,19,.95) 88%),url(assets/Jinx-loading.jpg)!important}#lobby #hxModes .hx-mode b{font-size:22px!important;letter-spacing:.04em;text-shadow:0 2px 4px #000}#lobby #hxModes .hx-mode small{font-size:11px!important;letter-spacing:0!important;margin-top:2px;color:#a09b8c}#lobby #hxConfirm{color:#cdfafa!important;background:#1e2328!important;border:2px solid #0ac8b9!important;grid-column:2;justify-self:center;width:180px;height:38px;font-size:16px;letter-spacing:.1em;color:#cdfafa;background:#1e2328;border:2px solid #0ac8b9;border-radius:0;box-shadow:0 0 10px rgba(10,200,185,.35)}#lobby[data-online-stage="browser"]:has(#hxModes) .lobby-flow-heading{display:none!important}#lobby[data-online-stage="browser"]:has(#hxModes) .online-room-meta{justify-content:center!important}#lobby[data-online-stage="browser"]:has(#hxModes) .online-room-meta span,#lobby[data-online-stage="browser"]:has(#hxModes) #onlineStatus{display:none!important}';document.head.append(st);};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',addModes):addModes();

}
// Login screen (client-style): nickname only, remembered on this device, shown on every launch.
const addLogin=()=>{if(document.getElementById('hxLogin'))return;let saved='';try{saved=localStorage.getItem('howling-abyss-online-name-v1')||'';}catch(e){}
 const d=document.createElement('div');d.id='hxLogin';
 d.innerHTML='<form class="hxl-panel"><div class="hxl-brand">海克斯大乱斗</div><h1>登录</h1><label>召唤师昵称<input id="hxLoginName" maxlength="18" autocomplete="nickname"></label><p class="hxl-err" id="hxLoginErr"></p><button type="submit" class="hxl-go" aria-label="进入">➜</button><small>昵称只保存在本机</small></form><div class="hxl-art"></div>';
 const st=document.createElement('style');st.textContent='#hxLogin{position:fixed;inset:0;z-index:99999;display:flex;background:#010a13;font-family:"LoL CN",serif}#hxLogin .hxl-panel{width:min(340px,40vw);flex:none;display:flex;flex-direction:column;justify-content:center;gap:10px;padding:20px 28px;background:linear-gradient(180deg,#0a1428,#010a13);border-right:2px solid #785a28;box-sizing:border-box}#hxLogin .hxl-brand{color:#c8aa6e;font-size:13px;letter-spacing:.2em}#hxLogin h1{margin:0 0 4px;color:#f0e6d2;font-size:26px;font-weight:700}#hxLogin label{display:flex;flex-direction:column;gap:6px;color:#a09b8c;font-size:12px}#hxLogin input{height:40px;font-family:inherit;padding:0 12px;font-size:16px;color:#f0e6d2;background:#1e2328;border:1px solid #785a28;border-radius:0;outline:none}#hxLogin input:focus{border-color:#c8aa6e}#hxLogin .hxl-err{margin:0;min-height:14px;color:#e84057;font-size:12px}#hxLogin .hxl-go{align-self:center;width:64px;height:64px;border-radius:18px;font-size:28px;color:#cdfafa;background:#1e2328;border:2px solid #0ac8b9;box-shadow:0 0 12px rgba(10,200,185,.4);cursor:pointer}#hxLogin small{align-self:center;color:#5b5a56;font-size:11px}#hxLogin .hxl-art{flex:1;background:linear-gradient(90deg,#010a13 0,rgba(1,10,19,0) 18%),url(assets/Jinx-loading.jpg) center 22%/cover no-repeat}';
 document.head.append(st);document.body.append(d);const inp=d.querySelector('#hxLoginName');inp.value=saved;
 d.querySelector('form').onsubmit=e=>{e.preventDefault();const v=inp.value.trim();if(!v){d.querySelector('#hxLoginErr').textContent='先输入召唤师昵称';inp.focus();return;}
  try{localStorage.setItem('howling-abyss-online-name-v1',v);}catch(e){}const on=document.getElementById('onlineName');if(on){on.value=v;on.dispatchEvent(new Event('input',{bubbles:true}));}d.remove();};};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',addLogin):addLogin();
