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
let computedDay='',sunHours;
function solarReadout(t){
  const day=format(t,{day:'numeric',month:'short'});
  if(day!==computedDay){
    computedDay=day;sunHours=localSunTimes(t);
  }
  const altitude=SunCalc.getPosition(new Date(t),here[1],here[0]).altitude/rad;
  const phase=solarPhase(altitude);
  $('dayPhase').textContent=phase+' · '+altitude.toFixed(1)+'°';
  $('dayTime').textContent='Helsinki · '+day+' · '+format(t)+(targetTime===null?'':' simulated');
  $('sunHours').textContent='Rise '+format(sunHours.sunrise)+'   Set '+format(sunHours.sunset);
  $('solar').dataset.day=phase==='Daylight'?'yes':'no';
}
