'use strict';
const narrow=matchMedia('(max-width:850px)');
let visibleFleet=[],cloudTime=0,auroraReading=null,kpReading=null;

function setSheet(expanded){
  document.querySelector('main').classList.toggle('expanded',expanded);
  $('sheet').setAttribute('aria-expanded',expanded);
  $('sheet').title=expanded?'Return to globe':'Open details';
}
function syncSheet(pass){
  const opened=$('sheet').getAttribute('aria-expanded')==='true';
  const names=['Satellite','Observer','SAR','Aurora','Space weather','Analytics'];
  const name=opened?'Show globe':panel<=1?chosen?.name||names[panel]:names[panel];
  let info=opened?names[panel]:panel===3?$('verdict').textContent:'Open details';
  if(!opened&&panel<=1&&pass){
    const now=Date.now(),active=pass.rise<=now;
    info=targetTime!==null&&preview===pass?'Peak '+format(pass.at)+' · '+pass.peak.toFixed(0)+'°':
      (active?'Ends in ':'Pass in ')+duration((active?pass.set:pass.rise)-now);
  }else if(!opened&&panel<=1&&chosen?.pos)info=Math.round(chosen.pos.alt)+' km · '+chosen.pos.speed.toFixed(2)+' km/s';
  if($('sheetName').textContent!==name)$('sheetName').textContent=name;
  if($('sheetInfo').textContent!==info)$('sheetInfo').textContent=info;
}
function closePicker(){
  $('results').hidden=true;$('search').setAttribute('aria-expanded','false');
}
function searchFleet(){
  const input=$('search'),q=input.value.trim().toUpperCase(),box=$('results');
  const results=q?visibleFleet.filter(s=>s.name.toUpperCase().includes(q)||String(s.rec.satnum).includes(q)):visibleFleet;
  box.hidden=false;input.setAttribute('aria-expanded','true');box.replaceChildren();box.scrollTop=0;
  let index=0;
  function more(){
    const end=Math.min(results.length,index+40);
    for(;index<end;index++){
      const s=results[index],btn=document.createElement('button');
      btn.textContent=s.name+' · '+s.rec.satnum;btn.setAttribute('aria-pressed',String(chosen===s));
      btn.onclick=()=>{
        closePicker();input.value='';input.blur();
        select(s);setSheet(false);
      };
      box.append(btn);
    }
    if(index<results.length){
      const next=document.createElement('button');next.textContent='Show more satellites';
      next.onclick=()=>{const n=box.children.length-1;next.remove();more();box.children[n]?.focus()};box.append(next);
    }
  }
  more();
  if(!results.length)box.textContent=fleet.length?'No matches in this selection':$('sat').textContent;
}
function wireInterface(){
  narrow.addEventListener('change',()=>{setSheet(false);document.querySelector('main').classList.remove('wide');$('collapse').setAttribute('aria-pressed','false')});
  $('search').onfocus=$('search').onclick=$('search').oninput=searchFleet;
  $('picker').onkeydown=e=>{
    const box=$('results'),input=$('search');
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();input.focus();closePicker();return}
    if(e.key==='Enter'&&e.target===input&&!box.hidden){e.preventDefault();box.firstElementChild?.click();return}
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    if(box.hidden)searchFleet();
    e.preventDefault();
    if(e.key==='ArrowDown')(e.target===input?box.firstElementChild:e.target.nextElementSibling)?.focus();
    else if(e.target!==input)(e.target.previousElementSibling||input).focus();
  };
  document.addEventListener('focusin',e=>{if(!e.target.closest('#picker'))closePicker()});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#picker'))closePicker();if(!e.target.closest('#layers'))$('layers').open=false});
  $('sheet').onclick=()=>{
    setSheet($('sheet').getAttribute('aria-expanded')!=='true');
    refreshPanel();
  };
  let start;
  $('sheet').onpointerdown=e=>{start=e.clientY};
  $('sheet').onpointerup=e=>{
    if(Math.abs(e.clientY-start)>24){
      setSheet(e.clientY<start);refreshPanel();
      $('sheet').addEventListener('click',ev=>ev.stopImmediatePropagation(),{capture:true,once:true,signal:AbortSignal.timeout(350)});
    }
  };
  const main=document.querySelector('main');
  let timer;
  function wake(){
    if(!main.classList.contains('focus'))return;
    main.classList.remove('idle');clearTimeout(timer);
    timer=setTimeout(()=>main.classList.add('idle'),2400);
  }
  for(const event of ['pointermove','pointerdown','keydown'])document.addEventListener(event,wake,{passive:true});
  $('focusMode').onclick=()=>{
    const on=main.classList.toggle('focus');
    main.classList.remove('idle');clearTimeout(timer);
    $('focusMode').setAttribute('aria-pressed',on);
    $('focusMode').title=on?'Exit focus mode':'Focus mode';
    $('focusMode').setAttribute('aria-label',$('focusMode').title);
    wake();
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog').open)return;
    if($('layers').open)$('layers').open=false;
    else if(main.classList.contains('focus'))$('focusMode').click();
    else if(!$('scrub').hidden)$('timeline').click();
    else if(narrow.matches)setSheet(false);
  });
  for(const id of ['home','follow','collapse'])$(id).addEventListener('click',()=>{$('layers').open=false});
}
function wording(alt,cloud){
  if(alt>=-.833)return ['Daylight','The sky is too bright for aurora viewing.'];
  if(cloud>=90)return ['Heavy cloud','Clouds are likely to block much of the sky.'];
  if(alt>-12)return ['Twilight','There is still light in the sky. Faint aurora may be hard to see.'];
  if(cloud==null)return ['Cloud data missing','The sky is dark. Check local cloud conditions.'];
  if(cloud>=50)return ['Mostly cloudy','Look for breaks in the clouds toward the north.'];
  return ['Dark skies',cloud<=20?'Little cloud cover. Check the overhead forecast below.':'Some clear patches may allow a view to the north.'];
}
function updateConditions(){
  const now=Date.now();
  const cloud=now-cloudTime<3600000?cloudCover:null;
  if(window.SunCalc){
    const alt=SunCalc.getPosition(new Date(now),here[1],here[0]).altitude/rad;
    const lit=SunCalc.getMoonIllumination(new Date(now)).fraction;
    const [title,reason]=wording(alt,cloud);
    $('verdict').textContent=title;$('reason').textContent=reason;
    $('outlook').innerHTML=row('Solar elevation',alt.toFixed(1)+'°')+row('Moon illuminated',Math.round(lit*100)+'%');
  }else{$('verdict').textContent='Sky data unavailable';$('reason').textContent=''}
  const kp=kpReading&&now-kpReading.stamp<3600000?kpReading.value:null;
  const forecast=auroraReading&&now-auroraReading.t<3600000?auroraReading:null;
  $('aurora').textContent=forecast?forecast.v+'%':'Unavailable';
  $('forecast').textContent=forecast?'Overhead forecast · '+format(forecast.t,{weekday:'short',hour:'2-digit',minute:'2-digit'}):'Overhead forecast';
  $('skyNow').innerHTML=row('Cloud cover'+(cloud==null?'':' · '+format(cloudTime)),cloud==null?'Unavailable':cloud+'%')+
    row('Planetary Kp'+(kp==null?'':' · '+format(kpReading.stamp)),kp==null?'Unavailable':kp.toFixed(1)+' · '+(kp<3?'Quiet':kp<4?'Unsettled':kp<5?'Active':'Storm level'));
}

const terms={
  'Peak elevation':'Highest angle above the local horizon during the pass.',
  'Direction':'Ascending moves north. Descending moves south.',
  'Wavelength':'Approximate distance between successive peaks of the radar wave.',
  'Inclination':'Angle between the orbital plane and Earth’s equator.',
  'Off-nadir':'Angle from straight down at the satellite.',
  'Ground range':'Distance on the surface from nadir to target.',
  'Slant range':'Straight-line distance from satellite to target.',
  'Planetary Kp':'Global geomagnetic activity on a scale from 0 to 9.',
  'Solar wind':'Speed of the stream of particles from the Sun.',
  'Proton density':'Number of protons in each cubic centimetre of solar wind.',
  'IMF Bz':'North–south magnetic field in the solar wind. Negative means southward.'
};
function term(name){
  return terms[name]?'<span class="term" title="'+terms[name]+'">'+name+'</span>':name;
}
