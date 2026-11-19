import * as THREE from 'three';
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js';
import {gameToNative} from './original-map.js';
import {MAP_CONFIG} from './map-config.js';
// 推车模式：海克斯风运载车 + 推动范围圈 + 顶部进度条（2D 叠加层）。
const GOLD='#c8aa6e',GOLD2='#f0e6d2',DARK='#010a13';
let lastT=null,spin=0,dir=0;
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
export function drawPayload(ctx,game,project,W,has3D=false){const p=game.payload;if(!p)return;const me=game.player?.team??0,now=game.time||0;
 const ally='#2fb8ff',enemy='#ff4d5a',col=p.push<0?(p.contested?'#ffc94d':'#9fe8ff'):(p.push===me?ally:enemy);
 if(lastT!==null){const d=p.t-lastT;if(Math.abs(d)>1e-5){spin+=d*900;dir=Math.sign(d);}}lastT=p.t;
 const c=project(p.x,p.y,0),e=project(p.x+p.r,p.y,0),n=project(p.x,p.y-p.r,0),rx=Math.max(20,Math.hypot(e.x-c.x,e.y-c.y)),ry=Math.max(12,Math.hypot(n.x-c.x,n.y-c.y)||rx*.6);
 ctx.save();
 // 范围圈：渐变底 + 实线环 + 转动刻度
 if(!has3D){const g=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,rx);g.addColorStop(0,col+'00');g.addColorStop(.75,col+'14');g.addColorStop(1,col+'40');
 ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(c.x,c.y,rx,ry,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle=col+'cc';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(c.x,c.y,rx,ry,0,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle=col;ctx.lineWidth=3;for(let i=0;i<24;i++){const a=i/24*Math.PI*2+now*.25;ctx.beginPath();ctx.ellipse(c.x,c.y,rx*.96,ry*.96,0,a,a+.08);ctx.stroke();}}
 // 推进方向箭头
 if(p.push>=0){const tg=p.push===0?p.b:p.a,L=Math.hypot(tg.x-p.x,tg.y-p.y)||1,q=project(p.x+(tg.x-p.x)/L*p.r,p.y+(tg.y-p.y)/L*p.r,0),vx=q.x-c.x,vy=q.y-c.y,ang=Math.atan2(vy,vx);
  ctx.fillStyle=col;for(let k=0;k<3;k++){const f=(now*1.2+k/3)%1,ax=c.x+vx*(.4+.5*f),ay=c.y+vy*(.4+.5*f);ctx.globalAlpha=.8*(1-f);ctx.save();ctx.translate(ax,ay);ctx.rotate(ang);ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-4,-10);ctx.lineTo(0,0);ctx.lineTo(-4,10);ctx.closePath();ctx.fill();ctx.restore();}ctx.globalAlpha=1;}
 const s=Math.max(.75,Math.min(1.7,rx/105)),w=70*s,h=26*s,bx=c.x,by=c.y-10*s;
 if(!has3D){
 // 车
 ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(bx,c.y+4*s,w*.62,h*.45,0,0,Math.PI*2);ctx.fill();
 // 车身：钢板 + 金边
 const body=ctx.createLinearGradient(0,by-h,0,by);body.addColorStop(0,'#3a4656');body.addColorStop(1,'#141c26');
 ctx.fillStyle=body;rr(ctx,bx-w/2,by-h,w,h,6*s);ctx.fill();ctx.strokeStyle=GOLD;ctx.lineWidth=2*s;ctx.stroke();
 ctx.strokeStyle='#785a28';ctx.lineWidth=1.2*s;ctx.beginPath();ctx.moveTo(bx-w/2+5*s,by-h*.45);ctx.lineTo(bx+w/2-5*s,by-h*.45);ctx.stroke();
 for(const k of[-.36,.36]){ctx.fillStyle=GOLD;ctx.beginPath();ctx.arc(bx+w*k,by-h*.72,1.8*s,0,Math.PI*2);ctx.fill();}
 // 海克斯水晶托架
 ctx.fillStyle='#1e2328';ctx.strokeStyle=GOLD;ctx.lineWidth=1.6*s;ctx.beginPath();ctx.moveTo(bx-16*s,by-h);ctx.lineTo(bx-10*s,by-h-10*s);ctx.lineTo(bx+10*s,by-h-10*s);ctx.lineTo(bx+16*s,by-h);ctx.closePath();ctx.fill();ctx.stroke();
 // 水晶：脉动发光
 const pulse=.75+.25*Math.sin(now*4),cy=by-h-24*s;ctx.shadowColor=col;ctx.shadowBlur=22*pulse;
 const cg=ctx.createLinearGradient(bx,cy-16*s,bx,cy+14*s);cg.addColorStop(0,'#ffffff');cg.addColorStop(.35,col);cg.addColorStop(1,'#08304a');
 ctx.fillStyle=cg;ctx.beginPath();ctx.moveTo(bx,cy-17*s);ctx.lineTo(bx+9*s,cy);ctx.lineTo(bx,cy+14*s);ctx.lineTo(bx-9*s,cy);ctx.closePath();ctx.fill();ctx.shadowBlur=0;
 ctx.strokeStyle=GOLD2;ctx.lineWidth=1.2*s;ctx.stroke();ctx.strokeStyle='#ffffff88';ctx.beginPath();ctx.moveTo(bx,cy-17*s);ctx.lineTo(bx,cy+14*s);ctx.stroke();
 // 环绕光环
 ctx.strokeStyle=col+'aa';ctx.lineWidth=1.5*s;ctx.beginPath();ctx.ellipse(bx,cy,15*s,5*s,0,now*2,now*2+Math.PI*1.3);ctx.stroke();
 // 车灯条
 ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=8;rr(ctx,bx-w/2+8*s,by-h*.3,w-16*s,3*s,2);ctx.fill();ctx.shadowBlur=0;
 // 轮子（带辐条，随推进转动）
 for(const k of[-.32,.32]){const wx=bx+w*k,wy=by+1*s,r=7.5*s;ctx.fillStyle='#0b0f14';ctx.beginPath();ctx.arc(wx,wy,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle=GOLD;ctx.lineWidth=1.8*s;ctx.stroke();
  ctx.strokeStyle='#a09b8c';ctx.lineWidth=1.1*s;for(let i=0;i<4;i++){const a=spin+i*Math.PI/4;ctx.beginPath();ctx.moveTo(wx-Math.cos(a)*r*.8,wy-Math.sin(a)*r*.8);ctx.lineTo(wx+Math.cos(a)*r*.8,wy+Math.sin(a)*r*.8);ctx.stroke();}
  ctx.fillStyle=GOLD;ctx.beginPath();ctx.arc(wx,wy,1.8*s,0,Math.PI*2);ctx.fill();}
 }
 // 车上人数
 if(p.count&&(p.count[0]||p.count[1])){ctx.font=`700 ${11*s|0}px ${getComputedStyle(document.body).fontFamily}`;ctx.textAlign='center';const txt=p.contested?'⚔':'×'+(p.count[p.push]||0);ctx.lineWidth=3;ctx.strokeStyle=DARK;const ly=has3D?project(p.x,p.y,240).y:by-h-46*s;ctx.strokeText(txt,bx,ly);ctx.fillStyle=GOLD2;ctx.fillText(txt,bx,ly);}
 // 顶部进度条：左=我方基地，右=敌方基地
 const bw=Math.min(260,W*.28),x0=W/2-bw/2,y0=W<600?34:40,t=me===0?p.t:1-p.t;
 ctx.fillStyle=DARK+'dd';rr(ctx,x0-12,y0-6,bw+24,22,3);ctx.fill();ctx.strokeStyle='#785a28';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle='#1e2328';ctx.fillRect(x0,y0+2,bw,6);
 const fill=ctx.createLinearGradient(x0,0,x0+bw,0);if(t>=.5){fill.addColorStop(0,ally+'55');fill.addColorStop(1,ally);ctx.fillStyle=fill;ctx.fillRect(x0+bw*.5,y0+2,bw*(t-.5),6);}else{fill.addColorStop(0,enemy);fill.addColorStop(1,enemy+'55');ctx.fillStyle=fill;ctx.fillRect(x0+bw*t,y0+2,bw*(.5-t),6);}
 for(const k of[.25,.5,.75]){ctx.fillStyle=k===.5?GOLD:'#785a28';ctx.fillRect(x0+bw*k-1,y0-1,2,12);}
 const dia=(x,y,r,c)=>{ctx.fillStyle=c;ctx.strokeStyle=GOLD;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill();ctx.stroke();};
 dia(x0-4,y0+5,6,ally);dia(x0+bw+4,y0+5,6,enemy);
 const cx=x0+bw*t;ctx.shadowColor=col;ctx.shadowBlur=10;dia(cx,y0+5,8,col);ctx.shadowBlur=0;ctx.fillStyle='#ffffffcc';ctx.beginPath();ctx.arc(cx,y0+5,2,0,Math.PI*2);ctx.fill();
 ctx.font=`600 ${W<600?10:12}px ${getComputedStyle(document.body).fontFamily}`;ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.fillStyle=p.contested?'#ffc94d':p.push<0?GOLD2:p.push===me?ally:enemy;
 const lbl=p.contested?'争夺中':p.push<0?'运载目标':p.push===me?'我方推进中':'敌方推进中';ctx.strokeText(lbl,W/2,y0+30);ctx.fillText(lbl,W/2,y0+30);
 ctx.restore();}

// 3D 炮车：原版极地地图攻城小兵模型（CommunityDragon OBJ），推进方决定蓝/红贴图。
const P3={sx:null,sz:null,ring:null,ringMat:null,ringCol:'',root:null,loading:false,mats:null,skin:-1,angle:null,lastX:null,lastY:null};
function loadCart(world){P3.loading=true;const tl=new THREE.TextureLoader(),ol=new OBJLoader();
 const tex=['assets/payload/order_minion_siege_tx_cm.png','assets/payload/order_minion_siege_tx_cm_red.png'].map(u=>{const t=tl.load(u);t.colorSpace=THREE.SRGBColorSpace;t.flipY=true;return t;});
 P3.mats=tex.map(map=>new THREE.MeshBasicMaterial({map}));
 Promise.all(['Cannon_Order_Mat.obj','Minion_Order_Mat.obj'].map(f=>ol.loadAsync('assets/payload/'+f))).then(objs=>{const root=new THREE.Group(),model=new THREE.Group();
  for(const o of objs)o.traverse(m=>{if(m.isMesh){m.material=P3.mats[0];m.renderOrder=1;}});objs.forEach(o=>model.add(o));model.scale.setScalar(2.4);root.add(model);
  P3.root=root;world.add(root);
  const rm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{c:{value:new THREE.Color('#9fe8ff')},t:{value:0}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 c;uniform float t;varying vec2 v;void main(){vec2 q=v*2.-1.;float d=length(q);if(d>1.)discard;float a=atan(q.y,q.x);float edge=smoothstep(.93,.985,d)*(1.-smoothstep(.985,1.,d));float fill=smoothstep(.5,1.,d)*.10;float tick=step(.6,fract(a*3.8197+t*.04))*smoothstep(.86,.9,d)*(1.-smoothstep(.92,.94,d))*.5;gl_FragColor=vec4(c,(edge*.75+fill+tick));}'});
  const ring=new THREE.Mesh(new THREE.PlaneGeometry(2,2),rm);ring.rotation.x=-Math.PI/2;ring.renderOrder=0;P3.ring=ring;P3.ringMat=rm;world.add(ring);}).catch(e=>{console.warn('炮车模型加载失败',e);});}
export function syncPayload3D(originals,game,dt){const p=game.payload,world=originals?.world;if(!world)return false;
 if(!p){if(P3.root)P3.root.visible=false;if(P3.ring)P3.ring.visible=false;return false;}
 if(!P3.root){if(!P3.loading)loadCart(world);return false;}
 const r=P3.root;r.visible=true;const tp=gameToNative(p.x,p.y);if(P3.sx==null||Math.hypot(tp.x-P3.sx,tp.z-P3.sz)>400){P3.sx=tp.x;P3.sz=tp.z;}else{const k=1-Math.exp(-(dt||.016)*8);P3.sx+=(tp.x-P3.sx)*k;P3.sz+=(tp.z-P3.sz)*k;}/* snapshots arrive at tick rate: ease toward them so the cart rolls instead of hopping */const pt={x:P3.sx,z:P3.sz},h=originals.map?.navigation?.height?.(p.x,p.y)??-180;r.position.set(pt.x,h,pt.z);
 if(P3.ring){const e=gameToNative(p.x+p.r,p.y),R=Math.hypot(e.x-pt.x,e.z-pt.z);P3.ring.position.set(pt.x,h+3,pt.z);P3.ring.scale.set(R,R,1);P3.ring.visible=true;const me=game.player?.team??0,col=p.push<0?(p.contested?'#ffc94d':'#9fe8ff'):(p.push===me?'#2fb8ff':'#ff4d5a');if(col!==P3.ringCol){P3.ringCol=col;P3.ringMat.uniforms.c.value.set(col);}P3.ringMat.uniforms.t.value=game.time||0;}
 const skin=p.push===1?1:0;if(skin!==P3.skin){P3.skin=skin;r.traverse(m=>{if(m.isMesh)m.material=P3.mats[skin];});}
 if(P3.lastX!==null){const dx=p.x-P3.lastX,dy=p.y-P3.lastY;if(Math.hypot(dx,dy)>.05){const[ux,uz]=MAP_CONFIG.direction;P3.angle=Math.atan2(dx*ux-dy*uz,dx*uz+dy*ux);}}
 if(P3.angle===null){const tx=p.b.x-p.a.x,ty=p.b.y-p.a.y,[ux,uz]=MAP_CONFIG.direction;P3.angle=Math.atan2(tx*ux-ty*uz,tx*uz+ty*ux);}
 let d=P3.angle-r.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));r.rotation.y+=d*Math.min(1,(dt||.016)*6);
 P3.lastX=p.x;P3.lastY=p.y;return true;}
