// Runs the authoritative arena inside a Web Worker so the game needs no server.
import {AramArena} from '../../backend/server/arena.js';
const arena=new AramArena();
let peer=null;
const send=message=>{postMessage({t:'msg',data:JSON.stringify(message)});return message.type!=='state';};
onmessage=({data})=>{
 if(data.t==='rooms'){postMessage({t:'rooms',id:data.id,rooms:arena.list()});return;}
 if(data.t==='close'){if(peer&&peer.send===send)arena.disconnect(peer);peer=null;return;}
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
  if(message.type==='stateResync'){arena.resendEndedState(peer);return;}
  arena.command(peer,message);
 }catch(error){send({type:'error',message:error instanceof Error?error.message:'操作失败'});}
};
let previous=performance.now(),acc=0;
setInterval(()=>{const now=performance.now();acc+=Math.min(.25,(now-previous)/1000);previous=now;let stepped=false;
 while(acc>=1/30){stepped=true;arena.tick(1/30);acc-=1/30;}
 if(stepped)arena.broadcastPlaying();},16);
