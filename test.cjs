const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=['planet.js','scene.js','instruments.js','solar.js','observer.js','app.js'].map(x=>fs.readFileSync(x,'utf8')).join('\n');
new vm.Script(js);
const html=fs.readFileSync('index.html','utf8');
for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+id+'"'),id);
assert.doesNotMatch(js,/localStorage\.setItem|caches\.open|indexedDB\.open/);
for(const start of [0,132000]){
  const rows=[];
  const context={importScripts(){},satellite:{
    gstime(){},propagate(s,d){return {position:+d}},eciToEcf(p){return p},
    ecfToLookAngles(o,p){return {elevation:(40-30*((p-137250)/98500)**2)*Math.PI/180}}
  },postMessage(m){rows.push(...m.rows)}};
  vm.runInNewContext(fs.readFileSync('passes.js','utf8'),context);
  context.onmessage({data:{records:[{}],start,hours:1}});
  assert.equal(rows.length,1);
  const {rise,at,set,peak}=rows[0];
  assert.ok(Math.abs(rise-38750)<1000&&Math.abs(at-137250)<1000&&Math.abs(set-235750)<1000&&peak>39.99);
  console.log('Pass test',start,rows[0]);
}


const sim={Date:{now:()=>10000},targetTime:null,offset:0,$:()=>({}),tick(){},layer(){}};
vm.runInNewContext(fs.readFileSync('observer.js','utf8').match(/function setTime\(t\)[\s\S]+?\n\}/)[0],sim);
sim.setTime(30000);sim.Date.now=()=>22000;
assert.equal(sim.targetTime,30000);
sim.setTime(null);assert.equal(sim.targetTime,null);
