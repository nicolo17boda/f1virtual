// Run with: node tests/frontend-checks.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../static/app.js', import.meta.url), 'utf8');
const snapshot = JSON.parse(await readFile(new URL('../data/public.json', import.meta.url), 'utf8'));
const app = {innerHTML:''};
const selector = {value:'S12'};
const tabs = ['drivers','teams'].map(tab => ({dataset:{tab}}));
const archiveButton = {dataset:{season:'S3'}};
const location = {pathname:'/', hash:'#home'};
const document = {
  title:'',
  querySelector: s => s === '#app' ? app : s === '#season' ? selector : null,
  querySelectorAll: s => s === '[data-tab]' ? tabs : s === '[data-season]' ? [archiveButton] : [],
};
const context = vm.createContext({document,location,URLSearchParams,window:{scrollTo(){}},
  history:{replaceState:(_state,_title,url) => {location.hash=url;}},snapshot});
new vm.Script(source);
vm.runInContext(source.slice(0,source.indexOf('async function boot()')), context);
const run = text => vm.runInContext(text,context);
run('data=snapshot');

assert.equal(run("readRoute('#gp/S3-1').season"),'S3');
assert.equal(run("readRoute('#gp/S3-1?season=S12').season"),'S3');
assert.equal(run("readRoute('#standings?season=S9&view=teams').view"),'teams');
assert.equal(run("readRoute('#standings?season=invalid').season"),'S12');
assert.equal(run("routeLink('driver/BODA%20%2388','S9')"),'#driver/BODA%20%2388?season=S9');

location.hash='#standings?season=S9&view=teams';
run('render()');
assert.equal(selector.value,'S9');
assert.match(document.title,/Classifica costruttori · S9/);
assert.match(app.innerHTML,/<th>SCUDERIA<\/th>/);
tabs[0].onclick();
run('render()');
assert.equal(location.hash,'#standings?season=S9');
assert.match(app.innerHTML,/<th>PILOTA<\/th>/);
archiveButton.onclick();
run('render()');
assert.equal(selector.value,'S3');
assert.equal(location.hash,'#standings?season=S3');

location.hash='#gp/S9-1';
run('render()');
assert.equal(selector.value,'S9');
assert.match(document.title,/BAHRAIN · S9/);
selector.value='S11';
selector.onchange();
run('render()');
assert.equal(location.hash,'#calendar?season=S11');
// Back/forward restore selection from the URL rather than the previous UI state.
location.hash='#standings?season=S3&view=teams';
run('window.onhashchange()');
assert.equal(selector.value,'S3');
assert.match(document.title,/Classifica costruttori · S3/);

// The seasonal summaries must add up to the career statistics.
run(`var career=careerStatistics();
for(const person of career.drivers){
  let wins=0,podiums=0;
  for(const s of data.seasons){
    const driver=s.drivers.find(d=>driverIdentity(d.name)===person.name);
    if(driver){const stats=seasonDriverStats(s,driver.id);wins+=stats.wins;podiums+=stats.podiums;}
  }
  if(wins!==person.wins||podiums!==person.podiums)throw Error('Inconsistent statistics: '+person.name);
}`);
for (const s of snapshot.seasons) {
  location.hash='#standings?season='+s.id;
  run('render()');
  assert.doesNotMatch(app.innerHTML,/undefined|NaN/);
}
// Organiser confirmations remain visible in profiles, GP details and statistics.
assert.equal(run("driverHistory('BODA').find(x=>x.season==='S10').team"), 'Ferrari → McLaren dalla gara 12');
assert.equal(run("data.seasons.find(x=>x.id==='S2').standings.drivers[0].name"), 'BOSSO');
assert.match(run("championCell(data.seasons.find(x=>x.id==='S2'),'teams')"), /Mercedes/);
location.hash='#gp/S12-6';
run('render()');
assert.match(app.innerHTML, /Pole sprint/);
assert.doesNotMatch(app.innerHTML, /BODAx2/);
assert.equal(run("careerStatistics().drivers.find(x=>x.name==='BODA').sprintPoles"), 1);
assert.equal(run("data.seasons.find(x=>x.id==='S12').standings.drivers.find(x=>x.name==='BODA').sprintPoles"), 1);
assert.match(run('rules()'), /gara principale e sprint/);
// Live Server opens the source tree, while Pages and Python use different roots.
for (const mode of [
  {pathname:'/static/index.html', static:false, url:'../data/public.json', asset:'../images/'},
  {pathname:'/static/', static:false, url:'../data/public.json', asset:'../images/'},
  {pathname:'/f1virtual/', static:true, url:'data/public.json', asset:'images/'},
  {pathname:'/', static:false, url:'/api/data', asset:'images/'},
]) {
  const requests=[];
  const preview=vm.createContext({location:{pathname:mode.pathname},
    document:{querySelector:s=>s.startsWith('meta')&&mode.static?{content:'static'}:null,querySelectorAll:()=>[]},
    fetch:async url=>{requests.push(url);return {ok:true,headers:{get:()=> 'application/json'},json:async()=>snapshot};}});
  vm.runInContext(source.slice(0,source.indexOf("$('#season').onchange=")),preview);
  await vm.runInContext("api('data')",preview);
  assert.equal(requests[0],mode.url);
  assert.equal(vm.runInContext('ASSET_ROOT',preview),mode.asset);
  if(mode.static||mode.pathname.includes('/static/')){
    const session=await vm.runInContext("api('session')",preview);
    assert.equal(session.authenticated,false);
    assert.equal(requests.length,1);
  }
}
const landing=await readFile(new URL('../index.html',import.meta.url),'utf8');
let redirected;
vm.runInNewContext(landing.match(/<script>([\s\S]*?)<\/script>/)[1],{
  location:{search:'?preview=1',hash:'#gp/S9-1?season=S9',replace:url=>{redirected=url;}}
});
assert.equal(redirected,'static/index.html?preview=1#gp/S9-1?season=S9');
// Compare frontend reconstruction with the independently exported Python counts.
run(`for(const s of data.seasons){
  for(const d of s.standings.drivers){
    const stats=seasonDriverStats(s,d.id);
    if(stats.wins!==d.wins||stats.podiums!==d.podiums||stats.known!==d.knownFinishes)
      throw Error('Backend/frontend mismatch: '+s.id+' '+d.id);
  }
}`);
assert.equal(run("finishPosition({points:26,raw:'26'},{id:'S6-1',results:[{points:26,raw:'26'}]}).position"),1);
assert.equal(run("finishPosition({points:26,raw:'26'},{id:'S12-1',results:[{points:26,raw:'26'}]}).position"),null);
assert.equal(run("displayedRacePoints({points:26},{id:'S6-1',results:[{points:26}]})"),26);
assert.equal(run("finishPosition({points:2,raw:'2'},{id:'S6-1',results:[{points:2,raw:'2'}]}).position"),null);
assert.equal(run("careerStatistics().drivers.find(x=>x.name==='BOSSO').known"),224);
console.log('Frontend checks passed: shared links, season changes, navigation and statistics across 12 seasons.');
