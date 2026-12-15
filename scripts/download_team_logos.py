"""Download identified F1 team logo assets as PNG. Does not modify source images."""
from pathlib import Path
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
import json,struct
ROOT=Path(__file__).resolve().parents[1]
TEAMS=['mercedes','ferrari','redbullracing','mclaren','racingbulls','alpine','williams','astonmartin','cadillac']
def fetch(team):
    original=f'https://media.formula1.com/image/upload/c_lfill,w_48/q_auto/v1740000001/common/f1/2026/{team}/2026{team}logowhite.webp'
    url=original.replace('c_lfill,w_48/q_auto','c_fit,w_320/f_png')
    with urlopen(Request(url,headers={'User-Agent':'FormulaVirtual-local-preview/1.0'}),timeout=30) as r:body=r.read()
    if body[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError(f'{team}: not PNG')
    width,height=struct.unpack('>II',body[16:24])
    filename=f'team-{team}.png';(ROOT/'images'/filename).write_bytes(body)
    print(f'{filename}: {width}x{height}, {len(body)} bytes')
    return {'team':team,'file':filename,'sourcePage':'https://www.formula1.com/en/teams','originalAsset':original,'downloadUrl':url,'downloaded':'2026-12-15','variant':'2026 white logo; identification only, not a reconstruction of historical branding','rights':'Team trademarks and source rights retained by their respective owners; no open-license claim.'}
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=4) as pool:records=list(pool.map(fetch,TEAMS))
    (ROOT/'images/team-logo-sources.json').write_text(json.dumps(records,indent=2)+'\n')
