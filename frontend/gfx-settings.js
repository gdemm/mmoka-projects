// 画面设置 (Wild Rift style): preset + resolution / effects / 60FPS / damage numbers. Stored in localStorage.
const K='hx_gfx';let cache=null;
const PRESETS={smooth:{res:'low',fx:'low'},balanced:{res:'mid',fx:'mid'},hd:{res:'high',fx:'high'}};
function read(){try{return JSON.parse(localStorage.getItem(K)||'null')||{};}catch{return {};}}
export function gfx(){if(cache)return cache;const s=read();cache={preset:s.preset||'',fx:s.fx||'mid',fps:[30,60,90,120].includes(s.fps)?s.fps:60,dmg:s.dmg!==false};return cache;}
export function setGfx(patch){const s={...gfx(),...patch};if(patch.preset&&PRESETS[patch.preset])Object.assign(s,{fx:PRESETS[patch.preset].fx});localStorage.setItem(K,JSON.stringify(s));cache=null;return gfx();}
export function presetRes(p){return PRESETS[p]?.res;}
export function matchPreset(res,fx){for(const [k,v] of Object.entries(PRESETS))if(v.res===res&&v.fx===fx)return k;return 'custom';}
export const fxScale=()=>({low:.55,mid:1,high:1.5})[gfx().fx]||1;
