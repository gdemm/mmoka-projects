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

}
