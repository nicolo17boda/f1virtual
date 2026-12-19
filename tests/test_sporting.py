import copy
import unittest
import app
from scripts.sporting import confirmed_season, rank_rows, finish_position, has_sprint
from scripts.export_public import public_season


class SportingRulesTests(unittest.TestCase):
    def fixture(self):
        drivers = [dict(id=name, name=name, team=team, number=None, sourcePoints=100)
                   for name, team in [('A', 'X'), ('B', 'Y')]]
        race = dict(id='S13-1', round=1, name='MONZA', status='published',
                    pole='A', sprintPole='A', poleTime='1:20:000', version=0,
                    results=[dict(driver='A', team='X', position=2, sprintPosition=1,
                                  racePoints=18, sprintPoints=8, points=26, penalty=0, raw='26'),
                             dict(driver='B', team='Y', position=1, sprintPosition=2,
                                  racePoints=25, sprintPoints=7, points=26, penalty=6, raw='26')])
        for d, r in zip(drivers, race['results']):
            d['importedSum'] = r['points']
        return dict(id='S13', drivers=drivers, teams=[], rules={}, races=[race])

    def test_sprint_win_and_pole_decide_tied_championship(self):
        season = self.fixture()
        classified = app.standings(season)
        # A's sprint victory matches B's GP victory; A wins on two poles.
        self.assertEqual([(d['name'], d['rank']) for d in classified['drivers']], [('A', 1), ('B', 2)])
        self.assertEqual([(t['name'], t['rank']) for t in classified['teams']], [('X', 1), ('Y', 2)])
        a = classified['drivers'][0]
        self.assertEqual((a['wins'], a['sprintWins'], a['poles'], a['sprintPoles']), (0, 1, 1, 1))

    def test_victories_take_precedence_over_poles(self):
        season = self.fixture()
        race = copy.deepcopy(season['races'][0])
        race.update(id='S13-2', round=2, sprintPole='')
        for result in race['results']:
            result.update(sprintPosition=None, sprintPoints=0, points=18, penalty=result['racePoints']-18)
        season['races'].append(race)
        for d, result in zip(season['drivers'], race['results']):
            d['importedSum'] += result['points']
        classified = app.standings(season)
        self.assertEqual(classified['drivers'][0]['name'], 'B')
        self.assertEqual(classified['teams'][0]['name'], 'Y')

    def test_missing_sprint_pole_keeps_tie_unresolved(self):
        season = self.fixture()
        season['races'][0].pop('sprintPole')
        self.assertEqual([d['rank'] for d in app.standings(season)['drivers']], [1, 1])

    def test_unknown_finishes_do_not_resolve_a_title(self):
        season = self.fixture()
        for row in season['races'][0]['results']:
            row.update(position=None, sprintPosition=None, racePoints=None, sprintPoints=None)
        self.assertEqual([d['rank'] for d in app.standings(season)['drivers']], [1, 1])

    def test_identical_tiebreaks_remain_shared(self):
        rows = [dict(name=name, points=100, wins=2, sprintWins=1, poles=3,
                     sprintPoles=1, winsComplete=True, polesComplete=True) for name in ['B', 'A']]
        self.assertEqual([r['rank'] for r in rank_rows(rows)], [1, 1])

    def test_confirmations_preserve_sources_and_export_sprint_pole(self):
        season = self.fixture()
        season['id'] = 'S12'
        season['races'][0].update(id='S12-6', pole='BODAx2')
        season['races'][0].pop('sprintPole')
        confirmed = confirmed_season(season)
        self.assertEqual(confirmed['races'][0]['pole'], 'BODA')
        self.assertEqual(confirmed['races'][0]['sprintPole'], 'BODA')
        self.assertEqual(season['races'][0]['pole'], 'BODAx2')
        self.assertNotIn('sprintPole', season['races'][0])
        public = public_season(season)
        self.assertEqual(public['races'][0]['sprintPole'], 'BODA')
        self.assertEqual(public['rules']['tie'], 'wins_then_poles_including_sprint')
        season['id'] = 'S2'
        self.assertEqual(public_season(season)['champions'], {'drivers':'BOSSO', 'teams':'Mercedes-AMG'})

    def test_fastest_lap_bonus_recovers_historical_results(self):
        for score, expected in [(26,1),(19,2),(16,3),(13,4),(11,5),(9,6),(7,7),(5,8)]:
            result = dict(points=score, raw=str(score), penalty=0)
            race = dict(id='S6-1', results=[result])
            self.assertEqual(finish_position(result, race), expected)
            self.assertFalse(has_sprint(race))
        results = [dict(points=p, raw=str(p)) for p in [26,18,15,12,10,8,6,4,2,1]]
        race = dict(id='S9-1', results=results)
        self.assertEqual([finish_position(r,race) for r in results], list(range(1,11)))

    def test_bonus_does_not_apply_to_other_seasons_or_sprints(self):
        result = dict(points=26, raw='26')
        self.assertIsNone(finish_position(result, dict(id='S12-1',results=[result])))
        result['sprintPoints'] = 8
        self.assertIsNone(finish_position(result, dict(id='S6-1',results=[result])))
        result['racePoints'] = 18
        self.assertEqual(finish_position(result, dict(id='S6-1',results=[result])), 2)
        result['position'] = 4
        self.assertEqual(finish_position(result, dict(id='S6-1',results=[result])), 4)

    def test_dnf_does_not_block_other_drivers_and_ambiguous_two_is_preserved(self):
        results = [dict(points=26,raw='26'), dict(points=18,raw='18'), dict(points=0,raw='DNF')]
        race = dict(id='S8-1',results=results)
        self.assertEqual([finish_position(r,race) for r in results], [1,2,None])
        result = dict(points=2,raw='2')
        self.assertIsNone(finish_position(result, dict(id='S8-1',results=[result])))
        result = dict(points=19,raw='19',penalty=1)
        self.assertIsNone(finish_position(result, dict(id='S8-1',results=[result])))


if __name__ == '__main__':
    unittest.main()
