import {build} from 'esbuild';import fs from 'node:fs';import path from 'node:path';
await build({entryPoints:['frontend/game.js'],outfile:'public/game.js',bundle:true,format:'iife',minify:true,metafile:true,plugins:[{name:'strip-query',setup(b){b.onResolve({filter:/^\.\.?\//},a=>({path:path.resolve(a.resolveDir,a.path.split('?')[0])}));}}]});
fs.copyFileSync('frontend/network-config.js','public/network-config.js');
for(const name of fs.readdirSync('frontend'))if(name.endsWith('.css'))fs.copyFileSync('frontend/'+name,'public/'+name);
let html=fs.readFileSync('frontend/index.html','utf8').replace(/<script type="importmap">[\s\S]*?<\/script>/,'').replace(/<script type="module" src="game.js[^\"]*"><\/script>/,'<script defer src="game.js"></script>');
html=html.replaceAll('嚎哭深渊 · 海克斯大乱斗','ARAM Classic Eight');html=html.replace('反馈群535515721','八角色联机版').replace('</head>','<style>#start,#lobbyModeLocal{display:none!important}</style></head>');fs.writeFileSync('public/index.html',html);
