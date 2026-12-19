"""Confirmed sporting rules and statistics, without modifying source results."""
import copy
import re
from itertools import groupby

GP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1]
TIE_RULE = 'wins_then_poles_including_sprint'


def confirmed_season(source):
    season = copy.deepcopy(source)
    season['rules']['tie'] = TIE_RULE
    if season['id'] in {'S6', 'S7', 'S8', 'S9', 'S10'}:
        season['rules']['fastestLapBonus'] = 1
    if season['id'] == 'S2':
        season['champions'] = {'drivers': 'BOSSO', 'teams': 'Mercedes-AMG'}
    for race in season['races']:
        if season['id'] == 'S12' and race['id'] == 'S12-6' and race.get('pole') == 'BODAx2':
            race['pole'] = 'BODA'
            race['sprintPole'] = 'BODA'
    return season


def fastest_lap_bonus(race):
    # Confirmed by the organiser for S6–S10 only.
    return bool(re.match(r'^S(?:6|7|8|9|10)-', race.get('id', '')))


def has_sprint(race):
    maximum = 26 if fastest_lap_bonus(race) else 25
    return bool(race.get('sprintPole')) or any(
        x.get('sprintPoints') or x.get('sprintPosition') or x.get('points', 0) > maximum or
        re.search(r'[+]|sprint', str(x.get('raw', '')) + ' ' + x.get('note', ''), re.I)
        for x in race['results'])


def finish_position(result, race, sprint=False):
    position = result.get('sprintPosition' if sprint else 'position')
    if isinstance(position, int) and not isinstance(position, bool) and position > 0:
        return position
    points = result.get('sprintPoints' if sprint else 'racePoints')
    bonus = not sprint and fastest_lap_bonus(race)
    if points is None:
        if sprint or has_sprint(race):
            return None
        if bonus:
            # A DNF or ambiguous score belonging to another driver must not
            # erase a recoverable result. Check this row on its own.
            if result.get('penalty') or result.get('note') or not re.fullmatch(
                    r'\d+(?:\.\d+)?', str(result.get('raw', result.get('points', '')))):
                return None
        elif not all(
            not x.get('penalty') and not x.get('note') and
            re.fullmatch(r'\d+(?:\.\d+)?', str(x.get('raw', x.get('points', '')))) and
            (x.get('points') == 0 or x.get('points') in GP_POINTS)
            for x in race['results']):
            return None
        points = result.get('points')
    scale = SPRINT_POINTS if sprint else GP_POINTS
    candidates = [i + 1 for i, score in enumerate(scale)
                  if points == score or (bonus and points == score + 1)]
    if len(candidates) == 1:
        return candidates[0]
    if bonus and points == 2:
        # 2 could mean P9 or P10 + fastest lap. One unambiguous bonus on a
        # different row establishes that this driver's 2 points mean P9.
        recipients = [x for x in race['results'] if x is not result and
                      not x.get('penalty') and not x.get('note') and
                      (x.get('racePoints') if x.get('racePoints') is not None else x.get('points'))
                      in {score + 1 for score in GP_POINTS} - set(GP_POINTS)]
        if len(recipients) == 1 and not has_sprint(race):
            return 9
    return None


def statistics(season):
    stats = {d['id']: dict(wins=0, podiums=0, knownFinishes=0, poles=0,
                          sprintWins=0, sprintPoles=0, winsComplete=True, polesComplete=True)
             for d in season['drivers']}
    for race in season['races']:
        if race['status'] != 'published':
            continue
        sprint = has_sprint(race)
        names = {d['name'] for d in season['drivers']}
        pole_known = race.get('pole') in names
        sprint_pole_known = race.get('sprintPole') in names
        for d in season['drivers']:
            row = stats[d['id']]
            row['poles'] += int(race.get('pole') == d['name'])
            row['sprintPoles'] += int(race.get('sprintPole') == d['name'])
            row['polesComplete'] &= pole_known and (not sprint or sprint_pole_known)
        for result in race['results']:
            row = stats.get(result['driver'])
            if row is None:
                continue
            position = finish_position(result, race)
            row['knownFinishes'] += int(position is not None)
            row['wins'] += int(position == 1)
            row['podiums'] += int(position in (1, 2, 3))
            # Zero race points without a penalty cannot indicate a winning result.
            no_win = (result.get('racePoints') if result.get('racePoints') is not None else result.get('points')) == 0 and not result.get('penalty')
            row['winsComplete'] &= position is not None or no_win
            if sprint:
                sp = finish_position(result, race, sprint=True)
                row['sprintWins'] += int(sp == 1)
                row['winsComplete'] &= sp is not None or result.get('sprintPoints') == 0
    return stats


def rank_rows(rows):
    """Use confirmed counts; retain a shared rank if necessary history is missing."""
    result = []
    for _, point_group in groupby(sorted(rows, key=lambda x: -x['points']), key=lambda x: x['points']):
        group = list(point_group)
        if len(group) > 1 and all(x.get('winsComplete', False) for x in group):
            groups = [list(g) for _, g in groupby(
                sorted(group, key=lambda x: -(x.get('wins', 0) + x.get('sprintWins', 0))),
                key=lambda x: x.get('wins', 0) + x.get('sprintWins', 0))]
        else:
            groups = [group]
        for wins_group in groups:
            if len(wins_group) > 1 and all(x.get('winsComplete', False) and x.get('polesComplete', False) for x in wins_group):
                pole_groups = [list(g) for _, g in groupby(
                    sorted(wins_group, key=lambda x: -(x.get('poles', 0) + x.get('sprintPoles', 0))),
                    key=lambda x: x.get('poles', 0) + x.get('sprintPoles', 0))]
            else:
                pole_groups = [wins_group]
            for tied in pole_groups:
                rank = len(result) + 1
                for row in sorted(tied, key=lambda x: x['name']):
                    row['rank'] = rank
                    row['gap'] = rows and max(x['points'] for x in rows) - row['points']
                    result.append(row)
    return result
