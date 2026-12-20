const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=['planet.js','scene.js','instruments.js','solar.js','observer.js','interface.js','app.js'].map(x=>fs.readFileSync(x,'utf8')).join('\n');
new vm.Script(js);
const html=fs.readFileSync('index.html','utf8');
for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+id+'"'),id);
assert.doesNotMatch(js,/localStorage\.setItem|caches\.open|indexedDB\.open/);
for(const origin of [0,Date.UTC(2026,11,20,21,57)])for(const start of [0,132000]){
  const rows=[];
  const context={importScripts(){},satellite:{
    gstime(){},propagate(s,d){return {position:+d}},eciToEcf(p){return p},
    ecfToLookAngles(o,p){return {elevation:(40-30*((p-origin-137250)/98500)**2)*Math.PI/180}}
  },postMessage(m){rows.push(...m.rows)}};
  vm.runInNewContext(fs.readFileSync('passes.js','utf8'),context);
  context.onmessage({data:{records:[{}],start:origin+start,hours:1}});
  assert.equal(rows.length,1);
  const {rise,at,set,peak}=rows[0];
  assert.ok(Math.abs(rise-origin-38750)<1000&&Math.abs(at-origin-137250)<1000&&Math.abs(set-origin-235750)<1000&&peak>39.99);
  console.log('Pass test',start,rows[0]);
}


const sim={panel:0,Date:{now:()=>10000},targetTime:null,offset:0,$:()=>({}),tick(){},layer(){}};
vm.runInNewContext(fs.readFileSync('observer.js','utf8').match(/function setTime\(t\)[\s\S]+?\n\}/)[0],sim);
sim.setTime(30000);sim.Date.now=()=>22000;
assert.equal(sim.targetTime,30000);
sim.setTime(null);assert.equal(sim.targetTime,null);

// SunCalc 1.9.0 reference positions at the prime meridian and at Helsinki.
const vectors=[[1797724800000,{"azimuth":-0.02553827212532299,"altitude":-1.1619237413319787},-49.15835193946432],[1797746400000,{"azimuth":-1.1619697031750698,"altitude":0.009656852091361556},-8.513071761929627],[1797768000000,{"azimuth":0.023037457083108986,"altitude":1.1618083173058},3.842982881863417],[1797789600000,{"azimuth":1.161849025555184,"altitude":-0.008664556422076296},-32.77216691580131]];
const solar={SunCalc:{getPosition:d=>vectors.find(([t])=>t===+d)[1]}};
vm.runInNewContext(fs.readFileSync('solar.js','utf8'),solar);
for(const [t,,expected] of vectors){
  const [lon,lat]=solar.solarPoint(t),rad=Math.PI/180;
  const alt=Math.asin(Math.sin(lat*rad)*Math.sin(60.17*rad)+Math.cos(lat*rad)*Math.cos(60.17*rad)*Math.cos((lon-24.94)*rad))/rad;
  assert.ok(Math.abs(alt-expected)<1e-6);
}
assert.deepEqual([2,-1,-8,-14,-21].map(x=>solar.solarPhase(x)),['Daylight','Civil twilight','Nautical twilight','Astronomical twilight','Night']);
console.log('Solar vectors, twilight and pause checks passed.');

const checks={};
for(const [file,fn] of [['instruments.js','geometryAt'],['observer.js','calendarEntry']]){
  vm.runInNewContext(fs.readFileSync(file,'utf8').match(new RegExp('function '+fn+'[\\s\\S]+?\\n\\}'))[0],checks);
}
assert.equal(checks.geometryAt(500,0).ground,0);
assert.equal(checks.geometryAt(500,0).slant,500);
assert.ok(checks.geometryAt(500,35).slant>500);
const rise=Date.UTC(2026,11,20,23,59);
const event=checks.calendarEntry('ICEYE',{rise,set:rise+240000,at:rise+120000,i:0,peak:40});
assert.ok(event.includes('DTSTART:20261220T235900Z\r\nDTEND:20261221T000300Z'));
console.log('SAR geometry and calendar checks passed.');

// Date line wrapping, supported radar families and clear vs missing data.
for(const [file,fn] of [['scene.js','densityGrid'],['interface.js','wording'],['instruments.js','bandOf'],['instruments.js','directionOf']]){
  vm.runInNewContext(fs.readFileSync(file,'utf8').match(new RegExp('function '+fn+'[\\s\\S]+?\\n\\}'))[0],checks);
}
const grid=checks.densityGrid([[180,0]]);
assert.deepEqual(grid.raw,checks.densityGrid([[-180,0]]).raw);
assert.ok(Math.abs(grid.raw.reduce((a,b)=>a+b,0)-1)<1e-6);
assert.ok(grid.raw[32*128]>0&&grid.raw[32*128+127]>0);
assert.deepEqual(['ICEYE-X3','SENTINEL-1A','ALOS-2','BIOMASS','STARLINK-1'].map(checks.bandOf),['X','C','L','P','—']);
checks.state=(s,t)=>({point:[0,s*t]});
assert.equal(checks.directionOf(1,0),'Ascending');
assert.equal(checks.directionOf(-1,0),'Descending');
assert.equal(checks.wording(-16,null)[0],'Cloud data missing');
assert.equal(checks.wording(5,100)[0],'Daylight');
assert.equal(checks.wording(-16,98)[0],'Heavy cloud');
assert.equal(checks.wording(-16,0)[0],'Dark skies');
const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
console.log('Density, mission, sky conditions and HTML checks passed.');
