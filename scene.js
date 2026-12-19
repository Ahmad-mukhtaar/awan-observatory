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
const heat=document.createElement('canvas'),heatCtx=heat.getContext('2d');
function heatmap(hits){
  const cell=7,W=Math.ceil(w/cell),H=Math.ceil(h/cell);
  heat.width=W;heat.height=H;
  const grid=new Float32Array(W*H),img=heatCtx.createImageData(W,H);
  for(const [x,y] of hits){
    const i=Math.floor(x/cell),j=Math.floor(y/cell);
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
      if(i+a>=0&&i+a<W&&j+b>=0&&j+b<H)grid[(j+b)*W+i+a]+=1/(1+2*(a*a+b*b));
    }
  }
  let max=1;for(const value of grid)max=Math.max(value,max);
  for(let i=0;i<grid.length;i++){
    const f=Math.sqrt(grid[i]/max);
    img.data.set([40+215*f*f,138+100*f,255-145*f,Math.min(164,212*f)],4*i);
  }
  heatCtx.putImageData(img,0,0);
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(heat,0,0,W*cell,H*cell);ctx.restore();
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
  const orbitRadius=1.46*R*moon.distance/384400;
  const px=x+a*orbitRadius,py=y-b*orbitRadius,radius=Math.max(9,Math.min(24,R*.073));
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