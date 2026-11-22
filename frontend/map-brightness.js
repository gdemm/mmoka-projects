import {Q_MAP_GLSL,Q_MAP_KEY,qMapUniforms} from './q-style.js';
// Display-space map brightness; deliberately does not change HUD/champion rendering.
export function brightenMapMaterial(material){
 if(!material||material.userData.mapBrightness===1.45)return material;
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){compile?.call(this,shader,renderer);const marker='#include <premultiplied_alpha_fragment>';if(!shader.fragmentShader.includes(marker))throw new Error('Unsupported map brightness shader');shader.fragmentShader=shader.fragmentShader.replace(marker,'gl_FragColor.rgb *= 1.45;\n'+Q_MAP_GLSL+marker);qMapUniforms(shader);};
 material.customProgramCacheKey=()=>key+'|map-brightness-1.45'+Q_MAP_KEY;material.userData.mapBrightness=1.45;material.needsUpdate=true;return material;
}
