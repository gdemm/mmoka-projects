// 工时计算器：静态页面 + 云同步接口（KV 按同步码存一份完整数据）
const CODE = /^[A-Za-z0-9]{12,64}$/;
const MAX = 1024 * 1024;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/api\/sync\/([^/]+)$/);
    if (!m) return env.ASSETS.fetch(req);
    const code = m[1];
    if (!CODE.test(code)) return json({ error: 'bad code' }, 400);
    const key = 'u:' + code;
    if (req.method === 'GET') {
      const v = await env.SYNC.get(key);
      return v ? new Response(v, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }) : json({ error: 'not found' }, 404);
    }
    if (req.method === 'PUT') {
      const text = await req.text();
      if (text.length > MAX) return json({ error: 'too large' }, 413);
      let d;
      try { d = JSON.parse(text); } catch (e) { return json({ error: 'bad json' }, 400); }
      if (!d || typeof d !== 'object' || typeof d.entries !== 'object' || !Number.isFinite(d.updatedAt)) return json({ error: 'bad data' }, 400);
      const old = await env.SYNC.get(key, 'json');
      if (old && old.updatedAt > d.updatedAt && !url.searchParams.has('force')) return json({ error: 'stale', updatedAt: old.updatedAt }, 409);
      await env.SYNC.put(key, JSON.stringify({ app: 'gongshi', settings: d.settings || {}, entries: d.entries, updatedAt: d.updatedAt }));
      return json({ ok: true, updatedAt: d.updatedAt });
    }
    return json({ error: 'method' }, 405);
  }
};
