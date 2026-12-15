import urllib.request,json,os
for path in ['/','/api/data','/api/session','/app.js','/style.css']:
    with urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','5500')+path,timeout=5) as r:
        body=r.read();assert r.status==200
        print(path,r.status,len(body))
        if path=='/api/data':
            doc=json.loads(body);s=next(s for s in doc['seasons'] if s['id']=='S12')
            assert [d['points'] for d in s['standings']['drivers']]==[327,289,229,172]
            assert [d['points'] for d in s['standings']['teams']]==[327,289,229,172]
            print('S12 piloti e costruttori: OK')
