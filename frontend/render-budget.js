import {fxScale,animInterval} from './gfx-settings.js';
export function animationStep(record,dt,{visible,local=false,minion=false,changed=false}){
 if(!visible){record.animationDebt=0;record.wasOnscreen=false;return null;}
 const enter=record.wasOnscreen===false;record.wasOnscreen=true;
 record.animationDebt=Math.min(.25,(record.animationDebt||0)+Math.max(0,dt));
 const interval=local?0:animInterval(minion);
 if(!changed&&!enter&&record.animationDebt+1e-8<interval)return null;
 const step=record.animationDebt;record.animationDebt=0;return step;
}
const TOUCH=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
// phones: teamfight VFX overdraw was the GPU bottleneck (10+ heroes -> ~10-15fps), so touch gets a tighter cosmetic budget
export function cosmeticLimit(heroCount){if(TOUCH)return Math.round((heroCount>=10?200:300)*fxScale());return heroCount>=18?260:heroCount>=10?340:480;}
export function cosmeticEmitter(e,host){const primitive=e.primitive?.__type||'';return !host.signal&&!host.relic&&!host.ground&&!host.seedParticles&&!host.follow?.native&&!host.follow?.basic&&!e.isSingleParticle&&!/Beam|Ray|Trail/.test(primitive);}
