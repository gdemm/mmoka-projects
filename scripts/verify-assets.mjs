import fs from 'node:fs';import crypto from 'node:crypto';
const rows=JSON.parse(fs.readFileSync(new URL('../ASSETS.sha256.json',import.meta.url)));const root=new URL('../',import.meta.url);let failures=[];
for(const r of rows){try{const b=fs.readFileSync(new URL(r.path,root));if(b.length!==r.bytes||crypto.createHash('sha256').update(b).digest('hex')!==r.sha256)failures.push(r.path);}catch{failures.push(r.path);}}
if(failures.length){console.error('Missing or modified files:',failures);process.exit(1);}console.log(`Verified ${rows.length} packaged files.`);
