const url=process.argv[2]||'ws://127.0.0.1:3000/ws';const ws=new WebSocket(url);let welcome=false,room=false,finished=false;
const timeout=setTimeout(()=>finish(new Error('WebSocket smoke test timed out')),15000);
function send(value){ws.send(JSON.stringify(value));}
function finish(error){if(finished)return;finished=true;clearTimeout(timeout);if(ws.readyState===WebSocket.OPEN){send({type:'leave'});ws.close();}console[error?'error':'log'](error?.message||'WebSocket welcome, room creation and authoritative game state passed.');setTimeout(()=>process.exit(error?1:0),100);}
ws.addEventListener('open',()=>send({type:'hello',protocol:15,name:'Smoke test'}));
ws.addEventListener('error',()=>finish(new Error('WebSocket connection failed')));
ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.type==='error')return finish(new Error(m.message));if(m.type==='welcome'&&!welcome){welcome=true;send({type:'create',name:'Smoke test',maxPlayers:2,hero:'Ashe',summoners:['flash','heal']});}if(m.type==='room'&&m.room&&!room){room=true;send({type:'ready',hero:'Ashe',summoners:['flash','heal']});send({type:'start'});}if(m.type==='state'&&m.game?.local?.unitId)finish();});
