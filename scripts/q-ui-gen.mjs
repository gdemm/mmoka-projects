// Expands scripts/q-ui.src.css -> frontend/q-ui.css. "Q " at a selector start becomes a high-specificity root guard
// (html.q-ui:not(#_#_#_)) so the skin wins over the id-heavy inline <style> blocks without touching their source.
import fs from 'node:fs';
const P='html.q-ui:not(#_#_#_) ';
let s=fs.readFileSync('scripts/q-ui.src.css','utf8');
s=s.replace(/(^|[,{}\n])\s*Q (?=[^{}]*[{,])/g,(m,a)=>a+P);
fs.writeFileSync('frontend/q-ui.css',s.replace(/\n{2,}/g,'\n'));console.log('q-ui.css',s.length);
