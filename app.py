import os,json,sqlite3,secrets,time,hashlib,hmac,copy,mimetypes
from pathlib import Path
from http.cookies import SimpleCookie
from wsgiref.simple_server import make_server, WSGIServer
from socketserver import ThreadingMixIn
from scripts.import_source import build
from scripts.sporting import confirmed_season, statistics, rank_rows, finish_position
ROOT=Path(__file__).parent
DB=os.environ.get('FV_DB',str(ROOT/'data/formula.db'))
SESSIONS={}; ATTEMPTS={}

class PreviewServer(ThreadingMixIn, WSGIServer):
    # Browser preconnections must not block other requests in the local preview.
    daemon_threads = True
    request_queue_size = 128

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(20)
        return connection, address

def connect():
    db=sqlite3.connect(DB);db.execute('PRAGMA journal_mode=WAL');return db

def init():
    with connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS seasons (id TEXT PRIMARY KEY, body TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS drafts (race TEXT PRIMARY KEY, body TEXT NOT NULL, token TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, race TEXT, before TEXT, after TEXT)')
        for s in build(os.environ.get('FV_SOURCE'))[0]:db.execute('INSERT OR IGNORE INTO seasons VALUES (?,?)',(s['id'],json.dumps(s)))

def standings(s):
    s = confirmed_season(s)
    metrics = statistics(s)
    out = []
    for d in s['drivers']:
        results = [(race, r) for race in s['races'] if race['status'] == 'published'
                   for r in race['results'] if r['driver'] == d['id']]
        out.append(dict(d, **metrics[d['id']],
                        points=d['sourcePoints'] + sum(r['points'] for _, r in results) - d.get('importedSum', d['sourcePoints']),
                        trend=[sum(r['points'] for race, r in results if race['round'] <= i['round'])
                               for i in s['races'] if i['status'] == 'published']))
    teams = []
    if all(d['team'] for d in s['drivers']):
        for name in dict.fromkeys([d['team'] for d in s['drivers']] + [r['team'] for race in s['races'] for r in race['results'] if r['team']]):
            totals = dict(wins=0, poles=0, sprintWins=0, sprintPoles=0)
            for race in s['races']:
                if race['status'] != 'published': continue
                results = [r for r in race['results'] if r.get('team') == name]
                names = {d['name'] for d in s['drivers'] if any(r['driver']==d['id'] for r in results)}
                totals['wins'] += sum(finish_position(r, race)==1 for r in results)
                totals['sprintWins'] += sum(finish_position(r, race, sprint=True)==1 for r in results)
                totals['poles'] += int(race.get('pole') in names)
                totals['sprintPoles'] += int(race.get('sprintPole') in names)
            complete = all(v['winsComplete'] for v in metrics.values())
            poles_complete = all(v['polesComplete'] for v in metrics.values())
            teams.append(dict(name=name, points=sum(r['points'] for race in s['races'] if race['status']=='published' for r in race['results'] if r['team']==name),
                              **totals, winsComplete=complete, polesComplete=poles_complete))
    else:
        teams = [dict(name=t['name'], points=t['sourcePoints']) for t in s['teams']]
    return {'drivers': rank_rows(out), 'teams': rank_rows(teams)}

def load(db,sid):
    row=db.execute('SELECT body FROM seasons WHERE id=?',(sid,)).fetchone()
    if not row:raise ValueError('Stagione non trovata')
    return confirmed_season(json.loads(row[0]))

def preview(s,p):
    s=copy.deepcopy(s);race=next((r for r in s['races'] if r['id']==p['race']),None)
    if not race:raise ValueError('GP non trovato')
    if p.get('version')!=race['version']:raise ValueError('Il GP è cambiato: ricarica prima di modificare')
    results=[];seen=set();positions=set();sprintpositions=set()
    for x in p['results']:
        d=next((d for d in s['drivers'] if d['id']==x['driver']),None)
        if not d or d['id'] in seen:raise ValueError('Pilota non valido o duplicato')
        seen.add(d['id'])
        pos=x.get('position');sp=x.get('sprintPosition')
        for val,used in [(pos,positions),(sp,sprintpositions)]:
            if val is not None:
                if type(val)!=int or not 1<=val<=99 or val in used:raise ValueError('Posizioni non valide o duplicate')
                used.add(val)
        def number(v):
            if type(v) not in [int,float] or not 0<=v<=1000:raise ValueError('Punti non validi')
            return v
        if pos and pos>len(s['rules']['race']) and x.get('racePoints') is None:raise ValueError('Posizione senza punteggio configurato: inserisci punti manuali e motivazione')
        if sp and sp>len(s['rules']['sprint']) and x.get('sprintPoints') is None:raise ValueError('Sprint senza punteggio configurato: inserisci punti manuali e motivazione')
        rp=number(x['racePoints']) if x.get('racePoints') is not None else (s['rules']['race'][pos-1] if pos and pos<=len(s['rules']['race']) else 0)
        sprint=number(x['sprintPoints']) if x.get('sprintPoints') is not None else (s['rules']['sprint'][sp-1] if sp and sp<=len(s['rules']['sprint']) else 0)
        penalty=number(x.get('penalty',0));note=str(x.get('note','')).strip()[:500]
        if (penalty or x.get('racePoints') is not None or x.get('sprintPoints') is not None) and not note:raise ValueError('Motiva penalità e punti manuali')
        if not d['team']:raise ValueError('Assegna una scuderia a tutti gli iscritti prima della pubblicazione')
        results.append({'driver':d['id'],'team':d['team'],'position':pos,'sprintPosition':sp,'racePoints':rp,'sprintPoints':sprint,'penalty':penalty,'points':rp+sprint-penalty,'note':note,'raw':''})
    if seen!={d['id'] for d in s['drivers']}:raise ValueError('Inserisci tutti gli iscritti; usa 0 punti per assenti o ritirati')
    if not any(x.get('position') or x.get('racePoints') is not None for x in p['results']):raise ValueError('Inserisci almeno un risultato')
    pole=str(p.get('pole',''))
    if pole and pole not in [d['name'] for d in s['drivers']]:raise ValueError('Pole non valida')
    sprint_pole=str(p.get('sprintPole',race.get('sprintPole','')))
    if sprint_pole and sprint_pole not in [d['name'] for d in s['drivers']]:raise ValueError('Pole sprint non valida')
    race.update(sprintPole=sprint_pole,results=results,status='published',origin='Gestionale',pole=pole,poleTime=str(p.get('poleTime',''))[:40],version=race['version']+1)
    return s,race

def application(env,start):
    def respond(data,status='200 OK',headers=None):
        payload=json.dumps(data).encode() if not isinstance(data,bytes) else data
        start(status,[('Content-Type','application/json; charset=utf-8'),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff')]+(headers or []));return [payload]
    path=env['PATH_INFO'];method=env['REQUEST_METHOD']
    try:
        if path in {'/static', '/static/', '/static/index.html'}:
            start('302 Found', [('Location', '/'), ('Cache-Control', 'no-store'), ('Content-Length', '0')])
            return [b'']
        cookie=SimpleCookie(env.get('HTTP_COOKIE',''));token=cookie['fv'].value if 'fv' in cookie else '';session=SESSIONS.get(token,0);authed=session>time.time()
        if path.startswith('/api/'):
            if method=='GET':
                if path=='/api/session':return respond({'authenticated':authed})
                if path=='/api/data':
                    with connect() as db:seasons=[confirmed_season(json.loads(r[0])) for r in db.execute('SELECT body FROM seasons')]
                    return respond({'seasons':[dict(s,standings=standings(s)) for s in seasons]})
            if method!='POST':return respond({'error':'Metodo non supportato'},'405 Method Not Allowed')
            origin=env.get('HTTP_ORIGIN')
            if origin and origin!=f"{env.get('wsgi.url_scheme','http')}://{env.get('HTTP_HOST')}":return respond({'error':'Origine non valida'},'403 Forbidden')
            if env.get('CONTENT_TYPE','').split(';')[0]!='application/json':raise ValueError('Richiesta JSON richiesta')
            length=int(env.get('CONTENT_LENGTH') or 0)
            if length>100000:raise ValueError('Richiesta troppo grande')
            p=json.loads(env['wsgi.input'].read(length))
            if path=='/api/login':
                ip=env.get('REMOTE_ADDR','');attempts=[t for t in ATTEMPTS.get(ip,[]) if t>time.time()-300]
                ATTEMPTS[ip]=attempts+[time.time()]
                if len(attempts)>=10:return respond({'error':'Troppi tentativi. Attendi 5 minuti.'},'429 Too Many Requests')
                password=os.environ.get('FV_ADMIN_PASSWORD','')
                if not password or not hmac.compare_digest(str(p.get('password','')),password):return respond({'error':'Password non valida'},'401 Unauthorized')
                token=secrets.token_urlsafe(32);SESSIONS[token]=time.time()+28800
                return respond({'ok':True},headers=[('Set-Cookie',f'fv={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+('; Secure' if env['wsgi.url_scheme']=='https' else ''))])
            if not authed:return respond({'error':'Accesso richiesto'},'401 Unauthorized')
            if path=='/api/logout':SESSIONS.pop(token,None);return respond({'ok':True},headers=[('Set-Cookie','fv=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict')])
            with connect() as db:
                db.execute('BEGIN IMMEDIATE')
                s=load(db,p['season'])
                if int(s['id'][1:])<12:raise ValueError('Archivio S1–S11 in sola lettura: usa S12 o crea una nuova stagione da S12')
                if path=='/api/preview':
                    candidate,race=preview(s,p);drafttoken=secrets.token_urlsafe(24)
                    db.execute('INSERT OR REPLACE INTO drafts VALUES (?,?,?)',(p['race'],json.dumps(p),drafttoken))
                    return respond({'token':drafttoken,'standings':standings(candidate),'race':race})
                if path=='/api/publish':
                    row=db.execute('SELECT body,token FROM drafts WHERE race=?',(p['race'],)).fetchone()
                    if not row or row[1]!=p.get('token'):raise ValueError('Anteprima scaduta: generane una nuova')
                    candidate,race=preview(s,json.loads(row[0]))
                    db.execute('INSERT INTO audit (race,before,after) VALUES (?,?,?)',(p['race'],json.dumps(s),json.dumps(candidate)))
                    db.execute('UPDATE seasons SET body=? WHERE id=?',(json.dumps(candidate),s['id']))
                    db.execute('DELETE FROM drafts WHERE race=?',(p['race'],))
                    return respond({'ok':True})
                if path=='/api/config':
                    action=p['action']
                    if action=='race':
                        name=str(p['name']).strip()[:80]
                        if not name:raise ValueError('Nome GP richiesto')
                        existing=next((r for r in s['races'] if r['id']==p.get('race')),None)
                        if existing:existing.update(name=name,date=str(p.get('date',''))[:30],version=existing['version']+1)
                        else:s['races'].append({'id':s['id']+'-'+secrets.token_hex(4),'round':len(s['races'])+1,'name':name,'date':str(p.get('date',''))[:30],'status':'scheduled','version':0,'origin':'Gestionale','pole':'','poleTime':'','results':[]})
                    elif action=='driver':
                        name=str(p['name']).strip().upper()[:60];team=str(p['team']).strip()[:60];number=str(p.get('number',''))[:3]
                        if not name or not team:raise ValueError('Nickname e scuderia obbligatori')
                        if any(d['name']==name for d in s['drivers']):raise ValueError('Pilota già presente')
                        s['drivers'].append({'id':name+(' #'+number if number else ''),'name':name,'number':number,'team':team,'sourcePoints':0})
                    elif action=='team':
                        d=next((d for d in s['drivers'] if d['id']==p['driver']),None)
                        team=str(p['team']).strip()[:60]
                        if not d or not team:raise ValueError('Pilota e scuderia richiesti')
                        d['team']=team
                    elif action=='rules':
                        for k in ['race','sprint']:
                            vals=p[k]
                            if not isinstance(vals,list) or not vals or len(vals)>30 or any(type(v)!=int or not 0<=v<=100 for v in vals):raise ValueError('Punteggi non validi')
                            s['rules'][k]=vals
                    elif action=='season':
                        sid=str(p['id'])
                        if not sid.startswith('S') or not sid[1:].isdigit():raise ValueError('Usa un identificativo S seguito da un numero')
                        new={'id':sid,'drivers':copy.deepcopy(s['drivers']),'teams':[],'races':[],'rules':copy.deepcopy(s['rules'])}
                        for d in new['drivers']:d['sourcePoints']=0;d['importedSum']=0
                        db.execute('INSERT INTO seasons VALUES (?,?)',(sid,json.dumps(new)))
                        return respond({'ok':True})
                    else:raise ValueError('Operazione non valida')
                    # Invalidate previews after configuration changes.
                    for race in s['races']:db.execute('DELETE FROM drafts WHERE race=?',(race['id'],))
                    db.execute('INSERT INTO audit (race,before,after) VALUES (?,?,?)',('config:'+s['id'],json.dumps(load(db,s['id'])),json.dumps(s)))
                    db.execute('UPDATE seasons SET body=? WHERE id=?',(json.dumps(s),s['id']))
                    return respond({'ok':True})
            return respond({'error':'Endpoint non trovato'},'404 Not Found')
        if path.startswith('/images/'):
            image_root=(ROOT/'images').resolve()
            file=(image_root/path[len('/images/'):]).resolve()
            if file.parent!=image_root or file.suffix.lower() not in {'.png','.jpg','.jpeg','.webp','.svg','.ico'} or not file.is_file():
                return respond({'error':'Immagine non trovata'},'404 Not Found')
        else:
            file=ROOT/'static'/('index.html' if path=='/' or '.' not in path else path.lstrip('/'))
            if file.parent!=ROOT/'static' or not file.is_file():return respond({'error':'Non trovato'},'404 Not Found')
        start('200 OK',[('Content-Type',mimetypes.guess_type(str(file))[0] or 'text/plain'),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'self'; frame-ancestors 'none'")]);return [file.read_bytes()]
    except (ValueError,KeyError,TypeError,StopIteration,sqlite3.IntegrityError) as e:return respond({'error':str(e)},'400 Bad Request')

if __name__=='__main__':
    init()
    if not os.environ.get('FV_ADMIN_PASSWORD'):print('Imposta FV_ADMIN_PASSWORD per abilitare il pannello admin.')
    host=os.environ.get('FV_HOST','127.0.0.1');port=int(os.environ.get('PORT','5500'))
    try:
        server=make_server(host,port,application,server_class=PreviewServer)
    except OSError as error:
        raise SystemExit(f'Impossibile avviare Formula Virtual su {host}:{port}: {error}. Chiudi altri server sulla stessa porta (es. Live Server) oppure imposta PORT.')
    print(f'Formula Virtual — http://{host}:{port}',flush=True)
    server.serve_forever()
