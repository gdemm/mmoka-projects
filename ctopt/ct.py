import yaml,sys,copy
CT=[('电信1','ct.090227.xyz'),('电信2','ct.877774.xyz'),('电信3','ct.cloudflare.182682.xyz')]
CF={'hl.mmoka.cc.cd','agsb.mmoka.cc.cd'}
def tf(text):
  d=yaml.safe_load(text); names=[p['name'] for p in d['proxies']]
  if any('电信' in n for n in names): return text,0
  add={}
  newp=[]
  for p in d['proxies']:
    newp.append(p)
    if p.get('servername') in CF and p['server']==p['servername']:
      vs=[]
      for tag,h in CT:
        q=copy.deepcopy(p); q['name']=f"{p['name']}-{tag}"; q['server']=h; newp.append(q); vs.append(q['name'])
      add[p['name']]=vs
  if not add: return text,0
  d['proxies']=newp
  groups=d.setdefault('proxy-groups',[])
  has_auto={b for g in groups if g.get('type')=='url-test' for b in add if b in g['proxies']}
  for g in groups:
    out=[]
    for x in g['proxies']:
      out.append(x)
      if x in add: out+=add[x]
    g['proxies']=out
  for b,vs in add.items():
    if b not in has_auto:
      name=f"{b.split('-')[0]} 自动"
      groups.insert(0,{'name':name,'type':'url-test','url':'https://www.gstatic.com/generate_204','interval':300,'tolerance':50,'proxies':[b]+vs})
      for g in groups:
        if g['name']=='PROXY': g['proxies'].insert(0,name)
  # PROXY first
  groups.sort(key=lambda g:0 if g['name']=='PROXY' else 1)
  return yaml.safe_dump(d,allow_unicode=True,sort_keys=False),sum(len(v) for v in add.values())
if __name__=='__main__':
  t,n=tf(sys.stdin.read()); sys.stderr.write(f'added {n}\n'); sys.stdout.write(t)
