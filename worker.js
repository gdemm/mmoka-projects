// PandaTv 网页版 Worker：静态资源 + 跨域代理（/__panda/fetch、img、seg）
const TOKEN = 'web'
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' }

function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  const bin = atob(s)
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

async function handleFetch(req) {
  let p
  try { p = await req.json() } catch { return new Response('bad json', { status: 400 }) }
  if (!p || typeof p.url !== 'string' || !/^https?:\/\//i.test(p.url)) return new Response('bad url', { status: 400 })
  const headers = new Headers(p.headers || {})
  if (!headers.has('user-agent')) headers.set('user-agent', UA)
  try {
    const r = await fetch(p.url, {
      method: p.method === 'POST' ? 'POST' : 'GET',
      headers,
      body: p.method === 'POST' ? p.body : undefined,
      redirect: p.followRedirects === false ? 'manual' : 'follow',
      signal: AbortSignal.timeout(Math.min(Math.max(Number(p.timeoutMs) || 8500, 1000), 25000)),
    })
    const h = {}
    r.headers.forEach((v, k) => { h[k] = v })
    return new Response(r.body, {
      headers: {
        ...CORS,
        'content-type': 'application/octet-stream',
        'x-upstream-status': String(r.status),
        'x-upstream-url': r.url || p.url,
        'x-upstream-headers': JSON.stringify(h),
      },
    })
  } catch (e) {
    return new Response(String(e && e.message || e), { headers: { ...CORS, 'x-upstream-status': '0' } })
  }
}

async function handleMedia(req, url, isImg) {
  const u = url.searchParams.get('u')
  if (!u) return new Response('missing u', { status: 400 })
  let target, referer
  try { target = b64urlDecode(u); referer = url.searchParams.get('r') ? b64urlDecode(url.searchParams.get('r')) : '' } catch { return new Response('bad u', { status: 400 }) }
  if (!/^https?:\/\//i.test(target)) return new Response('bad url', { status: 400 })
  const headers = new Headers({ 'user-agent': UA })
  if (isImg) { headers.set('referer', 'https://movie.douban.com/'); headers.set('accept', 'image/webp,image/apng,image/*,*/*;q=0.8') }
  if (referer) { headers.set('referer', referer); try { headers.set('origin', new URL(referer).origin) } catch {} }
  const range = req.headers.get('range')
  if (range) headers.set('range', range)
  let r
  try { r = await fetch(target, { headers, redirect: 'follow' }) } catch { r = null }
  // 部分片源 CDN 屏蔽 Cloudflare 机房（region denied），改让浏览器直连
  if (!r || r.status === 403 || r.status === 451) return new Response(null, { status: 302, headers: { ...CORS, location: target } })
  const out = new Headers(CORS)
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control', 'last-modified', 'etag']) {
    const v = r.headers.get(k); if (v) out.set(k, v)
  }
  if (isImg && r.ok) out.set('cache-control', 'public, max-age=86400')
  return new Response(r.body, { status: r.status, headers: out })
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const path = url.pathname
    if (req.method === 'OPTIONS' && path.startsWith('/__panda/')) {
      return new Response(null, { headers: { ...CORS, 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-allow-headers': '*' } })
    }
    if (path === '/__panda/config.json') {
      return Response.json({ token: TOKEN, version: '1.2.2-web', origin: url.origin }, { headers: { 'cache-control': 'no-store' } })
    }
    if (path === '/__panda/fetch' && req.method === 'POST') {
      if (req.headers.get('x-panda-token') !== TOKEN) return new Response('forbidden', { status: 403 })
      return handleFetch(req)
    }
    if (path === `/__panda/img/${TOKEN}`) return handleMedia(req, url, true)
    if (path === `/__panda/seg/${TOKEN}`) return handleMedia(req, url, false)
    if (path.startsWith('/__panda/')) return new Response('not found', { status: 404, headers: CORS })
    return env.ASSETS.fetch(req)
  },
}
