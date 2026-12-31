import json,urllib.parse,re,collections,os
d=json.load(open('dbp.json'));w=json.load(open('wdcut.json'))
def t(u): return urllib.parse.unquote(u.rsplit('/resource/',1)[-1]).replace('_',' ')
def val(v):
    v=t(v) if v.startswith('http://dbpedia') else v
    v=re.sub(r'https?://\S+','',v); v=re.sub(r'\{\{.*?\}\}|<[^>]*>|\[\[|\]\]','',v)
    v=re.sub(r'(Corporation|Company|Railroad|Railway|Inc\.?|Co\.|Corp\.?|Group|Airlines|Bank)(?=[A-Z][a-z])',r'\1, ',v)
    v=v.replace('\u2014',', ').replace('\u2013','-').replace('\u2192',' to ').strip(' *;,.\n'); return re.sub(r'\s+',' ',v)
F=collections.defaultdict(list)
for k in ('fate','succ','def'):
    for c,v in d[k]:
        x=val(v)
        if x and x not in F[(k,t(c))]: F[(k,t(c))].append(x)
n=collections.Counter()
red=collections.defaultdict(list)
if os.path.exists('red.json'):
    for c,v in json.load(open('red.json')): red[t(c)].append(t(v))
for o in w:
    p=o.get('p')
    if not p: continue
    f=[x for x in F.get(('fate',p),[]) if 3<len(x)<=170 and not re.fullmatch(r'[\d\W]+',x)]
    if f: o['x']='; '.join(f[:3])[:260]; n['fate']+=1
    s=[x for x in F.get(('succ',p),[]) if 2<len(x)<=80 and not re.fullmatch(r'[\d\W]+',x)]
    if s: o['s']=', '.join(s[:5]); n['succ']+=1
    if not o['d']:
        y=[int(m) for x in F.get(('def',p),[]) for m in re.findall(r'\b(1[789]\d\d|20[012]\d)\b',x)]
        if y: o['dw']=max(y); n['def']+=1
    pt=re.sub(r'\s*\([^)]*\)$','',p)
    if pt!=o['w'] and pt not in o['o']: o['o'].append(pt)
    if p in red: o['u']=red[p][:25]; n['red']+=1
print(n); json.dump(w,open('wdfull.json','w'))
for o in w:
    if o['w'] in('Studebaker','Penn Central Transportation Company','Eastern Air Lines','NYNEX','Digital Equipment Corporation'): print(o['w'],o.get('x'),'|',o.get('s'),o['d'],o.get('dw'))
