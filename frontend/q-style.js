// Q版大乱斗2 art style switch: chibi champions (per-frame bone scaling), toon shading + inverted-hull outlines,
// brighter flatter cartoon map. Visual only: no game state, timing or numbers are read or changed here.
// Hooks: models3d.js (materials, template prep, scene lights, overlay), map-brightness.js (map palette).
// ?noq disables the whole style (A/B and perf comparison against plain hx7k2 rendering).
import * as THREE from 'three';
import {gfx} from './gfx-settings.js';

export const Q_ON=!(typeof location!=='undefined'&&/[?&]noq\b/.test(location.search));

/* ---------- toon materials ---------- */
// perf (2026-11-22): the toon look used to be MeshToonMaterial + a hemisphere and a directional light in the scene. Every
// champion fragment then ran three's full lights loop. It is now a MeshBasicMaterial with the same lighting baked into the
// shader as constants (same hemisphere/sun colours and intensities, same 3-step ramp 90/175/255, same /PI Lambert), so the
// image is unchanged but there are no scene lights, no light uniforms and a much shorter fragment shader.
const SAT=1.3,GAIN=1.12;
const CHAMP_SKIP=new Set(['Turret','Nexus','RedTurret','RedNexus','Inhibitor','RedInhibitor','BridgeStatue','Chain','Poro','LargePoro','Viking','Hermit']);
const MONSTERS=new Set(['BaronNashor','ElderDragon','RiftHerald','BlueMelee','RedMelee','BlueCaster','RedCaster','JarvanIVStandard']);
const toonish=name=>Q_ON&&!CHAMP_SKIP.has(name);
const v3=(c,k)=>`vec3(${(c.r*k).toFixed(4)},${(c.g*k).toFixed(4)},${(c.b*k).toFixed(4)})`;
// Rim ink: a cheap stand-in for the outline hulls (one dot product per champion fragment instead of a second skinned draw of
// every big mesh). qFrame switches between them: hulls where the GPU has headroom, rim ink on phones / when struggling.
export const Q_RIM={value:0};
let TOON_GLSL;
function toonGlsl(){if(TOON_GLSL)return TOON_GLSL;
 const sky=new THREE.Color(0xf2f8ff),gnd=new THREE.Color(0x9a8a6a),sun=new THREE.Color(0xfff2da),d=new THREE.Vector3(-.35,1,.55).normalize(),k=1/Math.PI;
 return TOON_GLSL=`{ vec3 qn=normalize(qVN);
 #ifdef DOUBLE_SIDED
 qn*=gl_FrontFacing?1.0:-1.0;
 #endif
 float qh=qn.y*.5+.5; float qd=dot(qn,vec3(${d.x.toFixed(4)},${d.y.toFixed(4)},${d.z.toFixed(4)}))*.5+.5;
 float qr=qd<.33333?.35294:(qd<.66667?.68627:1.0);
 if(qRim>0.0){ float qf=abs(dot(qn,normalize(qVV))); reflectedLight.indirectDiffuse=mix(vec3(.025,.016,.03),vec3(1.0),mix(1.0,smoothstep(.16,.30,qf),qRim)); } else reflectedLight.indirectDiffuse=vec3(1.0);
 reflectedLight.indirectDiffuse*=mix(${v3(gnd,2.0*k)},${v3(sky,2.0*k)},qh)+qr*${v3(sun,2.1*k)}; }
`;}
// Wraps the material models3d.normalizeMaterial produced. Only plain MeshBasicMaterial (the common case) is swapped;
// Kai'Sa's custom pistol/membrane shaders are kept.
export function qMaterial(name,m){
 if(!toonish(name)||!m?.isMeshBasicMaterial)return m;
 const t=new THREE.MeshBasicMaterial({name:m.name,map:m.map,color:0xffffff,side:m.side,alphaTest:m.alphaTest,depthWrite:true,transparent:false});
 t.onBeforeCompile=s=>{
  s.uniforms.qRim=Q_RIM;
  s.vertexShader='varying vec3 qVN;varying vec3 qVV;\n'+s.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
 qVV=cameraPosition-(modelMatrix*vec4(transformed,1.0)).xyz;
 #ifdef USE_SKINNING
 qVN=mat3(modelMatrix)*objectNormal;
 #else
 qVN=mat3(modelMatrix)*normal;
 #endif`);
  s.fragmentShader='varying vec3 qVN;varying vec3 qVV;uniform float qRim;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 { float g=dot(diffuseColor.rgb,vec3(.299,.587,.114)); diffuseColor.rgb=max(mix(vec3(g),diffuseColor.rgb,${SAT.toFixed(2)}),0.0)*${GAIN.toFixed(2)}; }`)
   .replace('#include <aomap_fragment>',toonGlsl());};
 t.customProgramCacheKey=()=>'qToon2';t.userData.qToon=true;return t;
}
const OUTLINES=new Set();
function outlineMat(src,w){
 const m=new THREE.MeshBasicMaterial({color:0x2a1f2e,side:THREE.BackSide,map:src.map,alphaTest:src.alphaTest||.18,fog:true});
 const u={value:w};m.userData.qOutlineW=u;
 m.onBeforeCompile=s=>{s.uniforms.Q_OW=u;s.vertexShader='uniform float Q_OW;\n'+s.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\n transformed += normalize(objectNormal) * Q_OW;');
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb = diffuse;');};
 m.customProgramCacheKey=()=>'qOutline1';OUTLINES.add(m);return m;
}
// Quality gate. Outlines follow the existing 描边 setting (off in 流畅 = no ink at all). With it on there are two looks:
//  - hulls (inverted-hull second draw of each big champion mesh): desktop, or a phone on 高 resolution that keeps up;
//  - rim ink (Q_RIM, in the toon shader, no extra draws): phones by default, low model/resolution quality, and while a struggling
//    device has its dynamic render scale pushed down (back to hulls once it recovers, where hulls are allowed).
// Measured on 10 champions: hulls double champion triangles (118k -> 235k) and add 14 draws; rim ink adds neither.
let gateAt=-1e9,gateKey='',starved=false;const KEEP_OL=typeof location!=='undefined'&&/[?&]qoutline\b/.test(location.search); // screenshots on slow software GL
const COARSE=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
export function qFrame(owner){
 if(!Q_ON)return;const now=performance.now();if(now-gateAt<1000)return;gateAt=now;
 let res='mid';try{res=(localStorage.getItem('aram_quality_locked')&&localStorage.getItem('aram_quality'))||sessionStorage.getItem('aram_quality_auto')||'mid';}catch{}
 const ds=owner?.dynScale??1;if(ds<=.7)starved=true;else if(ds>=.9)starved=false;
 const g=gfx(),ink=!!g.outline;
 const hull=ink&&(KEEP_OL||(g.model!=='low'&&res!=='low'&&!starved&&(!COARSE||res==='high')));
 const key=(hull?'h':'')+(ink&&!hull?'r':'');if(key===gateKey)return;gateKey=key;
 for(const m of OUTLINES)m.visible=hull;Q_RIM.value=ink&&!hull?1:0;
 if(globalThis.__qStats){globalThis.__qStats.outlines=hull;globalThis.__qStats.rim=Q_RIM.value;}
}

/* ---------- scene hook ---------- */
// Kept as the hook models3d calls; the lighting now lives in the toon shader itself (see toonGlsl), so nothing is added.
export function qInstallScene(scene){if(!Q_ON)return;scene.background?.set?.(0x4a5aa8);scene.fog?.color?.set?.(0x4a5aa8);}

/* ---------- chibi rig (from /workspace/work/chibi prototype) ---------- */
const DEF={head:2.0,spine:.66,leg:.6,arm:.74,hand:1.2,neck:.5,weapon:1,clav:.88};
const CHIBI_P={
 Ahri:{head:2.0,extra:[[/^Tail_Master$/,.65]]},Ashe:{weapon:.82},Garen:{head:2.1,weapon:.75,clav:.82},Sett:{head:2.1,clav:.82},
 Yasuo:{head:1.85,weapon:.75},Yone:{head:1.85,weapon:.75},Teemo:{head:1.3,spine:.85,leg:.8,arm:.9,hand:1.1,neck:.8,clav:1,k:1},
 Veigar:{head:1.35,spine:.85,leg:.8,arm:.9,hand:1.1,neck:.8,clav:1,k:1},
};
const HEIGHT_K=.9;            // chibi height relative to the original model (health bars keep their original anchor)
const OUTLINE_MIN_TRIS=1200;  // smaller pieces (buckles, tassels) get no hull: invisible at game distance, still a draw call
const OUTLINE_NATIVE=3.0;     // outline thickness in native map units (~1.5% of a 200-unit champion; the prototype used 0.014 m on 1.45 m, a touch thicker here for the far game camera)
const WEAPON_RE=/^(weapon|weapon_b|sword|bow_01|rocket_launcher|minigun)$/i;
const isBone=o=>o&&o.isBone;
function find(model,re){let f=null;model.traverse(o=>{if(!f&&o.isBone&&re.test(o.name))f=o;});return f;}
function findAll(model,re){const a=[];model.traverse(o=>{if(o.isBone&&re.test(o.name))a.push(o);});return a;}
function ancestors(b){const a=[];for(let p=b;isBone(p);p=p.parent)a.push(p);return a;}
function commonAncestor(a,b){const A=new Set(ancestors(a));for(let p=b;isBone(p);p=p.parent)if(A.has(p))return p;return null;}
function pathBelow(b,top){const r=[];for(let p=b;isBone(p)&&p!==top;p=p.parent)r.push(p);return r;}
function buildRig(model,name){
 const head=find(model,/^head$/i),neck=find(model,/^neck$/i),feet=findAll(model,/^[LR]_foot$/i),hands=findAll(model,/^[LR]_hand$/i),ops=[];
 if(!head||feet.length<2)return {ops,ok:false};
 const hub=commonAncestor(head,feet[0]); // null on split rigs (Yasuo Root_Upper/Root_Lower): paths then run to the top bone
 for(const b of pathBelow(head,hub)){if(b===head||b===neck||/^root/i.test(b.name))continue;ops.push({b,pos:'spine'});}
 if(neck)ops.push({b:head,pos:'neck'});ops.push({b:head,scale:'head'});
 for(const f of feet){const p=pathBelow(f,hub),hi=p.findIndex(b=>/hip|thigh/i.test(b.name));for(const b of hi>=0?p.slice(0,hi):p.slice(0,-1))ops.push({b,pos:'leg'});}
 for(const h of hands){ops.push({b:h,scale:'hand'});for(let p=h;isBone(p);p=p.parent){ops.push({b:p,pos:'arm'});if(/elbow|forearm/i.test(p.name))break;}}
 {let cl=findAll(model,/clavicle/i);if(!cl.length)cl=findAll(model,/^[LR]_shoulder$/i);for(const b of cl)ops.push({b,scale:'clav'});}
 for(const w of findAll(model,WEAPON_RE))ops.push({b:w,scale:'weapon'});
 for(const [re,k] of (CHIBI_P[name]||{}).extra||[])for(const b of findAll(model,re))ops.push({b,scale:k});
 // de-duplicate (a bone can be reached twice, e.g. a hand that is also a weapon bone): keep the first op of each kind
 const seen=new Set();return {ops:ops.filter(o=>{const k=o.b.uuid+(o.pos?'p':'s');if(seen.has(k))return false;seen.add(k);return true;}),ok:true,head,feet};
}
// Saved bone pose lives in one preallocated Float64Array per clone (no per-frame allocation / boxed pushes).
function applyChibi(st,P){const ops=st.rig.ops,n=ops.length,sv=st.sv&&st.sv.length===n*6?st.sv:(st.sv=new Float64Array(n*6));
 for(let i=0,j=0;i<n;i++,j+=6){const b=ops[i].b,p=b.position,c=b.scale;sv[j]=p.x;sv[j+1]=p.y;sv[j+2]=p.z;sv[j+3]=c.x;sv[j+4]=c.y;sv[j+5]=c.z;}
 if(!st.k){st.k=new Float64Array(n);st.isPos=new Uint8Array(n);for(let i=0;i<n;i++){const op=ops[i];st.isPos[i]=op.pos?1:0;st.k[i]=op.pos?P[op.pos]:(typeof op.scale==='number'?op.scale:P[op.scale]);}}
 const k=st.k,ip=st.isPos;for(let i=0;i<n;i++){const b=ops[i].b;if(ip[i])b.position.multiplyScalar(k[i]);else b.scale.multiplyScalar(k[i]);}
 st.saved=true;}
function restoreChibi(st){if(!st.saved)return;st.saved=false;const ops=st.rig.ops,sv=st.sv;
 for(let i=ops.length-1,j=i*6;i>=0;i--,j-=6){const b=ops[i].b;b.position.set(sv[j],sv[j+1],sv[j+2]);b.scale.set(sv[j+3],sv[j+4],sv[j+5]);}}
function measure(model,rig){
 const box=new THREE.Box3(),v=new THREE.Vector3();let lo=Infinity,hi=-Infinity;const headSet=new Set(),footSet=new Set();
 rig.head.traverse(b=>b.isBone&&headSet.add(b));for(const f of rig.feet)f.traverse(b=>b.isBone&&footSet.add(b));
 model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isSkinnedMesh||!o.visible||o.userData.qOutline)return;const si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight,n=o.geometry.attributes.position.count;if(!si||!sw)return;
  o.skeleton.update();
  for(let i=0;i<n;i++){let best=0,bw=-1;for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w>bw){bw=w;best=si.getComponent(i,k);}}
   o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);box.expandByPoint(v);const bone=o.skeleton.bones[best];if(footSet.has(bone))lo=Math.min(lo,v.y);if(headSet.has(bone))hi=Math.max(hi,v.y);}});
 if(isFinite(lo))box.min.y=lo;if(isFinite(hi))box.max.y=hi;return box;
}
const PARAMS=new Map();
const STATS=globalThis.__qStats={chibi:[],plain:[]};
// Called once per template in models3d.loadTemplate while the scene is posed in idle (t=.3), before stopAllAction.
// Inserts one group under the scene root that scales/grounds the chibi body, tags the scene for the per-frame bone pass and
// adds outline hulls. Every clone (units, ghosts, lobby preview, overlays) inherits all of it through SkeletonUtils.clone.
export function qPrepareTemplate(name,scene){
 if(!Q_ON||CHAMP_SKIP.has(name))return;
 scene.traverse(o=>{if(o.isMesh&&o.material?.userData?.qToon&&!o.geometry.attributes.normal)o.geometry.computeVertexNormals();});
 if(MONSTERS.has(name))return;
 const rig=buildRig(scene,name);if(!rig.ok){STATS.plain.push(name);return;}
 const P={...DEF,...CHIBI_P[name]};PARAMS.set(name,P);
 const b0=measure(scene,rig),st={rig,saved:false};applyChibi(st,P);const b1=measure(scene,rig);restoreChibi(st);scene.updateMatrixWorld(true);
 const h0=b0.max.y-b0.min.y,h1=b1.max.y-b1.min.y;if(!(h0>0&&h1>0)){STATS.plain.push(name+':h'+h0+'/'+h1);return;}
 const k=(P.k??HEIGHT_K)*h0/h1,g=new THREE.Group();g.name='qChibiRoot';
 for(const c of [...scene.children])g.add(c);scene.add(g);g.scale.setScalar(k);g.position.y=b0.min.y-k*b1.min.y;
 scene.userData.qChibi=name;scene.updateMatrixWorld(true);STATS.chibi.push(name+':'+k.toFixed(2));
 const ws=new THREE.Vector3(),hulls=[];
 scene.traverse(o=>{if(!o.isSkinnedMesh||!o.visible||o.userData.qOutline||!o.material?.userData?.qToon||!o.geometry.attributes.normal)return;
  if((o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3<OUTLINE_MIN_TRIS)return;
  o.getWorldScale(ws);const s=Math.max(1e-4,(Math.abs(ws.x)+Math.abs(ws.y)+Math.abs(ws.z))/3);hulls.push([o,OUTLINE_NATIVE/s]);});
 for(const [o,w] of hulls){const ol=new THREE.SkinnedMesh(o.geometry,outlineMat(o.material,w));ol.name=o.name+'_qOutline';ol.userData.qOutline=true;ol.frustumCulled=false;ol.castShadow=ol.receiveShadow=false;
  o.add(ol);ol.bind(o.skeleton,o.bindMatrix);}
}

/* ---------- per-frame chibi pass: restore -> mixer.update -> apply, for every mixer whose root is a chibi clone ---------- */
if(Q_ON&&!THREE.AnimationMixer.prototype.__qPatched){
 const orig=THREE.AnimationMixer.prototype.update;THREE.AnimationMixer.prototype.__qPatched=true;
 THREE.AnimationMixer.prototype.update=function(dt){
  const root=this._root,name=root?.userData?.qChibi;if(!name)return orig.call(this,dt);
  const st=root.__qChibi??=(()=>{const rig=buildRig(root,name);return rig.ok?{rig,saved:false,P:PARAMS.get(name)||{...DEF,...CHIBI_P[name]}}:null;})();
  if(!st)return orig.call(this,dt);
  restoreChibi(st);const r=orig.call(this,dt);applyChibi(st,st.P);return r;
 };
}

/* ---------- map palette: brighter, more saturated, flatter (lifted shadows + banded baked light) ---------- */
// qMapP = (saturation, gain, band strength, shadow lift); shared by every map material, tweakable live via globalThis.__qMapP.
const QMAP={value:new THREE.Vector4(1.5,1.42,.65,.12)};if(Q_ON)globalThis.__qMapP=QMAP.value;
export const Q_MAP_KEY=Q_ON?'|q-map-3':'';
export const Q_MAP_GLSL=Q_ON?`{ vec3 c=gl_FragColor.rgb; float l=dot(c,vec3(.299,.587,.114));
 c=max(mix(vec3(l),c,qMapP.x),0.0);
 float b=l*4.0, lb=(floor(b)+smoothstep(.35,.65,fract(b)))/4.0; c*=mix(1.0,clamp(lb/max(l,.02),.6,1.6),qMapP.z);
 c=1.0-(1.0-c*qMapP.y)*(1.0-qMapP.w);
 float mx=max(c.r,max(c.g,c.b)),sat=mx-min(c.r,min(c.g,c.b)),sn=smoothstep(.55,.9,mx)*(1.0-smoothstep(.12,.35,sat));
 c=mix(c,c*vec3(.93,.98,1.06)+vec3(.035,.025,.07),sn);
 c+=vec3(.05,.0,.09)*(1.0-smoothstep(.0,.45,mx));
 gl_FragColor.rgb=c; }
`:'';
export function qMapUniforms(shader){if(!Q_ON)return;shader.uniforms.qMapP=QMAP;shader.fragmentShader='uniform vec4 qMapP;\n'+shader.fragmentShader;}
