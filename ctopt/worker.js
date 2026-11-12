const CT_API = "https://cf.090227.xyz/ct?ips=6";
async function ctIps() {
  try {
    const r = await fetch(CT_API, { cf: { cacheTtl: 1800, cacheEverything: true } });
    if (!r.ok) return [];
    const ips = [];
    for (const l of (await r.text()).split(/\r?\n/)) {
      const m = l.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:#.*)?$/);
      if (m && !ips.includes(m[1])) ips.push(m[1]);
      if (ips.length >= 3) break;
    }
    return ips;
  } catch (e) { return []; }
}
async function inject(text) {
  if (!text.includes("-电信1, ")) return text;
  const ips = await ctIps();
  if (!ips.length) return text;
  const lines = text.split("\n"), out = [], bases = [];
  for (const l of lines) {
    out.push(l);
    const m = l.match(/^(\s*- \{name: )(.+?)-电信1(, .*?server: )ct\.090227\.xyz(, .*)$/);
    if (m) { bases.push(m[2]); ips.forEach((ip, i) => out.push(`${m[1]}${m[2]}-电信API${i + 1}${m[3]}${ip}${m[4]}`)); }
  }
  let s = out.join("\n");
  for (const b of bases) {
    const add = ips.map((_, i) => `${b}-电信API${i + 1}`).join(", ");
    s = s.split(`${b}-电信3,`).join(`${b}-电信3, ${add},`).split(`${b}-电信3]`).join(`${b}-电信3, ${add}]`);
  }
  return s;
}
const YH = { "content-type": "text/yaml; charset=utf-8", "content-disposition": "attachment; filename=sub.yaml", "profile-update-interval": "6", "cache-control": "no-store" };
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const subs = Object.assign({}, env.SUBS ? JSON.parse(env.SUBS) : {}, env.SUBS2 ? JSON.parse(env.SUBS2) : {}, env.SUBS3 ? JSON.parse(env.SUBS3) : {});
    if (subs[url.pathname]) {
      const body = url.pathname.endsWith(".yaml") ? await inject(subs[url.pathname]) : subs[url.pathname];
      return new Response(request.method === "HEAD" ? null : body, { headers: YH });
    }
    const routes = JSON.parse(env.ROUTES); // {"/path": "upstream-host"}
    let host = null;
    for (const [p, h] of Object.entries(routes)) {
      if (url.pathname === p || url.pathname.startsWith(p + "/")) { host = h; break; }
    }
    if (!host) return new Response("Not Found", { status: 404 });
    url.hostname = host; url.protocol = "https:"; url.port = "";
    const headers = new Headers(request.headers);
    headers.set("Host", host);
    const resp = await fetch(new Request(url.toString(), { method: request.method, headers, body: request.body, redirect: "manual" }));
    if (request.method === "GET" && resp.status === 200 && url.pathname.endsWith("/clash.yaml")) {
      const t = await resp.text();
      return new Response(await inject(t), { headers: YH });
    }
    return resp;
  }
};
