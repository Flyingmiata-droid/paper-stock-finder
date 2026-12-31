import zipfile,json,collections,re,sys,pickle
from multiprocessing import Pool
Z='submissions.zip'
def names():
    with zipfile.ZipFile(Z) as z: return z.namelist()
STOCK=re.compile(r'^(10-K|10-Q|10-KSB|10KSB|10QSB|10-QSB|10-K405|10-KT|10-12G|10-12B|15-12G|15-12B|15-15D|25-NSE|25|8-K|8-K12B|8-K12G3|DEF 14A|DEFM14A|PREM14A|DEFM14C|S-1|S-4|20-F|40-F|ARS)(/A)?$')
def scan(form,date,acc,items,ev,cnt):
    for f,d,a,i in zip(form,date,acc,items):
        b=f.split('/')[0]
        cnt[b]+=1
        its=i.split(',') if i else []
        if b in('DEFM14A','DEFM14C','15-12G','15-12B','25','25-NSE','8-K12B','8-K12G3'): ev.append((d,b,a))
        elif b=='8-K' and (('1.03' in its) or ('3' in its and d<'2004-08-24')): ev.append((d,'BK',a))
        elif b=='8-K' and '5.01' in its: ev.append((d,'CTRL',a))
ZZ=None
def init():
    global ZZ; ZZ=zipfile.ZipFile(Z)
def work(chunk):
    out=[]
    z=ZZ
    if 1:
        for n in chunk:
            j=json.loads(z.read(n))
            if 'submissions' in n[4:]:
                ev=[];c=collections.Counter()
                scan(j['form'],j['filingDate'],j['accessionNumber'],j.get('items',['']*len(j['form'])),ev,c)
                out.append(('X',n[3:13],ev,dict(c),min(j['filingDate'],default=None),max(j['filingDate'],default=None)))
                continue
            r=j['filings']['recent'];ev=[];c=collections.Counter()
            scan(r['form'],r['filingDate'],r['accessionNumber'],r['items'],ev,c)
            if not any(STOCK.match(f) for f in c) and not j['filings'].get('files'): continue
            out.append(('M',n[3:13],ev,dict(c),min(r['filingDate'],default=None),max(r['filingDate'],default=None),
              j['name'],j.get('stateOfIncorporation') or '',(j['addresses'].get('business')or{}).get('stateOrCountry') or '',j.get('sic') or '',j.get('entityType'),j.get('tickers') or [],
              [(f['name'],(f.get('from')or'')[:10],(f.get('to')or'')[:10]) for f in j.get('formerNames',[])],j.get('ein') or ''))
    return out
if __name__=='__main__':
    ns=[n for n in names() if n.startswith('CIK')]
    print(len(ns))
    ch=[ns[i:i+2000] for i in range(0,len(ns),2000)]
    res=[]
    with Pool(2,initializer=init) as p:
        for o in p.imap_unordered(work,ch): 
            res+=o; print(len(res),flush=True)
    pickle.dump(res,open('raw.pkl','wb')); print(len(res))
