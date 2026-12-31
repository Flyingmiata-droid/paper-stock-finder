import json,subprocess,re,concurrent.futures as cf,time,threading,urllib.request
sec=json.load(open('sec.json')); jobs=[(s['k'],e[2],e[0]) for s in sec for e in s['e'] if e[1]=='BK' and e[0]<'2004-08-24']
print(len(jobs),len({j[0] for j in jobs}),flush=True)
lock=threading.Lock();last=[0.0]
def get(j):
    k,a,d=j
    with lock:
        w=last[0]+0.125-time.time()
        if w>0: time.sleep(w)
        last[0]=time.time()
    for i in range(3):
        try:
            r=urllib.request.Request(f'https://www.sec.gov/Archives/edgar/data/{k}/{a}.txt',headers={'User-Agent':'NPK Capital LLC nick@kaufmanops.com','Accept-Encoding':'identity','Range':'bytes=0-120000'})
            t=urllib.request.urlopen(r,timeout=30).read(120000).decode('latin1'); t=re.sub(r'<[^>]+>|&nbsp;|\s+',' ',t).lower()
            hit=re.search(r'(filed|commenced|filing|entered|confirm\w*|appoint\w*).{0,200}(chapter (11|7)|bankruptcy court|bankruptcy code|receivership|receiver)|(chapter (11|7)|bankruptcy court|receiver\b).{0,200}(filed|commenced|confirm\w*|petition|appoint\w*|order)',t)
            return a,bool(hit)
        except Exception as e: err=str(e); time.sleep(1+i*3)
    return a,None
out={}
with cf.ThreadPoolExecutor(8) as ex:
    for i,(a,h) in enumerate(ex.map(get,jobs)):
        out[a]=h
        if i%300==0: print(i,sum(1 for v in out.values() if v),sum(1 for v in out.values() if v is None),flush=True); json.dump(out,open('bk.json','w'))
json.dump(out,open('bk.json','w')); print('DONE',len(out),sum(1 for v in out.values() if v),sum(1 for v in out.values() if v is None))
