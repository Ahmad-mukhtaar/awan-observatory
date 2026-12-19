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
async function conditions(){
  const t=new Date();
  if(window.SunCalc){
    const sun=SunCalc.getTimes(t,here[1],here[0]),moon=SunCalc.getMoonIllumination(t);
    const phase=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.round(moon.phase*8)%8];
    $('sky').innerHTML=row('Sunrise / Sunset',format(sun.sunrise)+' / '+format(sun.sunset))+row(phase,Math.round(moon.fraction*100)+'% lit');
  }
  get('https://api.open-meteo.com/v1/forecast?latitude=60.17&longitude=24.94&current=temperature_2m,cloud_cover,visibility&timeformat=unixtime').then(({current:c})=>{
    $('weather').innerHTML=row('Weather · '+format(c.time*1000),c.temperature_2m+' °C')+row('Cloud cover',c.cloud_cover+'%')+row('Visibility',(c.visibility/1000).toFixed(1)+' km');
  }).catch(()=>$('weather').textContent='Weather unavailable');
  get(sw+'json/ovation_aurora_latest.json').then(data=>{
    const v=data.coordinates.find(([x,y])=>x===25&&y===60)[2];
    $('aurora').textContent=v+'%';
    $('forecast').textContent='Aurora probability near Helsinki · '+format(data['Forecast Time'])+' local';
  }).catch(()=>{$('aurora').textContent='Unavailable';$('forecast').textContent=''});
  const metrics=[
    ['Planetary Kp','json/planetary_k_index_1m.json',['estimated_kp','kp_index','kp'],''],
    ['Solar wind','products/summary/solar-wind-speed.json',['WindSpeed','speed','wind_speed'],' km/s'],
    ['IMF Bz','json/rtsw/rtsw_mag_1m.json',['bz_gsm','bz'],' nT']
  ];
  $('wind').innerHTML=(await Promise.all(metrics.map(async ([name,url,fields,unit])=>{
    try{
      const data=await get(sw+url);
      let stamp=0,value;
      for(const d of Array.isArray(data)?data:[data]){
        const raw=d.time_tag||d.TimeStamp||d.timestamp;
        const time=Date.parse(raw.replace(' ','T').replace(/Z?$/,'Z'));
        const v=fields.map(k=>d[k]).find(x=>x!=null&&Number.isFinite(+x)&&+x>-999);
        if(v!==undefined&&time>stamp){stamp=time;value=Number(v)}
      }
      if(!stamp)throw Error();
      const age=Date.now()-stamp;
      return row(name+' · '+(age>3600000?format(stamp,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' stale':format(stamp)),value.toFixed(1)+unit);
    }catch{return row(name,'Unavailable')}
  }))).join('');
}
conditions();setInterval(conditions,600000);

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
async function catalog(key){
  const cached=catalogs.get(key);
  if(cached&&Date.now()-cached.time<10800000)return cached.data;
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
async function passes(){
  const job=++passJob,start=Date.now(),list=[];
  const targets=group==='star'?[chosen]:fleet;
  $('scope').textContent=(group==='star'?chosen.name:group==='ice'?'ICEYE':'Other SAR')+' · Helsinki time';
  $('passes').textContent='Calculating…';
  const pending=new Map(targets.map(s=>[s,{inside:state(s,start)?.el>=10}]));
  let slice=performance.now();
  for(let t=start+30000;t<=start+86400000;t+=30000){
    for(const [s,p] of pending){
      const el=state(s,t)?.el??-90;
      if(el>=10){
        if(!p.inside){p.rise=t;p.peak=0}
        p.peak=Math.max(p.peak||0,el);
      }else if(p.inside&&p.rise){
        list.push({s,rise:p.rise,peak:p.peak});
        if(group!=='star')pending.delete(s);
        p.rise=0;
      }
      p.inside=el>=10;
    }
    if(!pending.size||(list.length>=4&&![...pending.values()].some(p=>p.rise)))break;
    if(performance.now()-slice>14){
      await new Promise(resolve=>setTimeout(resolve,12));
      if(job!==passJob)return;
      slice=performance.now();
    }
  }
  $('passes').replaceChildren();
  for(const {s,rise,peak} of list.sort((a,b)=>a.rise-b.rise).slice(0,4)){
    const btn=document.createElement('button'),name=document.createElement('b');
    name.textContent=s.name;
    btn.append(name,format(rise,{weekday:'short',hour:'2-digit',minute:'2-digit'})+' · '+Math.round(peak)+'°');
    btn.onclick=()=>{select(s);center();$('space').scrollIntoView({block:'nearest'})};
    $('passes').append(btn);
  }
  if(!list.length)$('passes').textContent='No passes in the next 24 hours';
}
function select(s){
  chosen=s;$('sat').value=s.name;
  $('epoch').textContent=s.name+' · orbit epoch '+s.epoch+' UTC';
  tick();
  if(group==='star')passes();
}
$('sat').onchange=()=>{
  select(fleet.find(s=>s.name===$('sat').value));
  if(chosen.pos){[lon,lat]=chosen.pos.point;rotation(false)}
};
const tabs=document.querySelectorAll('[data-group]');
for(const button of tabs)button.onclick=()=>{
  group=button.dataset.group;
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  orbits();
};
async function orbits(){
  const id=++revision,previous=chosen?.name;
  passJob++;fleet=[];chosen=null;track=[];hits=[];
  $('sat').replaceChildren(new Option('Loading orbits…'));
  $('passes').textContent='Loading catalog…';
  $('scope').textContent=$('epoch').textContent=$('stats').textContent='';
  const data=await catalog(group==='star'?'starlink':'sar');
  if(id!==revision)return;
  for(const x of data){
    const name=x.OBJECT_NAME;
    if(group==='star'?!/^STARLINK/i.test(name):(/^ICEYE/i.test(name)!==(group==='ice')))continue;
    if(Math.abs(Date.now()-Date.parse(x.EPOCH.replace(/Z?$/,'Z')))>604800000)continue;
    try{
      const s={name,rec:satellite.json2satrec(x),epoch:x.EPOCH};
      if(s.rec&&!s.rec.error)fleet.push(s);
    }catch{}
  }
  fleet.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  const options=document.createDocumentFragment();
  for(const s of fleet)options.append(new Option(s.name));
  $('sat').replaceChildren(options);
  if(!fleet.length){
    $('sat').add(new Option('Orbits unavailable'));$('passes').textContent='No recent orbital elements available. Select a group to retry.';return;
  }
  lastCloud=-Infinity;
  select(fleet.find(s=>s.name===previous)||fleet[0]);
  if(group!=='star')passes();
}
let lastCloud=-Infinity;

const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
let w,h,r,land,stars=[],drag,sun=[0,0],track=[],hits=[];
function size(){
  const ratio=Math.min(devicePixelRatio,2);
  w=canvas.clientWidth;h=canvas.clientHeight;r=Math.min(w*.388,(h-280)*.49);
  canvas.width=w*ratio;canvas.height=h*ratio;ctx.scale(ratio,ratio);
  stars=Array.from({length:Math.round(w*h/900)},()=>[Math.random()*w,Math.random()*h,Math.random()**3*1.35+.3]);
}
new ResizeObserver(size).observe(canvas);size();
function tick(){
  const now=new Date(),t=+now+offset*60000;
  $('clock').textContent=format(now,{hour:'2-digit',minute:'2-digit',second:'2-digit'})+' HEL';
  $('date').textContent=format(t,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+(offset?'Simulation':'Live');
  if(window.SunCalc){
    const p=SunCalc.getPosition(new Date(t),0,0);
    sun=[Math.atan2(-Math.cos(p.altitude)*Math.sin(p.azimuth),Math.sin(p.altitude))/rad,Math.asin(-Math.cos(p.altitude)*Math.cos(p.azimuth))/rad];
  }
  if(group!=='star'||Math.abs(t-lastCloud)>=15000){
    for(const s of fleet)s.pos=state(s,t);
    lastCloud=t;
  }else if(chosen)chosen.pos=state(chosen,t);
  if(!chosen?.pos){track=[];if(chosen)$('stats').textContent='Position unavailable';return;}
  const p=chosen.pos;
  $('stats').textContent=Math.round(p.alt)+' km altitude  ·  '+p.speed.toFixed(2)+' km/s · '+fleet.length+' objects';
  track=[];
  for(let i=-48;i<=48;i++) {
    const point=state(chosen,t+i*60000)?.point;
    if(point)track.push(point);
  }
}
function rotation(value){spin=value;$('spin').textContent=spin?'Ⅱ':'▷'}
function center(){lon=here[0];lat=here[1];zoom=1;rotation(false)}
$('home').onclick=center;$('spin').onclick=()=>rotation(!spin);rotation(spin);
$('plus').onclick=()=>zoom=Math.min(3,zoom*1.2);
$('minus').onclick=()=>zoom=Math.max(.65,zoom/1.2);
$('seek').oninput=e=>{offset=+e.target.value;tick()};
$('live').onclick=()=>{offset=0;$('seek').value=0;tick()};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);rotation(false);
  drag=[e.clientX,e.clientY,lon,lat];
};
canvas.onpointermove=e=>{
  if(!drag)return;
  lon=drag[2]-(e.clientX-drag[0])*55/(r*zoom);
  lat=Math.max(-89,Math.min(89,drag[3]+(e.clientY-drag[1])*55/(r*zoom)));
};
canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){
    const hit=hits.map(([x,y,s])=>[Math.hypot(x-e.offsetX,y-e.offsetY),0,s]).filter(a=>a[0]<14).sort((a,b)=>a[0]-b[0])[0];
    if(hit)select(hit[2]);
  }
  drag=null;
};
canvas.onpointercancel=()=>drag=null;
tick();setInterval(tick,1000);orbits();setInterval(orbits,10800000);
setInterval(()=>{if(fleet.length)passes()},60000);

async function geography(){
  for(const host of ['https://cdn.jsdelivr.net/npm/','https://unpkg.com/']){
    try{
      const data=await get(host+'world-atlas@2.0.2/land-110m.json');
      land=topojson.feature(data,data.objects.land);return;
    }catch{}
  }
}
geography();
let last=0;
function draw(ms){
  requestAnimationFrame(draw);
  if(ms-last<(drag?16:spin?60:250))return;
  if(spin)lon+=Math.min(ms-last,300)*.0016;
  last=ms;
  const x=w/2,y=h*.54,R=r*zoom;
  ctx.clearRect(0,0,w,h);
  for(const [a,b,k] of stars){ctx.fillStyle='rgba(190,220,255,'+k*.53+')';ctx.fillRect(a,b,k,k)}
  const projection=d3.geoOrthographic().translate([x,y]).scale(R).rotate([-lon,-lat]).precision(.65);
  const path=d3.geoPath(projection,ctx);
  function paint(shape,fill,line,width=.6){
    ctx.beginPath();path(shape);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke()}
  }
  const sphere={type:'Sphere'};
  ctx.shadowColor='#388fde';ctx.shadowBlur=42;
  paint(sphere,'#103553');ctx.shadowBlur=0;
  if(land)paint(land,'#32758b','#84bac9');
  paint(d3.geoGraticule().step([15,15])(),null,'#9ccde43d');
  paint(d3.geoCircle().center([sun[0]+180,-sun[1]]).radius(90)(),'#01091c99');
  const shade=ctx.createRadialGradient(x,y,R*.3,x,y,R);
  shade.addColorStop(0,'#0000');shade.addColorStop(.9,'#00163250');shade.addColorStop(1,'#6dcaff70');
  paint(sphere,shade,'#83cef7',1.2);
  if(track.length)paint({type:'LineString',coordinates:track},null,'#ffc579',1.65);
  hits=[];
  function marker(p,color,label,s){
    if(d3.geoDistance(p,[lon,lat])>Math.PI/2)return;
    const [a,b]=projection(p);
    if(s)hits.push([a,b,s]);
    ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(a,b,label?4.5:2.6,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    if(label){
      ctx.beginPath();ctx.arc(a,b,9,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
      ctx.font='bold 12px monospace';ctx.lineWidth=4;ctx.strokeStyle='#061320';
      const left=Math.max(6,Math.min(a+14,w-ctx.measureText(label).width-8));
      ctx.strokeText(label,left,b-10);ctx.fillText(label,left,b-10);
    }
  }
  for(const s of fleet){
    if(!s.pos||s===chosen)continue;
    if(group!=='star')marker(s.pos.point,'#f2fcff','',s);
    else if(d3.geoDistance(s.pos.point,[lon,lat])<Math.PI/2){
      const [a,b]=projection(s.pos.point);
      ctx.fillStyle='#ceeaff99';ctx.fillRect(a-1,b-1,2,2);
      hits.push([a,b,s]);
    }
  }
  if(chosen?.pos)marker(chosen.pos.point,'#ffc579',chosen.name,chosen);
  marker(here,'#78f3cd','HELSINKI');
}
if(window.d3)requestAnimationFrame(draw);
else canvas.replaceWith('Unable to load globe library. Reload to retry.');
