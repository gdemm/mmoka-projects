// 遥测清理 AI 隐私扫描中转：App 发来每个应用的权限/流量摘要，用 Workers AI 判断隐私上传风险
const MODEL = '@cf/qwen/qwen3-30b-a3b-fp8';
const APP_TOKEN = 'tc-ai-scan-v1';
const MAX_APPS = 40;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-app-token' };
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors } });

const SYSTEM = `你是安卓手机隐私审计专家，熟悉国行 ROM 预装的运营商自注册/遥测组件（如 SystemHelper、RegService、DeviceReg、UEInfoCheck、AutoRegSms）和常见 SDK 的数据收集行为。
根据每个应用的包名、名称、是否系统应用、已授予的敏感权限、近 7 天上传流量(upMB7d)、是否开机自启(boot)，判断它在后台收集并上传用户隐私（位置、设备与 SIM 标识、通讯录、短信、通话、已安装应用列表、使用记录等）的可能性。
规则：
- risk 只能是 "高"、"中"、"低"。系统核心组件（框架、电话、设置、输入法、相机等用户必需功能）不要因为权限多就判高，但要说明。
- 无用户界面的系统包同时持有定位/电话状态/应用列表权限、开机自启且有上传，倾向判高。
- reason 用中文，不超过 40 字，说清依据。
- advice 只能是 "可卸载"、"建议停用"、"保留"，系统必需组件一律"保留"。
- 只输出 JSON：{"results":[{"pkg":"包名","risk":"高|中|低","reason":"","advice":""}]}，每个输入应用都要有一条。`;

function cleanApps(list) {
  if (!Array.isArray(list)) return null;
  return list.slice(0, MAX_APPS).map(a => ({
    pkg: String(a.pkg || '').slice(0, 120),
    label: String(a.label || '').slice(0, 60),
    system: !!a.system,
    perms: Array.isArray(a.perms) ? a.perms.slice(0, 30).map(p => String(p).replace(/^android\.permission\./, '').slice(0, 80)) : [],
    upMB7d: Math.round((Number(a.upMB7d) || 0) * 100) / 100,
    boot: !!a.boot,
  })).filter(a => /^[A-Za-z0-9_.]+$/.test(a.pkg));
}

function parseOut(text) {
  if (!text) return null;
  text = String(text).replace(/<think>[\s\S]*?<\/think>/g, '');
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return null;
  try { const d = JSON.parse(text.slice(s, e + 1)); return Array.isArray(d.results) ? d.results : null; } catch { return null; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (url.pathname === '/health') return json({ ok: true, model: MODEL });
    if (url.pathname !== '/scan' || req.method !== 'POST') return json({ error: 'not found' }, 404);
    if (req.headers.get('x-app-token') !== APP_TOKEN) return json({ error: 'forbidden' }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
    const apps = cleanApps(body && body.apps);
    if (!apps || !apps.length) return json({ error: 'no apps' }, 400);
    const msgs = [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: '/no_think\n' + JSON.stringify(apps) },
    ];
    let results = null, lastErr = '';
    for (let i = 0; i < 2 && !results; i++) {
      try {
        const r = await env.AI.run(MODEL, { messages: msgs, max_tokens: 4000, temperature: 0.2 });
        const text = r && (r.response ?? (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content));
        results = parseOut(typeof text === 'string' ? text : JSON.stringify(text));
        if (!results) lastErr = 'unparsable';
      } catch (e) { lastErr = String(e && e.message || e).slice(0, 200); }
    }
    if (!results) return json({ error: 'ai failed', detail: lastErr }, 502);
    const ok = new Set(apps.map(a => a.pkg));
    const risk = v => (v === '高' || v === '中' || v === '低') ? v : '中';
    const advice = v => (v === '可卸载' || v === '建议停用' || v === '保留') ? v : '保留';
    results = results.filter(r => r && ok.has(r.pkg)).map(r => ({ pkg: r.pkg, risk: risk(r.risk), reason: String(r.reason || '').slice(0, 80), advice: advice(r.advice) }));
    return json({ model: MODEL, results });
  },
};
