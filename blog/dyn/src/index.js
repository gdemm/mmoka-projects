import { marked } from "marked";
import CSS from "./style.css";
import HUXCSS from "./hux.css";

const SITE = "bfmoka";
const DESC = "bfmoka 的个人博客";
const TZ = "Asia/Shanghai";


const V=["theme","entry","primary","secondary","tertiary","content","border","code-bg"];
const PRESETS = {
  default: { name: "经典黑白", light: ["#ffffff","#ffffff","#1e1e1e","#6c6c6c","#d6d6d6","#1f1f1f","#eeeeee","#f5f5f5"], dark: ["#1d1e20","#2e2e33","#dadadb","#9b9c9d","#414244","#c4c4c5","#333333","#37383e"], accent: ["#1e1e1e","#dadadb"] },
  paper: { name: "暖米白纸张", light: ["#f7f3ea","#fffdf7","#3b3226","#7a6e5d","#e4dccb","#3b3226","#e9e1d0","#efe8d8"], dark: ["#1f1b16","#2a251e","#e8dfd0","#a89c88","#4a4236","#d8cfbf","#3a332a","#332d25"], accent: ["#b5651d","#e0a35a"] },
  tech: { name: "深蓝科技", light: ["#f5f8fc","#ffffff","#0f1e33","#5a6b82","#d6e0ee","#1b2a40","#e3eaf3","#eaf0f8"], dark: ["#0b1220","#121b2e","#e2e8f0","#94a3b8","#26324a","#cbd5e1","#1e293b","#1a2438"], accent: ["#2563eb","#60a5fa"] },
  green: { name: "墨绿护眼", light: ["#f3f7f2","#ffffff","#1f3b2c","#5f7a68","#d3e2d6","#233d2f","#e0ebe2","#e8f1ea"], dark: ["#121a15","#1b261f","#dde8e0","#9bb3a3","#2e4236","#c9d8cd","#24332a","#223028"], accent: ["#2f7d4f","#6fcf97"] },
  rose: { name: "樱花粉", light: ["#fdf6f7","#ffffff","#3d2a2e","#8a6d73","#f1d9de","#3d2a2e","#f3e4e7","#f8eaed"], dark: ["#1c1517","#281e21","#f0e1e4","#b39aa0","#4a353a","#e0cdd1","#3a2a2e","#33262a"], accent: ["#d6457a","#f08aab"] },
  violet: { name: "暮光紫", light: ["#f8f6fc","#ffffff","#2a2340","#6e6788","#e0dbef","#2a2340","#ebe7f5","#efebf8"], dark: ["#15121f","#1f1a2e","#e6e1f5","#a59fc0","#3a3352","#d3cde6","#2b2540","#28223a"], accent: ["#7c3aed","#a78bfa"] },
};
let STYLE = { preset: "default", accent: "", mode: "auto", layout: "papermod" };
let INTRO = { title: "", text: "" };
let ABOUT_SHORT = "";
const isHex = c => /^#[0-9a-fA-F]{6}$/.test(c || "");
function themeCSS(st = STYLE) {
  const P = PRESETS[st.preset] || PRESETS.default;
  const vars = a => V.map((k, i) => `--${k}:${a[i]}`).join(";");
  const al = isHex(st.accent) ? st.accent : P.accent[0], ad = isHex(st.accent) ? st.accent : P.accent[1];
  return `:root{${vars(P.light)};--accent:${al}}[data-theme=dark]{${vars(P.dark)};--accent:${ad}}.logo a,.home-info h1{color:var(--accent)}.md-content a,.post-content a,.footer a{color:var(--accent)}.md-content a{box-shadow:0 1px 0 var(--accent)}.btn{background:var(--accent);color:#fff}.post-tags a,.tagbox a{border-color:var(--accent)}.entry-hint,.archive-count{color:var(--accent)}.post-entry{border:1px solid var(--border)}`;
}

const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = ts => new Intl.DateTimeFormat("zh-CN", { timeZone: TZ, year: "numeric", month: "long", day: "numeric" }).format(new Date(ts));
const plain = md => md.replace(/```[\s\S]*?```/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`~\-]/g, "").replace(/\s+/g, " ").trim();
const readMin = md => Math.max(1, Math.round(plain(md).length / 400));

// ---------- storage ----------
async function getIndex(env) {
  const out = []; let cursor;
  do { const r = await env.KV.list({ prefix: "post:", cursor }); for (const k of r.keys) if (k.metadata) out.push(k.metadata); cursor = r.list_complete ? null : r.cursor; } while (cursor);
  return out.sort((a, b) => b.date - a.date);
}
const metaOf = (p) => { const m = { slug: p.slug, title: p.title.slice(0, 80), tags: (p.tags || []).slice(0, 8), date: p.date, draft: !!p.draft, summary: plain(marked.parse(p.body).replace(/<[^>]+>/g, " ")).slice(0, 90), min: readMin(p.body) }; return m; };
async function savePost(env, p) { await env.KV.put("post:" + p.slug, JSON.stringify(p), { metadata: metaOf(p) }); }
async function getPost(env, slug) { return env.KV.get("post:" + slug, "json"); }
async function getAbout(env) { return (await env.KV.get("about")) || "这里是 bfmoka 的个人博客。"; }
async function getIntro(env) { return (await env.KV.get("intro", "json")) || { title: "你好，我是 bfmoka 👋", text: "记录技术折腾、网络与生活。" }; }

// ---------- auth ----------
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function pbkdf2(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
async function sessionKey(env) {
  let k = await env.KV.get("auth:skey");
  if (!k) { k = hex(crypto.getRandomValues(new Uint8Array(32))); await env.KV.put("auth:skey", k); }
  return k;
}
async function makeCookie(env) {
  const exp = Date.now() + 30 * 864e5;
  const sig = await hmac(await sessionKey(env), "s." + exp);
  return `sess=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 86400}`;
}
async function authed(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sess=(\d+)\.([0-9a-f]+)/);
  if (!m || +m[1] < Date.now()) return false;
  return (await hmac(await sessionKey(env), "s." + m[1])) === m[2];
}

// ---------- layout ----------
const MENU = [["文章", "/posts/"], ["归档", "/archives/"], ["标签", "/tags/"], ["关于", "/about/"], ["后台", "/admin"]];
function page(title, body, opts = {}) {
  if (STYLE.layout === "hux") return huxShell(title, huxCol(body), { ...opts, header: huxHeader(title || SITE, "", opts.bg) });
  return pmPage(title, body, opts);
}
function pmPage(title, body, { desc = DESC, noindex = false } = {}) {
  return `<!doctype html><html lang=zh dir=auto data-theme=auto><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title ? title + " | " + SITE : SITE)}</title><meta name=description content="${esc(desc)}">${noindex ? "<meta name=robots content=noindex>" : ""}<link rel=stylesheet href=/assets/style.css><link rel=alternate type=application/rss+xml href=/index.xml title=${SITE}>
<style>${themeCSS()}</style><script>var t=localStorage.getItem("pref-theme"),m="${STYLE.mode}";document.documentElement.dataset.theme=t||(m!=="auto"?m:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"))</script>
<style>.adm input,.adm textarea,.adm select{width:100%;padding:10px;margin:6px 0 14px;border:1px solid var(--border);border-radius:8px;background:var(--entry);color:var(--primary);font-size:16px;font-family:inherit}.adm textarea{min-height:50vh;font-family:ui-monospace,monospace;font-size:15px;line-height:1.6}.btn{display:inline-block;padding:9px 16px;border-radius:8px;border:0;font-size:15px;cursor:pointer;margin:4px 6px 4px 0}.btn.sec{background:var(--tertiary);color:var(--primary)}.btn.danger{background:#c0392b;color:#fff}.adm-row{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--border);gap:10px}.adm-row a{text-decoration:none}.tagbox a{display:inline-block;margin:6px 8px 6px 0;padding:4px 12px;border-radius:14px;background:var(--tertiary);text-decoration:none}.draft{font-size:12px;padding:2px 6px;border-radius:4px;background:var(--tertiary);margin-left:6px}.md-content img{max-width:100%;border-radius:6px}</style></head>
<body id=top><header class=header><nav class=header-nav><div class=logo><a href=/ accesskey=h>${SITE}</a><div class=logo-switches><button id=theme-toggle class=theme-toggle aria-label="Toggle theme"><svg class=moon width=17 height=17 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=2><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg><svg class=sun width=17 height=17 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=2><circle cx=12 cy=12 r=5 /><line x1=12 y1=1 x2=12 y2=3 /><line x1=12 y1=21 x2=12 y2=23 /><line x1=1 y1=12 x2=3 y2=12 /><line x1=21 y1=12 x2=23 y2=12 /></svg></button></div></div><ul id=menu class=menu>${MENU.map(([n, u]) => `<li><a href=${u}><span>${n}</span></a></li>`).join("")}</ul></nav></header>
<main class=main>${body}</main><footer class=footer><span>&copy; ${new Date().getFullYear()} <a href=/>${SITE}</a></span> · <span><a href=/admin>写文章</a></span></footer>
<script>document.getElementById("theme-toggle").onclick=()=>{const e=document.documentElement;const n=e.dataset.theme==="dark"?"light":"dark";e.dataset.theme=n;localStorage.setItem("pref-theme",n)}</script></body></html>`;
}
const html = (s, status = 200, extra = {}) => new Response(s, { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } });
const redirect = (to, extra = {}) => new Response(null, { status: 303, headers: { location: to, ...extra } });
const notFound = () => html(page("404", `<div class=not-found>404</div>`), 404);

function entry(p) {
  return `<article class=post-entry><header class=entry-header><h2>${esc(p.title)}</h2></header><div class=entry-content><p>${esc(p.summary)}</p></div><footer class=entry-footer><span>${fmtDate(p.date)}</span>&nbsp;·&nbsp;<span>${p.min} 分钟</span></footer><a class=entry-link aria-label="${esc(p.title)}" href=/posts/${encodeURIComponent(p.slug)}/></a></article>`;
}


// ---------- Hux layout ----------
const enDate = ts => new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "long", day: "numeric" }).format(new Date(ts));
function huxShell(title, inner, { desc = DESC, noindex = false, header = "" } = {}) {
  const acc = isHex(STYLE.accent) ? STYLE.accent : "#0085a1";
  return `<!doctype html><html lang=zh><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(title ? title + " | " + SITE : SITE)}</title><meta name=description content="${esc(desc)}">${noindex ? "<meta name=robots content=noindex>" : ""}<link rel=stylesheet href=/assets/hux.css><link rel=alternate type=application/rss+xml href=/index.xml title=${SITE}>
<style>:root{--theme:#fff;--entry:#fff;--primary:#404040;--secondary:#808080;--tertiary:#eee;--border:#ddd;--accent:${acc}}body{font-family:-apple-system,"Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}a:hover,a:focus,.post-preview>a:hover,.post-preview>a:focus{color:${acc}}.post-container a{color:${acc}}.post-container img{max-width:100%;display:block;margin:1.5em auto}.btn{color:#fff!important}.pager li>a:hover{background:${acc};border-color:${acc}}.sidebar-container .tags a:hover,.post-heading .tags .tag:hover{border-color:#fff;color:#fff;background:${acc}}.tagbox a{color:#404040}.archive li{list-style:none;padding:8px 0;border-bottom:1px dashed #eee}.archive span{color:#999;font-size:14px;margin-right:12px}.draft{font-size:12px;padding:2px 6px;border-radius:4px;background:#eee;margin-left:6px}footer .copyright a{color:#777}</style></head>
<body ontouchstart=""><nav class="navbar navbar-default navbar-custom navbar-fixed-top"><div class=container-fluid><div class="navbar-header page-scroll"><button type=button class=navbar-toggle onclick="document.getElementById('huxblog_navbar').classList.toggle('in');var c=document.querySelector('.navbar-collapse');c.style.height=c.style.height==='auto'?'0px':'auto'"><span class=sr-only>Toggle</span><span class=icon-bar></span><span class=icon-bar></span><span class=icon-bar></span></button><a class=navbar-brand href=/>${SITE}</a></div><div id=huxblog_navbar><div class=navbar-collapse><ul class="nav navbar-nav navbar-right"><li><a href=/>首页</a></li>${MENU.filter(m => m[1] !== "/posts/").map(([n, u]) => `<li><a href=${u}>${n}</a></li>`).join("")}</ul></div></div></div></nav>
${header}${inner}
<footer><div class=container><div class=row><div class="col-lg-8 col-lg-offset-2 col-md-10 col-md-offset-1"><p class="copyright text-muted">Copyright &copy; ${SITE} ${new Date().getFullYear()} · <a href=/admin>写文章</a></p></div></div></div></footer></body></html>`;
}
const huxHeader = (h1, sub, bg) => `<header class=intro-header style="background-image:url('${bg || STYLE.headerImg || "/img/hux-bg"}')"><div class=container><div class=row><div class="col-lg-8 col-lg-offset-2 col-md-10 col-md-offset-1"><div class=site-heading><h1>${esc(h1)}</h1><span class=subheading>${esc(sub || "")}</span></div></div></div></div></header>`;
function huxCol(inner, sidebar) {
  if (!sidebar) return `<div class=container><div class=row><div class="col-lg-8 col-lg-offset-2 col-md-10 col-md-offset-1 postlist-container">${inner}</div></div></div>`;
  return `<div class=container><div class=row><div class="col-lg-8 col-lg-offset-1 col-md-8 col-md-offset-1 col-sm-12 col-xs-12 postlist-container">${inner}</div><div class="col-lg-3 col-lg-offset-0 col-md-3 col-md-offset-0 col-sm-12 col-xs-12 sidebar-container">${sidebar}</div></div></div>`;
}
async function huxSidebar(env) {
  const cnt = {};
  for (const p of (await getIndex(env)).filter(p => !p.draft)) for (const t of p.tags || []) cnt[t] = (cnt[t] || 0) + 1;
  return `<section><hr class="hidden-sm hidden-xs"><h5><a href=/tags/>FEATURED TAGS</a></h5><div class=tags>${Object.keys(cnt).map(t => `<a href="/tags/${encodeURIComponent(t)}/" title="${esc(t)}">${esc(t)}</a>`).join("")}</div></section><section class="visible-md visible-lg"><hr><h5><a href=/about/>ABOUT ME</a></h5><div class=short-about><p>${esc(ABOUT_SHORT)}</p></div></section>`;
}
const huxPreview = p => `<div class=post-preview><a href="/posts/${encodeURIComponent(p.slug)}/"><h2 class=post-title>${esc(p.title)}</h2><div class=post-content-preview>${esc(p.summary)}</div></a><p class=post-meta>Posted by ${SITE} on ${enDate(p.date)}</p></div><hr>`;

// ---------- public ----------
async function home(env, pageNo, tag) {
  const all = (await getIndex(env)).filter(p => !p.draft && (!tag || (p.tags || []).includes(tag)));
  const per = 10, pages = Math.max(1, Math.ceil(all.length / per));
  if (pageNo > pages) return notFound();
  const list = all.slice((pageNo - 1) * per, pageNo * per);
  let top = "";
  if (!tag && pageNo === 1) { const i = await getIntro(env); top = `<article class="first-entry home-info"><header class=entry-header><h1>${esc(i.title)}</h1></header><div class="entry-content md-content"><p>${esc(i.text)}</p></div></article>`; }
  if (tag) top = `<header class=page-header><h1>#${esc(tag)}</h1></header>`;
  const base = tag ? `/tags/${encodeURIComponent(tag)}/` : "/";
  if (STYLE.layout === "hux") {
    const pager = pages > 1 ? `<ul class=pager>${pageNo > 1 ? `<li class=previous><a href="${base}${pageNo > 2 ? "page/" + (pageNo - 1) + "/" : ""}">&larr; 较新的文章</a></li>` : ""}${pageNo < pages ? `<li class=next><a href="${base}page/${pageNo + 1}/">更早的文章 &rarr;</a></li>` : ""}</ul>` : "";
    return html(huxShell(tag ? "#" + tag : "", huxCol((list.length ? list.map(huxPreview).join("") : "<p>还没有文章。</p>") + pager, await huxSidebar(env)), { header: huxHeader(tag ? "#" + tag : (INTRO.title || SITE), tag ? "" : INTRO.text, tag ? "/img/hux-tags" : "") }));
  }
  const nav = pages > 1 ? `<footer class=page-footer><nav class=pagination>${pageNo > 1 ? `<a class=prev href="${base}${pageNo > 2 ? "page/" + (pageNo - 1) + "/" : ""}">«&nbsp;上一页</a>` : ""}${pageNo < pages ? `<a class=next href="${base}page/${pageNo + 1}/">下一页&nbsp;»</a>` : ""}</nav></footer>` : "";
  return html(page(tag ? "#" + tag : "", top + (list.length ? list.map(entry).join("") : `<p>还没有文章。</p>`) + nav));
}
async function postPage(env, slug, preview) {
  const p = await getPost(env, slug);
  if (!p || (p.draft && !preview)) return notFound();
  const tags = (p.tags || []).length ? `<footer class=post-footer><ul class=post-tags>${p.tags.map(t => `<li><a href="/tags/${encodeURIComponent(t)}/">${esc(t)}</a></li>`).join("")}</ul></footer>` : "";
  const edit = preview ? ` · <a href="/admin/edit/${encodeURIComponent(slug)}">编辑</a>` : "";
  if (STYLE.layout === "hux") {
    const head = `<header class=intro-header style="background-image:url('${STYLE.headerImg || "/img/hux-bg"}')"><div class=container><div class=row><div class="col-lg-8 col-lg-offset-2 col-md-10 col-md-offset-1"><div class=post-heading><div class=tags>${(p.tags || []).map(t => `<a class=tag href="/tags/${encodeURIComponent(t)}/">${esc(t)}</a>`).join("")}</div><h1>${esc(p.title)}${p.draft ? "<span class=draft>草稿</span>" : ""}</h1><h2 class=subheading></h2><span class=meta>Posted by ${SITE} on ${enDate(p.date)}${edit}</span></div></div></div></div></header>`;
    return html(huxShell(p.title, `<article><div class=container><div class=row><div class="col-lg-8 col-lg-offset-2 col-md-10 col-md-offset-1 post-container">${marked.parse(p.body)}<hr style="visibility:hidden"></div></div></div></article>`, { header: head, desc: plain(p.body).slice(0, 120) }));
  }
  return html(page(p.title, `<article class=post-single><header class=post-header><h1 class=post-title>${esc(p.title)}${p.draft ? "<span class=draft>草稿</span>" : ""}</h1><div class=post-meta><span>${fmtDate(p.date)}</span>&nbsp;·&nbsp;<span>${readMin(p.body)} 分钟</span>${edit}</div></header><div class="post-content md-content">${marked.parse(p.body)}</div>${tags}</article>`, { desc: plain(p.body).slice(0, 120) }));
}
async function archives(env) {
  const all = (await getIndex(env)).filter(p => !p.draft);
  const by = {};
  for (const p of all) { const y = new Intl.DateTimeFormat("zh-CN", { timeZone: TZ, year: "numeric" }).format(new Date(p.date)); (by[y] = by[y] || []).push(p); }
  if (STYLE.layout === "hux") return html(huxShell("归档", huxCol(Object.keys(by).sort().reverse().map(y => `<h3>${y}</h3><ul class=archive>${by[y].map(p => `<li><span>${fmtDate(p.date)}</span><a href="/posts/${encodeURIComponent(p.slug)}/">${esc(p.title)}</a></li>`).join("")}</ul>`).join("") || "<p>还没有文章。</p>"), { header: huxHeader("归档", "") }));
  const body = Object.keys(by).sort().reverse().map(y => `<div class=archive-year><h2 class=archive-year-header>${y}<sup class=archive-count>&nbsp;${by[y].length}</sup></h2>${by[y].map(p => `<div class=archive-entry><h3 class=archive-entry-title>${esc(p.title)}</h3><div class=archive-meta>${fmtDate(p.date)}</div><a class=entry-link href=/posts/${encodeURIComponent(p.slug)}/></a></div>`).join("")}</div>`).join("");
  return html(page("归档", `<header class=page-header><h1>归档</h1></header>${body || "<p>还没有文章。</p>"}`));
}
async function tagsPage(env) {
  const cnt = {};
  for (const p of (await getIndex(env)).filter(p => !p.draft)) for (const t of p.tags || []) cnt[t] = (cnt[t] || 0) + 1;
  return html(page("标签", `<header class=page-header><h1>标签</h1></header><div class=tagbox>${Object.entries(cnt).map(([t, n]) => `<a href="/tags/${encodeURIComponent(t)}/">${esc(t)} <sup>${n}</sup></a>`).join("") || "<p>还没有标签。</p>"}</div>`, { bg: "/img/hux-tags" }));
}
async function rss(env, origin) {
  const all = (await getIndex(env)).filter(p => !p.draft).slice(0, 20);
  const items = all.map(p => `<item><title>${esc(p.title)}</title><link>${origin}/posts/${encodeURIComponent(p.slug)}/</link><guid>${origin}/posts/${encodeURIComponent(p.slug)}/</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate><description>${esc(p.summary)}</description></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>${SITE}</title><link>${origin}/</link><description>${DESC}</description>${items}</channel></rss>`, { headers: { "content-type": "application/xml; charset=utf-8" } });
}

// ---------- admin ----------
const admPage = (title, body) => html(pmPage(title, `<div class=adm>${body}</div>`, { noindex: true }), 200, { "cache-control": "no-store" });
function loginForm(msg = "", setup = "") {
  return admPage("登录", `<header class=page-header><h1>${setup ? "设置后台密码" : "登录后台"}</h1></header>${msg ? `<p style="color:#c0392b">${esc(msg)}</p>` : ""}<form method=post action=${setup ? "/admin/setup?t=" + encodeURIComponent(setup) : "/admin/login"}><label>密码${setup ? "（至少 8 位）" : ""}</label><input type=password name=pw autocomplete=${setup ? "new-password" : "current-password"} required>${setup ? `<label>再输一次</label><input type=password name=pw2 autocomplete=new-password required>` : ""}<button class=btn>${setup ? "保存并登录" : "登录"}</button></form>`);
}
const slugify = s => s.trim().toLowerCase().replace(/[\s/\\?#%"'<>]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

function editor(p = {}, isNew = true) {
  const d = new Date(p.date || Date.now());
  const local = new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 16);
  return admPage(isNew ? "写文章" : "编辑", `<p><a href=/admin>← 返回后台</a></p><form method=post action=/admin/save id=f>
<input type=hidden name=orig value="${esc(p.slug || "")}">
<label>标题</label><input name=title value="${esc(p.title || "")}" required>
<label>正文（Markdown）</label><textarea name=body id=body placeholder="开始写吧…">${esc(p.body || "")}</textarea>
<p><input type=file id=img accept=image/* style="display:none"><button type=button class="btn sec" onclick="img.click()">插入图片</button><span id=st></span></p>
<label>标签（用逗号分隔）</label><input name=tags value="${esc((p.tags || []).join(", "))}">
<label>网址名（可留空，自动用标题）</label><input name=slug value="${esc(p.slug || "")}">
<label>发布时间（北京时间）</label><input type=datetime-local name=date value="${local}">
<p><button class=btn name=act value=publish>发布</button><button class="btn sec" name=act value=draft>存为隐藏</button>${!isNew ? `<button class="btn danger" name=act value=delete onclick="return confirm('确定删除这篇文章？')">删除</button>` : ""}</p></form>
<script>
const ta=document.getElementById("body"),K="draft:"+(document.querySelector("[name=orig]").value||"new");
if(!ta.value&&localStorage.getItem(K))ta.value=localStorage.getItem(K);
ta.oninput=()=>localStorage.setItem(K,ta.value);document.getElementById("f").onsubmit=()=>localStorage.removeItem(K);
document.getElementById("img").onchange=async e=>{const f=e.target.files[0];if(!f)return;st.textContent=" 上传中…";
const r=await fetch("/admin/upload",{method:"POST",headers:{"content-type":f.type},body:f});const j=await r.json();
if(j.url){const s=ta.selectionStart;ta.setRangeText("\\n![]("+j.url+")\\n",s,s,"end");ta.oninput();st.textContent=" 已插入";}else st.textContent=" 失败："+(j.error||"");e.target.value=""}
</script>`);
}

async function admin(req, env, url) {
  const path = url.pathname;
  // first-time setup with one-time token
  if (path === "/admin/setup") {
    const tok = url.searchParams.get("t") || "";
    const want = await env.KV.get("auth:setup");
    if (!want || tok !== want || (await env.KV.get("auth:hash"))) return loginForm("设置链接无效或已用过。");
    if (req.method === "GET") return loginForm("", tok);
    const f = await req.formData(); const pw = f.get("pw") || "";
    if (pw.length < 8) return loginForm("密码至少 8 位。", tok);
    if (pw !== f.get("pw2")) return loginForm("两次密码不一致。", tok);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    await env.KV.put("auth:hash", salt + ":" + (await pbkdf2(pw, salt)));
    await env.KV.delete("auth:setup");
    return redirect("/admin", { "set-cookie": await makeCookie(env) });
  }
  if (path === "/admin/login" && req.method === "POST") {
    const ip = req.headers.get("cf-connecting-ip") || "x", lk = "lock:" + ip;
    const fails = +(await env.KV.get(lk) || 0);
    if (fails >= 8) return loginForm("尝试次数太多，请 15 分钟后再试。");
    const stored = await env.KV.get("auth:hash");
    const pw = (await req.formData()).get("pw") || "";
    if (stored) { const [salt, h] = stored.split(":"); if ((await pbkdf2(pw, salt)) === h) { await env.KV.delete(lk); return redirect("/admin", { "set-cookie": await makeCookie(env) }); } }
    await env.KV.put(lk, String(fails + 1), { expirationTtl: 900 });
    return loginForm("密码不对。");
  }
  if (!(await authed(req, env))) return loginForm();
  if (path === "/admin/logout") return redirect("/", { "set-cookie": "sess=; Path=/; Max-Age=0" });
  if (path === "/admin" || path === "/admin/") {
    const idx = await getIndex(env);
    return admPage("后台", `<header class=page-header><h1>后台</h1></header><p><a class=btn href=/admin/new>＋ 写新文章</a><a class="btn sec" href=/admin/settings>配色与首页设置</a><a class="btn sec" href=/admin/logout>退出</a></p><p style="font-size:14px;color:var(--secondary)">点「隐藏」后文章不在首页显示、外人也打不开，随时可点「显示」恢复。<form method=post action=/admin/toggle style="display:inline"><button class="btn sec" style="padding:4px 10px;font-size:13px" name=all value=hide onclick="return confirm('隐藏全部文章？')">全部隐藏</button><button class="btn sec" style="padding:4px 10px;font-size:13px" name=all value=show>全部显示</button></form></p>${idx.map(p => `<div class=adm-row><div><a href="/admin/edit/${encodeURIComponent(p.slug)}">${esc(p.title)}</a>${p.draft ? "<span class=draft>已隐藏</span>" : ""}<div style="font-size:13px;color:var(--secondary)">${fmtDate(p.date)}</div></div><div style="white-space:nowrap"><a href="/posts/${encodeURIComponent(p.slug)}/?preview=1">查看</a><form method=post action=/admin/toggle style="display:inline;margin-left:8px"><input type=hidden name=slug value="${esc(p.slug)}"><button class="btn sec" style="padding:4px 10px;font-size:13px;margin:0">${p.draft ? "显示" : "隐藏"}</button></form></div></div>`).join("") || "<p>还没有文章。</p>"}`);
  }
  if (path === "/admin/new") return editor({}, true);
  if (path.startsWith("/admin/edit/")) { const p = await getPost(env, decodeURIComponent(path.slice(12))); return p ? editor(p, false) : notFound(); }
  if (path === "/admin/upload" && req.method === "POST") {
    const type = req.headers.get("content-type") || "";
    if (!type.startsWith("image/")) return Response.json({ error: "只支持图片" });
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 20 * 1024 * 1024) return Response.json({ error: "图片超过 20MB" });
    const id = Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(4)));
    await env.KV.put("img:" + id, buf, { metadata: { type } });
    return Response.json({ url: "/img/" + id });
  }
  if (path === "/admin/toggle" && req.method === "POST") {
    const f = await req.formData(); const all = f.get("all");
    const slugs = all ? (await getIndex(env)).map(p => p.slug) : [f.get("slug") || ""];
    for (const sl of slugs) { const p = await getPost(env, sl); if (!p) continue; const want = all ? all === "hide" : !p.draft; if (!!p.draft !== want) { p.draft = want; await savePost(env, p); } }
    return redirect("/admin");
  }
  if (path === "/admin/save" && req.method === "POST") {
    const f = await req.formData(); const act = f.get("act"); const orig = f.get("orig") || "";
    const idx = await getIndex(env);
    if (act === "delete") { await env.KV.delete("post:" + orig); return redirect("/admin"); }
    const title = (f.get("title") || "").trim(), body = f.get("body") || "";
    let slug = slugify(f.get("slug") || "") || slugify(title) || Date.now().toString(36);
    if (slug !== orig && idx.some(p => p.slug === slug)) slug += "-" + Date.now().toString(36).slice(-4);
    const dv = f.get("date"); const date = dv ? new Date(dv + ":00+08:00").getTime() : Date.now();
    const tags = (f.get("tags") || "").split(/[,，]/).map(s => s.trim()).filter(Boolean);
    const draft = act === "draft";
    await savePost(env, { slug, title, body, tags, date, draft });
    if (orig && orig !== slug) await env.KV.delete("post:" + orig);
    return redirect(draft ? "/admin" : `/posts/${encodeURIComponent(slug)}/`);
  }
  if (path === "/admin/settings") {
    if (req.method === "POST") {
      const f = await req.formData();
      await env.KV.put("intro", JSON.stringify({ title: f.get("it") || "", text: f.get("ix") || "" }));
      await env.KV.put("about", f.get("about") || "");
      const st = { preset: PRESETS[f.get("preset")] ? f.get("preset") : "default", accent: f.get("useAccent") ? (isHex(f.get("accent")) ? f.get("accent") : "") : "", mode: ["auto","light","dark"].includes(f.get("mode")) ? f.get("mode") : "auto", layout: f.get("layout") === "hux" ? "hux" : "papermod", headerImg: /^(\/img\/[\w.-]+|https:\/\/[^\s"'()<>]+)$/.test(f.get("headerImg") || "") ? f.get("headerImg") : "" };
      await env.KV.put("style", JSON.stringify(st));
      return redirect("/admin/settings?saved=1");
    }
    const i = await getIntro(env);
    const cur = STYLE;
    const sw = Object.entries(PRESETS).map(([k, P]) => `<label style="display:flex;align-items:center;gap:10px;padding:8px;border:1px solid var(--border);border-radius:8px;margin:6px 0;cursor:pointer"><input type=radio name=preset value=${k} ${cur.preset === k ? "checked" : ""} style="width:auto;margin:0"><span style="display:inline-flex;border-radius:6px;overflow:hidden;border:1px solid var(--border)">${[P.light[0], P.light[2], P.accent[0], P.dark[0], P.accent[1]].map(c => `<i style="display:block;width:18px;height:24px;background:${c}"></i>`).join("")}</span>${P.name}</label>`).join("");
    return admPage("设置", `<p><a href=/admin>← 返回后台</a></p>${url.searchParams.has("saved") ? `<p style="color:var(--accent)">已保存 ✓</p>` : ""}<form method=post>
<h3>博客风格</h3><select name=layout><option value=papermod ${cur.layout !== "hux" ? "selected" : ""}>简洁卡片（PaperMod）</option><option value=hux ${cur.layout === "hux" ? "selected" : ""}>大图页头（Hux，旧博客风格）</option></select>
<label>页头背景图（Hux 风格用，可留空用默认）</label><input name=headerImg value="${esc(cur.headerImg || "")}" placeholder="/img/... 或图片网址"><p><input type=file id=hbg accept=image/* style="display:none"><button type=button class="btn sec" onclick="hbg.click()">上传背景图</button><span id=hst></span></p>
<script>document.getElementById("hbg").onchange=async e=>{const f=e.target.files[0];if(!f)return;hst.textContent=" 上传中…";const r=await fetch("/admin/upload",{method:"POST",headers:{"content-type":f.type},body:f});const j=await r.json();if(j.url){document.querySelector("[name=headerImg]").value=j.url;hst.textContent=" 已上传，记得保存"}else hst.textContent=" 失败"}</script>
<h3>配色</h3><p style="font-size:14px;color:var(--secondary)">Hux 风格只用“主色”，配色方案对简洁卡片风格生效。</p>${sw}
<label style="display:flex;align-items:center;gap:8px;margin-top:12px"><input type=checkbox name=useAccent value=1 ${isHex(cur.accent) ? "checked" : ""} style="width:auto;margin:0">自定义主色</label><input type=color name=accent value="${isHex(cur.accent) ? cur.accent : (PRESETS[cur.preset] || PRESETS.default).accent[0]}" style="height:44px;padding:4px">
<label>默认明暗</label><select name=mode>${[["auto","跟随系统"],["light","浅色"],["dark","深色"]].map(([v, n]) => `<option value=${v} ${cur.mode === v ? "selected" : ""}>${n}</option>`).join("")}</select>
<h3>内容</h3><label>首页标题</label><input name=it value="${esc(i.title)}"><label>首页简介</label><input name=ix value="${esc(i.text)}"><label>关于页（Markdown）</label><textarea name=about style="min-height:30vh">${esc(await getAbout(env))}</textarea><button class=btn>保存</button></form>`);
  }
  return notFound();
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url); let path = url.pathname;
    STYLE = { preset: "default", accent: "", mode: "auto", layout: "papermod", ...((await env.KV.get("style", "json")) || {}) };
    if (STYLE.layout === "hux") { INTRO = await getIntro(env); ABOUT_SHORT = plain(await getAbout(env)).slice(0, 60); }
    if (path === "/assets/hux.css") return new Response(HUXCSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
    if (path === "/assets/style.css") return new Response(CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
    if (path.startsWith("/admin")) return admin(req, env, url);
    if (path === "/favicon.ico") path = "/img/favicon";
    if (path.startsWith("/img/")) {
      const { value, metadata } = await env.KV.getWithMetadata("img:" + path.slice(5), "arrayBuffer");
      return value ? new Response(value, { headers: { "content-type": metadata?.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } }) : notFound();
    }
    if (path === "/index.xml") return rss(env, url.origin);
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /admin\n");
    let m;
    if (path === "/" || path === "/posts/" || path === "/posts") return home(env, 1);
    if ((m = path.match(/^\/(?:posts\/)?page\/(\d+)\/?$/))) return home(env, +m[1]);
    if ((m = path.match(/^\/posts\/([^/]+)\/?$/))) return postPage(env, decodeURIComponent(m[1]), url.searchParams.has("preview") && (await authed(req, env)));
    if (path === "/archives/" || path === "/archives") return archives(env);
    if (path === "/tags/" || path === "/tags") return tagsPage(env);
    if ((m = path.match(/^\/tags\/([^/]+)\/(?:page\/(\d+)\/)?$/))) return home(env, +(m[2] || 1), decodeURIComponent(m[1]));
    if (path === "/about/" || path === "/about") return html(page("关于", `<article class=post-single><header class=post-header><h1 class=post-title>关于</h1></header><div class="post-content md-content">${marked.parse(await getAbout(env))}</div></article>`, { bg: "/img/hux-about" }));
    return notFound();
  }
};
