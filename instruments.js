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
  if(panel===1&&index!==1&&(preview||replayEnd!==null))resetClock();
  panel=index;
  if(index===1){activePass=null;camera('Helsinki')}
  if(index!==1){preview=null;activePass=null}
  const primary=index===5?0:index===4?3:index;
  $('orbitNav').hidden=primary!==0;$('weatherNav').hidden=primary!==3;
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',+b.dataset.tab===(b.closest('#views')?primary:index)?'page':'false'));
  closePicker();
  document.querySelectorAll('article').forEach(a=>a.hidden=+a.dataset.panel!==index);
  document.querySelector('main').classList.remove('wide');
  $('collapse').setAttribute('aria-pressed',false);
  $('content').scrollTop=0;setSheet(narrow.matches&&scroll);
  if(index===2)radarList();
  refreshPanel();
}
function inspector(){
  $('observerLink').disabled=!fleet.length;
  if(!chosen?.pos){
    $('fleetSize').textContent='';
    for(const id of ['tele','counts','detail','next','age'])$(id).replaceChildren();
    return;
  }
  const p=chosen.pos,rec=chosen.rec;
  const band=bandOf(chosen.name);
  $('counts').textContent=[chosen.operator,band==='—'?'':band+'-band SAR','NORAD '+rec.satnum].filter(Boolean).join(' · ');
  $('fleetSize').textContent=visibleFleet.length.toLocaleString()+(group==='star'?' selected':' satellites');
  $('tele').innerHTML=metric('Altitude',p.alt.toFixed(0)+' km')+metric('Speed',p.speed.toFixed(2)+' km/s');
  $('detail').innerHTML=row(term('Inclination'),(rec.inclo/rad).toFixed(1)+'°')+row('Orbit period',(2*Math.PI/rec.no).toFixed(1)+' min')+row(term('Direction'),directionOf(chosen,simTime));
  const hours=Math.abs(simTime-stampOf(chosen.epoch))/3600000;
  $('age').classList.toggle('warn',hours>48);
  $('age').textContent='Orbit data · '+format(stampOf(chosen.epoch),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' HEL'+(hours>48?' · Lower confidence':'')+(chosen.mirror?' · Mirror':'');
}
function refreshPanel(){
  if(panel===5)analytics();
  const now=Date.now();
  const match=passRows.find(e=>e.set>now&&fleet[e.i]===chosen);
  const first=refreshPass(now);
  inspector();groundTrack();syncSheet(panel===1?first:match);
  for(const [id,p] of [['next',match],['windowInfo',first]]){
    const box=$(id);
    if(!fleet.length){
      box.textContent=$('sat').textContent==='Orbits unavailable'?'No recent orbital elements available':'Loading orbital elements…';continue;
    }
    if(!p){box.textContent=busy?'Computing Helsinki passes…':!visibleFleet.length?'No satellites selected':'No pass above '+passFilter+'° in the next '+$('hours').value+' h';continue}
    if(id==='windowInfo'&&preview===p&&targetTime!==null){
      box.innerHTML='<small>Pass preview · Helsinki time</small><strong>'+fullTime(simTime)+'</strong>'+row(safe(fleet[p.i].name),format(p.rise)+' – '+format(p.set))+row(term('Peak elevation'),p.peak.toFixed(1)+'° at '+fullTime(p.at));
      continue;
    }
    const current=p.rise<=now;
    if(id==='next'){
      box.innerHTML='<small>'+(current?'Over Helsinki · ends in':'Next Helsinki pass')+'</small><strong>'+duration((current?p.set:p.rise)-now)+'</strong><span>'+format(p.rise)+' – '+format(p.set)+' · Peak '+p.peak.toFixed(1)+'°</span>';
      continue;
    }
    box.innerHTML='<small>'+ (current?'Above Helsinki · ends in':preview?'Selected pass · starts in':'Starts in')+'</small><strong>'+duration((current?p.set:p.rise)-now)+'</strong>'+row(safe(fleet[p.i].name),format(p.rise)+' – '+format(p.set))+row(term('Peak elevation'),p.peak.toFixed(1)+'° at '+fullTime(p.at));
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
function geometryAt(height,angle){
  const earth=6371,inc=angle*Math.PI/180;
  const look=Math.asin(earth*Math.sin(inc)/(earth+height)),arc=inc-look;
  return {look,arc,ground:earth*arc,slant:(earth+height)*Math.cos(look)-earth*Math.cos(inc)};
}
function bandOf(name){
  return /^(ICEYE|TERRASAR|TANDEM|CAPELLA|UMBR[A]|STRIX|QPS|COSMO|CSG)/i.test(name)?'X':/^(SENTINEL-1|RADARSAT|RCM)/.test(name)?'C':/^(ALOS|SAOCOM)/.test(name)?'L':/^BIOMASS/.test(name)?'P':'—';
}
function directionOf(s,t){
  const before=state(s,t-1000),after=state(s,t+1000);
  if(!before||!after)return '—';
  return after.point[1]>before.point[1]?'Ascending':'Descending';
}
const wavelengths={X:'≈3.1 cm',C:'≈5.6 cm',L:'≈24 cm',P:'≈70 cm'};
function radarInfo(){
  const pair=[$('radar'),$('compare')].map(el=>radars[el.selectedIndex]);
  if(!pair.every(Boolean))return;
  const t=Date.now(),angle=+$('angle').value;
  const records=pair.map(s=>{
    const p=state(s,t);if(!p)return null;
    const band=bandOf(s.name);
    return {s,p,band,...geometryAt(p.alt,angle)};
  });
  if(!records.every(Boolean)){$('comparison').textContent='Position currently unavailable';$('geometry').replaceChildren();return}
  const cols=(name,fn)=>'<tr><th scope="row">'+term(name)+'</th>'+records.map(o=>'<td>'+safe(fn(o))+'</td>').join('')+'</tr>';
  const head='<thead><tr><th>Spacecraft</th>'+pair.map(s=>'<th scope="col">'+safe(s.name.split(' (')[0])+'</th>').join('')+'</tr></thead>';
  $('comparison').innerHTML='<table>'+head+'<tbody>'+cols('Radar band',o=>o.band)+cols('Wavelength',o=>wavelengths[o.band]||'—')+cols('Direction',o=>directionOf(o.s,t))+cols('Altitude',o=>o.p.alt.toFixed(0)+' km')+cols('Inclination',o=>(o.s.rec.inclo/rad).toFixed(2)+'°')+cols('Period',o=>(2*Math.PI/o.s.rec.no).toFixed(1)+' min')+cols('Speed',o=>o.p.speed.toFixed(2)+' km/s')+'</tbody></table>';
  $('radarData').textContent='Orbit estimates at '+fullTime(t)+' Helsinki time'+(pair[0]===pair[1]?' · Same satellite selected':'');
  $('angleOut').textContent=angle+'°';
  const {p,arc,look}=records[0];
  const R=6371*105/p.alt,ox=55,oy=146;
  const x=ox+R*Math.sin(arc),y=oy+R*(1-Math.cos(arc));
  const local=(b,r)=>[x+r*Math.sin(b),y-r*Math.cos(b)].join(' ');
  const path='M'+local(-look,32)+' A32 32 0 0 1 '+local(arc,32);
  const surface=i=>oy+R-Math.sqrt(Math.max(0,R*R-(i-ox)**2));
  const arcTo=(a,b)=>'M'+a+' '+surface(a)+' A'+R+' '+R+' 0 0 1 '+b+' '+surface(b);
  const title=safe(pair[0].name.split(' (')[0]);
  $('geometry').innerHTML=`<svg viewBox="0 0 320 219" role="img" aria-label="${title}. The angle between the radar line of sight and the local normal at the target is ${angle} degrees.">
    <path d="${arcTo(0,320)} V219H0Z" fill="#13283b" stroke="#385572"/>
    <path d="M55 41L${x} ${y} L55 146Z" fill="#6ae5d30c"/>
    <path d="M55 41V146 M${x} ${y}L${local(arc,91)}" stroke="#8296ad" stroke-dasharray="4 4"/>
    <path d="M55 41L${x} ${y}" stroke="#89e6d1" stroke-width="1.8"/>
    <path d="${path}" fill="none" stroke="#ffca86" stroke-width="1.8"/>
    <path d="${arcTo(ox,x)}" fill="none" stroke="#94bdff" stroke-width="2.6"/>
    <g transform="translate(55 41) rotate(-17)" fill="#b3c9df"><path d="M-17 -3h10v6h-10zM7 -3h10v6H7z"/><rect x="-5" y="-5" width="10" height="10" rx="2" fill="#89e6d1"/></g>
    <circle cx="55" cy="146" r="3" fill="#b3c9df"/><circle cx="${x}" cy="${y}" r="3.5" fill="#ffca86"/>
    <text x="12" y="18">${title}</text><text x="17" y="163">Nadir</text>
    <text x="${x+4}" y="${y+17}">Target</text><text x="${x+91*Math.sin(arc)+5}" y="${y-85}">Normal</text>
    <text x="${x+9}" y="${y-30}" style="fill:#ffca86">${angle}°</text>
    <path d="M14 198h20" stroke="#89e6d1" stroke-width="2"/><text x="42" y="202">Slant range</text>
    <path d="M157 198h20" stroke="#94bdff" stroke-width="2"/><text x="185" y="202">Ground range</text>
  </svg><table>`+head+'<tbody>'+cols('Off-nadir',o=>(o.look/rad).toFixed(1)+'°')+cols('Ground range',o=>o.ground.toFixed(0)+' km')+cols('Slant range',o=>o.slant.toFixed(0)+' km')+'</tbody></table>';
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
  const target=vals[0][0]+((e.clientX-rect.left)*320/rect.width-49)/262*(vals.at(-1)[0]-vals[0][0]);
  const i=e.type==='keydown'?Number(graph.dataset.idx||0)+(e.key==='ArrowRight'?1:-1):vals.reduce((best,p,j)=>Math.abs(p[0]-target)<Math.abs(vals[best][0]-target)?j:best,0);
  graph.dataset.idx=Math.min(vals.length-1,Math.max(0,i));
  const [t,v]=vals[graph.dataset.idx];
  let hair=graph.querySelector('line');
  if(!hair){
    hair=document.createElementNS('http://www.w3.org/2000/svg','line');
    hair.setAttribute('stroke','#ffcd79');hair.setAttribute('y1',12);hair.setAttribute('y2',80);graph.append(hair);
  }
  const x=49+262*(t-vals[0][0])/(vals.at(-1)[0]-vals[0][0]);hair.setAttribute('x1',x);hair.setAttribute('x2',x);
  graph.nextElementSibling.textContent=fullTime(t)+' · '+v.toFixed(2);
}
function camera(name){
  $('camera').value=name;follow(['Follow','Chase','Nadir'].includes(name));
  if(following&&chosen?.pos)fly(chosen.pos.point);
  if(name==='Helsinki'){fly(here);targetZoom=1.09}
  if(name==='Tour')tourAt=0;
  if(name!=='Free orbit')rotation(false);
}
function setup(){
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
    const index=+b.dataset.tab;
    const showDetails=index!==0||!b.closest('#views')||panel===0&&!document.querySelector('main').classList.contains('expanded');
    view(index,showDetails);
  });
  for(const id of Object.keys(icons))if($(id))$(id).innerHTML=icon(id);
  rotation(spin);view(0,false);
  $('observerLink').onclick=()=>{if(targetTime!==null)resetClock();preview=passRows.find(e=>e.set>Date.now()&&fleet[e.i]===chosen)||null;view(1)};
  $('timeline').onclick=()=>{$('scrub').hidden=!$('scrub').hidden;$('timeline').setAttribute('aria-expanded',!$('scrub').hidden)};
  wireInterface();
  $('collapse').onclick=()=>{$('collapse').setAttribute('aria-pressed',document.querySelector('main').classList.toggle('wide'))};
  $('camera').onchange=()=>camera($('camera').value);
  $('locateRadar').onclick=async()=>{
    if(targetTime!==null)resetClock();
    const name=$('radar').value;
    if(!name)return;
    const target=name.startsWith('ICEYE')?'ice':'sar';
    if(group!==target){
      group=target;tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===target)));await orbits();
    }
    const s=fleet.find(s=>s.name===name);
    if(!s){$('sarNote').textContent='No recent orbital data for this mission';return}
    mode(false);select(s);camera('Follow');view(0,false);
  };
  $('shellHeight').onchange=$('shellTilt').onchange=()=>{
    if(preview)resetClock();gridKey='';pathGroup='';preview=null;if(!fleet.length)return;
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
  }},1000);
  setInterval(()=>{if(!document.hidden){updateConditions();if(panel===2)radarInfo()}},15000);
}

