// Orbital geometry in a single Earth-fixed reference frame at the display epoch.
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(v=>v/(Math.hypot(...a)||1));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const palette=[
  [/^ICEYE/,'ICEYE','#7de5d1'],[/^STARLINK/,'SpaceX','#a8ccff'],
  [/^SENTINEL/,'Copernicus','#ffb96a'],[/CAPELLA/,'Capella','#c6a5ff'],
  [/UMBR[A]/,'Umbra','#fa99b7'],[/RADARSAT|^RCM/,'Canada · RADARSAT','#ff9587'],
  [/^ALOS/,'JAXA','#92dafa'],[/QPS/,'iQPS','#cced87'],
  [/STRIX/,'Synspective','#f2d794'],[/COSMO|^CSG/,'COSMO-SkyMed','#b5bbff'],
  [/TERRASAR|TANDEM/,'DLR','#ecb6eb'],[/BIOMASS/,'ESA','#92e6a8']
];
function identify(s){
  const [,operator,color]=palette.find(([pat])=>pat.test(s.name))||[null,'Other SAR','#c2cedc'];
  return {operator,color};
}
function orbitPoint(s,t,g){
  const inertial=satellite.propagate(s.rec,new Date(t))?.position;
  if(!inertial)return null;
  const {x,y,z}=satellite.eciToEcf(inertial,g);
  return [x/6371,y/6371,z/6371];
}
function orbit(s,t,count,span=1){
  const g=satellite.gstime(new Date(t)),period=2*Math.PI*60000/s.rec.no;
  const path=[];
  for(let i=0;i<=count;i++)path.push(orbitPoint(s,t+(i/count-.5)*period*span,g));
  return path;
}
function drawPlane(path,project3,planeRadius){
  if(!path[0]||!path[1])return;
  const normal=unit(cross(path[0],path[1])),u=unit(path[0]),v=cross(normal,u);
  ctx.save();
  // Draw only the annulus outside the planet; clip the far side at the limb.
  for(let i=0;i<120;i++){
    const vertex=(j,k)=>u.map((e,n)=>k*(e*Math.cos(j*Math.PI/60)+v[n]*Math.sin(j*Math.PI/60)));
    const poly=[vertex(i,1),vertex(i,1.31),vertex(i+1,1.31),vertex(i+1,1)].map(p=>project3(p,true));
    if(!project3(vertex(i+.5,1))){
      ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);const [cx,cy]=project3([0,0,0],true);ctx.moveTo(cx+planeRadius,cy);ctx.arc(cx,cy,planeRadius,0,2*Math.PI);ctx.clip('evenodd');
    }else ctx.save();
    ctx.beginPath();
    for(const p of poly)ctx.lineTo(...p);
    ctx.closePath();ctx.fillStyle='#92c6ff29';ctx.fill();
    ctx.strokeStyle='#acd5ff91';ctx.beginPath();ctx.moveTo(...poly[1]);ctx.lineTo(...poly[2]);ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
// Smooth a periodic equal-area grid, then resample it for the Earth's latitude–longitude texture.
let lastGrid=-Infinity,gridKey='';
function densityGrid(points){
  const cols=128,rows=64,raw=new Float32Array(cols*rows);
  for(const [lon,lat] of points){
    const u=(lon+180)/360*cols-.5,v=(1-Math.sin(lat*Math.PI/180))*rows*.5-.5;
    const i=Math.floor(u),j=Math.floor(v),dx=u-i,dy=v-j;
    for(let b=0;b<=1;b++)for(let a=0;a<=1;a++){
      raw[Math.min(rows-1,Math.max(0,j+b))*cols+(i+a+cols)%cols]+=(a?dx:1-dx)*(b?dy:1-dy);
    }
  }
  const blurred=raw.slice(),kernel=[1,6,15,20,15,6,1];
  for(const horizontal of [true,false]){
    const src=horizontal?raw:blurred,dst=horizontal?blurred:raw;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      let total=0;
      for(let d=-3;d<=3;d++){
        const k=horizontal?j*cols+(i+d+cols)%cols:Math.min(rows-1,Math.max(0,j+d))*cols+i;
        total+=src[k]*kernel[d+3];
      }
      dst[j*cols+i]=total/64;
    }
  }
  return {raw,cols,rows};
}
function updateDensity(){
  const key=revision+'-'+muted.size+'-'+local+'-'+near.size;
  if(gridKey===key&&Math.abs(lastGrid-simTime)<15000)return;
  gridKey=key;lastGrid=simTime;
  const {raw,cols,rows}=densityGrid(visibleFleet.filter(s=>s.pos).map(s=>s.pos.point));
  const max=Math.max(1,...raw);
  const c=document.createElement('canvas');c.width=cols+2;c.height=rows*2;
  const g=c.getContext('2d'),image=g.createImageData(c.width,c.height);
  // A single value at each pole avoids radial streaks where meridians meet.
  const poles=[0,rows-1].map(j=>raw.slice(j*cols,(j+1)*cols).reduce((a,b)=>a+b)/cols);
  for(let y=0;y<c.height;y++){
    const v=Math.max(0,Math.min(rows-1,(1-Math.cos((y+.5)*Math.PI/c.height))*rows*.5-.5));
    const j=Math.floor(v);
    for(let x=0;x<c.width;x++){
      const i=(x+cols-1)%cols;
      const sample=(1-v+j)*raw[j*cols+i]+(v-j)*raw[Math.min(j+1,rows-1)*cols+i];
      const blend=Math.min(1,Math.min(y,c.height-1-y)/10);
      const f=(blend*sample+(1-blend)*poles[y<c.height/2?0:1])/max;
      image.data.set([42+199*f*f,125+111*f,249-126*f*f,Math.round(147*Math.pow(f,.87))],4*(y*c.width+x));
    }
  }
  g.putImageData(image,0,0);planet.density(c);
}
function closeCamera(){
  if(!chosen?.pos||!planet.gpu||!['Nadir','Chase'].includes($('camera').value))return;
  const g=satellite.gstime(new Date(simTime)),pos=orbitPoint(chosen,simTime,g),next=orbitPoint(chosen,simTime+1000,g);
  if(!pos||!next)return;
  const outward=unit(pos),rightDir=unit(cross(next,outward)),tangent=unit(cross(outward,rightDir));
  const chase=$('camera').value==='Chase';
  const eye=chase?pos.map((v,i)=>v+.035*outward[i]-.07*tangent[i]):pos;
  const forwardDir=chase?unit(pos.map((v,i)=>v-eye[i])):outward.map(v=>-v);
  const upDir=cross(rightDir,forwardDir);
  return {eye,forwardDir,upDir,rightDir};
}
const moonCanvas=document.createElement('canvas'),moonCtx=moonCanvas.getContext('2d');
moonCanvas.width=moonCanvas.height=96;
const moonImage=new Image();moonImage.crossOrigin='anonymous';
let moonTexture,moonTime=-1000;
moonImage.onload=()=>{
  moonCtx.drawImage(moonImage,-48,0,192,96);
  moonTexture=moonCtx.getImageData(0,0,96,96).data;
};
moonImage.src='https://upload.wikimedia.org/wikipedia/commons/2/26/Solarsystemscope_texture_2k_moon.jpg';
function moonAt(t){
  if(!window.SunCalc)return;
  const p=SunCalc.getMoonPosition(new Date(t),0,0),a=p.altitude,b=p.azimuth;
  return {dir:[Math.sin(a),-Math.cos(a)*Math.sin(b),-Math.cos(a)*Math.cos(b)],distance:p.distance};
}
function drawMoon(ms,x,y,R,E,N,V){
  const moon=moonAt(simTime);if(!moon)return;
  const a=dot(moon.dir,E),b=dot(moon.dir,N),z=dot(moon.dir,V);
  const orbitRadius=$('trueMoon').checked?R*moon.distance/6371:1.46*R*moon.distance/384400;
  const px=x+a*orbitRadius,py=y-b*orbitRadius,radius=$('trueMoon').checked?R*1737/6371:Math.max(9,Math.min(24,R*.073));
  if(z<0&&Math.hypot(px-x,py-y)<R+radius)return;
  if(ms-moonTime>85){
    moonTime=ms;
    const frame=moonCtx.createImageData(96,96),sunVector=vector(sun);
    const tangent=unit(cross(moon.dir,sunVector)),light=unit(cross(tangent,moon.dir));
    const phase=-dot(moon.dir,sunVector),L=unit([dot(light,E),dot(light,N)]);
    for(let i=0;i<9216;i++){
      const u=(i%96-47.5)/48,v=(47.5-Math.floor(i/96))/48;
      const s=1-u*u-v*v;if(s<0)continue;
      const mu=(u*L[0]+v*L[1])*Math.sqrt(Math.max(0,1-phase*phase))+Math.sqrt(s)*phase;
      const shade=(moonTexture?.[i*4]??145)*(.14+1.6*Math.sqrt(Math.max(0,mu)));
      frame.data.set([shade,shade*.99,shade*.95+5,255],i*4);
    }
    moonCtx.putImageData(frame,0,0);
  }
  ctx.drawImage(moonCanvas,px-radius,py-radius,radius*2,radius*2);
}
function tooltip(e){
  const tip=$('hover');
  if(!e||drag){tip.hidden=true;return}
  let best=11,hit;
  for(const [x,y,s] of hits){
    const d=Math.hypot(x-e.offsetX,y-e.offsetY);
    if(s===chosen&&d<8){hit=s;break}
    if(d<best){best=d;hit=s}
  }
  clearTimeout(tooltip.hide);
  tooltip.hide=setTimeout(()=>{tip.hidden=true},2600);
  tip.hidden=!hit;
  if(!hit)return;
  tip.textContent=hit.name+' · '+hit.operator+'\n'+Math.round(hit.pos.alt)+' km   '+hit.pos.speed.toFixed(2)+' km/s\nHelsinki elevation '+hit.pos.el.toFixed(1)+'°';
  tip.style.borderLeftColor=hit.color;
  tip.style.left=Math.max(6,Math.min(w-236,e.offsetX+14))+'px';
  tip.style.top=Math.max(6,e.offsetY-85)+'px';
}
