import pickle,json,re,collections
R=pickle.load(open('raw.pkl','rb'))
X=collections.defaultdict(list)
for r in R:
    if r[0]=='X': X[r[1]].append(r)
strong={'10-K','10-Q','10-KSB','10KSB','10QSB','10-QSB','10-K405','10-KT','10-12G','10-12B','15-12G','15-12B','25','25-NSE','DEF 14A','DEFM14A','PREM14A','DEFM14C','20-F','40-F','ARS','S-1','10KSB40','10-KSB40','SB-2','10SB12G','S-4'}
abs_=re.compile(r'\b(TRUST|FUNDING|SECURITI[SZ]ATION|RECEIVABLES|CERTIFICATES|PASS.THROUGH|MORTGAGE LOAN|HOME EQUITY|AUTO LEASE|MASTER CREDIT|DEPOSITOR|LOAN ASSET|REMIC)\b.*(\d{4}|[- ]\d|SERIES|\bABS\b)|\bSERIES \d{4}|\d{4}-[A-Z0-9]{1,5}\b')
org=re.compile(r'\b(INC|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|LP|L P|LLC|PLC|BANK|BANC|BANCORP|TRUST|FUND|GROUP|HOLDING|HOLDINGS|PARTNERS|SYSTEMS|INDUSTRIES|INTERNATIONAL|TECHNOLOGIES|FINANCIAL|ENERGY|N V|S A|AG|SA|NV|ASSOCIATES|PARTNERSHIP|REALTY|PROPERTIES|INCOME|ENTERPRISES|RESOURCES|COMMUNICATIONS|PRODUCTS|SERVICES|ASSOCIATION|INSURANCE|LABORATORIES|MINES|MINING|OIL|GAS|ELECTRIC|POWER|RAILROAD|RAILWAY|INVESTORS|CAPITAL|STORES|FOODS|PHARMACEUTICALS|[A-Z]*(?:COM|TECH|TEK|NET|BANCSHARES))\b')
out=[];drop=collections.Counter();ex=collections.defaultdict(list)
for r in R:
    if r[0]!='M': continue
    _,cik,ev,c,f,l,name,sti,hq,sic,et,tk,fn,ein=r
    ev=list(ev);c=collections.Counter(c)
    for x in X.get(cik,[]):
        ev+=x[2];c.update(x[3]);f=min(f or x[4],x[4]);l=max(l or x[5],x[5])
    why=None
    if not any(k in c for k in strong): why='weak'
    elif sic=='6189' or abs_.search(name.upper()): why='abs'
    elif not sti and not sic and (not ein or ein=='000000000') and not org.search(name.upper()): why='person'
    elif et=='investment' and not tk: why='fund'
    if why: drop[why]+=1; ex[why].append(name); continue
    ev=sorted(set(ev))
    # keep it short: first and last of each kind
    keep=[]
    for k in {e[1] for e in ev}:
        es=[e for e in ev if e[1]==k]; keep+=es[:2]+es[-1:]
    keep=sorted(set(keep))
    out.append(dict(k=int(cik),n=name,st=sti,hq=hq,t=tk,a=fn,f=f,l=l,e=keep))
print(len(out),drop)
import random; random.seed(1)
for w in ex: print(w,random.sample(ex[w],12))
# leftover persons?
susp=[o['n'] for o in out if not org.search(o['n'].upper()) and not o['st'] and re.fullmatch(r'[A-Z][A-Za-z\'-]+ [A-Z][A-Za-z]+( [A-Z]\.?)?( JR| SR)?',o['n'])]
print(len(susp),random.sample(susp,min(40,len(susp))))
S=set(x for x in susp);out=[o for o in out if not(o['n'] in S and not o['t'])];print(len(out))
json.dump(out,open('sec.json','w'))
