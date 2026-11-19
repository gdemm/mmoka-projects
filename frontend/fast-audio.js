// Low-latency playback: decoded WebAudio buffers instead of a fresh <audio> per cue.
// Mobile <audio> start latency (fetch+decode per element) puts SFX 100-400ms behind visuals.
const AC=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
let ctx=null;const buffers=new Map(),loading=new Map();
function context(){if(!AC)return null;if(!ctx){try{ctx=new AC({latencyHint:'interactive'});}catch{ctx=null;}if(ctx&&typeof window!=='undefined'){const wake=()=>{if(ctx.state!=='running')ctx.resume().catch(()=>{});};for(const ev of ['pointerdown','touchend','keydown'])window.addEventListener(ev,wake,{capture:true,passive:true});}}return ctx;}
export function resumeFastAudio(){const c=context();if(c&&c.state!=='running')c.resume().catch(()=>{});}
export function preloadAudio(url){const c=context();if(!c||!url||buffers.has(url)||loading.has(url))return loading.get(url)||Promise.resolve(buffers.get(url));
 const p=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(b=>new Promise((ok,no)=>{const q=c.decodeAudioData(b,ok,no);if(q&&q.then)q.then(ok,no);})).then(buf=>{buffers.set(url,buf);loading.delete(url);return buf;},()=>{loading.delete(url);buffers.set(url,null);return null;});
 loading.set(url,p);return p;}
class FastClip{constructor(url,buf,c){this.src=url;this._buf=buf;this._c=c;this._vol=1;this.loop=false;this.onended=null;this.ended=false;this.paused=true;this._node=null;this._gain=null;}
 get volume(){return this._vol}set volume(v){this._vol=v;if(this._gain)this._gain.gain.value=v;}
 play(){const c=this._c;if(c.state!=='running')c.resume().catch(()=>{});try{const g=c.createGain();g.gain.value=this._vol;g.connect(c.destination);const n=c.createBufferSource();n.buffer=this._buf;n.loop=!!this.loop;n.connect(g);n.onended=()=>{if(this._node!==n)return;this.ended=true;this.paused=true;this._node=null;try{g.disconnect()}catch{}this.onended&&this.onended();};this._node=n;this._gain=g;this.ended=false;this.paused=false;n.start();}catch(e){return Promise.reject(e);}return Promise.resolve();}
 pause(){const n=this._node;if(!n)return;this._node=null;this.paused=true;try{n.stop()}catch{}try{this._gain.disconnect()}catch{}}}
// Drop-in for `new Audio(url)`: buffered clip when decoded, else <audio> now and decode for next time.
export function fastAudio(url){const c=context(),buf=buffers.get(url);if(c&&buf)return new FastClip(url,buf,c);if(c&&buf===undefined)preloadAudio(url);return new Audio(url);}
