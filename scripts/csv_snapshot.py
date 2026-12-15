"""Convert a directory of S1.csv ... S12.csv (UTF-8) to snapshot JSON."""
import csv,json,sys
from pathlib import Path
root=Path(sys.argv[1]);out={}
for i in range(1,13):
    p=root/f'S{i}.csv'
    if p.exists():
        with p.open(encoding='utf-8-sig',newline='') as f:out[f'S{i}']={'values':list(csv.reader(f)),'range':'CSV export'}
if not out:raise SystemExit('Nessuna scheda S1.csv ... S12.csv trovata')
Path(sys.argv[2]).write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(f'Convertite {len(out)} schede')
