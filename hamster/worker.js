import html from './index.html';
export default { fetch() { return new Response(html, {headers:{'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=300'}}); } };
