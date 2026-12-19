const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Opening the sources with Live Server uses the exported public snapshot.
// The Python server redirects this path to / and keeps its live API mode.
const SOURCE_PREVIEW = /\/static\/(?:index\.html)?$/.test(location.pathname);
const STATIC_MODE = SOURCE_PREVIEW || document.querySelector('meta[name="fv-mode"]')?.content === 'static';
const ASSET_ROOT = SOURCE_PREVIEW ? '../images/' : 'images/';
if (SOURCE_PREVIEW) {
  document.querySelector('.admin-link')?.remove();
  const footer = document.querySelector('footer > span');
  if (footer) footer.textContent = 'ANTEPRIMA · DATI PUBBLICATI';
}

let data,season='S12',view='drivers',authed=false,draft=null;
const color=n=>({BODA:'#3689ff',BOSSO:'#35ddbb',FUSO:'#ff942f',COSTA:'#c7c9dc'}[String(n).split(' ')[0]]||'#a9acb8');
const TEAM_ASSETS = {
  mercedes: { file: 'mercedes', color: '#27d8bc' },
  mercedesamg: { file: 'mercedes', color: '#27d8bc' },
  redbull: { file: 'redbullracing', color: '#518bff' },
  redbullracing: { file: 'redbullracing', color: '#518bff' },
  mclaren: { file: 'mclaren', color: '#ff932e' },
  cadillac: { file: 'cadillac', color: '#c4cbd7' },
  ferrari: { file: 'ferrari', color: '#ff4665' },
  astonmartin: { file: 'astonmartin', color: '#39c8a4' },
  williams: { file: 'williams', color: '#57a2ff' },
  alpine: { file: 'alpine', color: '#ff9acf' },
  vcarb: { file: 'racingbulls', color: '#8ea8ff' },
  racingbulls: { file: 'racingbulls', color: '#8ea8ff' },
};

function teamAsset(name) {
  return TEAM_ASSETS[String(name || '').toLowerCase().replace(/[^a-z]/g, '')];
}

function teamColor(name) {
  return teamAsset(name)?.color || '#a8c3c6';
}

function teamLogo(name, extraClass = '') {
  const asset = teamAsset(name);
  return asset
    ? `<img class="team-logo ${extraClass}" src="${ASSET_ROOT}team-${asset.file}.png" alt="" width="320" height="320" loading="lazy">`
    : '';
}

function teamCards(s) {
  return `<div class="teamgrid">${s.standings.teams.map(t => `
    <article class="teamcard" style="--team:${teamColor(t.name)}">
      <div class="teamcard-top">
        <span class="eyebrow">COSTRUTTORI / ${String(t.rank).padStart(2, '0')}</span>
        <span class="team-color-dot" aria-hidden="true"></span>
      </div>
      <div class="teamcard-emblem">${teamLogo(t.name)}</div>
      <h3>${esc(t.name)}</h3>
      <p class="teamcard-drivers">${s.drivers.filter(d => d.team === t.name).map(d => esc(d.name)).join(' / ') || 'Abbinamenti piloti da verificare'}</p>
      <div class="teamcard-score"><strong>${t.points}</strong><span>PUNTI</span><small>${t.gap ? '−' + t.gap + ' DAL LEADER' : 'LEADER'}</small></div>
    </article>`).join('')}</div>`;
}

function championshipRibbon(s) {
  const drivers = s.standings.drivers;
  const completed = s.races.filter(r => r.status === 'published').length;
  return `<div class="championship-ribbon" aria-label="Situazione campionato">
    <div><span class="eyebrow">IN TESTA</span><strong>${esc(drivers[0]?.name || 'In attesa')}</strong><small>${drivers[0]?.points || 0} PT</small></div>
    <div><span class="eyebrow">DISTACCO</span><strong>${drivers[1] ? '+' + drivers[1].gap : '—'}</strong><small>SUL SECONDO</small></div>
    <div><span class="eyebrow">GP REGISTRATI</span><strong>${completed}<em> / ${s.races.length}</em></strong><small>${esc(s.id)}</small></div>
  </div>`;
}

async function api(path, body) {
  if (STATIC_MODE && body) {
    throw Error('La gestione dei risultati è disponibile nel pannello locale.');
  }
  if (STATIC_MODE && path === 'session') {
    return { authenticated: false };
  }
  if (STATIC_MODE && path !== 'data') {
    throw Error('Funzione non disponibile nel portale pubblico.');
  }
  const url = STATIC_MODE ? (SOURCE_PREVIEW ? '../data/public.json' : 'data/public.json') : '/api/' + path;
  const response = await fetch(url, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : { cache: 'no-store' });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw Error('Dati non disponibili: apri il sito dal link ufficiale o avvia il server locale.');
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Impossibile caricare i dati.');
  return result;
}

function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),4500)}
const current=()=>data.seasons.find(s=>s.id===season);
async function refresh(){data=await api('data');$('#season').innerHTML=[...data.seasons].reverse().map(s=>`<option ${s.id===season?'selected':''}>${esc(s.id)}</option>`).join('')}
function readRoute(hash = location.hash) {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const [route = 'home', id] = (path || 'home').split('/');
  const params = new URLSearchParams(query);
  // Old shared GP links already contain the season in their race ID.
  const raceSeason = route === 'gp' ? data.seasons.find(s => s.races.some(r => r.id === id))?.id : null;
  const requested = raceSeason || params.get('season');
  const selected = data.seasons.find(s => s.id === requested) || current() ||
    [...data.seasons].sort((a,b) => Number(b.id.slice(1))-Number(a.id.slice(1)))[0];
  return {route, id, season: selected.id, view: params.get('view') === 'teams' ? 'teams' : 'drivers'};
}
function routeLink(path, selectedSeason = season, selectedView = view) {
  const cleanPath = path.replace(/^#/, '').split('?')[0] || 'home';
  const params = new URLSearchParams({season: selectedSeason});
  if (cleanPath === 'standings' && selectedView === 'teams') params.set('view', 'teams');
  return '#' + cleanPath + '?' + params.toString();
}
function syncNavigation() {
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.setAttribute('href', routeLink(a.getAttribute('href')));
  });
  const route = readRoute();
  const titles = {home:'Panoramica', standings: view === 'teams' ? 'Classifica costruttori' : 'Classifica piloti', calendar:'Calendario', drivers:'Piloti e team', archive:route.id === 'statistiche' ? 'Statistiche e albo d’oro' : 'Archivio', rules:'Regolamento', admin:'Race control'};
  const detail = route.route === 'gp' ? current().races.find(r => r.id === route.id)?.name
    : route.route === 'driver' ? current().drivers.find(d => encodeURIComponent(d.id) === route.id)?.name : null;
  document.title = `${detail || titles[route.route] || 'Campionato'} · ${season} — Formula Virtual`;
  document.querySelectorAll('nav a').forEach(a => {
    const active = a.hash.split('?')[0] === '#' + ({gp:'calendar', driver:'drivers'}[route.route] || route.route);
    a.classList.toggle('selected', active);
    if (active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
}
function seasonDriverStats(s, driverId) {
  let wins = 0, podiums = 0, known = 0, results = 0;
  for (const race of s.races.filter(r => r.status === 'published')) {
    const result = race.results.find(x => x.driver === driverId);
    if (!result) continue;
    results++;
    const position = finishPosition(result, race).position;
    if (position != null) known++;
    if (position === 1) wins++;
    if (position != null && position <= 3) podiums++;
  }
  return {wins, podiums, known, results};
}
function driverStatsCell(driver) {
  // Preview tables retain the candidate counts supplied by the backend.
  if (location.hash.startsWith('#admin')) return driver.knownFinishes ? driver.wins + ' / ' + driver.podiums : '—';
  const stats = seasonDriverStats(current(), driver.id);
  return stats.known ? `<span title="${stats.known} arrivi determinabili su ${stats.results} risultati">${stats.wins} / ${stats.podiums}${stats.known < stats.results ? ' *' : ''}</span>` : '—';
}
const heading=(k,t,extra='')=>`<div class="sectionhead"><div><div class="eyebrow">${k}</div><h1>${t}</h1></div>${extra}</div>`;
const badge=r=>`<span class="badge ${r.status==='published'?'done':''}">${r.status==='published'?'RISULTATI':r.status==='unavailable'?'SENZA RISULTATI':'IN PROGRAMMA'}</span>`;
function table(rows, teams = false) {
  return `<div class="tablewrap timing-table"><table>
    <thead><tr><th>POS</th><th>${teams ? 'SCUDERIA' : 'PILOTA'}</th>${teams ? '' : '<th class="hide-small">TEAM</th>'}<th>PT</th><th>GAP</th>${teams ? '' : '<th class="hide-small">V / PODI</th><th class="hide-small">POLE GP / SPRINT</th>'}</tr></thead>
    <tbody>${rows.map(d => `
      <tr class="${medalClass(d.rank)}" style="--team:${teamColor(teams ? d.name : d.team)}">
        <td class="rank">${String(d.rank).padStart(2, '0')}</td>
        <td><div class="competitor-cell">
          <span class="stripe"></span>
          ${teamLogo(teams ? d.name : d.team, 'timing-logo')}
          ${teams ? `<b>${esc(d.name)}</b>` : `<a href="#driver/${encodeURIComponent(d.id)}"><b>${esc(d.name)}</b> <small>${esc(d.number || '')}</small></a>`}
        </div></td>
        ${teams ? '' : `<td class="hide-small muted">${esc(d.team || 'Da verificare')}</td>`}
        <td class="points">${d.points}</td>
        <td class="muted">${d.gap ? '−' + d.gap : '<span class="leader-tag">LEADER</span>'}</td>
        ${teams ? '' : `<td class="hide-small">${driverStatsCell(d)}</td><td class="hide-small">${d.poles} / ${d.sprintPoles || 0}</td>`}
      </tr>`).join('')}
    </tbody>
  </table></div>`;
}

function circuit(){return `<svg class="circuit" viewBox="0 0 640 360" aria-label="Illustrazione motorsport decorativa" role="img"><defs><linearGradient id="track"><stop stop-color="#ed254e"/><stop offset="1" stop-color="#ff6687"/></linearGradient></defs><path class="track-shadow" d="M115 275 180 215 210 198 220 159 275 119 330 90 365 102 375 140 470 190 512 174 540 192 541 224 499 250 430 247 350 214 303 222 205 303 161 310Z"/><path class="track" d="M115 275 180 215 210 198 220 159 275 119 330 90 365 102 375 140 470 190 512 174 540 192 541 224 499 250 430 247 350 214 303 222 205 303 161 310Z"/><circle cx="146" cy="247" r="8" fill="#fff"/><text x="80" y="233">START / FINISH</text><text x="390" y="320">FORMULA VIRTUAL / RACING</text></svg>`}
function home(s) {
  const ds = s.standings.drivers;
  const [leader, challenger] = ds;
  const races = [...s.races].sort((a, b) => a.round - b.round);
  const next = races.find(r => r.status === 'scheduled');
  const completed = races.filter(r => r.status === 'published');
  const last = completed.at(-1);
  const gap = challenger ? leader.points - challenger.points : null;
  const headline = !leader ? 'IL PROSSIMO CAPITOLO.' : gap === 0
    ? 'LA VETTA È CONDIVISA.' : `${esc(leader.name)} AL COMANDO.`;
  const story = challenger
    ? gap === 0 ? `${esc(leader.name)} e ${esc(challenger.name)} sono a pari punti in classifica.`
      : `${esc(challenger.name)} a ${gap} punti dalla vetta. ${next ? `Prossima sfida: ${esc(next.name)}.` : 'Esplora i risultati della stagione.'}`
    : 'Piloti, risultati e storie del nostro campionato.';
  const lastResults = [...(last?.results || [])].sort((a, b) => b.points - a.points);
  const topPoints = lastResults[0]?.points;
  const topNames = lastResults.filter(r => r.points === topPoints)
    .map(r => esc(ds.find(d => d.id === r.driver)?.name || r.driver));
  const recap = topNames.length
    ? `${topNames.join(' e ')} ${topNames.length === 1 ? 'ha ottenuto' : 'hanno ottenuto'} il maggior numero di punti del weekend: ${topPoints}.`
    : 'I risultati del prossimo weekend compariranno qui dopo la pubblicazione.';
  return `
    <section class="home-title story-intro">
      <div class="eyebrow">FORMULA VIRTUAL / ${esc(s.id)}</div>
      <h1>${headline}</h1>
      <p>${story}</p>
      <div class="home-actions"><a class="button primary" href="#standings">Segui il campionato ↗</a><a class="button" href="#drivers">Conosci i piloti ↗</a></div>
    </section>
    ${championshipRibbon(s)}
    <div class="weekend-grid">
      <section class="hero">
        <span class="hero-round-number" aria-hidden="true">${next ? String(next.round).padStart(2, '0') : esc(s.id)}</span>
        <div class="hero-copy">
          <div class="eyebrow">${next ? 'PROSSIMO APPUNTAMENTO' : 'LA STAGIONE IN ARCHIVIO'}</div>
          ${next ? `<div class="round">ROUND ${String(next.round).padStart(2, '0')} <span>/ ${s.races.length}</span></div>` : ''}
          <h2>${esc(next?.name || 'OGNI GARA CONTA.')}</h2>
          <p>${next ? esc(next.date?.replace('T', ' · ') || 'Ci vediamo in pista. Data e ora da confermare.') : `${completed.length} GP con risultati disponibili. Rivivi il percorso dei piloti.`}</p>
          <a class="button primary" href="${next ? '#gp/' + next.id : '#calendar'}">${next ? 'Il prossimo weekend' : 'Esplora i risultati'} ↗</a>
        </div>
        <div class="hero-bottom"><span>${esc(s.id)} / FORMULA VIRTUAL</span><a href="#calendar">CALENDARIO COMPLETO ↗</a></div>
      </section>
      <section class="panel weekend-recap">
        <div class="eyebrow">${last ? `ULTIMO GP / ROUND ${last.round}` : 'IN ATTESA DEL VIA'}</div>
        <h2>${esc(last?.name || 'TUTTO DEVE ANCORA SUCCEDERE.')}</h2>
        <p>${recap}</p>
        ${lastResults.slice(0, 3).map(r => `<div class="podium"><span>${esc(ds.find(d => d.id === r.driver)?.name || r.driver)}</span><strong>${r.points} PT</strong></div>`).join('')}
        ${lastResults.length ? '<p class="recap-caption">Punti del weekend · non ordine d’arrivo</p>' : ''}
        <a class="textlink" href="${last ? '#gp/' + last.id : '#calendar'}">${last ? 'Apri tutti i risultati' : 'Scopri il calendario'} ↗</a>
      </section>
    </div>
    ${challenger ? `<section class="title-battle" aria-labelledby="battle-title">
      <div class="battle-heading"><div class="eyebrow">${next ? 'LA SFIDA IN VETTA' : 'IL CONFRONTO IN CLASSIFICA'}</div><h2 id="battle-title">${gap === 0 ? 'STESSI PUNTI. STESSA AMBIZIONE.' : `${gap} PUNTI TRA I PRIMI DUE.`}</h2><p>Due protagonisti, una classifica. Scopri il loro percorso.</p></div>
      <div class="battle-drivers">${ds.slice(0, 2).map(d => `<a class="battle-driver" style="--team:${teamColor(d.team)}" href="#driver/${encodeURIComponent(d.id)}"><div class="battle-driver-top">${teamLogo(d.team)}<span>#${esc(d.number || '—')}</span></div><h3>${esc(d.name)}</h3><p>${esc(d.team || 'Team non documentato')}</p><div class="battle-points">${d.points}<small> PUNTI</small></div><span class="battle-profile">Scopri il pilota ↗</span></a>`).join('')}</div>
    </section>` : ''}
    <div class="sectionhead"><h2>IL CAMPIONATO, A COLPO D’OCCHIO</h2><a href="#standings">Classifiche ↗</a></div>
    ${table(ds)}
    <div class="sectionhead constructor-heading"><div><div class="eyebrow">IL MONDIALE A SQUADRE</div><h2>LE SCUDERIE IN PISTA</h2></div><a href="#drivers">Esplora la griglia ↗</a></div>
    ${teamCards(s)}
    <section class="editorial history-invite"><div><span class="eyebrow">IL NOSTRO CAMPIONATO, LA NOSTRA STORIA</span><h2>${data.seasons.length} STAGIONI. UNA PASSIONE.</h2><p>Ritrova i protagonisti, le classifiche e i risultati che hanno costruito Formula Virtual.</p></div><a class="button" href="#archive">Entra nell’archivio ↗</a></section>`;
}
function standingsPage(s){return heading('IL MONDIALE / '+season,'OGNI PUNTO CONTA.')+`<div class="tabs"><button data-tab="drivers" class="${view==='drivers'?'active':''}">Piloti</button><button data-tab="teams" class="${view==='teams'?'active':''}">Costruttori</button></div>`+(s.id==='S2'?'<div class="notice">Discrepanza nella fonte S2: Bosso 303 punti ufficiali / 328 nella matrice; Boda 296 / 314. Classifica basata sui totali ufficiali importati; andamento basato sulle celle gara. Da verificare.</div>':'')+table(s.standings[view],view==='teams')+`<p class="note">A pari punti: vittorie, poi pole, includendo gara e sprint. Se lo storico non basta per risolvere lo spareggio, resta il pari merito. Bonus automatici disattivati. Vittorie e podi includono gli arrivi ricavati dai punti gara, considerando il punto giro veloce nelle S6–S10. * Conteggio parziale: alcuni arrivi non sono determinabili.</p>`+(view==='drivers'?`<h2 class="spaced">ANDAMENTO GARA PER GARA</h2><div class="tablewrap"><table><thead><tr><th>PILOTA</th>${s.races.filter(r=>r.status==='published').map(r=>`<th><a href="#gp/${r.id}">${r.round}</a></th>`).join('')}</tr></thead><tbody>${s.standings.drivers.map(d=>`<tr><td>${esc(d.name)}</td>${d.trend.map(n=>`<td>${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'')}
function calendar(s){return heading('IL PERCORSO / '+season,'LUCI SPENTE. SI CORRE.')+`<div class="racegrid">${s.races.map(r=>`<a class="racecard" href="#gp/${r.id}"><div><span class="eyebrow">ROUND ${String(r.round).padStart(2,'0')}</span>${badge(r)}</div><h2>${esc(r.name)}</h2><p>${esc(r.date?.replace('T',' · ')||'Data non disponibile')}</p><div class="cardbottom"><span>${r.pole?'POLE · '+esc(r.pole):'WEEKEND'} </span><b>↗</b></div></a>`).join('')}</div>`}
const GP_FINISH_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
function fastestLapBonus(race) {
  return /^S(?:6|7|8|9|10)-/.test(race.id || '');
}
function hasSprint(race) {
  const maximum = fastestLapBonus(race) ? 26 : 25;
  return Boolean(race.sprintPole) || race.results.some(x =>
    Number(x.sprintPoints) > 0 || Number(x.sprintPosition) > 0 || Number(x.points) > maximum ||
    /[+]|sprint/i.test(String(x.raw ?? '') + ' ' + (x.note || '')));
}
function displayedRacePoints(result, race) {
  if (result.racePoints != null) return result.racePoints;
  return hasSprint(race) ? '—' : (result.points ?? '—');
}
function finishPosition(result, race) {
  if (Number.isInteger(result.position) && result.position > 0) {
    return { position: result.position, inferred: false };
  }
  const unavailable = {position:null, inferred:false};
  const bonus = fastestLapBonus(race);
  let points = result.racePoints;
  if (points == null) {
    if (hasSprint(race)) return unavailable;
    if (bonus) {
      if (result.penalty || result.note || !/^\d+(?:\.\d+)?$/.test(String(result.raw ?? result.points))) return unavailable;
    } else {
      const simpleWeekend = race.results.every(x =>
        !x.penalty && !x.note && /^\d+(?:\.\d+)?$/.test(String(x.raw ?? x.points)) &&
        (Number(x.points) === 0 || GP_FINISH_POINTS.includes(Number(x.points))));
      if (!simpleWeekend) return unavailable;
    }
    points = result.points;
  }
  const candidates = GP_FINISH_POINTS.flatMap((score, i) =>
    Number(points) === score || (bonus && Number(points) === score + 1) ? [i + 1] : []);
  if (candidates.length === 1) return {position:candidates[0], inferred:true};
  if (bonus && Number(points) === 2) {
    const bonusScores = GP_FINISH_POINTS.map(score => score + 1).filter(score => !GP_FINISH_POINTS.includes(score));
    const recipients = race.results.filter(x => x !== result && !x.penalty && !x.note &&
      bonusScores.includes(Number(x.racePoints ?? x.points)));
    if (recipients.length === 1 && !hasSprint(race)) return {position:9, inferred:true};
  }
  return unavailable;
}
function sprintFinishPosition(result) {
  if (Number.isInteger(result.sprintPosition) && result.sprintPosition > 0) return result.sprintPosition;
  if (result.sprintPoints == null) return null;
  const index = [8,7,6,5,4,3,2,1].indexOf(Number(result.sprintPoints));
  return index < 0 ? null : index + 1;
}
function finishCell(result, race) {
  const finish = finishPosition(result, race);
  return finish.position == null ? '—' : `<span${finish.inferred ? ' title="Posizione ricavata dai punti gara; nelle S6–S10 è considerato il bonus giro veloce"' : ''}>P${finish.position}</span>`;
}
function orderedResults(race) {
  return [...race.results].sort((a, b) =>
    (finishPosition(a, race).position ?? Infinity) - (finishPosition(b, race).position ?? Infinity));
}
const CIRCUIT_ALIASES = {
  JAPAN:'SUZUKA', GIAPPONE:'SUZUKA', SUZUKA:'SUZUKA',
  'SAUDI ARABIA':'JEDDAH', ARABIA:'JEDDAH', 'ARABIA SAUDITA':'JEDDAH', JEDDAH:'JEDDAH',
  SPAIN:'BARCELLONA', SPAGNA:'BARCELLONA', BARCELLONA:'BARCELLONA', BARCELONA:'BARCELLONA',
  BRITAIN:'SILVERSTONE', UK:'SILVERSTONE', SILVERSTONE:'SILVERSTONE',
  HUNGARY:'HUNGARORING', UNGHERIA:'HUNGARORING', HUNGARORING:'HUNGARORING',
  BELGIUM:'SPA', BELGIO:'SPA', SPA:'SPA',
  NETHERLANDS:'ZANDVOORT', OLANDA:'ZANDVOORT', ZANDVOORT:'ZANDVOORT',
  ITALY:'MONZA', ITALIA:'MONZA', MONZA:'MONZA',
  MEXICO:'MESSICO', MESSICO:'MESSICO', BRAZIL:'BRASILE', BRASILE:'BRASILE',
  PORTUGAL:'PORTOGALLO', PORTOGALLO:'PORTOGALLO', CHINA:'CINA', CINA:'CINA'
};
function circuitIdentity(name) {
  const key = String(name || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!key || /^GP\s*\d+$/.test(key)) return null;
  return CIRCUIT_ALIASES[key] || key;
}
function poleMilliseconds(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})[:.](\d{2})[:.,](\d{3})$/);
  if (!match || Number(match[2]) >= 60) return null;
  const ms = (Number(match[1]) * 60 + Number(match[2])) * 1000 + Number(match[3]);
  return ms > 0 ? ms : null;
}
function poleComparison(s, race) {
  const previous = data.seasons.find(x => x.id === 'S' + (Number(s.id.slice(1)) - 1));
  const identity = circuitIdentity(race.name);
  const currentTime = poleMilliseconds(race.poleTime);
  if (!previous || !identity || currentTime == null) return null;
  const matches = previous.races.filter(x => circuitIdentity(x.name) === identity);
  if (matches.length !== 1) return null;
  const previousTime = poleMilliseconds(matches[0].poleTime);
  if (previousTime == null) return null;
  return { delta: currentTime - previousTime, previous: matches[0], season: previous.id };
}
function poleComparisonMarkup(s, race) {
  const comparison = poleComparison(s, race);
  if (!comparison) return '<p class="note">Confronto con la stagione precedente non disponibile.</p>';
  const {delta, previous, season: previousSeason} = comparison;
  const difference = (Math.abs(delta) / 1000).toFixed(3).replace('.', ',');
  return `<div class="pole-comparison ${delta < 0 ? 'faster' : delta > 0 ? 'slower' : 'equal'}"><strong>${delta === 0 ? 'Stesso tempo' : `${delta < 0 ? '−' : '+'}${difference} s · ${delta < 0 ? 'più veloce' : 'più lenta'}`}</strong><span>rispetto a ${esc(previousSeason)} · ${esc(previous.poleTime)}</span><small>Pole ${esc(previous.pole || 'non documentata')} · confronto dei tempi registrati</small></div>`;
}
function medalClass(position) {
  return ({1:'medal-gold', 2:'medal-silver', 3:'medal-bronze'})[position] || '';
}
function gp(s,id){let r=s.races.find(r=>r.id===id);if(!r)return '<h1>GP non trovato</h1>';return heading(`${season} / ROUND ${r.round}`,esc(r.name),badge(r))+`<div class="metricgrid gp-metrics"><div class="panel"><span class="eyebrow">POLE POSITION</span><h2>${esc(r.pole||'Non disponibile')}</h2>${r.sprintPole ? `<p class="sprint-pole">Pole sprint · <strong>${esc(r.sprintPole)}</strong></p>` : ''}</div><div class="panel"><span class="eyebrow">TEMPO UFFICIALE</span><h2>${esc(r.poleTime||'Non disponibile')}</h2>${poleComparisonMarkup(s,r)}</div></div><h2 class="spaced">RISULTATI DEL WEEKEND</h2>${r.status!=='published'?'<div class="panel empty">Nessun risultato disponibile. Nello storico alcune gare non si sono disputate per annullamento o chiusura anticipata del mondiale.</div>':`<div class="tablewrap"><table><thead><tr><th>ARRIVO</th><th>PILOTA</th><th>GARA PT</th><th>SPRINT PT</th><th>TOTALE</th></tr></thead><tbody>${orderedResults(r).map(x=>`<tr class="${medalClass(finishPosition(x,r).position)}"><td class="finish-position">${finishCell(x,r)}</td><td>${esc(x.driver)}</td><td>${displayedRacePoints(x,r)}</td><td>${x.sprintPoints??'—'}</td><td class="points">${x.points}</td></tr>`).join('')}</tbody></table></div>`}<a href="#calendar" class="textlink">← Calendario</a>`}
function drivers(s){return heading('LA GRIGLIA / '+season,'I PROTAGONISTI.')+`<div class="drivergrid">${s.standings.drivers.map(d=>`<a class="drivercard" style="--team:${teamColor(d.team)}" href="#driver/${encodeURIComponent(d.id)}">${teamLogo(d.team, 'driver-team-logo')}<div class="driver-number">${esc(d.number||'FV')}</div><span class="eyebrow">${esc(d.team||'SCUDERIA DA VERIFICARE')}</span><h2>${esc(d.name)}</h2><div class="cardbottom"><span>${d.points} PUNTI</span><b>PROFILO ↗</b></div></a>`).join('')}</div><h2 class="spaced">LE SCUDERIE</h2>${teamCards(s)}<p class="note">Loghi identificativi attuali delle scuderie; non ricostruzioni delle livree storiche.</p>${table(s.standings.teams,true)}`}
// Historical affiliations confirmed by the championship organiser.
// This presentation data does not reassign any historical constructor points.
const DRIVER_TEAM_HISTORY = {
  BELLINI: {S3:'Mercedes', S4:'Mercedes', S5:'Mercedes'},
  BODA: {S1:'Red Bull', S2:'Mercedes', S3:'Ferrari', S4:'Red Bull', S5:'McLaren', S6:'Aston Martin', S7:'Red Bull → Mercedes dalla gara 8', S8:'Aston Martin', S9:'Red Bull', S10:'Ferrari → McLaren dalla gara 12', S11:'Red Bull', S12:'Red Bull'},
  BOSSO: {S1:'Mercedes', S2:'Mercedes', S3:'Mercedes', S4:'Mercedes', S5:'Mercedes', S6:'Mercedes', S7:'Ferrari', S8:'Mercedes', S9:'Mercedes', S10:'Mercedes', S11:'Mercedes', S12:'Mercedes'},
  COSTA: {S8:'Alpine', S9:'Ferrari', S10:'Mercedes', S11:'Red Bull', S12:'Cadillac'},
  FABBI: {S9:'VCARB', S10:'Ferrari'},
  FUSO: {S6:'Mercedes', S7:'Ferrari', S8:'Ferrari', S9:'McLaren', S10:'McLaren', S11:'Mercedes', S12:'McLaren'},
  LISSA: {S6:'Williams', S7:'Mercedes', S8:'Red Bull', S10:'McLaren'},
  RECA: {S3:'Ferrari', S4:'Red Bull', S5:'McLaren', S6:'Aston Martin', S7:'Mercedes', S8:'McLaren'},
  VERSTAPPEN: {S1:'Red Bull'},
  VIANELLI: {S7:'Red Bull · squalificato dalla gara 8'},
};
function driverIdentity(name) {
  return String(name).replace(/\s*#\d+$/, '').trim().toUpperCase();
}
function historicalTeam(name, seasonId, fallback) {
  return DRIVER_TEAM_HISTORY[driverIdentity(name)]?.[seasonId] || fallback || 'Da verificare';
}
function driverHistory(name) {
  const identity = driverIdentity(name);
  return [...data.seasons].sort((a,b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).flatMap(se => {
    const standing = se.standings.drivers.find(x => driverIdentity(x.name) === identity);
    const confirmed = DRIVER_TEAM_HISTORY[identity]?.[se.id];
    if (!standing && !confirmed) return [];
    return [{season: se.id, team: historicalTeam(name, se.id, standing?.team), points: standing?.points ?? '—', rank: standing?.rank ?? '—'}];
  });
}
function profile(s,id) {
  const d = s.drivers.find(d => d.id === id);
  if (!d) return '<h1>Profilo non trovato</h1>';
  const team = historicalTeam(d.name, s.id, d.team);
  return heading('PILOTA / '+season, esc(d.name)+` <span class="muted">#${esc(d.number || '—')}</span>`)+`
    <div class="panel profile-team">${teamLogo(team)}<h2>${esc(team)}</h2><p>Scuderia e numero della stagione selezionata.</p></div>
    <h2 class="spaced">STORIA NEL CAMPIONATO</h2>
    <div class="tablewrap"><table><thead><tr><th>STAGIONE</th><th>SCUDERIA</th><th>PUNTI</th><th>POSIZIONE</th></tr></thead><tbody>
      ${driverHistory(d.name).map(row => `<tr class="${medalClass(row.rank)}"><td>${esc(row.season)}</td><td class="history-team">${esc(row.team)}</td><td>${row.points}</td><td>${row.rank}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note">Storico scuderie confermato dall’organizzatore. “—” indica un dato individuale non disponibile: i risultati delle iscrizioni combinate restano separati.</p>
    <h2 class="spaced">RISULTATI / ${season}</h2><div class="racegrid">${s.races.filter(r => r.status === 'published').map(r => `<a class="racecard" href="#gp/${r.id}"><span class="eyebrow">ROUND ${r.round}</span><h3>${esc(r.name)}</h3><b>${r.results.find(x => x.driver === id)?.points ?? '—'} PT</b></a>`).join('')}</div>`;
}
function rules() {
  return heading('FEDERAZIONE CORSE VIRTUAL', 'REGOLAMENTO') + `
    <div class="rules-update">
      <span class="badge done">IN VIGORE</span>
      <p>La regola <strong>R1</strong> è stata modificata il <strong>22 luglio 2026</strong>.
      La modifica è già in vigore e lo rimarrà fino a successivo aggiornamento.</p>
    </div>

    <div class="rules-list">
      <article class="panel rule-card">
        <span class="rule-number">R1</span>
        <div class="rule-content">
          <h2>Cambi power unit</h2>
          <p>Ogni pilota dovrà cambiare almeno due power unit per stagione.
          Con il termine power unit si intende l’insieme degli elementi:</p>
          <p class="power-unit-parts">ICE · MGU-K · MGU-H · ERS · TC · CE · CAMBIO</p>
          <p>Il blocco power unit dovrà quindi comprendere la sostituzione di tutti gli elementi sopra citati.</p>
          <p>Il cambio, con corrispettiva partenza dall’ultima casella, dovrà essere eseguito
          <strong>tra il round 9 e il round 14</strong>. Chi non eseguirà il cambio nel periodo designato
          incorrerà nella <strong>squalifica dal campionato</strong>.</p>
          <p>I cambi power unit devono essere effettuati durante le gare lunghe.
          È consentito al massimo <strong>un cambio durante la gara sprint</strong>;
          l’altra power unit deve essere cambiata nella gara lunga.</p>
          <p>I cambi power unit devono essere effettuati in <strong>due finestre diverse</strong>.</p>
          <div class="rule-detail">
            <h3>Ordine di partenza dal fondo</h3>
            <p>In caso di altri piloti che debbano affrontare la penalità, l’ordine dal fondo dipende
            dall’ordine cronologico: il primo pilota che annuncia il cambio partirà P20;
            se un ulteriore pilota effettuerà il cambio, il pilota precedente partirà P19, e così via.</p>
          </div>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R2</span>
        <div class="rule-content">
          <h2>Aiuti obbligatori ai box</h2>
          <p>Ogni pilota dovrà avere attivi i seguenti aiuti durante tutte le sessioni del campionato:</p>
          <ul>
            <li>Aiuto entrata ai box.</li>
            <li>Aiuto rilascio ai box.</li>
          </ul>
          <p>Questi aiuti servono a evitare vantaggi o svantaggi nell’entrata e nell’uscita dalla pitlane.
          Ogni pilota dovrà quindi averli sempre attivi, pena <strong>tre gare di squalifica dal campionato</strong>.</p>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R3</span>
        <div class="rule-content">
          <h2>Revisione delle penalità</h2>
          <p>Ogni volta che si riceve una penalità, per ottenerne la rimozione bisogna mostrare
          a fine gara il filmato, tramite replay o altri metodi di ripresa video.
          In assenza del filmato, la penalità assegnata sarà confermata a fine gara.</p>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R4</span>
        <div class="rule-content">
          <h2>Reclami e decisioni dei commissari</h2>
          <p>I commissari FCV (Federazione Corse Virtual) indagheranno su un incidente solo se
          il reclamo verrà presentato <strong>prima dell’inizio della sessione seguente</strong>,
          portando prove video.</p>
          <p>Il materiale fornito è prova di indagine. Spetta agli altri piloti coinvolti portare
          ulteriori video a propria difesa; in caso contrario, verrà utilizzato soltanto il materiale già presentato.</p>
          <p>Spetta ai commissari decidere la penalità, che può essere applicata
          al Gran Premio corrente o a quello successivo.</p>
          <h3>Penalità applicabili</h3>
          <ul class="penalty-list">
            <li><strong>Lievi</strong><span>Reprimenda o 3 secondi di penalità.</span></li>
            <li><strong>Leggere</strong><span>5 secondi di penalità.</span></li>
            <li><strong>Medie</strong><span>10 secondi o 3 posizioni di penalità.<small>1 punto dalla patente.</small></span></li>
            <li><strong>Forti</strong><span>30 secondi, 10 posizioni di penalità o squalifica dalla gara.<small>2 punti dalla patente.</small></span></li>
            <li><strong>Pesanti</strong><span>Squalifica dalla gara, da più gare o dal campionato.<small>5 o più punti dalla patente, oppure revoca della patente.</small></span></li>
          </ul>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R5</span>
        <div class="rule-content">
          <h2>Rinuncia a una gara confermata</h2>
          <p>Se una gara viene confermata da tutti per un determinato orario e un pilota rinuncia
          nei <strong>30 minuti antecedenti</strong>, quel pilota non prenderà parte alla gara,
          che si svolgerà comunque.</p>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R6</span>
        <div class="rule-content">
          <h2>Frequenza delle gare</h2>
          <p>Per la riuscita del campionato è richiesto un minimo di <strong>una gara ogni due settimane</strong>.</p>
        </div>
      </article>

      <article class="panel rule-card">
        <span class="rule-number">R7</span>
        <div class="rule-content">
          <h2>Orario di inizio</h2>
          <p>La gara, compresa la qualifica, dovrà obbligatoriamente iniziare
          <strong>entro e non oltre le 21:45</strong>, salvo festività.</p>
        </div>
      </article>
    </div>

    <details class="panel scoring-note">
      <summary>Punteggi S12 — indicazioni integrative</summary>
      <p>Queste indicazioni sono state confermate separatamente dall’organizzatore e non fanno parte delle regole R1–R7 riportate sopra.</p>
      <p>Gara: <strong>25, 18, 15, 12</strong> punti per le prime quattro posizioni.
      Sprint: <strong>8, 7, 6, 5</strong>. Nessun bonus automatico per pole o giro veloce;
      i criteri non sono ancora confermati. I punteggi per le posizioni successive richiedono conferma.</p>
      <p>A pari punti nel mondiale prevale il maggior numero di vittorie, poi il maggior numero di pole, includendo gara principale e sprint. Se anche questi valori sono uguali, o mancano i dati necessari, il pari merito resta da risolvere.</p>
      <p>Sono conservati i punti già assegnati nel foglio, inclusi i 10 punti in Ungheria e i 4 in Olanda
      di Costa, le cui motivazioni restano da verificare. Gara e sprint sono separati soltanto dove le formule lo esplicitano.</p>
    </details>
  `;
}

function admin(s){if(STATIC_MODE)return heading('GESTIONE CAMPIONATO','AREA ORGANIZZATORE')+'<div class="panel"><p>Il portale pubblico mostra i risultati pubblicati. Per inserire e correggere le gare, usa il gestionale locale Formula Virtual.</p></div>';if(Number(s.id.slice(1))<12)return heading('ARCHIVIO / '+season,'SOLA LETTURA')+'<div class="panel">Le stagioni storiche preservano i dati della fonte. Seleziona S12 o una nuova stagione per gestire i risultati.</div>';if(!authed)return heading('AREA RISERVATA','RACE CONTROL')+`<form id="login" class="panel login"><h2>Accesso organizzatore</h2><p>Gestisci risultati, penalità e pubblicazione.</p><label>Password<input type="password" name="password" required autocomplete="current-password"></label><button class="button primary">Accedi →</button><p class="note">La password è configurata all’avvio del server.</p></form>`;return heading('GESTIONE / '+season,'RACE CONTROL',`<button id="logout" class="button">Esci</button>`)+`<div class="notice">Le modifiche ai risultati restano in anteprima fino alla pubblicazione. I punti manuali e le penalità richiedono una motivazione.</div><section class="panel"><h2>1. Scegli il weekend</h2><label>Grand Prix<select id="race-select">${s.races.map(r=>`<option value="${r.id}" ${r.id===s.races.find(x=>x.status==='scheduled')?.id?'selected':''}>${r.round}. ${esc(r.name)} · ${r.status==='published'?'pubblicato':'in programma'}</option>`).join('')}</select></label><div id="race-editor"></div></section><div id="preview"></div><h2 class="spaced">CONFIGURAZIONE STAGIONE</h2><div class="configgrid"><form class="panel config" data-action="race"><h3>Calendario</h3><label>GP da aggiornare<select name="race"><option value="">Nuovo GP</option>${s.races.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label><label>Nome<input name="name" required></label><label>Data e ora<input name="date" type="datetime-local"></label><button class="button">Salva GP</button></form><form class="panel config" data-action="driver"><h3>Iscrivi un pilota</h3><label>Nickname<input name="name" required></label><label>Numero<input name="number" pattern="[0-9]{1,3}"></label><label>Scuderia<input name="team" required></label><button class="button">Aggiungi iscritto</button></form><form class="panel config" data-action="team"><h3>Scuderia degli iscritti</h3><label>Pilota<select name="driver">${s.drivers.map(d=>`<option value="${esc(d.id)}">${esc(d.id)} · ${esc(d.team||'Da verificare')}</option>`).join('')}</select></label><label>Nuova scuderia<input name="team" required></label><p class="note">Si applica ai prossimi risultati. I punti già pubblicati restano alla scuderia registrata nel GP.</p><button class="button">Aggiorna scuderia</button></form><form class="panel config" data-action="rules"><h3>Punteggi</h3><label>Gara (separati da virgola)<input name="race" value="${s.rules.race.join(',')}" required></label><label>Sprint<input name="sprint" value="${s.rules.sprint.join(',')}" required></label><p class="note">Parità: vittorie, poi pole, comprese le sprint. Bonus disattivati. Le nuove regole si applicano ai successivi inserimenti, non alterano i punti già pubblicati.</p><button class="button">Salva regole</button></form><form class="panel config" data-action="season"><h3>Nuova stagione</h3><label>Identificativo<input name="id" placeholder="S13" pattern="S[0-9]+" required></label><p class="note">Copia iscritti e regole. Calendario e risultati saranno vuoti.</p><button class="button">Crea stagione</button></form></div>`}
function editor(){draft=null;$('#preview').innerHTML='';let s=current(),r=s.races.find(r=>r.id===$('#race-select').value);if(!r){$('#race-editor').innerHTML='<p>Aggiungi un GP dal calendario qui sotto.</p>';return}$('#race-editor').innerHTML=`<form id="results"><h2 class="spaced">2. Inserisci o correggi i risultati</h2><p class="note">Arrivo e sprint calcolano i punti dalle regole. I punti manuali hanno precedenza. Per un ritiro: arrivo vuoto, punti gara 0 e nota. I totali storici non separabili sono caricati come punti manuali.</p><div class="resultgrid">${s.drivers.map(d=>{let x=r.results.find(x=>x.driver===d.id);return `<fieldset data-driver="${esc(d.id)}"><legend>${esc(d.id)}</legend><label>Arrivo gara<input name="position" type="number" min="1" max="99" value="${x?.position||''}"></label><label>Arrivo sprint<input name="sprintPosition" type="number" min="1" max="99" value="${x?.sprintPosition||''}"></label><label>Punti gara manuali<input name="racePoints" type="number" min="0" value="${x?(x.racePoints??x.points):''}" placeholder="Automatici"></label><label>Punti sprint manuali<input name="sprintPoints" type="number" min="0" value="${x?.sprintPoints??''}" placeholder="Automatici"></label><label>Penalità punti<input name="penalty" type="number" min="0" value="${x?.penalty||0}"></label><label class="wide">Motivazione<input name="note" value="${esc(x?.note||(x?'Punti importati dal foglio; componenti mancanti non ricostruite':''))}"></label></fieldset>`}).join('')}</div><div class="formrow"><label>Pole<select name="pole"><option value="">Non disponibile</option>${s.drivers.map(d=>`<option ${r.pole===d.name?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label><label>Pole sprint<select name="sprintPole"><option value="">Non disponibile</option>${s.drivers.map(d=>`<option ${r.sprintPole===d.name?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label><label>Tempo pole<input name="poleTime" value="${esc(r.poleTime)}" placeholder="1:20:123"></label></div><button class="button primary">Calcola anteprima →</button></form>`;$('#results').addEventListener('input',()=>{draft=null;$('#preview').innerHTML=''});$('#results').onsubmit=async e=>{e.preventDefault();try{let results=[...document.querySelectorAll('fieldset[data-driver]')].map(f=>{let x={driver:f.dataset.driver};f.querySelectorAll('input').forEach(i=>x[i.name]=i.name==='note'?i.value:i.value===''?null:Number(i.value));return x});let form=new FormData(e.target);draft=await api('preview',{season,race:r.id,version:r.version,results,pole:form.get('pole'),sprintPole:form.get('sprintPole'),poleTime:form.get('poleTime')});$('#preview').innerHTML=`<section class="panel preview"><div class="eyebrow">ANTEPRIMA PRIVATA / NON PUBBLICATA</div><h2>3. Verifica e pubblica</h2><h3>Piloti</h3>${table(draft.standings.drivers)}<h3>Costruttori</h3>${table(draft.standings.teams,true)}<button id="publish" class="button primary">Pubblica ${esc(r.name)} ↗</button><p class="note">La pubblicazione sostituisce l’eventuale risultato precedente dello stesso GP.</p></section>`;$('#publish').onclick=async()=>{try{await api('publish',{season,race:r.id,token:draft.token});draft=null;await refresh();location.hash='#gp/'+r.id;toast('Risultati e classifiche pubblicati')}catch(err){toast(err.message)}};$('#preview').scrollIntoView({behavior:'smooth'})}catch(err){toast(err.message)}}}
function seasonFinished(s) {
  const latest = Math.max(...data.seasons.map(x => Number(x.id.slice(1))));
  return s.races.length > 0 && !s.races.some(r => r.status === 'scheduled') &&
    (Number(s.id.slice(1)) < latest || s.races.every(r => r.status === 'published'));
}
function careerStatistics() {
  const people = new Map();
  const get = name => {
    const id = driverIdentity(name);
    if (!people.has(id)) people.set(id, {name:id, wins:0, poles:0, sprintWins:0, sprintPoles:0, podiums:0, titles:0, starts:0, known:0, seasons:new Set()});
    return people.get(id);
  };
  let unresolvedPoles = 0;
  for (const s of data.seasons) {
    const identities = new Map(s.drivers.map(d => [d.id, d.name]));
    s.drivers.forEach(d => get(d.name).seasons.add(s.id));
    for (const [name, history] of Object.entries(DRIVER_TEAM_HISTORY)) {
      if (history[s.id]) get(name).seasons.add(s.id);
    }
    if (seasonFinished(s)) {
      const champions = s.standings.drivers.filter(d => d.rank === 1);
      if (champions.length === 1) get(champions[0].name).titles++;
    }
    for (const race of s.races.filter(r => r.status === 'published')) {
      for (const result of race.results) {
        const person = get(identities.get(result.driver) || result.driver);
        person.starts++;
        const finish = finishPosition(result, race).position;
        if (finish != null) person.known++;
        if (finish === 1) person.wins++;
        if (sprintFinishPosition(result) === 1) person.sprintWins++;
        if (finish != null && finish <= 3) person.podiums++;
      }
      const pole = driverIdentity(race.pole);
      const matches = s.drivers.filter(d => driverIdentity(d.name) === pole);
      if (pole && matches.length === 1) get(matches[0].name).poles++;
      else if (pole) unresolvedPoles++;
      const sprintPole = driverIdentity(race.sprintPole || '');
      if (sprintPole && s.drivers.some(d => driverIdentity(d.name) === sprintPole)) get(sprintPole).sprintPoles++;
      else if (sprintPole) unresolvedPoles++;
    }
  }
  const sort = (a,b) => b.titles-a.titles || b.wins-a.wins || b.podiums-a.podiums || b.poles-a.poles || a.name.localeCompare(b.name);
  const all = [...people.values()];
  return {drivers:all.filter(d => !d.name.includes(' - ')).sort(sort), combined:all.filter(d => d.name.includes(' - ')).sort(sort), unresolvedPoles};
}
function statisticsTable(rows) {
  return `<div class="tablewrap"><table><thead><tr><th>PILOTA</th><th>MONDIALI</th><th>VITTORIE GP</th><th>POLE GP</th><th>PODI GP</th><th>VITTORIE SPRINT</th><th>POLE SPRINT</th><th>STAGIONI</th><th>ARRIVI DETERMINABILI / RISULTATI</th></tr></thead><tbody>${rows.map(d => `<tr><td><b>${esc(d.name)}</b></td><td class="points">${d.titles}</td><td>${d.known ? d.wins : '—'}</td><td>${d.poles}</td><td>${d.known ? d.podiums : '—'}</td><td>${d.sprintWins}</td><td>${d.sprintPoles}</td><td>${d.seasons.size}</td><td>${d.known} / ${d.starts}</td></tr>`).join('')}</tbody></table></div>`;
}
function championCell(s, category) {
  if (!seasonFinished(s)) return '<span class="badge">DA ASSEGNARE</span>';
  const winners = s.standings[category].filter(x => x.rank === 1);
  if (winners.length !== 1) return '<span class="muted">Da confermare</span>';
  const winner = winners[0];
  return `<div class="honour-winner">${category === 'teams' ? teamLogo(winner.name) : ''}<strong>${esc(winner.name)}</strong></div><small>${winner.points} punti</small>`;
}
function statisticsPage() {
  const stats = careerStatistics();
  const closed = data.seasons.filter(seasonFinished).length;
  return heading('ARCHIVIO / FORMULA VIRTUAL', 'STATISTICHE E ALBO D’ORO') + `
    <a class="textlink" href="#archive">← Tutte le stagioni</a>
    <div class="metricgrid archive-metrics"><div class="panel"><span class="eyebrow">STAGIONI CONCLUSE</span><h2>${closed}</h2></div><div class="panel"><span class="eyebrow">PILOTI NELLA STORIA</span><h2>${stats.drivers.length}</h2></div><div class="panel"><span class="eyebrow">GP CON RISULTATI</span><h2>${data.seasons.reduce((n,s) => n+s.races.filter(r => r.status === 'published').length,0)}</h2></div></div>
    <div class="sectionhead"><h2>LE CARRIERE, IN NUMERI</h2></div>
    <p>Vittorie, pole e podi di tutte le stagioni, inclusa quella in corso. Gara e sprint sono conteggiate separatamente. Mondiali assegnati nelle stagioni concluse.</p>
    ${statisticsTable(stats.drivers)}
    <p class="note">Vittorie e podi si basano sugli arrivi registrati o ricavati dai punti gara. Nelle S6–S10 viene considerato il punto aggiuntivo per il giro veloce (26 = P1, 19 = P2, 16 = P3). Gli arrivi non determinabili e le sprint non vengono conteggiati come risultati del GP. La copertura conta i risultati del singolo pilota, non le gare mancanti nell’archivio. Ritiri, zero punti e punteggi ambigui possono restare senza posizione. Ordinamento: mondiali, vittorie, podi e pole.</p>
    ${stats.unresolvedPoles ? `<p class="note">${stats.unresolvedPoles} indicazioni di pole ambigue escluse dal conteggio.</p>` : ''}
    ${stats.combined.length ? `<details class="panel combined-statistics"><summary>Iscrizioni combinate dello storico</summary><p>Questi risultati restano separati dalle carriere individuali.</p>${statisticsTable(stats.combined)}</details>` : ''}
    <div class="sectionhead"><h2>ALBO D’ORO</h2></div>
    <div class="tablewrap"><table><thead><tr><th>STAGIONE</th><th>CAMPIONE PILOTI</th><th>CAMPIONE COSTRUTTORI</th><th>STATO</th></tr></thead><tbody>${[...data.seasons].sort((a,b) => Number(b.id.slice(1))-Number(a.id.slice(1))).map(s => `<tr><td><button class="season-link" data-season="${esc(s.id)}">${esc(s.id)} ↗</button></td><td>${championCell(s,'drivers')}</td><td>${championCell(s,'teams')}</td><td><span class="badge">${seasonFinished(s) ? 'CONCLUSA' : 'IN CORSO'}</span></td></tr>`).join('')}</tbody></table></div>
    <p class="note">Titoli basati sulle classifiche delle stagioni concluse. A pari punti contano vittorie e poi pole, comprese le sprint; gli spareggi non risolvibili restano da confermare; i leader della stagione in corso non ricevono un titolo.</p>`;
}
function render(){const state=readRoute();season=state.season;view=state.view;$('#season').value=season;const {route,id}=state;const s=current();history.replaceState(null,'',routeLink(route+(id?'/'+id:'')));document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('selected',a.hash==='#'+(route||'home')));const pages={home:()=>home(s),standings:()=>standingsPage(s),calendar:()=>calendar(s),gp:()=>gp(s,id),drivers:()=>drivers(s),driver:()=>profile(s,decodeURIComponent(id||'')),rules,archive:()=>id==='statistiche'?statisticsPage():heading('LA STORIA DEL CAMPIONATO','L’ARCHIVIO.')+`<a class="archive-feature" href="#archive/statistiche"><div><span class="eyebrow">I PROTAGONISTI E I CAMPIONI</span><h2>Statistiche e albo d’oro</h2><p>Vittorie, pole, podi e mondiali. Tutte le carriere, stagione dopo stagione.</p></div><span aria-hidden="true">↗</span></a><div class="racegrid">${[...data.seasons].reverse().map(se=>`<button class="racecard archive" data-season="${se.id}"><span class="eyebrow">STAGIONE</span><h2>${se.id}</h2><p>${se.races.filter(r=>r.status==='published').length} GP registrati · ${se.drivers.length} iscritti</p><div class="cardbottom"><span>${esc(se.standings.drivers[0]?.name||'In attesa')} · ${se.standings.drivers[0]?.points||0} PT</span><b>↗</b></div></button>`).join('')}</div><p class="note">Le schede storiche conservano le identità combinate (es. RECA - BODA). Le associazioni pilota–team non documentate non sono dedotte dai totali.</p>`,admin:()=>admin(s)};$('#app').innerHTML=(pages[route||'home']||pages.home)();if(STATIC_MODE&&data.publishedAt){const stamp=document.createElement('p');stamp.className='note public-update';stamp.textContent='Ultimo aggiornamento dei dati: '+new Date(data.publishedAt).toLocaleString('it-IT',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Rome'});$('#app').appendChild(stamp);}document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{location.hash=routeLink('standings',season,b.dataset.tab)});document.querySelectorAll('[data-season]').forEach(b=>b.onclick=()=>{location.hash=routeLink('standings',b.dataset.season)});syncNavigation();if($('#login'))$('#login').onsubmit=async e=>{e.preventDefault();try{await api('login',{password:new FormData(e.target).get('password')});authed=true;render()}catch(err){toast(err.message)}};if(!STATIC_MODE&&authed&&route==='admin'&&Number(s.id.slice(1))>=12){editor();$('#race-select').onchange=editor;$('#logout').onclick=async()=>{await api('logout',{});authed=false;render()};document.querySelectorAll('.config').forEach(f=>f.onsubmit=async e=>{e.preventDefault();try{let p=Object.fromEntries(new FormData(f));p.action=f.dataset.action;p.season=season;if(p.action==='rules'){p.race=p.race.split(',').map(Number);p.sprint=p.sprint.split(',').map(Number)}await api('config',p);await refresh();render();toast('Configurazione salvata')}catch(err){toast(err.message)}})}}
$('#season').onchange=()=>{
  const state = readRoute();
  const path = ['gp','driver'].includes(state.route) ? (state.route === 'gp' ? 'calendar' : 'drivers') : state.route + (state.id ? '/' + state.id : '');
  draft=null;
  location.hash=routeLink(path,$('#season').value);
};
window.onhashchange=()=>{if(data){render();window.scrollTo(0,0)}};
async function boot(){try{await refresh();authed=(await api('session')).authenticated;render()}catch(e){$('#app').innerHTML='<div class="panel"><h2>Campionato non disponibile</h2><p>'+esc(e.message)+'</p><p>'+(SOURCE_PREVIEW?'Apri la cartella completa del progetto con Live Server: servono anche data/public.json e la cartella images.':'Per il gestionale locale avvia scripts/start.sh e apri http://localhost:5500.')+'</p></div>';toast(e.message)}}boot();

setInterval(async()=>{if(document.visibilityState==='visible'&&!location.hash.startsWith('#admin')){try{await refresh();render()}catch(e){/* Keep last successfully loaded data on transient errors. */}}},30000);
