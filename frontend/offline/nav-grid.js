// The arena's default nav is a straight rectangle (|y|<=400 along the lane), wider than the
// bridge in places, so heroes could walk out over the abyss. Load the real map walk grid
// (same data and rules as the client's OriginalNavigation) and use it for the offline arena.
import {MAP_CONFIG} from '../map-config.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function gameToNative(x,y){const [ux,uz]=MAP_CONFIG.direction,s=MAP_CONFIG.scale,o=MAP_CONFIG.origin;return {x:o[0]+(x*ux-y*uz)*s,z:o[2]+(x*uz+y*ux)*s};}
export async function loadNavGrid(url){
 const r=await fetch(url);if(!r.ok)throw new Error('navigation '+r.status);let b=await r.arrayBuffer();const u=new Uint8Array(b);
 if(u[0]===31&&u[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const n=MAP_CONFIG.navigation,count=n.columns*n.rows,flags=new Uint16Array(b,count*4,count);
 const index=(x,z)=>{const ix=Math.floor((x-n.minX)/n.cellSize),iz=Math.floor((z-n.minZ)/n.cellSize);return ix<0||iz<0||ix>=n.columns||iz>=n.rows?-1:iz*n.columns+ix;};
 const canWalk=(x,y)=>{if(!Number.isFinite(x)||!Number.isFinite(y))return false;const p=gameToNative(x,y),i=index(p.x,p.z);return i>=0&&!(flags[i]&2);};
 const snap=(x,y)=>{x=Number(x)||0;y=Number(y)||0;if(canWalk(x,y))return {x,y};for(let rad=4;rad<=340;rad+=5)for(let a=0;a<16;a++){const xx=x+Math.cos(a*Math.PI/8)*rad,yy=y+Math.sin(a*Math.PI/8)*rad;if(xx>=5&&xx<=3195&&canWalk(xx,yy))return {x:xx,y:yy};}return {x:clamp(x,5,3195),y:0};};
 return {canWalk,snap};
}
