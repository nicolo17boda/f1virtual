import json
import tempfile
import unittest
from pathlib import Path
import app
from scripts.export_public import export
from scripts.build_pages import build


class PagesTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.old_db = app.DB
        app.DB = str(self.root / 'championship.db')
        app.init()

    def tearDown(self):
        app.DB = self.old_db
        self.temp.cleanup()

    def test_only_published_sports_data_is_exported(self):
        with app.connect() as db:
            season = app.load(db, 'S12')
            season['privateKey'] = 'PRIVATE_SEASON_SENTINEL'
            season['races'][14]['results'] = [{'note': 'UNPUBLISHED_RESULT_SENTINEL'}]
            db.execute('UPDATE seasons SET body=? WHERE id=?', (json.dumps(season), 'S12'))
            db.execute('INSERT INTO drafts VALUES (?,?,?)', ('S12-15', 'PRIVATE_DRAFT_SENTINEL', 'PRIVATE_TOKEN'))
            db.execute('INSERT INTO audit (race,before,after) VALUES (?,?,?)', ('S12-1', 'PRIVATE_AUDIT_SENTINEL', '{}'))
        output = self.root / 'public.json'
        payload = export(app.DB, output)
        serialized = output.read_text()
        for secret in ['PRIVATE_', 'UNPUBLISHED_RESULT_SENTINEL']:
            self.assertNotIn(secret, serialized)
        s12 = next(s for s in payload['seasons'] if s['id'] == 'S12')
        self.assertEqual([d['points'] for d in s12['standings']['drivers']], [327, 289, 229, 172])
        self.assertEqual([d['points'] for d in s12['standings']['teams']], [327, 289, 229, 172])
        self.assertEqual(s12['races'][14]['results'], [])
        with app.connect() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM drafts').fetchone()[0], 1)

    def test_pages_build_supports_repository_subpath_and_excludes_private_files(self):
        snapshot = self.root / 'public.json'
        export(app.DB, snapshot)
        output = self.root / 'f1virtual'
        build(output, snapshot)
        index = (output / 'index.html').read_text()
        script = (output / 'app.js').read_text()
        self.assertIn('name="fv-mode" content="static"', index)
        self.assertNotIn('class="admin-link"', index)
        self.assertNotIn('src="/', index)
        self.assertNotIn('href="/', index)
        self.assertNotIn('src="/images/', script)
        self.assertTrue((output / 'data/public.json').is_file())
        self.assertTrue((output / 'images/team-mercedes.png').is_file())
        files = [str(p.relative_to(output)) for p in output.rglob('*') if p.is_file()]
        self.assertEqual(len(files), 16)
        for name in files:
            self.assertFalse(name.endswith(('.db', '.py', '.env')))
            self.assertNotIn('password', name)
        with self.assertRaises(ValueError):
            build(output, snapshot)

    def test_asset_paths_work_in_source_preview_and_public_subpath(self):
        import re
        from urllib.parse import urljoin, urlsplit
        repo = Path(__file__).resolve().parents[1]
        output = self.root / 'f1virtual'
        build(output, repo / 'data/public.json')
        for base, root, html in [
            ('http://localhost:5500/static/index.html', repo, repo / 'static/index.html'),
            ('https://example.test/f1virtual/', self.root, output / 'index.html'),
        ]:
            paths = re.findall(r'(?:src|href)="([^"#]+)"', html.read_text())
            for path in paths:
                resolved = urlsplit(urljoin(base, path)).path.lstrip('/')
                self.assertTrue((root / resolved).is_file(), (base, path, resolved))
        landing = (repo / 'index.html').read_text()
        self.assertIn("location.replace('static/index.html' + location.search + location.hash)", landing)


if __name__ == '__main__':
    unittest.main()
