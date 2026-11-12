import html from './index.html';
import data from './data.txt';
export default { async fetch(req) {
  const p = new URL(req.url).pathname;
  if (p === '/data.json') return new Response(data, {headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=600','access-control-allow-origin':'*'}});
  if (p === '/' || p === '/index.html') return new Response(html, {headers:{'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=600'}});
  return new Response('Not found', {status:404});
}};
