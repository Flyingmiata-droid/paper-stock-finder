import subprocess,json,csv,io,time,urllib.parse
def q(s):
    for i in range(3):
        r=subprocess.run(['curl','-sS','--compressed','-m','90','-A','PaperStockFinder/0.1 (nick@kaufmanops.com)','-H','Accept: text/csv','--data-urlencode','query='+s,'https://dbpedia.org/sparql','-w','\n%{http_code}'],capture_output=True,text=True)
        b,_,c=r.stdout.rpartition('\n')
        if c=='200': return list(csv.reader(io.StringIO(b)))[1:]
        print('retry',c,b[:150],r.stderr[:100],flush=True); time.sleep(5)
    return []
if __name__=='__main__':
    print(q('SELECT ?p ?v WHERE { <http://dbpedia.org/resource/Studebaker> ?p ?v FILTER(regex(str(?p),"fate|success|defunct|predecessor")) }'))
    print(q('SELECT ?p ?v WHERE { <http://dbpedia.org/resource/Penn_Central_Transportation_Company> ?p ?v FILTER(regex(str(?p),"fate|success|defunct|predecessor")) }'))
    print(q('SELECT (COUNT(*) AS ?n) WHERE { ?c <http://dbpedia.org/property/fate> ?v }'))
    print(q('SELECT (COUNT(*) AS ?n) WHERE { ?c <http://dbpedia.org/property/successor> ?v ; a <http://dbpedia.org/ontology/Company> }'))
