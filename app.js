'use strict';
const $=id=>document.getElementById(id), here=[24.94,60.17], rad=Math.PI/180;
const format=(t,opts={hour:'2-digit',minute:'2-digit'})=>new Date(t).toLocaleString('en-GB',{...opts,timeZone:'Europe/Helsinki'});
const row=(a,b)=>'<div class="data">'+a+'<b>'+b+'</b></div>';
const get=async url=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(18000)});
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
  planet.aurora($('layer').checked?oval:blank);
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
    $('aurora').textContent=v==null?'No estimate':v+'%';
    $('forecast').textContent='Over Helsinki at '+format(t)+' · '+(cloudCover==null?'Cloud data pending':cloudCover+'% cloud cover now');
    $('updated').textContent='NOAA forecast · checked '+format(Date.now())+' · every 5 min';
  }catch{
    $('aurora').textContent='Unavailable';$('forecast').textContent='No recent NOAA forecast';
    $('updated').textContent='Checked '+format(Date.now());oval=document.createElement('canvas');oval.width=360;oval.height=180;layer();polar();
  }finally{$('refresh').disabled=false}
}
$('refresh').onclick=aurora;
function spark(points){
  if(points.length<2)return '';
  const values=points.map(p=>p[1]),lo=Math.min(...values),range=Math.max(...values)-lo||1;
  const start=points[0][0],duration=points.at(-1)[0]-start||1;
  const line=points.map(([t,v])=>[(t-start)*300/duration,38-34*(v-lo)/range].join(',')).join(' ');
  return '<svg viewBox="0 0 300 44" preserveAspectRatio="none" role="img" aria-label="Recent trend"><polygon fill="#82dccc12" points="0,44 '+line+' 300,44"/><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="'+line+'"/></svg>';
}
async function weather(){
  const t=new Date();
  if(window.SunCalc){
    const sun=SunCalc.getTimes(t,here[1],here[0]),moon=SunCalc.getMoonIllumination(t);
    const phase=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.round(moon.phase*8)%8];
    const ft=d=>Number.isFinite(+d)?format(d):'—';
    $('sky').innerHTML=row('Civil dawn / dusk',ft(sun.dawn)+' / '+ft(sun.dusk))+row('Sunrise / sunset',ft(sun.sunrise)+' / '+ft(sun.sunset))+row(phase,Math.round(moon.fraction*100)+'% lit');
  }
  try{
    const {current:c}=await get('https://api.open-meteo.com/v1/forecast?latitude=60.17&longitude=24.94&current=temperature_2m,cloud_cover,visibility&timeformat=unixtime');
    cloudCover=c.cloud_cover;
    $('weather').innerHTML=row('Weather · '+format(c.time*1000),c.temperature_2m+' °C')+row('Cloud cover',c.cloud_cover+'%')+row('Visibility',(c.visibility/1000).toFixed(1)+' km');
    $('forecast').textContent=$('forecast').textContent.replace('Cloud data pending',cloudCover+'% cloud cover now');
  }catch{cloudCover=null;$('weather').textContent='Weather unavailable'}
}
async function metrics(){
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
      return row(name+' · '+format(stamp)+(Date.now()-stamp>3600000?' stale':''),value.toFixed(1)+unit)+spark(points);
    }catch{return row(name,'Unavailable')}
  }))).join('');
}
weather();aurora();metrics();setInterval(weather,600000);setInterval(aurora,300000);setInterval(metrics,300000);
let fleet=[],chosen,offset=0,lon=18,lat=38,zoom=1,spin=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const observer={longitude:here[0]*rad,latitude:here[1]*rad,height:0};
function state(s,t){
  const date=new Date(t),p=satellite.propagate(s.rec,date);
  if(!p?.position)return;
  const g=satellite.gstime(date),q=satellite.eciToGeodetic(p.position,g);
  return {point:[q.longitude/rad,q.latitude/rad],alt:q.height,speed:Math.hypot(...Object.values(p.velocity)),el:satellite.ecfToLookAngles(observer,satellite.eciToEcf(p.position,g)).elevation/rad};
}
let group='ice',revision=0,passJob=0;
const catalogs=new Map();
async function starCatalog(){
  // Persist the large public catalog across reloads without using localStorage quota.
  let db,old;
  try{
    db=await caches.open('awan-ephemeris-v1');
    const saved=await db.match('./star-catalog');
    if(saved)old=await saved.json();
  }catch{}
  if(old?.data?.length&&Date.now()-old.time<10800000)return old.data;
  async function save(data){
    const entry={time:Date.now(),data};
    catalogs.set('starlink',entry);
    try{await db?.put('./star-catalog',new Response(JSON.stringify(entry)))}catch{}
    return data;
  }
  try{
    const data=await get('https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=JSON');
    if(data?.some(x=>/^STARLINK/.test(x.OBJECT_NAME)&&Math.abs(Date.parse(x.EPOCH)-Date.now())<604800000))return save(data);
  }catch{}
  for(const mirror of ['astrion-tech/celestrak-mirror','caelo-works/tle-mirror']){
    try{
      const response=await fetch('https://raw.githubusercontent.com/'+mirror+'/main/tle/starlink.tle',{signal:AbortSignal.timeout(14000)});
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
  return old?.data||catalogs.get('starlink')?.data||[];
}
async function catalog(key){
  const cached=catalogs.get(key);
  if(cached&&Date.now()-cached.time<10800000)return cached.data;
  if(key==='starlink')return starCatalog();
  let cache;
  try{cache=JSON.parse(localStorage.getItem('obs-'+key))}catch{}
  if(cache&&Date.now()-cache.time<10800000)return cache.data;
  try{
    const data=await get('https://celestrak.org/NORAD/elements/gp.php?GROUP='+key+'&FORMAT=JSON');
    if(!Array.isArray(data)||!data.length)throw Error();
    const entry={time:Date.now(),data};
    catalogs.set(key,entry);
    if(key!=='starlink')try{localStorage.setItem('obs-'+key,JSON.stringify(entry))}catch{}
    return data;
  }catch{return cache?.data||cached?.data||[]}
}
let worker,events=[],local=false,muted=new Set(),near=new Set(),limit=60,busy=false;
const visible=s=>!muted.has(s.name)&&(!local||near.has(s));
function rebuildOptions(){
  const options=document.createDocumentFragment();
  for(const s of fleet)if(visible(s))options.append(new Option(s.name));
  $('sat').replaceChildren(options);
  if(!options.length&&!$('sat').length)$('sat').add(new Option(busy?'Scanning passes…':'No satellites shown'));
  if(!chosen||!visible(chosen))select(fleet.find(visible),false);
  else {$('sat').value=chosen.name;tick()}
}
function showPasses(){
  const list=events.filter(e=>e.set>Date.now()&&e.rise<=Date.now()+Number($('hours').value)*3600000);
  near=new Set(list.map(e=>fleet[e.i]));
  $('scope').textContent=(busy?'Scanning · ':'')+list.length+' passes · '+near.size+' satellites · Helsinki time';
  const box=$('passes'),scroll=box.scrollTop;
  box.replaceChildren();
  for(const e of list.slice(0,limit)){
    const s=fleet[e.i],wrap=document.createElement('div'),cb=document.createElement('input'),btn=document.createElement('button'),name=document.createElement('b');
    wrap.className='pass';cb.type='checkbox';cb.checked=!muted.has(s.name);cb.setAttribute('aria-label','Show '+s.name);
    cb.onchange=()=>{
      if(cb.checked)muted.delete(s.name);else muted.add(s.name);
      rebuildOptions();showPasses();
    };
    name.textContent=s.name;btn.title='Preview peak at '+format(e.at)+' · ends '+format(e.set);
    btn.append(name,(e.rise<=Date.now()?'Now':format(e.rise))+' · '+Math.round(e.peak)+'°');
    btn.onclick=()=>{
      muted.delete(s.name);rebuildOptions();showPasses();play(false);
      seek((e.at-Date.now())/60000);select(s,false);fly(here);$('space').scrollIntoView({block:'nearest'});
    };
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
  worker=new Worker('passes.js?v=3');
  worker.onmessage=({data})=>{
    next.push(...data.rows);
    if(data.done){
      busy=false;events=next.sort((a,b)=>a.rise-b.rise);
      showPasses();if(local)rebuildOptions();
      worker.terminate();
    }else $('scope').textContent='Scanning '+data.progress+' / '+fleet.length;
  };
  worker.onerror=()=>{busy=false;$('passes').textContent='Pass predictions unavailable. Reload to retry.'};
  worker.postMessage({records:fleet.map(s=>s.rec),start:Date.now(),hours:Number($('hours').value)});
}
function mode(value){
  local=value;
  $('local').setAttribute('aria-pressed',local);$('all').setAttribute('aria-pressed',!local);
  if(!local)muted.clear();
  if(fleet.length)rebuildOptions();
  showPasses();follow(false);fly(local?here:[lon,30]);targetZoom=local?1.26:1;
  if(local&&matchMedia('(max-width:850px)').matches)$('upcoming').scrollIntoView();
}
$('all').onclick=()=>mode(false);$('local').onclick=()=>mode(true);
$('checkAll').onclick=()=>{muted.clear();rebuildOptions();showPasses()};
$('clear').onclick=()=>{for(const s of near)muted.add(s.name);rebuildOptions();showPasses()};
$('hours').onchange=()=>{showPasses();passes()};
function select(s,move=true){
  chosen=s;track=[];
  if(!s){$('stats').textContent=$('position').textContent=$('epoch').textContent='';return}
  $('sat').value=s.name;
  $('epoch').textContent=s.name+' · orbit epoch '+s.epoch+' UTC'+(s.mirror?' via '+s.mirror:'');
  tick();
  if(move&&s.pos)fly(s.pos.point);
}
$('sat').onchange=()=>select(fleet.find(s=>s.name===$('sat').value));
const tabs=document.querySelectorAll('[data-group]');
for(const button of tabs)button.onclick=()=>{
  group=button.dataset.group;
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  orbits();
};
async function orbits(){
  const id=++revision,previous=chosen?.name;
  worker?.terminate();events=[];near.clear();busy=false;muted.clear();fleet=[];chosen=null;track=[];hits=[];
  $('sat').replaceChildren(new Option('Loading orbits…'));
  $('passes').textContent='Loading catalog…';
  $('position').textContent=$('scope').textContent=$('epoch').textContent=$('stats').textContent='';
  const data=await catalog(group==='star'?'starlink':'sar');
  if(id!==revision)return;
  for(const x of data){
    const name=x.OBJECT_NAME;
    if(group==='star'?!/^STARLINK/i.test(name):(/^ICEYE/i.test(name)!==(group==='ice')))continue;
    if(Math.abs(Date.now()-Date.parse(x.EPOCH.replace(/Z?$/,'Z')))>604800000)continue;
    try{
      const s={name,rec:x.a?satellite.twoline2satrec(x.a,x.b):satellite.json2satrec(x),epoch:x.EPOCH.replace(/Z$/, ""),mirror:x.mirror};
      if(s.rec&&!s.rec.error)fleet.push(s);
    }catch{}
  }
  fleet.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  if(!fleet.length){
    $('sat').replaceChildren(new Option('Orbits unavailable'));$('passes').textContent='No recent orbital elements available. Select a group to retry.';return;
  }
  lastCloud=-Infinity;passes();chosen=fleet.find(s=>s.name===previous)||fleet[0];
  rebuildOptions();select(local?undefined:chosen,false);
  if(!local&&group==='star'&&chosen?.pos)fly(chosen.pos.point);
}
let lastCloud=-Infinity;
const canvas=$('overlay'),ctx=canvas.getContext('2d');
let w,h,r,drag,sun=[0,0],track=[],hits=[],targetZoom=1,goal=null,following=false,playing=false;
let ratio=1,simTime=Date.now();
function size(){
  ratio=Math.min(devicePixelRatio,1.8);
  w=canvas.clientWidth;h=canvas.clientHeight;
  r=Math.min(w*.38,(h-(w<700?295:190))*.46);
  for(const c of [canvas,$('earth')]){c.width=w*ratio;c.height=h*ratio}
  ctx.scale(ratio,ratio);
}
new ResizeObserver(size).observe(canvas);size();
function tick(){
  const now=new Date(),t=+now+offset*60000;simTime=t;
  $('clock').textContent=format(now,{hour:'2-digit',minute:'2-digit',second:'2-digit'})+' HEL';
  $('date').textContent=format(t,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+(offset?'Simulation':'Live');
  if(window.SunCalc){
    const p=SunCalc.getPosition(new Date(t),0,0);
    sun=[Math.atan2(-Math.cos(p.altitude)*Math.sin(p.azimuth),Math.sin(p.altitude))/rad,Math.asin(-Math.cos(p.altitude)*Math.cos(p.azimuth))/rad];
  }
  if(group!=='star'||Math.abs(t-lastCloud)>=15000){
    for(const s of fleet)s.pos=state(s,t);
    lastCloud=t;
  }
  if(chosen)chosen.pos=state(chosen,t);
  if(!chosen?.pos){track=[];if(chosen)$('stats').textContent='Position unavailable';return}
  const p=chosen.pos;
  $('stats').textContent=Math.round(p.alt)+' km  ·  '+p.speed.toFixed(2)+' km/s  ·  '+$('sat').length+' shown';
  $('position').textContent=p.point[1].toFixed(2)+'° lat  '+p.point[0].toFixed(2)+'° lon  ·  '+p.el.toFixed(1)+'° elev.';
  track=[];
  for(let i=-48;i<=48;i++){
    const v=state(chosen,t+i*60000);
    if(v)track.push(v);
  }
}
function rotation(value){spin=value;$('spin').textContent=spin?'Ⅱ':'▷'}
function follow(v){following=v;$('follow').setAttribute('aria-pressed',v)}
function fly(point){goal=point.slice()}
function play(v){playing=v;$('play').setAttribute('aria-pressed',v);$('play').textContent=v?'Ⅱ 60×':'▶ 60×'}
function seek(value){offset=Math.max(-720,Math.min(720,value));$('seek').value=offset;tick()}
$('home').onclick=()=>{follow(false);fly(here);targetZoom=1};
$('follow').onclick=()=>{follow(!following);if(following&&chosen?.pos)fly(chosen.pos.point)};
$('spin').onclick=()=>{follow(false);if(local){mode(false);rotation(true)}else rotation(!spin)};rotation(spin);
$('plus').onclick=()=>targetZoom=Math.min(3,targetZoom*1.25);
$('minus').onclick=()=>targetZoom=Math.max(.65,targetZoom/1.25);
$('seek').oninput=e=>{play(false);seek(+e.target.value)};
$('live').onclick=()=>{play(false);seek(0)};
$('play').onclick=()=>{if(offset>=720)seek(0);play(!playing)};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,lon,lat];
};
canvas.onpointermove=e=>{
  if(!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<4)return;
  follow(false);goal=null;
  lon=drag[2]-(e.clientX-drag[0])*55/(r*zoom);
  lat=Math.max(-89,Math.min(89,drag[3]+(e.clientY-drag[1])*55/(r*zoom)));
};
canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){
    const hit=hits.map(([x,y,s])=>[Math.hypot(x-e.offsetX,y-e.offsetY),s]).filter(a=>a[0]<14).sort((a,b)=>a[0]-b[0])[0];
    if(hit)select(hit[1]);
  }
  drag=null;
};
canvas.onpointercancel=()=>drag=null;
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
    const points=[];
    for(let j=-20;j<=20;j++){
      const p=state(s,simTime+j*60000);
      if(p)points.push(p);
    }
    paths.push(points);
  }
  return paths;
}
function draw(ms){
  requestAnimationFrame(draw);
  if(ms-last<15||document.hidden)return;
  const elapsed=ms-last,dt=Math.min(elapsed,80);last=ms;
  if(playing){
    advance+=Math.min(elapsed,1000);
    if(advance>=130){seek(offset+advance*59/60000);advance=0;if(offset>=720)play(false)}
  }
  const ease=1-Math.exp(-dt/310);
  zoom+=(targetZoom-zoom)*ease;
  if(!drag){
    const aim=following&&chosen?.pos?chosen.pos.point:goal;
    if(aim){
      const dl=((aim[0]-lon)%360+540)%360-180,db=aim[1]-lat;
      lon+=dl*ease;lat+=db*ease;if(Math.abs(dl)+Math.abs(db)<.18)goal=null;
    }else if(spin&&!local)lon+=dt*.0014;
  }
  const x=w/2,y=h*.5+(w<700?48:24),R=r*zoom;
  const E=vector([lon+90,0]),N=vector([lon,lat+90]),V=vector([lon,lat]);
  ctx.clearRect(0,0,w,h);
  $('universe').style.transform='translate('+(-Math.sin(lon*rad)*4)+'%,'+(lat*.045)+'%)';
  if(!planet.render(x*ratio,y*ratio,R*ratio,[E,N,V],vector(sun),(simTime%86400000)/86400000*.012,ms)){
    ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fillStyle='#102842';ctx.fill();
    if(land){
      const proj=d3.geoOrthographic().translate([x,y]).scale(R).rotate([-lon,-lat]);
      ctx.beginPath();d3.geoPath(proj,ctx)(land);ctx.fillStyle='#396276';ctx.fill();
    }
  }
  function project(p,alt=0){
    const n=vector(p),a=1+alt/6371,u=dot(E,n)*a,v=dot(N,n)*a;
    if(dot(V,n)<0&&u*u+v*v<1)return;
    return [x+u*R,y-v*R];
  }
  ctx.strokeStyle='#aed4ff45';ctx.lineWidth=.85;
  for(const arc of trails()){
    ctx.beginPath();let drawing=false;
    for(const v of arc){
      const p=project(v.point,v.alt);
      if(!p){drawing=false;continue}
      if(drawing)ctx.lineTo(...p);else ctx.moveTo(...p);
      drawing=true;
    }
    ctx.stroke();
  }
  let prev;
  for(let i=0;i<track.length;i++){
    const p=project(track[i].point,track[i].alt);
    if(prev&&p){
      ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...p);
      ctx.strokeStyle=i<=48?'#f7bc7566':'#ffce87e6';ctx.lineWidth=1.35;ctx.stroke();
    }
    prev=p;
  }
  hits=[];
  function label(p,name,color){
    if(!p)return;
    const [a,b]=p;
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(a,b,3.8,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(a,b,8,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
    ctx.font='600 11px monospace';ctx.lineWidth=3;ctx.strokeStyle='#030713';
    const left=Math.max(6,Math.min(a+13,w-ctx.measureText(name).width-8));
    const top=b+(name==='HELSINKI'?19:-10);
    ctx.strokeText(name,left,top);ctx.fillText(name,left,top);
  }
  ctx.fillStyle=group==='star'?'#d7eaffb0':'#e2edffdf';
  const dim=group==='star'?1.5:3.1;
  for(const s of fleet){
    if(!s.pos||!visible(s))continue;
    const p=project(s.pos.point,s.pos.alt);
    if(!p)continue;
    hits.push([...p,s]);
    if(s!==chosen)ctx.fillRect(p[0]-dim/2,p[1]-dim/2,dim,dim);
  }
  if(chosen?.pos)label(project(chosen.pos.point,chosen.pos.alt),chosen.name,'#ffd392');
  label(project(here),'HELSINKI','#96fbd8');
}
requestAnimationFrame(draw);