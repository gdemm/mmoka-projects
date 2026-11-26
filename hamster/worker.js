import html from './index.html';
import ham from './rh/ham.webp';
import hand from './rh/hand.webp';
import bg from './rh/bg.webp';
const IMG={'/rh/ham.webp':ham,'/rh/hand.webp':hand,'/rh/bg.webp':bg};
export default { fetch(req) {
  const p=new URL(req.url).pathname, b=IMG[p];
  if(b) return new Response(b,{headers:{'content-type':'image/webp','cache-control':'public, max-age=86400'}});
  return new Response(html, {headers:{'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=300'}}); } };
