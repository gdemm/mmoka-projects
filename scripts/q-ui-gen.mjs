// Expands scripts/q-ui.src.css -> frontend/q-ui.css. "Q " at a selector start becomes a high-specificity root guard
// (html.q-ui:not(#_#_#_)) so the skin wins over the id-heavy inline <style> blocks without touching their source.
// Also appends the per-hero Q art rules: chibi renders in public/assets/q/<Hero>-full.webp (body) and -head.webp (face),
// made once by /workspace/work/hxq2_portrait (q-style toon/chibi/outline render of each champion model).
import fs from 'node:fs';
const P='html.q-ui:not(#_#_#_) ';
const HEROES=['Ahri','Ashe','Ezreal','Garen','Jinx','Lux','Sett','Teemo','Yasuo'];
let s=fs.readFileSync('scripts/q-ui.src.css','utf8');
s+='\n/* ---------- generated: per-hero Q art ---------- */\n';
for(const h of HEROES){
 const full=`url(assets/q/${h}-full.webp)`,head=`url(assets/q/${h}-head.webp)`;
 // champion select big art + hero cards (img src swap via CSS content, no JS)
 s+=`Q #lobby #selectedArt[src$="/${h}-loading.jpg"],Q #lobby #selectedArt[src="assets/${h}-loading.jpg"]{content:${full}}\n`;
 s+=`Q #lobby .hero-card img[src="assets/${h}-loading.jpg"],Q #lobby .hero-card img[src$="/${h}-loading.jpg"]{content:${head}}\n`;
 s+=`Q #lobby .hero-card[data-hero="${h}"]{--hs-icon:${head}!important}\n`;
 // login art (inline --hxl-bg names the hero)
 s+=`Q #hxLogin .hxl-art[style*="${h}-loading"]{--q-art-full:${full}}\n`;
 // loading screen + anywhere keyed on the selected hero (html[data-q-hero], set by q-ui.js)
 s+=`html.q-ui[data-q-hero="${h}"]{--q-art-full:${full};--q-art-head:${head}}\n`;
}
// mode select art follows the chosen mode like the original splash did
s+=`Q #lobby #hxModes #hxArt{--q-art-full:url(assets/q/Jinx-full.webp)}\nQ #lobby #hxModes[data-g="cart"] #hxArt{--q-art-full:url(assets/q/Garen-full.webp)}\nQ #lobby #hxModes[data-g="aram"] #hxArt{--q-art-full:url(assets/q/Lux-full.webp)}\n`;
s=s.replace(/(^|[,{}\n])\s*Q (?=[^{}]*[{,])/g,(m,a)=>a+P);
fs.writeFileSync('frontend/q-ui.css',s.replace(/\n{2,}/g,'\n'));console.log('q-ui.css',s.length);
