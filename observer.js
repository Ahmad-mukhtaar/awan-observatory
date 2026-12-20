'use strict';
let targetTime=null,replayEnd=null,activePass=null,passRows=[],lastGround='',passFilter=10;
const passKey=p=>p.i+'-'+p.at;
function matchPass(p,list){
  return p&&list.find(q=>q.i===p.i&&Math.abs(q.at-p.at)<5000);
}
function availablePasses(now){
  const end=now+Number($('hours').value)*3600000;
  const list=events.filter(e=>e.peak>=passFilter&&inShell(fleet[e.i])&&e.set>now&&e.rise<=end);
  if($('order').selectedIndex)list.sort((a,b)=>b.peak-a.peak);
  return list;
}
function choosePass(e,run=false){
  if(!e)return;
  preview=e;const s=fleet[e.i];muted.delete(s.name);
  play(false);replayEnd=null;camera('Helsinki');
  rebuildOptions();select(s,false);showPasses();
  setTime(run?e.rise:e.at);
  if(run){$('speed').value='10×';replayEnd=e.set;play(true)}
  refreshPanel();document.querySelector('aside').scrollTop=0;
  if(matchMedia('(max-width:850px)').matches)window.scrollTo(0,0);
}
function setTime(t){
  const was=targetTime!==null;
  targetTime=t;
  offset=t==null?0:(t-Date.now())/60000;
  $('seek').value=offset;
  if(was!==(t!==null))layer();
  $('simulation').hidden=$('flightBar').hidden=t==null;
  tick();
  if(panel===1&&preview){const label=$('windowInfo').querySelector('strong');if(label&&targetTime!==null)label.textContent=fullTime(t);plotMarker(preview)}
}
function resetClock(){
  replayEnd=null;preview=null;play(false);setTime(null);refreshPanel();
}
function calendarEntry(name,p){
  const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Awan Observatory//Passes//EN','BEGIN:VEVENT',
    'UID:'+Math.round(p.at/1000)+'-'+p.i+'@ahmadawan.com','DTSTAMP:'+utc(Date.now()),
    'DTSTART:'+utc(p.rise),'DTEND:'+utc(p.set),'SUMMARY:'+name.replace(/[^\w ()-]/g,'').slice(0,45)+' over Helsinki',
    'LOCATION:Helsinki\\, Finland','DESCRIPTION:Estimated pass above 10 degrees. Peak '+Math.round(p.peak)+' degrees.',
    'END:VEVENT','END:VCALENDAR',''];
  return lines.join('\r\n');
}
function attachObserver(){
  $('threshold').onchange=$('order').onchange=()=>{
    passFilter=Number($('threshold').value);limit=60;preview=null;
    showPasses();if(local)rebuildOptions();refreshPanel();
  };
  $('peak').onclick=()=>choosePass(activePass);
  $('replay').onclick=()=>choosePass(activePass,true);
  $('calendar').onclick=()=>{
    if(!activePass)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([calendarEntry(fleet[activePass.i].name,activePass)],{type:'text/calendar'}));
    a.download='Helsinki-pass.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  $('returnLive').onclick=resetClock;
}
function groundTrack(){
  $('trackMap').hidden=!chosen?.pos||!land||!window.d3;
  if(panel!==0||$('trackMap').hidden)return;
  const key=chosen.name+'-'+Math.floor(simTime/5000);
  if(lastGround===key)return;
  lastGround=key;
  const c=$('ground'),g=c.getContext('2d'),proj=d3.geoEquirectangular().scale(720/(2*Math.PI)).translate([360,180]);
  const path=d3.geoPath(proj,g);
  g.fillStyle='#06101b';g.fillRect(0,0,720,360);
  g.fillStyle='#253b50';g.beginPath();path(land);g.fill();
  g.lineWidth=1;g.strokeStyle='#aec9de26';g.beginPath();path(d3.geoGraticule().step([30,30])());g.stroke();
  g.fillStyle='#00071d66';g.beginPath();path(d3.geoCircle().center([sun[0]+180,-sun[1]]).radius(90)());g.fill();
  for(const sign of [-1,1]){
    const coordinates=[];
    for(let i=0;i<=90;i++){
      const p=state(chosen,simTime+i*sign*30000);
      if(p)coordinates.push(p.point);
    }
    g.beginPath();path({type:'LineString',coordinates});g.strokeStyle=sign===1?'#ffcd82':'#a0afc4';
    g.lineWidth=3;g.setLineDash(sign===1?[]:[7,6]);g.stroke();
  }
  g.setLineDash([]);
  for(const [p,color] of [[here,'#70ecd1'],[chosen.pos.point,'#ffcb78']]){
    const [x,y]=proj(p);g.fillStyle=color;g.beginPath();g.arc(x,y,8,0,Math.PI*2);g.fill();g.strokeStyle='#07121d';g.lineWidth=3;g.stroke();
  }
}
function refreshPass(now){
  const eligible=e=>e&&e.set>now&&visible(fleet[e.i])&&e.peak>=passFilter;
  if(preview&&(!visible(fleet[preview.i])||preview.peak<passFilter||(!eligible(preview)&&targetTime===null)))preview=null;
  const first=(preview&&visible(fleet[preview.i])?preview:null)||passRows.find(eligible);
  if(panel!==1)return first;
  if(first!==activePass||first&&chosen!==fleet[first.i]){
    activePass=first;
    $('passActions').hidden=!first;
    document.querySelectorAll('.pass[data-peak]').forEach(n=>n.classList.toggle('picked',!!first&&n.dataset.peak===passKey(first)));
    if(first&&chosen!==fleet[first.i]){
      chosen=fleet[first.i];$('sat').value=chosen.name;
      $('sat').style.setProperty('--operator',chosen.color);
      $('epoch').textContent=chosen.name+' · orbit epoch '+chosen.epoch+' UTC';
      tick();
    }
  }
  return first;
}

function plotMarker(pass){
  const graph=$('plot').querySelector('svg');
  if(!graph||!pass)return;
  graph.querySelectorAll('.marker').forEach(n=>n.remove());
  if(simTime<pass.rise||simTime>pass.set)return;
  const p=state(fleet[pass.i],simTime);if(!p)return;
  const radius=56*(90-p.el)/90;
  for(const [x,y] of [[77+radius*Math.sin(p.az),76-radius*Math.cos(p.az)],[178+132*(simTime-pass.rise)/(pass.set-pass.rise),132-112*p.el/90]]){
    const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
    for(const [key,val] of Object.entries({cx:x,cy:y,r:4,fill:'#fff',stroke:'#138577','stroke-width':2,class:'marker'}))c.setAttribute(key,val);
    graph.append(c);
  }
}
