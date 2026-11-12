# 从上游仓库抽取内置数据（MIT），生成 src/data.js
import json, re, subprocess
UP='/workspace/work/feedsieve'
kp=json.load(open(f'{UP}/community/keyword-packs/official.json'))
packs=[]
for p in kp['packs']:
    rules=[]
    for r in p['rules']:
        if r.get('terms'):
            rules.append([r['phrase'], r['terms'], r.get('max_gap',12)])
        else:
            rules.append(r['phrase'])
    packs.append({'id':p['id'],'name':p['name']['zh'],'rules':rules})
vt=json.load(open(f'{UP}/apps/extension/src/lib/detection/variant-tables.json'))
def flat(m): return ''.join(k+v if len(k)==1 and len(v)==1 else '' for k,v in m.items())
# 所有映射都是单字符→单字符?
for name,m in vt.items():
    bad=[(k,v) for k,v in m.items() if len(k)!=1 or len(v)!=1]
    if bad: print(name,'multi',len(bad),bad[:3])
# 上游 0.18 已删除评语池：沿用 src/data.js 里已有的评语
import os
old=open('src/data.js').read()
roasts=json.loads(old[old.index('{'):old.rindex('};')+1])['roasts']
merged={}
for name in ['confusables','radicals','trad_simp']:
    merged.update(vt[name])
single=''.join(k+v for k,v in merged.items() if len(k)==1 and len(v)==1)
multi={k:v for k,v in merged.items() if not(len(k)==1 and len(v)==1)}
variants={'pairs':single,'multi':multi}
data={'packVersion':kp['pack_version'],'packs':packs,
      'variants':variants,
      'roasts':roasts}
s='// 由 extract_data.py 生成：上游开源词库 / 变体映射 / AI 味评语（MIT）\nconst XS_DATA = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n'
open('src/data.js','w').write(s)
print(len(s.encode()), 'bytes', sum(len(p['rules']) for p in packs),'rules')
