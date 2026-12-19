"""Export only published sports data from SQLite; never credentials, drafts or audit."""
import argparse
import json
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import standings
from scripts.sporting import confirmed_season


def pick(value, keys):
    return {key: value[key] for key in keys if key in value}


def public_season(season):
    season = confirmed_season(season)
    for race in season['races']:
        if race['status'] != 'published':
            race['results'] = []
    public = {'id': season['id'], 'rules': season['rules'], 'races': []}
    if 'champions' in season:
        public['champions'] = season['champions']
    public['drivers'] = [pick(d, ('id', 'name', 'number', 'team')) for d in season['drivers']]
    public['teams'] = [pick(t, ('name', 'sourcePoints')) for t in season['teams']]
    for race in season['races']:
        item = pick(race, ('id', 'round', 'name', 'date', 'status', 'origin', 'pole', 'poleTime', 'sprintPole', 'version'))
        item['results'] = [pick(r, (
            'driver', 'team', 'points', 'raw', 'position', 'sprintPosition',
            'racePoints', 'sprintPoints', 'penalty', 'note',
        )) for r in race['results']] if race['status'] == 'published' else []
        public['races'].append(item)
    classified = standings(season)
    public['standings'] = {
        'drivers': [pick(d, ('id', 'name', 'number', 'team', 'points', 'rank', 'gap',
                           'wins', 'podiums', 'knownFinishes', 'poles', 'sprintWins', 'sprintPoles', 'winsComplete', 'polesComplete', 'trend'))
                    for d in classified['drivers']],
        'teams': [pick(t, ('name', 'points', 'rank', 'gap', 'wins', 'poles', 'sprintWins', 'sprintPoles', 'winsComplete', 'polesComplete')) for t in classified['teams']],
    }
    return public


def export(database, destination):
    database = Path(database).resolve()
    if not database.is_file():
        raise ValueError(f'Database non trovato: {database}. Avvia prima il gestionale locale.')
    # Read-only connection: exporting must never alter the championship database.
    with sqlite3.connect(database.as_uri() + '?mode=ro', uri=True) as db:
        seasons = [json.loads(row[0]) for row in db.execute('SELECT body FROM seasons')]
    payload = {
        'publishedAt': datetime.now(timezone.utc).isoformat(),
        'seasons': [public_season(s) for s in seasons],
    }
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix('.tmp')
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(destination)
    return payload


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--database', default=ROOT / 'data/formula.db')
    parser.add_argument('--output', default=ROOT / 'data/public.json')
    args = parser.parse_args()
    result = export(args.database, args.output)
    print(f"Esportate {len(result['seasons'])} stagioni pubbliche in {args.output}")
