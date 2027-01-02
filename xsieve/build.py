# 组装 xsieve-lite.user.js（meta + IIFE(data + lib + app)）并生成 worker.js 与测试用 lib bundle
import json, re
meta=open('src/meta.txt').read()
data=open('src/data.js').read()
lib=open('src/lib.js').read()
app=open('src/app.js').read()
script=meta+"(() => {\n  'use strict';\n"+data+lib+app+"})();\n"
open('xsieve-lite.user.js','w').write(script)
# 测试 bundle：只含纯函数
names=sorted(set(re.findall(r'^  (?:function|const|let) ([A-Za-z_$][\w$]*)', lib, re.M)))
open('test/lib.bundle.cjs','w').write(data+lib+"\nmodule.exports = {"+", ".join(names+['XS_DATA'])+"};\n")
M=script[:script.index('// ==/UserScript==')+len('// ==/UserScript==')]+"\n"
S=script
# 独立「X滤·去广告」xad.user.js（手写，不经构建）也由同一 Worker 托管：/xad.user.js、/xad.meta.js
A=open('xad.user.js').read()
AM=A[:A.index('// ==/UserScript==')+len('// ==/UserScript==')]+"\n"
worker=("const S="+json.dumps(S)+";const M="+json.dumps(M)+";const A="+json.dumps(A)+";const AM="+json.dumps(AM)+";\n"
 "export default{fetch(r){const p=new URL(r.url).pathname;const h={'content-type':'text/javascript; charset=utf-8','cache-control':'max-age=300','access-control-allow-origin':'*'};"
 "if(p==='/xad.meta.js')return new Response(AM,{headers:h});if(p==='/xad.user.js')return new Response(A,{headers:h});"
 "if(p.endsWith('.meta.js'))return new Response(M,{headers:h});if(p.endsWith('.user.js'))return new Response(S,{headers:h});"
 "return new Response('<a href=\"/xsieve-lite.user.js\">安装 X滤</a>',{headers:{'content-type':'text/html; charset=utf-8'}})}}\n")
open('worker.js','w').write(worker)
print('script',len(S.encode()),'bytes; worker',len(worker.encode()))
