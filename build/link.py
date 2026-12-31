import zipfile,json,pickle,collections
from multiprocessing import Pool
Z='submissions.zip';ZZ=None
F={'SC TO-T','SC 14D1','425','SC TO-T/A','SC 14D1/A','SC TO-C','SC 13E3'}
def init():
    global ZZ; ZZ=zipfile.ZipFile(Z)
def work(ch):
    o=[]
    for n in ch:
        t=ZZ.read(n)
        if b'"SC TO' not in t and b'"SC 14D1' not in t and b'"425"' not in t and b'"SC 13E3' not in t: continue
        j=json.loads(t)
        r=j if 'submissions' in n[4:] else j['filings']['recent']
        nm=j.get('name')
        for f,d,a in zip(r['form'],r['filingDate'],r['accessionNumber']):
            if f in F: o.append((a,int(n[3:13]),nm,f,d))
    return o
if __name__=='__main__':
    ns=[n for n in zipfile.ZipFile(Z).namelist() if n.startswith('CIK')]
    ch=[ns[i:i+3000] for i in range(0,len(ns),3000)];R=[]
    with Pool(2,initializer=init) as p:
        for i,o in enumerate(p.imap_unordered(work,ch)): R+=o; print(i,len(ch),len(R),flush=True)
    pickle.dump(R,open('links.pkl','wb')); print('DONE')
