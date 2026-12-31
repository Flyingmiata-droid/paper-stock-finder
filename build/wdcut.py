import json,collections,re
W=json.load(open('wd.json'));T,D=W['T'],W['D'];biz=set(W['biz'])
def one(rows):
    d={}
    for a,b in rows: d.setdefault(a,b)
    return d
lab=one(D['mul']);lab.update(one(D['lab']));wp=one(D['wp'])
alt=collections.defaultdict(set)
for a,b in D['alt']+D['off']: alt[a].add(b)
def yr(rows,fn):
    d={}
    for a,b in rows:
        m=re.match(r'^(\d{4})',b)
        if m: d[a]=fn(d.get(a,int(m[1])),int(m[1]))
    return d
inc=yr(D['inc'],min);dis=yr(D['dis'],max)
ty=collections.defaultdict(set)
for a,b in D['ty']: ty[a].add(b)
nat=collections.defaultdict(set)
for a,b in D['nat']: nat[a].add(b)
cik={}
for q,c in T['P5531']:
    if c.isdigit(): cik.setdefault(q,[]).append(int(c))
rel=collections.defaultdict(list)
def date(t,e):
    x=t or e
    m=re.match(r'^(\d{4})-(\d\d)-(\d\d)',x or '')
    if not m: return ''
    return m[1] if m[2]=='01' and m[3]=='01' else f'{m[1]}-{m[2]}'
allq=set(W['seed'])
for p in ['P1366','P7888','P749','P127','P156']: allq|={r[1] for r in T[p] if r[0] in set() }
near=set(D_ for D_,_ in D['ty'])
for p,k in [('P7888','merged'),('P1366','replaced'),('P156','followed'),('P749','parent'),('P127','owner')]:
    for c,v,t,e in T[p]:
        if c in near and v in lab and v.startswith('Q'):
            # only a company can follow a company here
            if not (ty[v]&biz): continue
            r=[k,lab[v],v,date(t,e)]
            if r not in rel[c] and not any(x[2]==v for x in rel[c]): rel[c].append(r)
out=[]
bad=re.compile(r'^Q\d+$')
for q in near:
    if q not in lab or bad.match(lab[q]): continue
    if not (ty[q]&biz or q in cik): continue
    if not('Q30' in nat[q] or q in cik): 
        pass
    rs=rel[q]
    if any(x[0] in('merged','replaced') for x in rs): rs=[x for x in rs if x[0]!='followed']
    rs=[x for x in rs if x[0]!='owner'][:6]+[x for x in rs if x[0]=='owner'][:1]
    out.append(dict(q=q,w=lab[q],o=sorted(alt[q])[:14],b=inc.get(q),d=dis.get(q),p=wp.get(q),r=rs,k=cik.get(q,[]),us='Q30' in nat[q]))
print(len(out),sum(1 for o in out if o['r']),sum(1 for o in out if o['d']))
json.dump(out,open('wdcut.json','w'))
