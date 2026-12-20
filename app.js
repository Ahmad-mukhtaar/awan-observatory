'use strict';
const $=id=>document.getElementById(id), here=[24.94,60.17], rad=Math.PI/180;
const format=(t,opts={hour:'2-digit',minute:'2-digit'})=>new Date(t).toLocaleString('en-GB',{...opts,timeZone:'Europe/Helsinki'});
const row=(a,b)=>'<div class="data">'+a+'<b>'+b+'</b></div>';
const get=async url=>{
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Error(r.status);
  return r.json();
};
$('info').onclick=()=>document.querySelector('dialog').showModal();
$('close').onclick=()=>document.querySelector('dialog').close();
const sw='https://services.swpc.noaa.gov/';
const planet=makePlanet($('earth'));
let oval,land,cloudCover;
const stampOf=v=>Date.parse(/Z$|[+-]\d\d:\d\d$/.test(v)?v:v.replace(' ','T')+'Z');
function polar(){
  const c=$('polar'),a=c.getContext('2d');
  if(!window.d3)return;
  const proj=d3.geoStereographic().rotate([-25,-67]).translate([320,180]).scale(610);
  const path=d3.geoPath(proj,a);
  a.fillStyle='#061322';a.fillRect(0,0,640,360);
  if(land){a.beginPath();path(land);a.fillStyle='#22354a';a.fill();a.strokeStyle='#688196';a.stroke()}
  a.beginPath();path(d3.geoGraticule10());a.strokeStyle='#b9def01c';a.stroke();
  if(oval){
    const raster=a.getImageData(0,0,640,360),pixels=raster.data;
    const mask=oval.getContext('2d').getImageData(0,0,360,180).data;
    for(let i=0;i<640*360;i++){
      const [x,y]=proj.invert([i%640,i/640|0]),k=4*(Math.floor(90-y)*360+Math.floor(x+180));
      for(let j=0;j<3;j++)pixels[i*4+j]+=(mask[k+j]-pixels[i*4+j])*mask[k+3]/255;
    }
    a.putImageData(raster,0,0);
  }
  for(const [name,x,y] of [['Helsinki',...here],['Tromsø',18.96,69.65],['Reykjavík',-21.94,64.14]]){
    const [u,v]=proj([x,y]);a.fillStyle='white';a.beginPath();a.arc(u,v,5,0,7);a.fill();
    a.font='22px system-ui';a.strokeStyle='#061322';a.lineWidth=4;const dy=name==='Reykjavík'?-15:6;a.strokeText(name,u+10,v+dy);a.fillText(name,u+10,v+dy);a.lineWidth=1;
  }
}
function layer(){
  if(!oval)return;
  const blank=document.createElement('canvas');blank.width=360;blank.height=180;
  planet.aurora($('layer').checked&&targetTime===null?oval:blank);
}
$('layer').onchange=layer;
async function aurora(){
  $('refresh').disabled=true;
  try{
    const data=await get(sw+'json/ovation_aurora_latest.json');
    const t=stampOf(data['Forecast Time']);
    if(!Number.isFinite(t)||Date.now()-t>3600000)throw Error();
    oval=document.createElement('canvas');oval.width=360;oval.height=180;
    const a=oval.getContext('2d'),im=a.createImageData(360,180);
    let v;
    for(const [x,y,p] of data.coordinates){
      if(x===25&&y===60)v=p;
      if(p<=0)continue;
      const k=4*((x+180)%360+360*(89-y)),f=Math.min(1,p/100);
      if(k>=0&&k<im.data.length)im.data.set([Math.min(255,60+f*360),235-f*f*130,190-100*f,255*Math.min(.94,Math.sqrt(f)*1.5)],k);
    }
    a.putImageData(im,0,0);polar();layer();
    auroraReading=Number.isFinite(v)?{t,v}:null;
    $('updated').textContent='NOAA forecast · checked '+format(Date.now())+' · every 5 min';
  }catch{
    auroraReading=null;
    $('updated').textContent='Checked '+format(Date.now());oval=document.createElement('canvas');oval.width=360;oval.height=180;layer();polar();
  }finally{$('refresh').disabled=false;updateConditions()}
}
$('refresh').onclick=aurora;
async function weather(){
  const t=new Date();
  if(window.SunCalc){
    const sun=localSunTimes(t),moon=SunCalc.getMoonIllumination(t);
    const phase=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.round(moon.phase*8)%8];
    const ft=d=>Number.isFinite(+d)?format(d):'—';
    drawSolarCurve(sun);
    $('sky').innerHTML=row('Civil dawn / dusk',ft(sun.dawn)+' / '+ft(sun.dusk))+row('Sunrise / sunset',ft(sun.sunrise)+' / '+ft(sun.sunset))+row(phase,Math.round(moon.fraction*100)+'% lit');
  }
  try{
    const {current:c}=await get('https://api.open-meteo.com/v1/forecast?latitude=60.17&longitude=24.94&current=temperature_2m,cloud_cover,visibility&timeformat=unixtime');
    cloudTime=+c.time*1000;cloudCover=Number.isFinite(c.cloud_cover)?c.cloud_cover:null;
    $('weather').innerHTML=row('Weather · '+format(c.time*1000),c.temperature_2m+' °C')+row('Cloud cover',cloudCover==null?'Unavailable':cloudCover+'%')+row('Visibility',(c.visibility/1000).toFixed(1)+' km');
  }catch{cloudCover=null;$('weather').textContent='Weather unavailable'}finally{updateConditions()}
}
async function metrics(){
  chartValues=[];
  const sources=[
    ['Planetary Kp','planetary_k_index_1m',['estimated_kp','kp_index','kp'],''],
    ['Solar wind','rtsw/rtsw_wind_1m',['proton_speed','speed'],' km/s'],
    ['IMF Bz','rtsw/rtsw_mag_1m',['bz_gsm','bz'],' nT'],
    ['Proton density','rtsw/rtsw_wind_1m',['proton_density','density'],' /cm³']
  ];
  const feeds={};
  $('wind').innerHTML=(await Promise.all(sources.map(async ([name,url,fields,unit])=>{
    try{
      const data=await (feeds[url]??=get(sw+'json/'+url+'.json'));
      const series=new Map();
      for(const d of data){
        const time=stampOf(d.time_tag),v=fields.map(k=>d[k]).find(x=>x!=null&&Number.isFinite(+x)&&+x>-999);
        if(v!==undefined&&time>Date.now()-10800000)series.set(time,+v);
      }
      const points=[...series].sort((a,b)=>a[0]-b[0]),[stamp,value]=points.at(-1);
      if(name==='Planetary Kp')kpReading={stamp,value};
      return row(term(name)+' · '+format(stamp)+(Date.now()-stamp>3600000?' stale':''),value.toFixed(1)+unit)+chart(points);
    }catch{if(name==='Planetary Kp')kpReading=null;return row(name,'Unavailable')}
  }))).join('');updateConditions();
}
weather();aurora();metrics();setInterval(weather,600000);setInterval(aurora,300000);setInterval(metrics,300000);
let fleet=[],chosen,offset=0,lon=18,lat=38,zoom=1,spin=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const observer={longitude:here[0]*rad,latitude:here[1]*rad,height:0};
function state(s,t){
  const date=new Date(t),p=satellite.propagate(s.rec,date);
  if(!p?.position)return;
  const g=satellite.gstime(date),q=satellite.eciToGeodetic(p.position,g);
  return {az:satellite.ecfToLookAngles(observer,satellite.eciToEcf(p.position,g)).azimuth,point:[q.longitude/rad,q.latitude/rad],alt:q.height,speed:Math.hypot(...Object.values(p.velocity)),el:satellite.ecfToLookAngles(observer,satellite.eciToEcf(p.position,g)).elevation/rad};
}
let group='ice',revision=0,passJob=0;
// Remove only this app's legacy v4 orbital data. New sessions use RAM only.
try{for(const key of ['obs-sar','gp-resource','gp-stations','gp-science'])localStorage.removeItem(key)}catch{}
if(window.caches)caches.delete('awan-ephemeris-v1').catch(()=>{});
const catalogs=new Map();
async function starCatalog(){
  function save(data){
    catalogs.set('starlink',{time:Date.now(),data});
    return data;
  }
  try{
    const data=await get('https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=JSON');
    if(data?.some(x=>/^STARLINK/.test(x.OBJECT_NAME)&&Math.abs(Date.parse(x.EPOCH)-Date.now())<604800000))return save(data);
  }catch{}
  for(const mirror of ['astrion-tech/celestrak-mirror','caelo-works/tle-mirror']){
    try{
      const response=await fetch('https://raw.githubusercontent.com/'+mirror+'/main/tle/starlink.tle',{cache:'no-store',signal:AbortSignal.timeout(14000)});
      if(!response.ok)continue;
      const lines=(await response.text()).split(/\r?\n/),data=[];
      for(let i=0;i<lines.length-2;i++){
        const name=lines[i].replace(/^0 /,'').trim(),a=lines[i+1],b=lines[i+2];
        if(!/^STARLINK-[A-Z0-9-]+$/.test(name)||!a.startsWith('1 ')||!b.startsWith('2 ')||a.slice(2,7)!==b.slice(2,7))continue;
        const t=Date.UTC(2000+Number(a.slice(18,20)),0,1)+(Number(a.slice(20,32))-1)*86400000;
        if(Math.abs(Date.now()-t)<604800000)data.push({OBJECT_NAME:name,EPOCH:new Date(t).toISOString(),a,b,mirror});
        i+=2;
      }
      if(data.length)return save(data);
    }catch{}
  }
  return catalogs.get('starlink')?.data||[];
}
const requests=new Map();
function catalog(key){
  if(!requests.has(key))requests.set(key,fetchCatalog(key).finally(()=>requests.delete(key)));
  return requests.get(key);
}
async function fetchCatalog(key){
  const cached=catalogs.get(key);
  if(cached&&Date.now()-cached.time<10800000)return cached.data;
  if(key==='starlink')return starCatalog();
  try{
    const data=await get('https://celestrak.org/NORAD/elements/gp.php?GROUP='+key+'&FORMAT=JSON');
    if(!Array.isArray(data)||!data.length)throw Error();
    const entry={time:Date.now(),data};
    catalogs.set(key,entry);
    return data;
  }catch{return cached?.data||[]}
}
let worker,events=[],local=false,muted=new Set(),near=new Set(),limit=60,busy=false;
function inShell(s){
  if(group!=='star')return true;
  const h=$('shellHeight').value,i=$('shellTilt').value;
  return (h===''||+h===s.hBand)&&(i===''||+i===s.iBand);
}
const visible=s=>inShell(s)&&!muted.has(s.name)&&(!local||near.has(s));
function rebuildOptions(){
  visibleFleet=fleet.filter(visible);gridKey='';pathGroup='';
  $('shellCount').textContent=visibleFleet.length.toLocaleString()+' satellites in selection';
  if(!$('results').hidden)searchFleet();
  if(!chosen||!visible(chosen))select(fleet.find(visible),false);
  else {$('sat').textContent=chosen.name;tick();inspector()}
}
function showPasses(){
  const list=passRows=availablePasses(Date.now());
  near=new Set(list.map(e=>fleet[e.i]));
  $('scope').textContent=(busy?'Scanning · ':'')+list.length+' passes · '+near.size+' satellites · Helsinki time';
  const box=$('passes'),scroll=box.scrollTop;
  box.replaceChildren();
  for(const e of list.slice(0,limit)){
    const s=fleet[e.i],wrap=document.createElement('div'),cb=document.createElement('input'),btn=document.createElement('button'),name=document.createElement('b');
    wrap.dataset.peak=passKey(e);wrap.className='pass'+(activePass===e?' picked':'');cb.type='checkbox';cb.checked=!muted.has(s.name);cb.setAttribute('aria-label','Show '+s.name);
    cb.onchange=()=>{
      if(cb.checked)muted.delete(s.name);else muted.add(s.name);
      if(!cb.checked&&preview?.i===e.i)resetClock();rebuildOptions();showPasses();refreshPanel();
    };
    name.textContent=s.name;btn.title='Preview peak at '+format(e.at)+' · ends '+format(e.set);
    btn.append(name,(e.rise<=Date.now()?'Now':format(e.rise))+' · '+Math.round(e.peak)+'°');
    btn.onclick=()=>choosePass(e);
    wrap.append(cb,btn);box.append(wrap);
  }
  if(list.length>limit){
    const more=document.createElement('button');more.textContent='Show more passes ↓';more.onclick=()=>{limit+=60;showPasses()};box.append(more);
  }
  if(!list.length)box.textContent=busy?'Predicting passes…':'No passes in this window';
  box.scrollTop=scroll;
}
function passes(){
  worker?.terminate();if(!fleet.length)return;
  busy=true;limit=60;
  const next=[];
  worker=new Worker('passes.js?v=6');
  worker.onmessage=({data})=>{
    next.push(...data.rows);
    if(data.done){
      busy=false;events=next.sort((a,b)=>a.rise-b.rise);
      preview=matchPass(preview,events)||(targetTime!==null?preview:null);
      showPasses();if(local)rebuildOptions();refreshPanel();
      worker.terminate();
    }else $('scope').textContent='Scanning '+data.progress+' / '+fleet.length;
  };
  worker.onerror=()=>{busy=false;$('passes').textContent='Pass predictions unavailable. Reload to retry.'};
  worker.postMessage({records:fleet.map(s=>s.rec),start:Date.now(),hours:Number($('hours').value)});
}
function mode(value){
  local=value;
  $('local').setAttribute('aria-pressed',local);$('all').setAttribute('aria-pressed',!local);
  if(preview)resetClock();
  if(!local){muted.clear();$('shellHeight').value=$('shellTilt').value='';gridKey='';pathGroup='';}
  if(fleet.length)rebuildOptions();
  showPasses();follow(false);fly(local?here:[lon,30]);targetZoom=local?1.09:1;
  camera(local?'Helsinki':'Free orbit');if(local)view(1,false);else if(panel===1)view(0,false);
}
$('all').onclick=()=>mode(false);$('local').onclick=()=>mode(true);
$('checkAll').onclick=()=>{muted.clear();rebuildOptions();showPasses();refreshPanel()};
$('clear').onclick=()=>{if(preview)resetClock();for(const s of near)muted.add(s.name);rebuildOptions();showPasses();refreshPanel()};
$('hours').onchange=()=>{if(preview)resetClock();showPasses();passes();refreshPanel()};
function select(s,move=true){
  if(move&&panel===1&&targetTime!==null)resetClock();
  if(move&&panel===1){preview=passRows.find(p=>fleet[p.i]===s&&p.set>Date.now())||null;if(!preview)view(0,false)}
  tooltip();chosen=s;track=[];pathGroup='';$('sat').style.setProperty('--operator',s?.color||'#526373');
  if(!s){$('sat').textContent=busy?'Scanning passes…':'No satellites shown';inspector();groundTrack();$('position').textContent=$('epoch').textContent='';return}
  $('sat').textContent=s.name;
  $('epoch').textContent=s.name+' · orbit epoch '+s.epoch+' UTC'+(s.mirror?' via '+s.mirror:'');
  tick();
  if(move&&s.pos){if($('camera').value==='Helsinki')camera('Free orbit');fly(s.pos.point)}refreshPanel();
}
const tabs=document.querySelectorAll('[data-group]');
for(const button of tabs)button.onclick=()=>{
  if(group===button.dataset.group&&fleet.length)return;
  if(preview||replayEnd!==null)resetClock();
  group=button.dataset.group;
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  orbits();
};
async function orbits(){
  const id=++revision,previous=chosen?.name;
  $('shells').hidden=$('densityLabel').hidden=group!=='star';
  $('shellCount').textContent='Loading orbital elements…';$('legendOps').replaceChildren();
  $('search').value='';closePicker();visibleFleet=[];
  worker?.terminate();events=[];near.clear();busy=false;muted.clear();fleet=[];chosen=null;track=[];hits=[];
  passRows=[];preview=null;activePass=null;lastPass=null;$('plot').replaceChildren();refreshPanel();$('next').textContent='Contacting the catalog…';$('sat').textContent='Loading orbits…';$('sat').classList.add('loading');
  $('passes').textContent='Loading catalog…';$('windowInfo').textContent='Loading orbital elements…';
  $('position').textContent=$('scope').textContent=$('epoch').textContent='';
  const data=await catalog(group==='star'?'starlink':'sar');
  if(id!==revision)return;$('sat').classList.remove('loading');
  for(const x of data){
    const name=x.OBJECT_NAME;
    if(group==='star'?!/^STARLINK/i.test(name):(/^ICEYE/i.test(name)!==(group==='ice')))continue;
    if(Math.abs(Date.now()-Date.parse(x.EPOCH.replace(/Z?$/,'Z')))>604800000)continue;
    try{
      const s={name,rec:x.a?satellite.twoline2satrec(x.a,x.b):satellite.json2satrec(x),epoch:x.EPOCH.replace(/Z$/, ""),mirror:x.mirror};
      if(s.rec&&!s.rec.error){
        const h=s.rec.a*6378.135-6378.135,i=s.rec.inclo/rad;
        s.hBand=h<400?0:h<500?400:h<600?500:600;
        s.iBand=i<50?0:i<60?50:i<80?60:80;
        fleet.push(Object.assign(s,identify(s)));
      }
    }catch{}
  }
  fleet.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  if(!fleet.length){
    $('shellCount').textContent='Catalog unavailable';$('next').textContent='';$('counts').textContent='Live catalog unavailable. Choose the group again to retry.';
    $('sat').textContent='Orbits unavailable';$('passes').textContent='No recent orbital elements available. Select a group to retry.';return;
  }
  $('legendOps').replaceChildren();
  for(const [name,color] of new Map(fleet.map(s=>[s.operator,s.color]))){
    const tag=document.createElement('span');tag.style.color=color;tag.textContent='● '+name;$('legendOps').append(tag);
  }
  lastCloud=-Infinity;passes();chosen=fleet.find(s=>s.name===previous&&visible(s))||fleet.find(visible);
  rebuildOptions();if(!local&&chosen)select(chosen,false);
  if(panel!==1&&!local&&chosen?.pos&&(group==='star'||previous))fly(chosen.pos.point);
}
let lastCloud=-Infinity;
const canvas=$('overlay'),ctx=canvas.getContext('2d');
let w,h,r,drag,sun=[0,0],track=[],hits=[],targetZoom=1,goal=null,following=false,playing=false;
let ratio=1,simTime=Date.now();
function size(){
  ratio=Math.min(devicePixelRatio,1.8);
  w=canvas.clientWidth;h=canvas.clientHeight;
  r=Math.max(30,Math.min(w*(w<540?.374:.395),h*.364));
  for(const c of [canvas,$('earth')]){c.width=w*ratio;c.height=h*ratio}
  ctx.scale(ratio,ratio);
}
new ResizeObserver(size).observe(canvas);size();
function tick(){
  const now=new Date(),t=targetTime??+now;simTime=t;
  $('clockMode').textContent=targetTime===null?'Live':'Sim';
  $('clockBox').classList.toggle('simulated',targetTime!==null);
  $('clock').textContent=fullTime(t)+' HEL';
  $('date').textContent=targetTime===null?'Timeline':(playing?'Playing':'Paused')+' · '+format(t,{day:'numeric',month:'short'});
  if(targetTime!==null){$('flightName').textContent=chosen?.name||'Orbit';$('flightStatus').textContent=preview?'Pass preview':'Simulation'}
  if(window.SunCalc){
    sun=solarPoint(t);solarReadout(t);
  }
  if(group!=='star'){
    for(const s of fleet)s.pos=state(s,t);
  }else{
    const base=Math.floor(t/30000)*30000;
    if(base!==lastCloud){
      for(const s of fleet){
        s.past=base===lastCloud+30000?s.future:state(s,base);
        s.future=state(s,base+30000);
      }
      lastCloud=base;
    }
    const f=(t-base)/30000;
    for(const s of fleet){
      const a=s.past,b=s.future;
      if(!a||!b){s.pos=a||b;continue}
      const dl=(b.point[0]-a.point[0]+540)%360-180;
      s.pos={point:[(a.point[0]+dl*f+540)%360-180,a.point[1]+(b.point[1]-a.point[1])*f],alt:a.alt+(b.alt-a.alt)*f,speed:a.speed,el:a.el+(b.el-a.el)*f};
    }
  }
  if(chosen)chosen.pos=state(chosen,t);
  if(!chosen?.pos){track=[];if(chosen)$('position').textContent='Position unavailable';return}
  const p=chosen.pos;
  $('position').textContent=p.point[1].toFixed(2)+'° lat  '+p.point[0].toFixed(2)+'° lon  ·  '+p.el.toFixed(1)+'° elev.';
  track=orbit(chosen,t,180);
}
function rotation(value){spin=value;$('spin').innerHTML=icon(spin?'spin':'resume');$('spin').title=spin?'Pause rotation':'Start rotation'}
function follow(v){following=v;if(!v)flight=null;$('follow').setAttribute('aria-pressed',v)}
let momentum=[0,0],flight=null;
function fly(point){
  momentum=[0,0];
  const delta=((point[0]-lon)%360+540)%360-180;
  const length=Math.hypot(delta,point[1]-lat);
  flight={start:performance.now(),from:[lon,lat],delta:[delta,point[1]-lat],duration:reduced.matches?1:720+length*6.4};
}
function play(v){playing=v;advance=0;$('play').setAttribute('aria-pressed',v);$('play').textContent=v?'Ⅱ':'▶';$('play').setAttribute('aria-label',v?'Pause playback':'Play simulation')}
function seek(value){preview=null;replayEnd=null;setTime(Date.now()+Math.max(-720,Math.min(720,value))*60000)}
$('home').onclick=()=>camera('Helsinki');
$('follow').onclick=()=>camera(following?'Free orbit':'Follow');
$('spin').onclick=()=>{camera('Free orbit');rotation(!spin)};rotation(spin);
$('plus').onclick=()=>targetZoom=Math.min(3,targetZoom*1.25);
$('minus').onclick=()=>targetZoom=Math.max(.65,targetZoom/1.25);
$('seek').oninput=e=>{play(false);seek(+e.target.value)};
$('play').onclick=()=>{if(offset>=720)resetClock();play(!playing);if(targetTime===null)setTime(Date.now());tick()};
canvas.onpointerdown=e=>{
  tooltip();momentum=[0,0];flight=null;
  canvas.setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,lon,lat];
};
canvas.onpointermove=e=>{
  if(!drag){if(e.pointerType==='mouse')tooltip(e);return}
  if(Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<4)return;
  camera('Free orbit');flight=null;
  momentum=[Math.min(1.4,Math.max(-1.4,-e.movementX*.14)),Math.min(1.2,Math.max(-1.2,e.movementY*.14))];
  lon=drag[2]-(e.clientX-drag[0])*55/(r*zoom);
  lat=Math.max(-89,Math.min(89,drag[3]+(e.clientY-drag[1])*55/(r*zoom)));
};
canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){
    const hit=hits.map(([x,y,s])=>[Math.hypot(x-e.offsetX,y-e.offsetY)*(s===chosen?0.8:1),s]).filter(a=>a[0]<14).sort((a,b)=>a[0]-b[0])[0];
    if(hit)select(hit[1]);
  }
  drag=null;
};
canvas.onpointercancel=()=>drag=null;
canvas.onpointerleave=()=>tooltip();
canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||w<700)return;
  e.preventDefault();targetZoom=Math.min(4,Math.max(.65,targetZoom*Math.exp(-e.deltaY*.0015)));
},{passive:false});
tick();setInterval(()=>{if(!playing)tick()},1000);orbits();setInterval(orbits,10800000);
setInterval(()=>{if(fleet.length&&!busy)passes()},300000);
setInterval(()=>{if(events.length&&!busy){showPasses();if(local)rebuildOptions()}},60000);
get('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json').then(data=>{
  land=topojson.feature(data,data.objects.land);polar();
}).catch(()=>{});
function vector([l,b]){
  const c=Math.cos(b*rad);return [c*Math.cos(l*rad),c*Math.sin(l*rad),Math.sin(b*rad)];
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
let last=0,advance=0,paths=[],pathStamp=0,pathGroup='';
function trails(){
  if(!fleet.length)return [];
  const key=group+':'+revision+':'+local+':'+chosen?.name+':'+muted.size+':'+near.size;
  if(pathGroup===key&&Math.abs(pathStamp-simTime)<30000)return paths;
  pathGroup=key;pathStamp=simTime;paths=[];
  const stride=Math.max(1,Math.floor(fleet.length/10));
  for(let i=0;i<fleet.length&&paths.length<8;i+=stride){
    const s=fleet[i];if(!visible(s)||s===chosen||!s.pos)continue;
    paths.push({points:orbit(s,simTime,64,.55),color:s.color});
  }
  return paths;
}
function draw(ms){
  requestAnimationFrame(draw);
  const camName=$('camera').value;
  if(ms-last<((drag||flight||playing)?15:spin||following?30:85)||document.hidden)return;
  if(camName==='Tour'&&ms>tourAt&&fleet.length&&panel!==1){
    const choices=fleet.filter(s=>visible(s)&&s.pos);
    const pick=choices[(choices.indexOf(chosen)+1)%choices.length];
    if(pick)select(pick);
    tourAt=ms+9500;
  }
  const elapsed=ms-last,dt=Math.min(elapsed,80);last=ms;
  if(playing){
    advance+=Math.min(elapsed,1000);
    if(advance>=100){
      const end=replayEnd??Date.now()+43200000;
      const t=Math.min(end,(targetTime??Date.now())+advance*parseInt($('speed').value));
      advance=0;if(t>=end){play(false);replayEnd=null}
      setTime(t);
    }
  }
  if(!w||!h)return;
  const ease=1-Math.exp(-dt/310);
  zoom+=(targetZoom-zoom)*ease;
  if(!drag){
    if(flight){
      const f=flight,k=Math.min(1,Math.max(0,(ms-f.start)/f.duration)),u=k*k*k*(10+k*(-15+6*k));
      lon=f.from[0]+u*f.delta[0];lat=f.from[1]+u*f.delta[1];
      if(k===1)flight=null;
    }else if(following&&chosen?.pos){
      lon+=(((chosen.pos.point[0]-lon)%360+540)%360-180)*ease;
      lat+=(chosen.pos.point[1]-lat)*ease;
    }else{
      if(!reduced.matches){
        lon+=momentum[0]*dt/16;lat=Math.max(-89,Math.min(89,lat+momentum[1]*dt/16));
        momentum[0]*=Math.exp(-dt/240);momentum[1]*=Math.exp(-dt/240);
      }
      if(spin)lon+=dt*.0014;
    }
  }
  const x=w/2-(w<520?10:0),y=h*.51,R=r*zoom*(flight?1-.078*Math.sin(Math.PI*Math.min(1,Math.max(0,(ms-flight.start)/flight.duration)))**2:1);
  const E=vector([lon+90,0]),N=vector([lon,lat+90]),V=vector([lon,lat]);
  ctx.clearRect(0,0,w,h);
  $('universe').style.transform='translate('+(-Math.sin(lon*rad)*4)+'%,'+(lat*.045)+'%)';
  const cam=closeCamera();
  const densityMix=!cam&&group==='star'&&$('density').checked&&visibleFleet.length>300?Math.min(1,Math.max(0,(1.72-zoom)/.36)):0;
  if(densityMix)updateDensity();
  if(!planet.render(x*ratio,y*ratio,R*ratio,[E,N,V],vector(sun),(simTime/86400000*.038)%1,ms,cam,densityMix)){
    ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fillStyle='#102842';ctx.fill();
    if(land){
      const proj=d3.geoOrthographic().translate([x,y]).scale(R).rotate([-lon,-lat]);
      ctx.beginPath();d3.geoPath(proj,ctx)(land);ctx.fillStyle='#396276';ctx.fill();
    }
  }
  if(cam){
    hits=[];ctx.save();ctx.translate(x,y);ctx.strokeStyle='#ffde9a';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#ffde9a';ctx.font='600 13px monospace';ctx.shadowColor='#000';ctx.shadowBlur=5;
    ctx.fillText(camName==='Nadir'?'NADIR':chosen.name,16,5);ctx.restore();
    $('mapKey').textContent=camName+' · '+chosen.name+' · '+Math.round(chosen.pos.alt)+' km';
    $('mapKey').classList.remove('dense');return;
  }
  function project(p,alt=0){
    const n=vector(p),a=1+alt/6371,u=dot(E,n)*a,v=dot(N,n)*a;
    if(dot(V,n)<0&&u*u+v*v<1)return;
    return [x+u*R,y-v*R];
  }
  const project3=(p,force=false)=>{
    if(!p)return;
    const a=dot(E,p),b=dot(N,p);
    if(!force&&dot(V,p)<0&&a*a+b*b<1)return;
    return [x+a*R,y-b*R];
  };
  if($('moon').checked)drawMoon(ms,x,y,R,E,N,V);
  ctx.save();
  ctx.globalAlpha=Number($('opacity').value)/100;
  if($('plane').checked&&track.length)drawPlane(track,project3,R);
  ctx.lineWidth=.9;
  for(const arc of trails()){
    ctx.beginPath();let drawing=false;
    ctx.strokeStyle=arc.color+'40';
    for(const v of arc.points){
      const p=project3(v);
      if(!p){drawing=false;continue}
      if(drawing)ctx.lineTo(...p);else ctx.moveTo(...p);
      drawing=true;
    }
    ctx.stroke();
  }
  ctx.restore();
  hits=[];
  const locationBoxes=[];
  const selectedPoint=chosen?.pos&&project(chosen.pos.point,chosen.pos.alt);
  const cityPoint=project(here);
  function label(p,name,color){
    if(!p)return;
    const [a,b]=p;
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(a,b,3.8,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(a,b,8,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
    ctx.font='600 11px monospace';ctx.lineWidth=3;ctx.strokeStyle='#030713';
    const width=ctx.measureText(name).width;
    const preferred=name==='HELSINKI'?19:-10;
    const places=[[a+14,b+preferred],[a-width-14,b+preferred],[a+14,b+9-preferred],[a-width-14,b+9-preferred],[a-width/2,b-21],[a-width/2,b+30]];
    const [left,top]=places.find(([u,v])=>{
      if(u<5||u+width>w-5||v<14||v>h-4)return false;
      if(u+width>w-62&&Math.abs(v-h/2)<101)return false;
      if(locationBoxes.some(([l,t,r])=>v>t-16&&v<t+16&&u<r+6&&u+width>l-6))return false;
      return ![selectedPoint,cityPoint].some(q=>q&&q[0]>u-11&&q[0]<u+width+11&&q[1]>v-21&&q[1]<v+13);
    })||[Math.max(5,Math.min(a+14,w-width-5)),b+preferred];
    locationBoxes.push([left,top,left+width]);
    ctx.strokeText(name,left,top);ctx.fillText(name,left,top);
  }
  const dense=densityMix>.45;
  const key=dense?'Density · low to high · zoom for satellites':chosen?.operator||'';
  if($('mapKey').textContent!==key){
    $('mapKey').textContent=key;$('mapKey').classList.toggle('dense',dense);
    $('mapKey').style.color=dense?'#deedff':chosen?.color||'';
  }
  const dim=group==='star'?1.65:3.6;
  for(const s of fleet){
    if(!s.pos||!visible(s))continue;
    const p=project(s.pos.point,s.pos.alt);
    if(!p||p[0]<0||p[1]<0||p[0]>w||p[1]>h)continue;
    hits.push([...p,s]);
    if(densityMix<1&&s!==chosen){
      ctx.globalAlpha=1-densityMix;
      ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(...p,dim*.53,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.globalAlpha=1;
  ctx.save();ctx.globalAlpha=Number($('opacity').value)/100;ctx.lineCap='round';
  ctx.beginPath();
  let joined=false;
  for(const v of track){
    const point=project3(v);
    if(point){if(joined)ctx.lineTo(...point);else ctx.moveTo(...point)}
    joined=!!point;
  }
  ctx.strokeStyle='#ffcb8126';ctx.lineWidth=3.5;ctx.stroke();
  let prev;
  for(let i=0;i<track.length;i++){
    const p=project3(track[i]);
    if(prev&&p){
      ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...p);
      const phase=(i+30-(reduced.matches?0:(ms*.007)%30))%30;
      const intensity=1-phase/30;
      ctx.strokeStyle='rgba(255,209,139,'+((i<=90 ? .48 : .76)+.24*intensity**4)+')';
      ctx.lineWidth=1.2+1.15*intensity**6;ctx.stroke();
    }
    prev=p;
  }

  ctx.restore();
  if(!dense&&$('labels').checked&&zoom>1.18){
    const used=hits.filter(a=>a[2]===chosen);
    const home=project(here);if(home)used.push(home);
    ctx.save();ctx.font='11px monospace';ctx.lineWidth=3;ctx.strokeStyle='#030713';
    for(const [a,b,s] of hits){
      if(used.length>=Math.floor(zoom*5))break;
      if(s===chosen||a>w-140||b<75||b>h-125||(a<275&&b<210))continue;
      let clearance=1;
      for(const [u,v] of used)clearance=Math.min(clearance,Math.max(Math.abs(a-u)/136,Math.abs(b-v)/32)-.85);
      if(clearance<=0)continue;
      ctx.globalAlpha=Math.min(1,clearance*3,(zoom-1.18)*6,1-densityMix);
      used.push([a,b]);ctx.fillStyle=s.color;
      const name=s.name.split(' (')[0].slice(0,19);
      ctx.strokeText(name,a+6,b+4);ctx.fillText(name,a+6,b+4);
    }
    ctx.restore();
  }
  if(selectedPoint)label(selectedPoint,chosen.name.split(' (')[0],'#ffd392');
  label(cityPoint,'HELSINKI','#96fbd8');
}
requestAnimationFrame(draw);
setup();attachObserver();
