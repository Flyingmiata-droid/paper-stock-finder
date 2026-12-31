import subprocess,time,csv,io,json,collections
def q(s):
    for i in range(5):
        r=subprocess.run(['curl','-sS','--http1.1','--compressed','-m','75','-H','Accept: text/csv','-A','PaperStockFinder/0.1 (nick@kaufmanops.com)','--data-urlencode','query='+s,'https://query.wikidata.org/sparql','-w','\n%{http_code}'],capture_output=True,text=True)
        b,_,code=r.stdout.rpartition('\n')
        if r.returncode==0 and code=='200': return [[c.replace('http://www.wikidata.org/entity/','') for c in x] for x in list(csv.reader(io.StringIO(b)))[1:]]
        print('retry',r.returncode,code,b[-100:].replace('\n',' '),flush=True); time.sleep(5+10*i)
    return []
biz={x[0] for x in q('SELECT DISTINCT ?t WHERE { ?t wdt:P279* wd:Q4830453 }')}|{'Q43229'}
print('biz types',len(biz))
T={};typ=collections.defaultdict(set)
for p in ['P1366','P7888','P749','P127','P156','P576','P414']:
    T[p]=q(f'SELECT DISTINCT ?c ?v ?t ?e WHERE {{ ?c wdt:P17 wd:Q30 ; p:{p} ?s . ?s ps:{p} ?v . OPTIONAL{{?s pq:P585 ?t}} OPTIONAL{{?s pq:P580 ?e}} }}')
    ty=q(f'SELECT DISTINCT ?c ?t WHERE {{ ?c wdt:P17 wd:Q30 ; wdt:{p} [] ; wdt:P31 ?t }}')
    for c,t in ty: typ[c].add(t)
    print(p,len(T[p]),len(ty),flush=True); time.sleep(1)
T['P5531']=q('SELECT DISTINCT ?c ?v WHERE { ?c wdt:P5531 ?v }')
sic=set(x[0] for x in T['P5531'])
seed={c for p in T for c in (r[0] for r in T[p]) if (typ[c]&biz) or c in sic}
print('seed',len(seed))
# companies that others point to
near=set()
for p in ['P1366','P7888','P749','P127','P156']:
    near|={r[1] for r in T[p] if r[0] in seed and r[1].startswith('Q')}
allq=sorted(seed|near); print('all',len(allq),flush=True)
D={}
for name,body in [('lab','?c rdfs:label ?v FILTER(lang(?v)="en")'),('mul','?c rdfs:label ?v FILTER(lang(?v)="mul")'),('alt','?c skos:altLabel ?v FILTER(lang(?v)="en")'),('off','?c wdt:P1448 ?v'),('inc','?c wdt:P571 ?v'),('dis','?c wdt:P576 ?v'),('wp','?a schema:about ?c ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?v'),('ty','?c wdt:P31 ?v'),('rep','?c wdt:P1366 ?v'),('mer','?c wdt:P7888 ?v'),('nat','?c wdt:P17 ?v')]:
    rows=[]
    for i in range(0,len(allq),1500):
        rows+=q('SELECT ?c ?v WHERE { VALUES ?c {'+' '.join('wd:'+x for x in allq[i:i+1500])+'} '+body+' }')
    D[name]=rows; print(name,len(rows),flush=True)
json.dump(dict(T=T,D=D,seed=sorted(seed),biz=sorted(biz),typ={k:sorted(v) for k,v in typ.items()}),open('wd.json','w'))
print('DONE')
