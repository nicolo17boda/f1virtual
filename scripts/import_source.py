"""Read-only snapshot adapter. No source spreadsheet writes."""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

def build(path=None):
    source=json.loads(Path(path or ROOT/'data/source.json').read_text())
    seasons=[]; report=[]
    for key, sheet in source.items():
        rows=sheet['values']; cell=lambda r,c: rows[r][c] if r<len(rows) and c<len(rows[r]) else ''
        header=next(i for i,r in enumerate(rows) if r and r[0]=='DRIVERS')
        teamcol=14 if int(key[1:])>=9 else 10
        drivers=[]; teams=[]
        for i in range(6,header):
            name=cell(i,2)
            if str(cell(i,0)).isdigit() and name and str(cell(i,4)).isdigit():
                drivers.append({'id':name,'name':name.split(' #')[0],'number':name.split('#')[-1] if '#' in name else None,'team':None,'sourcePoints':int(cell(i,4))})
            if str(cell(i,teamcol-2)).isdigit() and cell(i,teamcol):
                teams.append({'name':cell(i,teamcol),'sourcePoints':int(cell(i,teamcol+2))})
        if key in ['S8','S9','S12']:
            for d,t in zip(drivers,teams): d['team']=t['name']
        names=next((r[2:] for r in rows[:header] if len(r)>3 and r[2] in ['AUSTRALIA','BAHRAIN']),[])
        n=len(names) or len(rows[header])-2
        pole=next((r for r in rows if r and r[0]=='POLE POSITION'),[])
        times=next((r for r in rows if r and r[0]=='TIME'),[])
        races=[]
        for j in range(n):
            results=[]
            for d in drivers:
                r=next((r for r in rows[header+1:] if r and r[0]==d['id']),[])
                raw=r[j+2] if len(r)>j+2 else ''
                if raw!='':
                    points=float(raw) if re.fullmatch(r'\d+(\.\d+)?',str(raw)) else 0
                    results.append({'driver':d['id'],'team':d['team'],'points':points,'raw':raw,'position':None,'racePoints':None,'sprintPoints':None,'penalty':0,'note':''})
            # Text statuses alone do not prove a future event took place (S10).
            played=any(isinstance(x['raw'],(int,float)) or re.fullmatch(r'\d+',str(x['raw'])) for x in results) or (len(pole)>j+2 and bool(pole[j+2]))
            if key=='S3' and j==6: played=True
            races.append({'id':f'{key}-{j+1}','round':j+1,'name':names[j].strip() if names else f'GP {j+1}', 'date':'','status':'published' if played else ('scheduled' if key=='S12' else 'unavailable'),'version':0,'origin':'Google Sheets','pole':pole[j+2] if len(pole)>j+2 else '', 'poleTime':times[j+2].strip() if len(times)>j+2 else '', 'results':results if played else []})
        if key=='S12':
            split={5:{'BOSSO':(18,8),'FUSO':(15,6),'BODA':(25,7)},10:{'BOSSO':(25,7),'FUSO':(15,6),'BODA':(18,8),'COSTA':(12,5)}}
            for i,parts in split.items():
                for r in races[i]['results']:
                    name=r['driver'].split(' #')[0]
                    if name in parts and r['points']==sum(parts[name]):r['racePoints'],r['sprintPoints']=parts[name]
        for d in drivers:
            total=sum(r['points'] for race in races for r in race['results'] if r['driver']==d['id'])
            d['importedSum']=total
            report.append({'season':key,'driver':d['id'],'sheet':d['sourcePoints'],'calculated':total,'match':total==d['sourcePoints']})
        seasons.append({'id':key,'drivers':drivers,'teams':teams,'races':races,'rules':{'race':[25,18,15,12], 'sprint':[8,7,6,5], 'tie':'wins_then_poles_including_sprint','bonus':False}})
    return seasons,report

if __name__=='__main__':
    import sys
    data,report=build(sys.argv[1] if len(sys.argv)>1 else None)
    (ROOT/'data/import-report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps({'seasons':len(data),'checks':len(report),'mismatches':[r for r in report if not r['match']]},indent=2))
