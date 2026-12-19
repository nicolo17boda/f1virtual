"""Build a static, read-only public portal for GitHub Pages project URLs."""
import argparse
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def build(output, snapshot):
    output = Path(output).resolve()
    snapshot = Path(snapshot).resolve()
    payload = json.loads(snapshot.read_text())
    if not payload.get('seasons') or not payload.get('publishedAt'):
        raise ValueError('Snapshot pubblico mancante o non valido')
    # Fail on a non-empty output: never accidentally ship stale files or secrets.
    if output.exists() and any(output.iterdir()):
        raise ValueError(f'La cartella di build deve essere vuota: {output}')
    output.mkdir(parents=True, exist_ok=True)
    for name in ('index.html', 'app.js', 'style.css'):
        shutil.copyfile(ROOT / 'static' / name, output / name)
    index = (output / 'index.html').read_text()
    # Source HTML lives in /static; the public build lives alongside /images.
    index = index.replace('../images/', 'images/')
    index = index.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n    <meta name="fv-mode" content="static">')
    index = index.replace('      <a class="admin-link" href="#admin">Race control ↗</a>\n', '')
    index = index.replace('ANTEPRIMA LOCALE · DATI SPORTIVI S1–S12', 'FORMULA VIRTUAL · ARCHIVIO DEL CAMPIONATO')
    (output / 'index.html').write_text(index)
    (output / '.nojekyll').write_text('')
    (output / 'data').mkdir()
    shutil.copyfile(snapshot, output / 'data/public.json')
    (output / 'images').mkdir()
    # Explicit asset allowlist: don't copy the workspace or future unrelated uploads.
    assets = ['logos12c.png', 'banners12.jpg']
    manifest = json.loads((ROOT / 'images/team-logo-sources.json').read_text())
    assets += [entry['file'] for entry in manifest]
    for name in assets:
        if Path(name).name != name or Path(name).suffix not in {'.png', '.jpg'}:
            raise ValueError(f'Asset non valido: {name}')
        shutil.copyfile(ROOT / 'images' / name, output / 'images' / name)
    print(f'Build Pages pronta: {output} ({len(assets)} immagini)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default=ROOT / '_site')
    parser.add_argument('--snapshot', default=ROOT / 'data/public.json')
    args = parser.parse_args()
    build(args.output, args.snapshot)
