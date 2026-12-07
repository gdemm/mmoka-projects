// Minimap fog of war, drawn like the original: everything outside the team's
// vision is shaded, and every friendly sight source cuts a clear circle into it.
// Sight radii are Riot's native units (champion/turret 1350, minion 1100).
// Presentation only: it never filters units, signals or click coordinates.
export const MINIMAP_SIGHT={hero:1350,minion:1100,tower:1350,inhibitor:1350,nexus:1350};
export const MINIMAP_FOG_ALPHA=.62;

// Friendly sight sources as {x,y,r}: x/y in game units, r in native units.
export function minimapVisionSources(game,team,gameScale=1){
 const out=[];if(!game||team===undefined||team===null)return out;
 for(const u of game.units||[]){
  if(!u?.alive||u.team!==team)continue;
  const r=MINIMAP_SIGHT[u.kind]||(u.fountain?1350:0);if(r)out.push({x:u.x,y:u.y,r});
 }
 // Ward-like reveal zones (e.g. Ashe E) carry a game-unit radius.
 for(const z of game.zones||[]){
  if(z?.kind!=='vision')continue;const zt=z.team??z.source?.team;if(zt!==team||!(z.r>0))continue;
  out.push({x:z.x,y:z.y,r:z.r*gameScale});
 }
 return out;
}

let fogCanvas=null;
let fogLastAt=0;
// Cached fog: vision moves slowly, so recompute the radial-gradient fog at
// most every 100ms (~10Hz) and blit the cached layer in between. The first
// call, and any call 100ms+ after the last recompute, redraws fully, so the
// output after each recompute is identical to drawMinimapVision.
export function drawMinimapVisionCached(ctx,sources,point,pxPerNative,now=0){
 if(!ctx)return;
 if(!fogCanvas||now-fogLastAt>=100){drawMinimapVision(ctx,sources,point,pxPerNative);fogLastAt=now;return;}
 ctx.drawImage(fogCanvas,0,0);
}
// point(x,y) maps game coords to minimap px; pxPerNative converts native radius to px.
export function drawMinimapVision(ctx,sources,point,pxPerNative,size=224,alpha=MINIMAP_FOG_ALPHA){
 if(!ctx)return;
 if(!fogCanvas){fogCanvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(size,size):Object.assign(document.createElement('canvas'),{width:size,height:size});}
 if(fogCanvas.width!==size){fogCanvas.width=size;fogCanvas.height=size;}
 const f=fogCanvas.getContext('2d');
 f.globalCompositeOperation='source-over';f.clearRect(0,0,size,size);f.fillStyle='rgba(2,8,14,'+alpha+')';f.fillRect(0,0,size,size);
 f.globalCompositeOperation='destination-out';
 for(const s of sources){const p=point(s.x,s.y),r=s.r*pxPerNative;if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(r>0))continue;
  const g=f.createRadialGradient(p.x,p.y,r*.82,p.x,p.y,r);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');
  f.fillStyle=g;f.beginPath();f.arc(p.x,p.y,r,0,Math.PI*2);f.fill();}
 f.globalCompositeOperation='source-over';
 ctx.drawImage(fogCanvas,0,0);
}
