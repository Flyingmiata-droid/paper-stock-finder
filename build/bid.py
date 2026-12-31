import pickle,json,collections,re
R=pickle.load(open('links.pkl','rb')); sec={s['k']:s for s in json.load(open('sec.json'))}
N={k:n for a,k,n,f,d in R if n};N.update({k:v['n'] for k,v in sec.items()})
A=collections.defaultdict(dict)
for a,k,n,f,d in R:
    if N.get(k): A[a][k]=(N[k],f,d)
def mon(d): return int(d[:4])*12+int(d[5:7])
org=re.compile(r"\b(INC|CORP|CO|COMPANY|LTD|LP|L P|LLC|L\.?L\.?C|PLC|GROUP|HOLDINGS?|PARTNERS|BANCORP|N\.?V|S\.?A|AG|GMBH|BV|B V|AB|SPA|SE|PTY|TRUST|FUND|CORPORATION|INCORPORATED|LIMITED|INTERNATIONAL|INDUSTRIES)\b",re.I)
out=collections.defaultdict(lambda:collections.defaultdict(list))
for a,m in A.items():
    if not 2<=len(m)<=6: continue
    for k,(n,f,d) in m.items():
        s=sec.get(k)
        if not s or f in('SC TO-C',): continue
        if mon(s['l'])-mon(d)>14: continue      # it kept filing: not taken over here
        if s['t']: continue
        for k2,(n2,f2,d2) in m.items():
            if k2==k or not org.search(n2): continue
            if mon(sec[k2]['l']) - mon(d) <=2 and not sec[k2]['t'] if k2 in sec else False: continue
            out[k][(k2,n2)].append((d,a,f))
res={}
def then(k,n,d):
    s=sec.get(k)
    if not s: return n
    for a,f,t in sorted(s['a'],key=lambda x:x[2]):
        if t[:7]>=d[:7]: return a
    return s['n']
for k,v in out.items():
    rows=[]
    for (k2,n2),L in v.items():
        L.sort(); rows.append([then(k2,n2,L[-1][0]),L[-1][0][:7],L[-1][1],{'S':'offer','4':'deal'}[L[-1][2][0]] if L[-1][2]!='SC 13E3' else 'private',k2,len(L)])
    # the acquirer usually has the longer SEC life; keep up to 3
    rows.sort(key=lambda r:(-(r[4] in sec),-r[5])); res[k]=[r[:5] for r in rows[:3]]
print(len(res)); json.dump(res,open('bid.json','w'))
for s in sec.values():
    if s['n'] in('IOMEGA CORP','SHIVA CORP','CRAY RESEARCH INC','NETSCAPE COMMUNICATIONS CORP','ENRON CORP','COMPAQ COMPUTER CORP','GENENTECH INC','AT&T CORP','LOTUS DEVELOPMENT CORP'): print(s['n'],s['l'],res.get(s['k']))
import random;random.seed(3)
for k in random.sample(sorted(res),12): print(sec[k]['n'],'<-',res[k])
