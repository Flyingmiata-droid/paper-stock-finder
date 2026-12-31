from dbp import q
import json
out={}
for name,pat in [('fate','?c <http://dbpedia.org/property/fate> ?v'),('succ','?c <http://dbpedia.org/property/successor> ?v ; a <http://dbpedia.org/ontology/Company>'),('def','?c <http://dbpedia.org/property/defunct> ?v ; a <http://dbpedia.org/ontology/Company>'),
 ('red','?v <http://dbpedia.org/ontology/wikiPageRedirects> ?c . ?c a <http://dbpedia.org/ontology/Company> FILTER(regex(str(?v),"(_Company|_Corporation|_Corp|_Inc|_Incorporated|_Co|_Railroad|_Railway|_Ltd|_Limited|_Airlines|_Air_Lines|_Airways|_Stores)[.]?$"))')]:
    rows=[];o=0
    while True:
        b=q('SELECT ?c ?v WHERE { SELECT ?c ?v WHERE { %s } ORDER BY ?c ?v } LIMIT 10000 OFFSET %d'%(pat,o)); rows+=b; o+=10000
        if len(b)<10000: break
    out[name]=rows; print(name,len(rows),flush=True); json.dump(out,open('dbp.json','w'))
print('DONE')
