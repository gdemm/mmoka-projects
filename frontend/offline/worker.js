// Runs the authoritative arena inside a Web Worker so the game needs no server.
import {AramArena,setArenaNavigation} from '../../backend/server/arena.js';
import {loadNavGrid} from './nav-grid.js';
import {stateDelta} from '../../backend/dist/state-delta.js';
const arena=new AramArena();
loadNavGrid(new URL('assets/map/navigation.bin',self.location.href).href).then(setArenaNavigation).catch(e=>console.warn('real nav unavailable, using lane band',e));
// The tick loop below broadcasts once per step batch; tick() must not broadcast too (it did: 2 full states per tick).
arena.broadcastFromTick=false;
// Same delta wire format the real server sends (client already supports it): ~5KB instead of ~45KB per frame.
let prevState=null,seq=0,lastFull=0;
function wire(m){if(m.type!=='state')return m;const now=Date.now(),terminal=m.room?.phase==='ended'&&m.game?.winner!=null;seq++;
 const full=terminal||!prevState||now-lastFull>5000||prevState.room?.id!==m.room?.id||m.game.time<prevState.game.time;
 const out=full?{...m,seq}:{type:'stateDelta',seq,base:seq-1,...(m.room===prevState.room?{}:{room:m.room}),patch:stateDelta(prevState.game,m.game)};
 prevState=m;if(full)lastFull=now;return out;}
let peer=null;
const send=message=>{postMessage({t:'msg',data:JSON.stringify(wire(message))});return message.type!=='state';};
onmessage=({data})=>{
 if(data.t==='rooms'){postMessage({t:'rooms',id:data.id,rooms:arena.list()});return;}
 if(data.t==='close'){prevState=null;if(peer&&peer.send===send)arena.disconnect(peer);peer=null;return;}
 if(data.t!=='msg')return;
 try{
  const message=JSON.parse(data.data);
  if(!peer){
   if(message.type!=='hello')throw new Error('请先连接大厅');
   peer=arena.hello(message.name,message.token,send);
   peer.loadingIdleGuard=message.loadingIdleGuard===1;peer.battleReadyKey=null;peer.idleDialog=message.idleDialog===1;
   peer.closeIdle=()=>{};
   return;
  }
  if(message.type==='stateAck')return;
  if(message.type==='stateResync'){prevState=null;arena.resendEndedState(peer);return;}
  arena.command(peer,message);
 }catch(error){send({type:'error',message:error instanceof Error?error.message:'操作失败'});}
};
let previous=performance.now(),acc=0;
setInterval(()=>{const now=performance.now();acc+=Math.min(.25,(now-previous)/1000);previous=now;let stepped=false;
 while(acc>=1/30){stepped=true;arena.tick(1/30);acc-=1/30;}
 if(stepped)arena.broadcastPlaying();},16);
