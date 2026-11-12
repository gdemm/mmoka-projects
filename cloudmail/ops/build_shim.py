# Bundles mail-worker/dist into a JS module so the Worker can serve the SPA without the
# Workers static-assets upload API (whose JWT auth is clobbered by the sandbox's token injection).
import os, json, base64, re, mimetypes
D='/workspace/work/cloudmail/mail-worker/dist'
OUT='/workspace/work/cloudmail/ops/shim/assets-data.js'
TEXT={'.html','.js','.css','.json','.txt','.md','.svg','.webmanifest','.ts','.map','.xml'}
MT={'.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8',
 '.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png',
 '.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8',
 '.md':'text/markdown; charset=utf-8','.ts':'text/plain; charset=utf-8','.ico':'image/x-icon','.jpg':'image/jpeg'}
files={}
for r,_,fs in os.walk(D):
  for f in fs:
    p=os.path.join(r,f); rel='/'+os.path.relpath(p,D)
    if rel in ('/_headers','/.assetsignore'): continue
    ext=os.path.splitext(f)[1].lower(); b=open(p,'rb').read()
    ct=MT.get(ext) or mimetypes.guess_type(f)[0] or 'application/octet-stream'
    if ext in TEXT:
      try: files[rel]=[ct,0,b.decode('utf-8')]; continue
      except UnicodeDecodeError: pass
    files[rel]=[ct,1,base64.b64encode(b).decode()]
# parse _headers (path glob -> headers)
rules=[]; cur=None
for line in open(os.path.join(D,'_headers')).read().splitlines():
  if not line.strip(): continue
  if not line[0].isspace(): cur=[line.strip(),{}]; rules.append(cur)
  else: k,v=line.strip().split(':',1); cur[1][k.strip()]=v.strip()
open(OUT,'w').write('export const FILES=%s;\nexport const RULES=%s;\n'%(json.dumps(files),json.dumps(rules)))
print(len(files),'files')
