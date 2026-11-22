// Q版大乱斗2 art style switch: chibi champions (per-frame bone scaling), toon shading + inverted-hull outlines,
// brighter flatter cartoon map. Visual only: no game state, timing or numbers are read or changed here.
// Hooks: models3d.js (materials, template prep, scene lights, overlay), map-brightness.js (map palette).
// ?noq disables the whole style (A/B and perf comparison against plain hx7k2 rendering).
import * as THREE from 'three';
import {gfx} from './gfx-settings.js';

export const Q_ON=!(typeof location!=='undefined'&&/[?&]noq\b/.test(location.search));

/* ---------- toon materials (party toonRamp + boost) ---------- */
let RAMP;
function toonRamp(){if(RAMP)return RAMP;const d=new Uint8Array([90,90,90,255,175,175,175,255,255,255,255,255]);RAMP=new THREE.DataTexture(d,3,1,THREE.RGBAFormat);RAMP.minFilter=RAMP.magFilter=THREE.NearestFilter;RAMP.generateMipmaps=false;RAMP.needsUpdate=true;return RAMP;}
const SAT=1.3,GAIN=1.12;
const CHAMP_SKIP=new Set(['Turret','Nexus','RedTurret','RedNexus','Inhibitor','RedInhibitor','BridgeStatue','Chain','Poro','LargePoro','Viking','Hermit']);
const MONSTERS=new Set(['BaronNashor','ElderDragon','RiftHerald','BlueMelee','RedMelee','BlueCaster','RedCaster','JarvanIVStandard']);
const toonish=name=>Q_ON&&!CHAMP_SKIP.has(name);
// Wraps the material models3d.normalizeMaterial produced. Only plain MeshBasicMaterial (the common case) is swapped;
// Kai'Sa's custom pistol/membrane shaders are kept.
export function qMaterial(name,m){
 if(!toonish(name)||!m?.isMeshBasicMaterial)return m;
 const t=new THREE.MeshToonMaterial({name:m.name,map:m.map,color:0xffffff,gradientMap:toonRamp(),side:m.side,alphaTest:m.alphaTest,depthWrite:true,transparent:false});
 t.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 { float g=dot(diffuseColor.rgb,vec3(.299,.587,.114)); diffuseColor.rgb=max(mix(vec3(g),diffuseColor.rgb,${SAT.toFixed(2)}),0.0)*${GAIN.toFixed(2)}; }`);};
 t.customProgramCacheKey=()=>'qToon1';t.userData.qToon=true;return t;
}
const OUTLINES=new Set();
function outlineMat(src,w){
 const m=new THREE.MeshBasicMaterial({color:0x2a1f2e,side:THREE.BackSide,map:src.map,alphaTest:src.alphaTest||.18,fog:true});
 const u={value:w};m.userData.qOutlineW=u;
 m.onBeforeCompile=s=>{s.uniforms.Q_OW=u;s.vertexShader='uniform float Q_OW;\n'+s.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\n transformed += normalize(objectNormal) * Q_OW;');
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb = diffuse;');};
 m.customProgramCacheKey=()=>'qOutline1';OUTLINES.add(m);return m;
}
// Quality gate: outlines follow the existing 描边 setting (off in 流畅), are skipped at low resolution / low model quality,
// and switch off while a struggling phone has its dynamic render scale pushed down (back on once it recovers).
// They are the only part of the style with a measurable cost (a second skinned draw per big champion mesh).
let gateAt=-1e9,gateOn=null,starved=false;const KEEP_OL=typeof location!=='undefined'&&/[?&]qoutline\b/.test(location.search); // screenshots on slow software GL
export function qFrame(owner){
 if(!Q_ON||!OUTLINES.size)return;const now=performance.now();if(now-gateAt<1000)return;gateAt=now;
 let res='mid';try{res=(localStorage.getItem('aram_quality_locked')&&localStorage.getItem('aram_quality'))||sessionStorage.getItem('aram_quality_auto')||'mid';}catch{}
 const ds=owner?.dynScale??1;if(ds<=.7&&!KEEP_OL)starved=true;else if(ds>=.9)starved=false;
 const g=gfx(),on=!!g.outline&&g.model!=='low'&&res!=='low'&&!starved;
 if(on!==gateOn){gateOn=on;for(const m of OUTLINES)m.visible=on;if(globalThis.__qStats)globalThis.__qStats.outlines=on;}
}

/* ---------- lights for the toon materials (everything else in the scene is unlit MeshBasic) ---------- */
export function qInstallScene(scene){
 if(!Q_ON||!scene||scene.userData.qLights)return;scene.userData.qLights=true;
 scene.add(new THREE.HemisphereLight(0xf2f8ff,0x9a8a6a,2.0));
 const sun=new THREE.DirectionalLight(0xfff2da,2.1);sun.position.set(-.35,1,.55);scene.add(sun);scene.add(sun.target);
}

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
function applyChibi(st,P){const sv=st.saved;sv.length=0;for(const op of st.rig.ops){const b=op.b;sv.push(b,b.position.x,b.position.y,b.position.z,b.scale.x,b.scale.y,b.scale.z);}
 for(const op of st.rig.ops){const b=op.b;if(op.pos)b.position.multiplyScalar(P[op.pos]);else b.scale.multiplyScalar(typeof op.scale==='number'?op.scale:P[op.scale]);}}
function restoreChibi(st){const s=st.saved;for(let i=0;i<s.length;i+=7){const b=s[i];b.position.set(s[i+1],s[i+2],s[i+3]);b.scale.set(s[i+4],s[i+5],s[i+6]);}s.length=0;}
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
 const b0=measure(scene,rig),st={rig,saved:[]};applyChibi(st,P);const b1=measure(scene,rig);restoreChibi(st);scene.updateMatrixWorld(true);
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
  const st=root.__qChibi??=(()=>{const rig=buildRig(root,name);return rig.ok?{rig,saved:[],P:PARAMS.get(name)||{...DEF,...CHIBI_P[name]}}:null;})();
  if(!st)return orig.call(this,dt);
  restoreChibi(st);const r=orig.call(this,dt);applyChibi(st,st.P);return r;
 };
}

/* ---------- map palette: brighter, more saturated, flatter (lifted shadows + banded baked light) ---------- */
// qMapP = (saturation, gain, band strength, shadow lift); shared by every map material, tweakable live via globalThis.__qMapP.
const QMAP={value:new THREE.Vector4(1.5,1.42,.65,.12)};if(Q_ON)globalThis.__qMapP=QMAP.value;
export const Q_MAP_KEY=Q_ON?'|q-map-2':'';
export const Q_MAP_GLSL=Q_ON?`{ vec3 c=gl_FragColor.rgb; float l=dot(c,vec3(.299,.587,.114));
 c=max(mix(vec3(l),c,qMapP.x),0.0);
 float b=l*4.0, lb=(floor(b)+smoothstep(.35,.65,fract(b)))/4.0; c*=mix(1.0,clamp(lb/max(l,.02),.6,1.6),qMapP.z);
 c=1.0-(1.0-c*qMapP.y)*(1.0-qMapP.w); gl_FragColor.rgb=c; }
`:'';
export function qMapUniforms(shader){if(!Q_ON)return;shader.uniforms.qMapP=QMAP;shader.fragmentShader='uniform vec4 qMapP;\n'+shader.fragmentShader;}
