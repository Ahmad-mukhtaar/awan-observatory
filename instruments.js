let panel=0,preview=null,lastPass=null,chartValues=[],tourAt=0;
const icons={
  spin:'M8 5v14M16 5v14',resume:'M7 4l12 8-12 8Z',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  home:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  follow:'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 1v6m0 10v6M1 12h6m10 0h6',
  focusMode:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  collapse:'M3 4h18v16H3ZM15 4v16M7 9l3 3-3 3'
};
function icon(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'}
const metric=(label,v)=>'<div class="metric">'+label+'<b>'+v+'</b></div>';
const safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fullTime=t=>format(t,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const duration=ms=>[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
function view(index,scroll=true){
  panel=index;
  if(index===1){activePass=null;camera('Helsinki')}
  if(index!==1)preview=null;
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',+b.dataset.tab===index?'page':'false'));
  document.querySelectorAll('article').forEach(a=>a.hidden=+a.dataset.panel!==index);
  document.querySelector('main').classList.remove('wide');
  $('collapse').setAttribute('aria-pressed',false);
  const aside=document.querySelector('aside');aside.scrollTop=0;
  if(scroll&&matchMedia('(max-width:850px)').matches)index?aside.scrollIntoView():window.scrollTo(0,0);
  if(index===2)radarList();
  refreshPanel();
}
function inspector(){
  if(!chosen?.pos){
    for(const id of ['tele','counts','detail','next','age'])$(id).replaceChildren();
    return;
  }
  const p=chosen.pos,rec=chosen.rec;
  $('counts').textContent=chosen.operator+' · '+$('sat').length.toLocaleString()+' shown';
  $('tele').innerHTML=metric('Altitude',p.alt.toFixed(0)+' km')+metric('Speed',p.speed.toFixed(2)+' km/s')+metric('Inclination',(rec.inclo/rad).toFixed(1)+'°')+metric('Orbit period',(2*Math.PI/rec.no).toFixed(1)+' min');
  $('detail').innerHTML=row('NORAD ID',safe(rec.satnum))+row('Direction',(state(chosen,simTime+1000)?.point[1]>p.point[1])?'Ascending':'Descending');
  const hours=Math.abs(simTime-stampOf(chosen.epoch))/3600000;
  $('age').classList.toggle('warn',hours>48);
  $('age').textContent='Orbit epoch '+hours.toFixed(1)+' h from display time'+(hours>48?' · Lower confidence':'')+(chosen.mirror?' · Mirror':'');
}
function refreshPanel(){
  if(panel===5)analytics();
  const now=Date.now();
  const match=events.find(e=>e.set>now&&fleet[e.i]===chosen);
  const first=refreshPass(now);
  inspector();groundTrack();
  for(const [id,p] of [['next',match],['windowInfo',first]]){
    const box=$(id);
    if(!fleet.length){
      box.textContent=$('sat').value==='Orbits unavailable'?'No recent orbital elements available':'Loading orbital elements…';continue;
    }
    if(!p){box.textContent=busy?'Computing Helsinki passes…':'No matching pass in the next '+$('hours').value+' h';continue}
    if(id==='windowInfo'&&preview===p&&targetTime!==null){
      box.innerHTML='<small>Pass preview · Helsinki time</small><strong>'+fullTime(simTime)+'</strong>'+row(safe(fleet[p.i].name),format(p.rise)+' – '+format(p.set))+row('Peak elevation',p.peak.toFixed(1)+'° at '+fullTime(p.at));
      continue;
    }
    const current=p.rise<=now;
    box.innerHTML='<small>'+ (current?'Above Helsinki · ends in':'Helsinki · starts in')+'</small><strong>'+duration((current?p.set:p.rise)-now)+'</strong>'+row(safe(fleet[p.i].name),format(p.rise)+' – '+format(p.set))+row('Peak elevation',p.peak.toFixed(1)+'° at '+fullTime(p.at));
  }
  if(panel===1&&first!==lastPass){lastPass=first;skyPlot(first)}
  if(panel===1)plotMarker(first);
}
function skyPlot(e){
  if(!e){$('plot').replaceChildren();return}
  const s=fleet[e.i],points=[];
  for(let i=0;i<=80;i++){
    const t=e.rise+(e.set-e.rise)*i/80,p=state(s,t);
    if(!p)continue;
    const r=56*(90-p.el)/90;
    points.push({x:77+r*Math.sin(p.az),y:76-r*Math.cos(p.az),el:p.el,az:p.az});
  }
  if(!points.length)return;
  const dir=p=>['N','NE','E','SE','S','SW','W','NW'][Math.round(p.az*4/Math.PI)%8];
  const a=points[0],b=points.at(-1);
  $('plot').innerHTML='<svg viewBox="0 0 316 154" role="img" aria-label="Sky direction and elevation during pass"><g fill="none" stroke="#435265">'+[18,37,56].map(r=>'<circle cx="77" cy="76" r="'+r+'"/>').join('')+'<path d="M21 76H133M77 20V132M178 20V132H310M178 76H310M178 20H310"/></g><g text-anchor="middle"><text x="77" y="13">N</text><text x="77" y="147">S</text><text x="10" y="80">W</text><text x="144" y="80">E</text><text x="165" y="24">90°</text><text x="165" y="80">45°</text><text x="165" y="135">0°</text><text x="197" y="148">'+format(e.rise)+'</text><text x="292" y="148">'+format(e.set)+'</text></g><g fill="none" stroke="#88e8d0" stroke-width="2"><polyline points="'+points.map(p=>p.x+','+p.y).join(' ')+'"/><polyline points="'+points.map((p,i)=>(178+132*i/80)+','+(132-112*p.el/90)).join(' ')+'"/></g><circle cx="'+a.x+'" cy="'+a.y+'" r="4" fill="#ffcc84"/></svg>'+row('Sky path',dir(a)+' → '+dir(b))+row('Above 10°',duration(e.set-e.rise))+row('Start / end',fullTime(e.rise)+' / '+fullTime(e.set));
}
function bars(values,ceiling){
  const max=ceiling||Math.max(1,...values.map(x=>x[1]));
  return values.map(([label,n])=>'<div class="bar"><span>'+safe(label)+'</span><i style="width:'+n/max*100+'%"></i><b>'+n+'</b></div>').join('');
}
function analytics(){
  const all=fleet.filter(s=>visible(s)&&s.pos),list=passRows.filter(e=>e.set>Date.now()&&visible(fleet[e.i]));
  function histogram(values,step,unit){
    const buckets=new Map();
    for(const value of values){const key=Math.floor(value/step)*step;buckets.set(key,(buckets.get(key)||0)+1)}
    return bars([...buckets].sort((a,b)=>a[0]-b[0]).map(([a,b])=>[a+'–'+(a+step)+unit,b]));
  }
  const starts=list.map(e=>e.rise).filter(t=>t>Date.now()).sort((a,b)=>a-b),gaps=starts.slice(1).map((t,i)=>t-starts[i]);
  $('summary').innerHTML='<p>Visible selection · Helsinki · next '+$('hours').value+' hours</p><div class="numbers">'+metric('Spacecraft',all.length)+metric('Passes',list.length)+'</div>'+row('Mean gap between starts',gaps.length?duration(gaps.reduce((a,b)=>a+b)/gaps.length):'—')+'<h3>Passes starting per hour</h3>'+bars(Array.from({length:+$('hours').value},(_,i)=>{const a=Date.now()+i*3600000;return [format(a),starts.filter(t=>t>=a&&t<a+3600000).length]}))+'<h3>Peak elevation</h3>'+histogram(list.map(e=>e.peak),10,'°')+'<h3>Altitude</h3>'+histogram(all.map(s=>s.pos.alt),100,' km')+'<h3>Inclination</h3>'+histogram(all.map(s=>s.rec.inclo/rad),5,'°')+'<p>Pass gaps describe orbital opportunities. Imaging schedules and actual revisit intervals are unknown.</p>';
}
let radars=[];
async function radarList(){
  $('sarNote').textContent='Loading public radar missions…';$('locateRadar').disabled=true;
  const data=await catalog('sar');
  radars=[];
  for(const x of data){
    if(Math.abs(Date.now()-stampOf(x.EPOCH))>604800000)continue;
    try{const s={name:x.OBJECT_NAME,rec:satellite.json2satrec(x)};if(state(s,Date.now()))radars.push(s)}catch{}
  }
  radars.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  for(const id of ['radar','compare'])$(id).replaceChildren(...radars.map(s=>new Option(s.name)));
  $('sarNote').textContent=radars.length?'Public SAR catalog · current orbital estimates':'SAR catalog unavailable';
  if(!radars.length){for(const id of ['radarData','comparison','geometry'])$(id).replaceChildren();return}
  $('locateRadar').disabled=false;
  $('radar').value=radars.find(s=>s.name===chosen?.name)?.name||radars.find(s=>s.name.startsWith('ICEYE'))?.name||radars[0].name;
  $('compare').value=radars.find(s=>s.name.startsWith('SENTINEL')&&s.name!==$('radar').value)?.name||radars[0].name;
  radarInfo();
}
function radarInfo(){
  let height;
  for(const [id,out] of [['radar','radarData'],['compare','comparison']]){
    const s=radars[$(id).selectedIndex];if(!s)return;
    const h=state(s,Date.now()).alt;if(id==='radar')height=h;
    const band=/^(ICEYE|TERRASAR|CAPELLA|UMBR[A]|STRIX|QPS|COSMO|CSG)/i.test(s.name)?'X':/^(SENTINEL-1|RADARSAT|RCM)/.test(s.name)?'C':/^ALOS/.test(s.name)?'L':/^BIOMASS/.test(s.name)?'P':'Unlisted';
    $(out).innerHTML=row('Mission family',identify(s).operator)+row('Radar band',band)+row('Altitude',Math.round(h)+' km')+row('Inclination',(s.rec.inclo/rad).toFixed(2)+'°')+row('Orbit period',(2*Math.PI/s.rec.no).toFixed(1)+' min');
  }
  const angle=+$('angle').value,inc=angle*rad,look=Math.asin(6371*Math.sin(inc)/(6371+height)),arc=inc-look;
  $('angleOut').textContent=angle+'°';
  const x=52+105*Math.tan(look);
  $('geometry').innerHTML='<svg viewBox="0 0 310 152" aria-label="Side-looking radar geometry"><path d="M52 14V120H300" stroke="#607887" stroke-dasharray="4 4" fill="none"/><path d="M52 14L'+x+' 120H52Z" fill="#8de6ca12" stroke="#89decb"/><circle cx="52" cy="14" r="5" fill="#ffcc88"/><text x="52" y="141">Nadir</text><text x="'+x+'" y="141">Target</text><text x="75" y="14">Radar</text></svg>'+row('Off-nadir angle',(look/rad).toFixed(1)+'°')+row('Ground distance',(6371*arc).toFixed(0)+' km')+row('Slant range',((6371+height)*Math.cos(look)-6371*Math.cos(inc)).toFixed(0)+' km');
}

async function extendedSky(){
  try{
    const data=await get('https://api.open-meteo.com/v1/forecast?latitude=60.17&longitude=24.94&hourly=cloud_cover&forecast_days=2&timeformat=unixtime');
    const slots=data.hourly.time.map((t,i)=>[t*1000,data.hourly.cloud_cover[i]]).filter(([t])=>t>Date.now()).slice(0,12);
    const dark=slots.filter(([t])=>SunCalc.getPosition(new Date(t),here[1],here[0]).altitude/rad<-12).sort((a,b)=>a[1]-b[1]);
    $('clouds').innerHTML='<h3>Cloud cover · %</h3>'+bars(slots.map(([t,c])=>[format(t),c]),100)+(dark.length&&dark[0][1]>=90?'<p>Heavy cloud is forecast throughout the dark hours in this window.</p>':dark.length?'<p>Clearest dark hour in this window · '+format(dark[0][0])+' at '+dark[0][1]+'% cloud. Aurora activity may change.</p>':'<p>No hours below −12° solar elevation in this window.</p>');
  }catch{$('clouds').textContent='Hourly clouds unavailable'}
}
async function forecastKp(){
  try{
    const data=await get(sw+'products/noaa-planetary-k-index-forecast.json');
    const days=new Map();
    for(const d of data){
      const t=stampOf(d.time_tag||d[0]||''),k=Number(d.kp??d[1]);
      if(!Number.isFinite(t)||!Number.isFinite(k)||t<Date.now()||t>Date.now()+72*3600000)continue;
      const key=format(t,{weekday:'short',day:'numeric',month:'short'});
      days.set(key,Math.max(k,days.get(key)||0));
    }
    if(!days.size)throw Error();
    $('kpForecast').innerHTML=[...days].map(([day,k])=>row(day,'Max Kp '+k.toFixed(1))).join('');
  }catch{$('kpForecast').textContent='NOAA outlook unavailable'}
}
function chart(points){
  if(points.length<2)return '<p>Insufficient recent data</p>';
  const id=chartValues.push(points)-1,values=points.map(p=>p[1]),lo=Math.min(...values),hi=Math.max(...values);
  const a=points[0][0],b=points.at(-1)[0],span=hi-lo||1;
  const line=points.map(([t,v])=>(49+262*(t-a)/(b-a))+','+(80-68*(v-lo)/span)).join(' ');
  return '<section><svg tabindex="0" data-series="'+id+'" viewBox="0 0 320 107" aria-label="Recent trend, use arrow keys to inspect"><path d="M49 12H311M49 46H311M49 80H311" stroke="#304251"/><text y="16">'+hi.toFixed(1)+'</text><text y="84">'+lo.toFixed(1)+'</text><text x="49" y="101">'+format(a)+'</text><text x="280" y="101">'+format(b)+'</text><polyline fill="none" stroke="#89e6d1" stroke-width="1.6" points="'+line+'"/></svg><output></output></section>';
}
function readChart(e){
  const graph=e.target.closest('svg[data-series]');if(!graph)return;
  const vals=chartValues[+graph.dataset.series];if(!vals)return;
  const rect=graph.getBoundingClientRect();
  if(e.type==='keydown'&&!['ArrowRight','ArrowLeft'].includes(e.key))return;
  e.preventDefault();
  const i=e.type==='keydown'?Number(graph.dataset.idx||0)+(e.key==='ArrowRight'?1:-1):Math.round(((e.clientX-rect.left)*320/rect.width-49)/262*(vals.length-1));
  graph.dataset.idx=Math.min(vals.length-1,Math.max(0,i));
  const [t,v]=vals[graph.dataset.idx];
  graph.nextElementSibling.textContent=fullTime(t)+' · '+v.toFixed(2);
}
function camera(name){
  $('camera').value=name;follow(['Follow','Chase','Nadir'].includes(name));
  if(following&&chosen?.pos)fly(chosen.pos.point);
  if(name==='Helsinki'){fly(here);targetZoom=1.2}
  if(name==='Tour')tourAt=0;
  if(name!=='Free orbit')rotation(false);
}
function setup(){
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>view(+b.dataset.tab));
  for(const id of Object.keys(icons))if($(id))$(id).innerHTML=icon(id);
  rotation(spin);view(0,false);
  $('observerLink').onclick=()=>{preview=passRows.find(e=>e.set>Date.now()&&fleet[e.i]===chosen)||null;view(1)};
  $('timeline').onclick=()=>{$('scrub').hidden=!$('scrub').hidden;$('timeline').setAttribute('aria-expanded',!$('scrub').hidden)};
  $('focusMode').onclick=()=>{const v=document.querySelector('main').classList.toggle('focus');$('focusMode').setAttribute('aria-pressed',v);window.scrollTo(0,0)};
  $('collapse').onclick=()=>{$('collapse').setAttribute('aria-pressed',document.querySelector('main').classList.toggle('wide'))};
  $('camera').onchange=()=>camera($('camera').value);
  $('search').oninput=()=>{
    const query=$('search').value.toUpperCase().trim(),box=$('results');box.hidden=!query;box.replaceChildren();
    if(!query)return;
    const matches=fleet.filter(s=>visible(s)&&(s.name.toUpperCase().includes(query)||String(s.rec.satnum).includes(query)));
    for(const s of matches.slice(0,7)){
      const btn=document.createElement('button');btn.textContent=s.name+' · '+s.rec.satnum;
      btn.onclick=()=>{select(s);box.hidden=true;$('search').value='';if(matchMedia('(max-width:850px)').matches)window.scrollTo(0,0)};
      box.append(btn);
    }
    if(!matches.length)box.textContent='No match in this selection';
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){$('results').hidden=true;$('layers').open=false;if(document.querySelector('main.focus'))$('focusMode').click()}
    if(e.key==='Enter'&&e.target===$('search')&&!$('results').hidden)$('results').firstElementChild?.click();
  });
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#picker'))$('results').hidden=true;if(!e.target.closest('#layers'))$('layers').open=false});
  $('locateRadar').onclick=async()=>{
    const name=$('radar').value;
    if(!name)return;
    const target=name.startsWith('ICEYE')?'ice':'sar';
    if(group!==target){
      group=target;tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===target)));await orbits();
    }
    const s=fleet.find(s=>s.name===name);
    if(!s){$('sarNote').textContent='No recent orbital data for this mission';return}
    mode(false);select(s);camera('Follow');view(0);
  };
  $('shellHeight').onchange=$('shellTilt').onchange=()=>{
    gridKey='';pathGroup='';preview=null;if(!fleet.length)return;
    showPasses();rebuildOptions();refreshPanel();
  };
  if(!planet.gpu){
    for(const opt of $('camera').options)if(['Nadir','Chase'].includes(opt.value))opt.disabled=true;
    $('surface').disabled=true;
  }
  $('angle').oninput=radarInfo;$('radar').onchange=radarInfo;$('compare').onchange=radarInfo;
  $('wind').onpointermove=readChart;$('wind').onkeydown=readChart;
  extendedSky();forecastKp();setInterval(extendedSky,1800000);setInterval(forecastKp,3600000);
  setInterval(()=>{if(!document.hidden){refreshPanel();
    if(window.SunCalc){
      const alt=SunCalc.getPosition(new Date(),here[1],here[0]).altitude/rad,lit=SunCalc.getMoonIllumination(new Date()).fraction;
      $('outlook').innerHTML=row('Solar elevation',alt.toFixed(1)+'°')+row('Moon illuminated',Math.round(lit*100)+'%')+row('Cloud cover now',cloudCover==null?'—':cloudCover+'%');
    }
  }},1000);
}

