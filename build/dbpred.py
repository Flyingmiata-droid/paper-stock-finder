from dbp import q
import json
rows=[]
for suf in ['_Company','_Corporation','_Corp.','_Inc.','_Incorporated','_Co.','_Railroad','_Railway','_Airlines','_Air_Lines','_Airways','_Inc','_Corp','_Co','_Stores']:
    b=q('SELECT ?c ?v WHERE { ?v <http://dbpedia.org/ontology/wikiPageRedirects> ?c . ?c a <http://dbpedia.org/ontology/Company> FILTER(strends(str(?v),"%s")) } LIMIT 10000'%suf); rows+=b; print(suf,len(b),flush=True); json.dump(rows,open('red.json','w'))
print('DONE')
