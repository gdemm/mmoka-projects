#!/bin/sh
# 用 ../index.html 重新生成 worker.js 并部署到 ms.mmoka.cc.cd（Worker minisocial）。supabase-js 的 UMD 文件内置为 /sb.js。
set -e; cd "$(dirname "$0")"
python3 - <<'P'
import json
h=open('../index.html').read()
h=h.replace('<script type="module">','<script src="/sb.js"></script>\n<script type="module">',1).replace("import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';","const { createClient } = window.supabase;")
lib=open('sb.umd.js').read()
open('worker.js','w').write("const H=%s;const L=%s;export default{fetch(r){const p=new URL(r.url).pathname;if(p==='/sb.js')return new Response(L,{headers:{'content-type':'application/javascript; charset=utf-8','cache-control':'public, max-age=86400'}});return new Response(H,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'}});}};"%(json.dumps(h),json.dumps(lib)))
P
curl -s -X PUT https://api.cloudflare.com/client/v4/accounts/24ff8b96267678ac0930727f5f9bc558/workers/scripts/minisocial -F 'metadata={"main_module":"worker.js","compatibility_date":"2026-10-01"};type=application/json' -F 'worker.js=@worker.js;type=application/javascript+module' | python3 -c 'import sys,json;print("deployed:",json.load(sys.stdin)["success"])'
