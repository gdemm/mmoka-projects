import worker from '../../mail-worker/src/index.js';
import { FILES, RULES } from './assets-data.js';
const cache = new Map();
function body(p){ if(cache.has(p)) return cache.get(p); const [,b64,d]=FILES[p];
  const v = b64 ? Uint8Array.from(atob(d), c=>c.charCodeAt(0)) : d; cache.set(p,v); return v; }
function match(pat, p){ if(pat.endsWith('/*')) return p.startsWith(pat.slice(0,-1)); return pat===p; }
function serve(p, method){
  const h = new Headers({'content-type': FILES[p][0]});
  for (const [pat, hs] of RULES) if (match(pat,p)) for (const k in hs) h.set(k, hs[k]);
  if (!h.has('cache-control')) h.set('cache-control', p==='/index.html' ? 'no-cache' : 'public, max-age=0, must-revalidate');
  return new Response(method==='HEAD'?null:body(p), {status:200, headers:h});
}
const assets = { async fetch(req){
  const u = new URL(req.url); let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (FILES[p]) return serve(p, req.method);
  if (FILES[p+'.html']) return serve(p+'.html', req.method);
  return serve('/index.html', req.method); // single-page-application fallback
}};
export default {
  fetch(req, env, ctx){ return worker.fetch(req, {...env, assets}, ctx); },
  email: worker.email,
  scheduled(c, env, ctx){ return worker.scheduled(c, env, ctx); },
};
