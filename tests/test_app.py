import unittest,tempfile,os,json,io,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import app

class ChampionshipTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();app.DB=self.tmp.name+'/test.db';app.init();os.environ['FV_ADMIN_PASSWORD']='test-secret';app.ATTEMPTS.clear();self.cookie=''
    def tearDown(self):self.tmp.cleanup()
    def request(self,path,p=None):
        raw=json.dumps(p).encode() if p is not None else b'';meta={}
        env={'PATH_INFO':'/api/'+path,'REQUEST_METHOD':'POST' if p is not None else 'GET','CONTENT_TYPE':'application/json','CONTENT_LENGTH':str(len(raw)),'wsgi.input':io.BytesIO(raw),'wsgi.url_scheme':'http','HTTP_HOST':'localhost','HTTP_ORIGIN':'http://localhost','HTTP_COOKIE':self.cookie}
        def start(status,headers):meta.update(status=status,headers=dict(headers))
        body=b''.join(app.application(env,start));return meta,json.loads(body)
    def login(self):
        meta,_=self.request('login',{'password':'test-secret'});self.cookie=meta['headers']['Set-Cookie'].split(';')[0]
    def payload(self,race='S12-15',version=0):
        with app.connect() as db:s=app.load(db,'S12')
        return {'season':'S12','race':race,'version':version,'pole':'BOSSO','poleTime':'1:20:123','results':[{'driver':d['id'],'position':i+1,'sprintPosition':None,'racePoints':None,'sprintPoints':None,'penalty':0,'note':''} for i,d in enumerate(s['drivers'])]}
    def test_preview_entrypoints(self):
        for path in ['/static', '/static/', '/static/index.html']:
            meta={}
            def start(status,headers):meta.update(status=status,headers=dict(headers))
            body=b''.join(app.application({'PATH_INFO':path,'REQUEST_METHOD':'GET'},start))
            self.assertEqual(meta['status'],'302 Found')
            self.assertEqual(meta['headers']['Location'],'/')
            self.assertEqual(body,b'')
        for path in ['/', '/index.html', '/style.css', '/app.js']:
            meta={}
            def start(status,headers):meta.update(status=status,headers=dict(headers))
            body=b''.join(app.application({'PATH_INFO':path,'REQUEST_METHOD':'GET'},start))
            self.assertEqual(meta['status'],'200 OK')
            self.assertEqual(meta['headers']['Cache-Control'],'no-store')
            self.assertTrue(body)

    def test_s12_reconciliation(self):
        with app.connect() as db:s=app.load(db,'S12')
        st=app.standings(s)
        self.assertEqual([(d['name'],d['points']) for d in st['drivers']],[('BODA',327),('BOSSO',289),('FUSO',229),('COSTA',172)])
        self.assertEqual([(d['name'],d['points']) for d in st['teams']],[('RedBull',327),('Mercedes',289),('McLaren',229),('Cadillac',172)])
        self.assertEqual(len([r for r in s['races'] if r['status']=='scheduled']),8)
        self.assertEqual(s['races'][5]['results'][0]['sprintPoints'],8)
    def test_preview_publish_correct_restart(self):
        self.login();p=self.payload();_,before=self.request('data');_,pre=self.request('preview',p);_,after=self.request('data');self.assertEqual(before,after)
        req={'season':'S12','race':p['race'],'token':pre['token']}
        self.assertEqual(self.request('publish',req)[0]['status'],'200 OK')
        self.assertEqual(self.request('publish',req)[0]['status'],'400 Bad Request')
        with app.connect() as db:s=app.load(db,'S12')
        self.assertEqual(app.standings(s)['drivers'][1]['points'],314)
        p=self.payload(version=1);p['results'][0]['penalty']=5;p['results'][0]['note']='Penalità sportiva'
        _,pre=self.request('preview',p);self.request('publish',dict(req,token=pre['token']))
        app.init()
        with app.connect() as db:
            s=app.load(db,'S12');self.assertEqual(db.execute('SELECT count(*) FROM audit').fetchone()[0],2)
        self.assertEqual(app.standings(s)['drivers'][1]['points'],309)
        self.assertEqual(next(t['points'] for t in app.standings(s)['teams'] if t['name']=='Mercedes'),309)
        self.assertEqual(s['races'][14]['version'],2)
    def test_unauthorized_validation_and_stale(self):
        self.assertEqual(self.request('preview',self.payload())[0]['status'],'401 Unauthorized');self.login()
        p=self.payload();p['results'][1]['position']=1
        self.assertEqual(self.request('preview',p)[0]['status'],'400 Bad Request')
        p=self.payload();p['results'][0]['racePoints']=99
        self.assertEqual(self.request('preview',p)[0]['status'],'400 Bad Request')
        _,first=self.request('preview',self.payload());_,second=self.request('preview',self.payload())
        self.assertEqual(self.request('publish',{'season':'S12','race':'S12-15','token':first['token']})[0]['status'],'400 Bad Request')
        self.request('publish',{'season':'S12','race':'S12-15','token':second['token']})
        self.assertEqual(self.request('preview',self.payload())[0]['status'],'400 Bad Request')
    def test_shared_rank_and_transfer(self):
        self.login();self.request('config',{'season':'S12','action':'team','driver':'BOSSO #51','team':'New Team'})
        _,pre=self.request('preview',self.payload());self.request('publish',{'season':'S12','race':'S12-15','token':pre['token']})
        with app.connect() as db:s=app.load(db,'S12')
        teams={t['name']:t['points'] for t in app.standings(s)['teams']}
        self.assertEqual(teams['Mercedes'],289);self.assertEqual(teams['New Team'],25)
        s['drivers'][0]['sourcePoints']+=38
        # All public ranks use competition ranking; a direct fixture creates a tie.
        for d in s['drivers']:d['sourcePoints']=d['importedSum']=0
        s['races']=[]
        self.assertEqual([x['rank'] for x in app.standings(s)['drivers']],[1,1,1,1])
    def test_configuration_invalidates_preview(self):
        self.login();_,pre=self.request('preview',self.payload())
        self.request('config',{'season':'S12','action':'race','race':'S12-15','name':'MONZA','date':'2026-12-20T21:30'})
        self.assertEqual(self.request('publish',{'season':'S12','race':'S12-15','token':pre['token']})[0]['status'],'400 Bad Request')
        self.assertEqual(self.request('config',{'season':'S12','action':'season','id':'S13'})[0]['status'],'200 OK')
        with app.connect() as db:self.assertEqual(app.load(db,'S13')['races'],[])

if __name__=='__main__':unittest.main()
