// Builds a fully static, serverless copy into dist-offline/ (run after `npm run build`).
import {build} from 'esbuild';import fs from 'node:fs';import path from 'node:path';
const out='dist-offline';fs.rmSync(out,{recursive:true,force:true});fs.cpSync('public',out,{recursive:true});
const strip={name:'strip-query',setup(b){b.onResolve({filter:/^\.\.?\//},a=>({path:path.resolve(a.resolveDir,a.path.split('?')[0])}));}};
const nodeShim={name:'node-shim',setup(b){b.onResolve({filter:/^node:(crypto|module)$/},a=>({path:path.resolve('frontend/offline/node-'+a.path.slice(5)+'.js')}));}};
await build({entryPoints:['frontend/offline/entry.js'],outfile:out+'/game.js',bundle:true,format:'iife',minify:true,plugins:[strip]});
await build({entryPoints:['frontend/offline/worker.js'],outfile:out+'/offline-worker.js',bundle:true,format:'iife',minify:true,platform:'browser',
 banner:{js:'self.process=self.process||{env:{}};'},plugins:[nodeShim,strip]});
let html=fs.readFileSync(out+'/index.html','utf8');
html=html.replace('</head>','<meta name="robots" content="noindex,nofollow"><style>html:not(.hx-net) #onlineRefresh,html:not(.hx-net) #lobbyModeOnline{display:none!important}</style></head>');
fs.writeFileSync(out+'/index.html',html);
fs.writeFileSync(out+'/_headers','/*\n  X-Robots-Tag: noindex, nofollow\n/assets/*\n  Cache-Control: public, max-age=2592000\n/cannon/*\n  Cache-Control: public, max-age=2592000\n');
console.log('offline build ok');
