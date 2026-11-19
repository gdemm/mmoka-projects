// 画面设置 (Wild Rift style): preset + resolution / effects / shadow / texture / model / outline / fps / damage numbers. Stored in localStorage.
const K='hx_gfx';let cache=null;
const PRESETS={
 smooth:{res:'low',fx:'low',shadow:'off',tex:'low',model:'low',outline:false},
 balanced:{res:'mid',fx:'mid',shadow:'mid',tex:'mid',model:'mid',outline:true},
 hd:{res:'high',fx:'high',shadow:'high',tex:'high',model:'high',outline:true}};
const LMH=['low','mid','high'];
function read(){try{return JSON.parse(localStorage.getItem(K)||'null')||{};}catch{return {};}}
export function gfx(){if(cache)return cache;const s=read();const base=PRESETS[s.preset]||PRESETS.balanced;
 cache={preset:s.preset||'',fx:LMH.includes(s.fx)?s.fx:base.fx,
  shadow:['off','mid','high'].includes(s.shadow)?s.shadow:base.shadow,
  tex:LMH.includes(s.tex)?s.tex:base.tex,model:LMH.includes(s.model)?s.model:base.model,
  outline:typeof s.outline==='boolean'?s.outline:base.outline,
  fps:[30,60,90,120].includes(s.fps)?s.fps:60,dmg:s.dmg!==false};return cache;}
export function setGfx(patch){const s={...gfx(),...patch};if(patch.preset&&PRESETS[patch.preset]){const {res,...rest}=PRESETS[patch.preset];Object.assign(s,rest);}localStorage.setItem(K,JSON.stringify(s));cache=null;return gfx();}
export function presetRes(p){return PRESETS[p]?.res;}
// any field that differs from a preset -> 'custom'
export function matchPreset(res,g){if(typeof g==='string')g={...gfx(),fx:g};for(const [k,v] of Object.entries(PRESETS))if(v.res===res&&v.fx===g.fx&&v.shadow===g.shadow&&v.tex===g.tex&&v.model===g.model&&v.outline===g.outline)return k;return 'custom';}
export const fxScale=()=>({low:.55,mid:1,high:1.5})[gfx().fx]||1;
// 模型: skinned-animation update rate for units other than your own hero (seconds between mixer steps).
export const animInterval=minion=>{const m=gfx().model;return minion?(m==='low'?1/12:m==='high'?1/30:1/20):(m==='low'?1/20:m==='high'?0:1/30);};
// 纹理: max edge for character/tower textures (applied when a model loads) and anisotropic filtering.
export const texMaxEdge=()=>({low:512,mid:1024,high:0})[gfx().tex];
export const texAniso=touch=>({low:1,mid:touch?2:8,high:touch?4:8})[gfx().tex];
