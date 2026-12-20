'use strict';
// Earth-fixed vector axes: Greenwich, 90° east, north pole.
function solarPoint(t){
  const {altitude:a,azimuth:b}=SunCalc.getPosition(new Date(t),0,0);
  const deg=180/Math.PI;
  return [deg*Math.atan2(-Math.cos(a)*Math.sin(b),Math.sin(a)),deg*Math.asin(-Math.cos(a)*Math.cos(b))];
}
function solarPhase(elevation){
  if(elevation>=-.833)return 'Daylight';
  if(elevation>=-6)return 'Civil twilight';
  if(elevation>=-12)return 'Nautical twilight';
  if(elevation>=-18)return 'Astronomical twilight';
  return 'Night';
}
function localSunTimes(t){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Helsinki',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(t));
  const day=Object.fromEntries(parts.map(({type,value})=>[type,Number(value)]));
  return SunCalc.getTimes(new Date(Date.UTC(day.year,day.month-1,day.day,10)),60.17,24.94);
}
let computedDay='',sunHours,bandMinute=-1;
function solarReadout(t){
  const day=format(t,{day:'numeric',month:'short'});
  if(day!==computedDay){
    computedDay=day;sunHours=localSunTimes(t);
  }
  const altitude=SunCalc.getPosition(new Date(t),here[1],here[0]).altitude/rad;
  const phase=solarPhase(altitude);
  $('seekLight').textContent=$('dayPhase').textContent=phase+' · '+altitude.toFixed(1)+'°';
  $('dayTime').textContent='Helsinki · '+day+' · '+format(t)+(targetTime===null?'':' simulated');
  $('sunHours').textContent='Rise '+format(sunHours.sunrise)+'   Set '+format(sunHours.sunset);
  if(!$('scrub').hidden&&bandMinute!==Math.floor(Date.now()/60000)){
    bandMinute=Math.floor(Date.now()/60000);
    const colors=[];
    for(let i=-72;i<=72;i++){
      const alt=SunCalc.getPosition(new Date(bandMinute*60000+i*600000),here[1],here[0]).altitude/rad;
      colors.push(alt>=-.833?'#ffcd79':alt>=-6?'#de976f':alt>=-12?'#8574aa':alt>=-18?'#465e91':'#203657');
    }
    $('dayBand').style.background='linear-gradient(to right,'+colors.join(',')+')';
  }
  $('solar').dataset.day=phase==='Daylight'?'yes':'no';
}

function drawSolarCurve(sun){
  const noon=+sun.solarNoon;
  const alt=t=>SunCalc.getPosition(new Date(t),60.17,24.94).altitude/rad;
  const points=Array.from({length:145},(_,i)=>alt(noon+(i-72)*600000));
  const y=a=>71-a, path=points.map((a,i)=>[12+i*2,y(a).toFixed(2)].join(',')).join(' ');
  const start=156+(sun.sunrise-noon)/300000,end=156+(sun.sunset-noon)/300000;
  const label='Solar noon · '+format(noon)+' · '+points[72].toFixed(1)+'°';
  $('sunCurve').innerHTML='<svg viewBox="0 0 312 150" width="100%" role="img" aria-label="Helsinki solar elevation over 24 hours. '+label+'">'+
    '<rect x="'+start+'" width="'+(end-start)+'" y="12" height="59" fill="#ffcc7814"/>'+
    '<path d="M12 71H300" stroke="#69829d" stroke-dasharray="3 3"/>'+
    '<polyline points="'+path+'" stroke="#8ba6cd" stroke-width="2" fill="none"/>'+
    '<clipPath id="daylightCurve"><rect x="'+start+'" width="'+(end-start)+'" height="73"/></clipPath>'+
    '<polyline points="'+path+'" stroke="#ffcd79" stroke-width="2" fill="none" clip-path="url(#daylightCurve)"/>'+
    '<circle cx="156" cy="'+y(points[72])+'" r="3" fill="#ffcd79"/>'+
    '<g fill="#c2d5e6" font-size="11"><text x="12" y="65">0°</text><text x="156" y="'+(y(points[72])-10)+'" text-anchor="middle">'+label+'</text>'+
    [-10,-5,0,5,10].map(h=>'<text x="'+(156+12*h)+'" y="142" text-anchor="middle">'+format(noon+h*3600000)+'</text>').join('')+'</g></svg>';
}
