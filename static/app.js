const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATIC_MODE = document.querySelector('meta[name="fv-mode"]')?.content === 'static';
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
    ? `<img class="team-logo ${extraClass}" src="images/team-${asset.file}.png" alt="" width="320" height="320" loading="lazy">`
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
  const url = STATIC_MODE ? 'data/public.json' : '/api/' + path;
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
const heading=(k,t,extra='')=>`<div class="sectionhead"><div><div class="eyebrow">${k}</div><h1>${t}</h1></div>${extra}</div>`;
const badge=r=>`<span class="badge ${r.status==='published'?'done':''}">${r.status==='published'?'RISULTATI':r.status==='unavailable'?'NON DOCUMENTATO':'IN PROGRAMMA'}</span>`;
function table(rows, teams = false) {
  return `<div class="tablewrap timing-table"><table>
    <thead><tr><th>POS</th><th>${teams ? 'SCUDERIA' : 'PILOTA'}</th>${teams ? '' : '<th class="hide-small">TEAM</th>'}<th>PT</th><th>GAP</th>${teams ? '' : '<th class="hide-small">V / PODI</th><th class="hide-small">POLE¹</th>'}</tr></thead>
    <tbody>${rows.map(d => `
      <tr style="--team:${teamColor(teams ? d.name : d.team)}">
        <td class="rank">${String(d.rank).padStart(2, '0')}</td>
        <td><div class="competitor-cell">
          <span class="stripe"></span>
          ${teamLogo(teams ? d.name : d.team, 'timing-logo')}
          ${teams ? `<b>${esc(d.name)}</b>` : `<a href="#driver/${encodeURIComponent(d.id)}"><b>${esc(d.name)}</b> <small>${esc(d.number || '')}</small></a>`}
        </div></td>
        ${teams ? '' : `<td class="hide-small muted">${esc(d.team || 'Da verificare')}</td>`}
        <td class="points">${d.points}</td>
        <td class="muted">${d.gap ? '−' + d.gap : '<span class="leader-tag">LEADER</span>'}</td>
        ${teams ? '' : `<td class="hide-small">${d.knownFinishes ? d.wins + ' / ' + d.podiums : '—'}</td><td class="hide-small">${d.poles}</td>`}
      </tr>`).join('')}
    </tbody>
  </table></div>`;
}

function circuit(){return `<svg class="circuit" viewBox="0 0 640 360" aria-label="Illustrazione motorsport decorativa" role="img"><defs><linearGradient id="track"><stop stop-color="#ed254e"/><stop offset="1" stop-color="#ff6687"/></linearGradient></defs><path class="track-shadow" d="M115 275 180 215 210 198 220 159 275 119 330 90 365 102 375 140 470 190 512 174 540 192 541 224 499 250 430 247 350 214 303 222 205 303 161 310Z"/><path class="track" d="M115 275 180 215 210 198 220 159 275 119 330 90 365 102 375 140 470 190 512 174 540 192 541 224 499 250 430 247 350 214 303 222 205 303 161 310Z"/><circle cx="146" cy="247" r="8" fill="#fff"/><text x="80" y="233">START / FINISH</text><text x="390" y="320">FORMULA VIRTUAL / RACING</text></svg>`}
function home(s){let ds=s.standings.drivers,leader=ds[0],next=s.races.find(r=>r.status==='scheduled'),last=[...s.races].reverse().find(r=>r.status==='published'),podium=last?.results.filter(r=>r.position&&r.position<=3).sort((a,b)=>a.position-b.position)||[];return `<div class="home-title"><img class="season-banner" src="images/banners12.jpg" alt="Formula Virtual — identità della stagione 12" width="2500" height="833" fetchpriority="high"><div class="eyebrow">${season} / CENTRO CAMPIONATO</div><h1>LA PROSSIMA<br><span>SFIDA È QUI.</span></h1><p>Ogni curva conta. Ogni punto fa la differenza.</p></div>${championshipRibbon(s)}<section class="hero"><span class="hero-round-number" aria-hidden="true">${String(next?.round || s.races.length).padStart(2,'0')}</span><div class="hero-copy"><div class="eyebrow"><span class="live-dot"></span> ${next?'PROSSIMO APPUNTAMENTO':'STAGIONE / ARCHIVIO'}</div><div class="round">ROUND ${String(next?.round||s.races.length).padStart(2,'0')} <span>/ ${s.races.length}</span></div><h2>${esc(next?.name||'TRAGUARDO')}</h2><p>${next?.date?esc(next.date.replace('T',' · ')):'Data e orario da confermare'}</p><a class="button primary" href="${next?'#gp/'+next.id:'#calendar'}">${next?'Scopri il weekend':'Esplora i risultati'} <span>↗</span></a></div>${circuit()}<div class="hero-bottom"><span>FORMULA VIRTUAL GRAND PRIX</span><span>SCHEMA GRAFICO · NON TRACCIATO UFFICIALE</span></div></section><div class="dashboard"><section class="panel fight"><div class="eyebrow">LA CORSA AL TITOLO</div><h2>${esc(leader?.name||'In attesa')} <span>AL COMANDO</span></h2><div class="leader-score">${leader?.points||0}<small>PUNTI</small><span>+${ds[1]?leader.points-ds[1].points:0}<small>SUL SECONDO</small></span></div>${ds.slice(0,3).map(d=>`<div class="barrow"><span>${esc(d.name)}</span><div><i style="width:${leader?.points?Math.max(3,d.points/leader.points*100):0}%;background:${color(d.name)}"></i></div><b>${d.points}</b></div>`).join('')}<a class="textlink" href="#standings">La classifica completa ↗</a></section><section class="panel last"><div class="eyebrow">ULTIMO GP · ROUND ${last?.round||'—'}</div><h2>${esc(last?.name||'Nessuna gara')}</h2>${podium.length?podium.map(r=>`<div class="podium"><b>${r.position}</b><span>${esc(r.driver)}</span><strong>${r.points} PT</strong></div>`).join(''):`<p class="empty">Podio non ricostruibile con certezza dai soli punti del foglio.</p>${last?.results.slice().sort((a,b)=>b.points-a.points).slice(0,3).map(r=>`<div class="podium"><span>${esc(r.driver)}</span><strong>${r.points} PT</strong></div>`).join('')||''}<small>Punti assegnati nel weekend · non ordine d’arrivo</small>`}<a class="textlink" href="${last?'#gp/'+last.id:'#calendar'}">Tutti i risultati ↗</a></section></div><div class="sectionhead"><h2>IL CAMPIONATO, A COLPO D’OCCHIO</h2><a href="#standings">Classifiche ↗</a></div>${table(ds)}<div class="sectionhead constructor-heading"><div><div class="eyebrow">IL MONDIALE A SQUADRE</div><h2>LE SCUDERIE IN PISTA</h2></div><a href="#drivers">Esplora la griglia ↗</a></div>${teamCards(s)}<div class="editorial"><span>PROSSIMAMENTE / PADDOCK</span><h2>L’Analisi del Bookmaker</h2><p>Uno spazio per analisi pre-GP, quote virtuali, recap e statistiche. In preparazione.</p></div>`}
function standingsPage(s){return heading('IL MONDIALE / '+season,'OGNI PUNTO CONTA.')+`<div class="tabs"><button data-tab="drivers" class="${view==='drivers'?'active':''}">Piloti</button><button data-tab="teams" class="${view==='teams'?'active':''}">Costruttori</button></div>`+(s.id==='S2'?'<div class="notice">Discrepanza nella fonte S2: Bosso 303 punti ufficiali / 328 nella matrice; Boda 296 / 314. Classifica basata sui totali ufficiali importati; andamento basato sulle celle gara. Da verificare.</div>':'')+table(s.standings[view],view==='teams')+`<p class="note">Parità: stessa posizione. Bonus automatici disattivati. ¹ Conteggiate solo pole non ambigue; “BODAx2” resta nel dettaglio GP. Vittorie e podi mostrati solo per arrivi registrati.</p>`+(view==='drivers'?`<h2 class="spaced">ANDAMENTO GARA PER GARA</h2><div class="tablewrap"><table><thead><tr><th>PILOTA</th>${s.races.filter(r=>r.status==='published').map(r=>`<th><a href="#gp/${r.id}">${r.round}</a></th>`).join('')}</tr></thead><tbody>${s.standings.drivers.map(d=>`<tr><td>${esc(d.name)}</td>${d.trend.map(n=>`<td>${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'')}
function calendar(s){return heading('IL PERCORSO / '+season,'LUCI SPENTE. SI CORRE.')+`<div class="racegrid">${s.races.map(r=>`<a class="racecard" href="#gp/${r.id}"><div><span class="eyebrow">ROUND ${String(r.round).padStart(2,'0')}</span>${badge(r)}</div><h2>${esc(r.name)}</h2><p>${esc(r.date?.replace('T',' · ')||'Data non disponibile')}</p><div class="cardbottom"><span>${r.pole?'POLE · '+esc(r.pole):'WEEKEND'} </span><b>↗</b></div></a>`).join('')}</div>`}
function gp(s,id){let r=s.races.find(r=>r.id===id);if(!r)return '<h1>GP non trovato</h1>';return heading(`${season} / ROUND ${r.round}`,esc(r.name),badge(r))+`<div class="metricgrid"><div class="panel"><span class="eyebrow">POLE POSITION</span><h2>${esc(r.pole||'Non disponibile')}</h2></div><div class="panel"><span class="eyebrow">TEMPO UFFICIALE</span><h2>${esc(r.poleTime||'Non disponibile')}</h2></div><div class="panel"><span class="eyebrow">PROVENIENZA</span><h2>${esc(r.origin)}</h2><small>Revisione ${r.version}</small></div></div><h2 class="spaced">RISULTATI DEL WEEKEND</h2>${r.status!=='published'?'<div class="panel empty">Nessun risultato disponibile. Lo stato è indicato sopra; le celle vuote dello storico non provano una gara futura.</div>':`<div class="tablewrap"><table><thead><tr><th>ARRIVO</th><th>PILOTA</th><th>GARA PT</th><th>SPRINT PT</th><th>PENALITÀ PT</th><th>TOTALE</th><th>NOTE</th></tr></thead><tbody>${r.results.map(x=>`<tr><td>${x.position??'—'}</td><td>${esc(x.driver)}</td><td>${x.racePoints??'—'}</td><td>${x.sprintPoints??'—'}</td><td>${x.penalty||'—'}</td><td class="points">${x.points}</td><td>${esc(x.note||(!/^\d+$/.test(x.raw)&&x.raw?x.raw:''))}</td></tr>`).join('')}</tbody></table></div>`}<p class="note">“—” indica un dato non disponibile. I totali importati possono comprendere componenti non separabili. Qualifiche complete, distacchi e tempi gara non sono presenti nella fonte.</p><a href="#calendar" class="textlink">← Calendario</a>`}
function drivers(s){return heading('LA GRIGLIA / '+season,'I PROTAGONISTI.')+`<div class="drivergrid">${s.standings.drivers.map(d=>`<a class="drivercard" style="--team:${teamColor(d.team)}" href="#driver/${encodeURIComponent(d.id)}">${teamLogo(d.team, 'driver-team-logo')}<div class="driver-number">${esc(d.number||'FV')}</div><span class="eyebrow">${esc(d.team||'SCUDERIA DA VERIFICARE')}</span><h2>${esc(d.name)}</h2><div class="cardbottom"><span>${d.points} PUNTI</span><b>PROFILO ↗</b></div></a>`).join('')}</div><h2 class="spaced">LE SCUDERIE</h2>${teamCards(s)}<p class="note">Loghi identificativi attuali delle scuderie; non ricostruzioni delle livree storiche.</p>${table(s.standings.teams,true)}`}
function profile(s,id){let d=s.drivers.find(d=>d.id===id);if(!d)return '<h1>Profilo non trovato</h1>';return heading('PILOTA / '+season,esc(d.name)+` <span class="muted">#${esc(d.number||'—')}</span>`)+`<div class="panel profile-team">${teamLogo(d.team)}<h2>${esc(d.team||'Scuderia da verificare')}</h2><p>Il numero e la squadra si riferiscono alla stagione selezionata. Ritratti in attesa dei materiali del progetto.</p></div><h2 class="spaced">STORIA NEL CAMPIONATO</h2><div class="tablewrap"><table><thead><tr><th>STAGIONE</th><th>TEAM</th><th>PUNTI</th><th>POSIZIONE</th></tr></thead><tbody>${data.seasons.flatMap(se=>se.standings.drivers.filter(x=>x.name===d.name).map(x=>`<tr><td>${se.id}</td><td>${esc(x.team||'Da verificare')}</td><td>${x.points}</td><td>${x.rank}</td></tr>`)).join('')}</tbody></table></div><h2 class="spaced">RISULTATI / ${season}</h2><div class="racegrid">${s.races.filter(r=>r.status==='published').map(r=>`<a class="racecard" href="#gp/${r.id}"><span class="eyebrow">ROUND ${r.round}</span><h3>${esc(r.name)}</h3><b>${r.results.find(x=>x.driver===id)?.points??'—'} PT</b></a>`).join('')}</div>`}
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
      <p>In caso di parità viene assegnata la stessa posizione. Il criterio ufficiale di spareggio resta da confermare.</p>
      <p>Sono conservati i punti già assegnati nel foglio, inclusi i 10 punti in Ungheria e i 4 in Olanda
      di Costa, le cui motivazioni restano da verificare. Gara e sprint sono separati soltanto dove le formule lo esplicitano.</p>
    </details>
  `;
}

function admin(s){if(STATIC_MODE)return heading('GESTIONE CAMPIONATO','AREA ORGANIZZATORE')+'<div class="panel"><p>Il portale pubblico mostra i risultati pubblicati. Per inserire e correggere le gare, usa il gestionale locale Formula Virtual.</p></div>';if(Number(s.id.slice(1))<12)return heading('ARCHIVIO / '+season,'SOLA LETTURA')+'<div class="panel">Le stagioni storiche preservano i dati della fonte. Seleziona S12 o una nuova stagione per gestire i risultati.</div>';if(!authed)return heading('AREA RISERVATA','RACE CONTROL')+`<form id="login" class="panel login"><h2>Accesso organizzatore</h2><p>Gestisci risultati, penalità e pubblicazione.</p><label>Password<input type="password" name="password" required autocomplete="current-password"></label><button class="button primary">Accedi →</button><p class="note">La password è configurata all’avvio del server.</p></form>`;return heading('GESTIONE / '+season,'RACE CONTROL',`<button id="logout" class="button">Esci</button>`)+`<div class="notice">Le modifiche ai risultati restano in anteprima fino alla pubblicazione. I punti manuali e le penalità richiedono una motivazione.</div><section class="panel"><h2>1. Scegli il weekend</h2><label>Grand Prix<select id="race-select">${s.races.map(r=>`<option value="${r.id}" ${r.id===s.races.find(x=>x.status==='scheduled')?.id?'selected':''}>${r.round}. ${esc(r.name)} · ${r.status==='published'?'pubblicato':'in programma'}</option>`).join('')}</select></label><div id="race-editor"></div></section><div id="preview"></div><h2 class="spaced">CONFIGURAZIONE STAGIONE</h2><div class="configgrid"><form class="panel config" data-action="race"><h3>Calendario</h3><label>GP da aggiornare<select name="race"><option value="">Nuovo GP</option>${s.races.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label><label>Nome<input name="name" required></label><label>Data e ora<input name="date" type="datetime-local"></label><button class="button">Salva GP</button></form><form class="panel config" data-action="driver"><h3>Iscrivi un pilota</h3><label>Nickname<input name="name" required></label><label>Numero<input name="number" pattern="[0-9]{1,3}"></label><label>Scuderia<input name="team" required></label><button class="button">Aggiungi iscritto</button></form><form class="panel config" data-action="team"><h3>Scuderia degli iscritti</h3><label>Pilota<select name="driver">${s.drivers.map(d=>`<option value="${esc(d.id)}">${esc(d.id)} · ${esc(d.team||'Da verificare')}</option>`).join('')}</select></label><label>Nuova scuderia<input name="team" required></label><p class="note">Si applica ai prossimi risultati. I punti già pubblicati restano alla scuderia registrata nel GP.</p><button class="button">Aggiorna scuderia</button></form><form class="panel config" data-action="rules"><h3>Punteggi</h3><label>Gara (separati da virgola)<input name="race" value="${s.rules.race.join(',')}" required></label><label>Sprint<input name="sprint" value="${s.rules.sprint.join(',')}" required></label><p class="note">Parità a pari merito. Bonus disattivati. Le nuove regole si applicano ai successivi inserimenti, non alterano i punti già pubblicati.</p><button class="button">Salva regole</button></form><form class="panel config" data-action="season"><h3>Nuova stagione</h3><label>Identificativo<input name="id" placeholder="S13" pattern="S[0-9]+" required></label><p class="note">Copia iscritti e regole. Calendario e risultati saranno vuoti.</p><button class="button">Crea stagione</button></form></div>`}
function editor(){draft=null;$('#preview').innerHTML='';let s=current(),r=s.races.find(r=>r.id===$('#race-select').value);if(!r){$('#race-editor').innerHTML='<p>Aggiungi un GP dal calendario qui sotto.</p>';return}$('#race-editor').innerHTML=`<form id="results"><h2 class="spaced">2. Inserisci o correggi i risultati</h2><p class="note">Arrivo e sprint calcolano i punti dalle regole. I punti manuali hanno precedenza. Per un ritiro: arrivo vuoto, punti gara 0 e nota. I totali storici non separabili sono caricati come punti manuali.</p><div class="resultgrid">${s.drivers.map(d=>{let x=r.results.find(x=>x.driver===d.id);return `<fieldset data-driver="${esc(d.id)}"><legend>${esc(d.id)}</legend><label>Arrivo gara<input name="position" type="number" min="1" max="99" value="${x?.position||''}"></label><label>Arrivo sprint<input name="sprintPosition" type="number" min="1" max="99" value="${x?.sprintPosition||''}"></label><label>Punti gara manuali<input name="racePoints" type="number" min="0" value="${x?(x.racePoints??x.points):''}" placeholder="Automatici"></label><label>Punti sprint manuali<input name="sprintPoints" type="number" min="0" value="${x?.sprintPoints??''}" placeholder="Automatici"></label><label>Penalità punti<input name="penalty" type="number" min="0" value="${x?.penalty||0}"></label><label class="wide">Motivazione<input name="note" value="${esc(x?.note||(x?'Punti importati dal foglio; componenti mancanti non ricostruite':''))}"></label></fieldset>`}).join('')}</div><div class="formrow"><label>Pole<select name="pole"><option value="">Non disponibile</option>${s.drivers.map(d=>`<option ${r.pole===d.name?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label><label>Tempo pole<input name="poleTime" value="${esc(r.poleTime)}" placeholder="1:20:123"></label></div><button class="button primary">Calcola anteprima →</button></form>`;$('#results').addEventListener('input',()=>{draft=null;$('#preview').innerHTML=''});$('#results').onsubmit=async e=>{e.preventDefault();try{let results=[...document.querySelectorAll('fieldset[data-driver]')].map(f=>{let x={driver:f.dataset.driver};f.querySelectorAll('input').forEach(i=>x[i.name]=i.name==='note'?i.value:i.value===''?null:Number(i.value));return x});let form=new FormData(e.target);draft=await api('preview',{season,race:r.id,version:r.version,results,pole:form.get('pole'),poleTime:form.get('poleTime')});$('#preview').innerHTML=`<section class="panel preview"><div class="eyebrow">ANTEPRIMA PRIVATA / NON PUBBLICATA</div><h2>3. Verifica e pubblica</h2><h3>Piloti</h3>${table(draft.standings.drivers)}<h3>Costruttori</h3>${table(draft.standings.teams,true)}<button id="publish" class="button primary">Pubblica ${esc(r.name)} ↗</button><p class="note">La pubblicazione sostituisce l’eventuale risultato precedente dello stesso GP.</p></section>`;$('#publish').onclick=async()=>{try{await api('publish',{season,race:r.id,token:draft.token});draft=null;await refresh();location.hash='#gp/'+r.id;toast('Risultati e classifiche pubblicati')}catch(err){toast(err.message)}};$('#preview').scrollIntoView({behavior:'smooth'})}catch(err){toast(err.message)}}}
function render(){const s=current(),[route,id]=location.hash.slice(1).split('/');document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('selected',a.hash==='#'+(route||'home')));const pages={home:()=>home(s),standings:()=>standingsPage(s),calendar:()=>calendar(s),gp:()=>gp(s,id),drivers:()=>drivers(s),driver:()=>profile(s,decodeURIComponent(id||'')),rules,archive:()=>heading('DODICI STAGIONI DI STORIA','L’ARCHIVIO.')+`<div class="racegrid">${[...data.seasons].reverse().map(se=>`<button class="racecard archive" data-season="${se.id}"><span class="eyebrow">STAGIONE</span><h2>${se.id}</h2><p>${se.races.filter(r=>r.status==='published').length} GP registrati · ${se.drivers.length} iscritti</p><div class="cardbottom"><span>${esc(se.standings.drivers[0]?.name||'In attesa')} · ${se.standings.drivers[0]?.points||0} PT</span><b>↗</b></div></button>`).join('')}</div><p class="note">Le schede storiche conservano le identità combinate (es. RECA - BODA). Le associazioni pilota–team non documentate non sono dedotte dai totali.</p>`,admin:()=>admin(s)};$('#app').innerHTML=(pages[route||'home']||pages.home)();if(STATIC_MODE&&data.publishedAt){const stamp=document.createElement('p');stamp.className='note public-update';stamp.textContent='Ultimo aggiornamento dei dati: '+new Date(data.publishedAt).toLocaleString('it-IT',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Rome'});$('#app').appendChild(stamp);}document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{view=b.dataset.tab;render()});document.querySelectorAll('[data-season]').forEach(b=>b.onclick=()=>{season=b.dataset.season;$('#season').value=season;location.hash='#standings'});if($('#login'))$('#login').onsubmit=async e=>{e.preventDefault();try{await api('login',{password:new FormData(e.target).get('password')});authed=true;render()}catch(err){toast(err.message)}};if(!STATIC_MODE&&authed&&route==='admin'&&Number(s.id.slice(1))>=12){editor();$('#race-select').onchange=editor;$('#logout').onclick=async()=>{await api('logout',{});authed=false;render()};document.querySelectorAll('.config').forEach(f=>f.onsubmit=async e=>{e.preventDefault();try{let p=Object.fromEntries(new FormData(f));p.action=f.dataset.action;p.season=season;if(p.action==='rules'){p.race=p.race.split(',').map(Number);p.sprint=p.sprint.split(',').map(Number)}await api('config',p);await refresh();render();toast('Configurazione salvata')}catch(err){toast(err.message)}})}}
$('#season').onchange=()=>{season=$('#season').value;draft=null;if(location.hash.startsWith('#gp/')||location.hash.startsWith('#driver/'))location.hash='#calendar';else render()};window.onhashchange=()=>{render();window.scrollTo(0,0)};async function boot(){try{await refresh();authed=(await api('session')).authenticated;render()}catch(e){$('#app').innerHTML='<div class="panel">Impossibile caricare il campionato. Ricarica la pagina.</div>';toast(e.message)}}boot();

setInterval(async()=>{if(document.visibilityState==='visible'&&!location.hash.startsWith('#admin')){try{await refresh();render()}catch(e){/* Keep last successfully loaded data on transient errors. */}}},30000);
