// Q版大乱斗2 map details: twinkling snow sparkles on the walkable ground + light cartoon snowfall around the camera.
// Visual only (no game state). ?noq disables it (Q_ON false). Kept cheap on purpose:
//  - 2 draw calls total (one THREE.Points each), no per-frame CPU work besides two uniforms;
//  - all motion (twinkle, fall, sway, wrap-around) runs in the vertex shader;
//  - tiny additive point sprites, no depth writes, fog off; snowfall is skipped at 特效 low and on 流畅.
import * as THREE from 'three';
import {Q_ON} from './q-style.js';
import {gfx} from './gfx-settings.js';
import {gameToNative} from './original-map.js';

const U={qT:{value:0},qFocus:{value:new THREE.Vector3()},qPx:{value:1}};
let built=null;

function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}

function sparkles(nav){
 const N=260,pos=[],aux=[],r=rng(12345);
 for(let tries=0;pos.length<N*3&&tries<20000;tries++){
  const x=r()*3200,y=r()*3200-1600;if(!nav.canWalk(x,y))continue;
  const p=gameToNative(x,y);pos.push(p.x,nav.height(x,y)+6,p.z);aux.push(r()*6.283,.6+r()*1.4,.6+r()*.8);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('aux',new THREE.Float32BufferAttribute(aux,3));
 const m=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aux;uniform float qT;uniform float qPx;varying float vA;
  void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;
   float tw=pow(max(0.0,sin(qT*aux.y+aux.x)),6.0);vA=tw;
   gl_PointSize=tw<.02?0.0:min(qPx*aux.z*(10.0+14.0*tw)*(2600.0/-mv.z),28.0*qPx);}`,
  fragmentShader:`varying float vA;
  void main(){vec2 d=abs(gl_PointCoord-.5)*2.0;float s=max(1.0-d.x*7.0-d.y*1.2,0.0)+max(1.0-d.y*7.0-d.x*1.2,0.0)+max(1.0-length(d)*2.2,0.0);
   s=min(s,1.0)*vA;if(s<.02)discard;gl_FragColor=vec4(vec3(.85,.93,1.0)*s,1.0);}`});
 const pts=new THREE.Points(g,m);pts.frustumCulled=false;pts.name='qSparkles';pts.renderOrder=5;return pts;
}

function snowfall(){
 const N=170,pos=[],r=rng(777);for(let i=0;i<N;i++)pos.push(r(),r(),r());
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 const m=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,
  vertexShader:`uniform float qT;uniform float qPx;uniform vec3 qFocus;varying float vA;
  void main(){vec3 box=vec3(5200.0,1800.0,4200.0);float sp=.06+.05*position.x;
   vec3 p=position*box;p.y=box.y*(1.0-fract(position.y+qT*sp));
   p.x+=sin(qT*.8+position.z*31.0)*60.0;p.z+=cos(qT*.6+position.x*17.0)*40.0;
   p.xz=qFocus.xz+mod(p.xz-qFocus.xz+box.xz*.5,box.xz)-box.xz*.5;p.y+=qFocus.y;
   vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
   float h=p.y-qFocus.y;vA=smoothstep(0.0,250.0,h)*(1.0-smoothstep(box.y-350.0,box.y,h));gl_PointSize=min(qPx*(5.0+5.0*position.z)*(2600.0/-mv.z),12.0*qPx);}`,
  fragmentShader:`varying float vA;
  void main(){float d=length(gl_PointCoord-.5)*2.0;float a=(1.0-smoothstep(.55,1.0,d))*.85*vA;if(a<.02)discard;
   gl_FragColor=vec4(mix(vec3(.80,.88,1.0),vec3(1.0),1.0-d),a);}`});
 const pts=new THREE.Points(g,m);pts.frustumCulled=false;pts.name='qSnowfall';pts.renderOrder=6;return pts;
}

// Called once from models3d after the map is loaded (map.navigation ready). parent = the native-space world group.
export function qMapDecor(owner){
 if(!Q_ON||built||!owner?.map?.navigation)return;
 /* brush (草丛) is a big white blob in the Q palette and hides heroes: make it see-through. */
 owner.world.traverse(o=>{const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m?.userData?.hxGrass&&!m.userData.qFaded){m.transparent=true;m.opacity=.45;m.depthWrite=false;m.userData.qFaded=true;m.needsUpdate=true;}});
 /* phones: point sprites near the camera were huge (no depth test) and blew the fill budget (17fps on device); skip both there. */
 if(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches){built={};return;}
 built={spark:sparkles(owner.map.navigation),snow:snowfall()};
 owner.world.add(built.spark);owner.world.add(built.snow);
}
// Per frame: time, camera ground focus (native space), pixel ratio; snowfall follows the 特效 setting.
export function qMapFrame(owner,dt,cam){
 if(!built?.snow)return;U.qT.value=(U.qT.value+dt)%3600;U.qPx.value=owner.renderer.getPixelRatio();
 if(cam){const p=gameToNative(cam.x,cam.y);U.qFocus.value.set(p.x,owner.map.navigation.height(cam.x,cam.y),p.z);}
 built.snow.visible=gfx().fx!=='low';
}
