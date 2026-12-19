importScripts('https://cdn.jsdelivr.net/npm/satellite.js@6.0.1/dist/satellite.min.js');
const observer={longitude:24.94*Math.PI/180,latitude:60.17*Math.PI/180,height:0};
onmessage=({data:{records,start,hours}})=>{
  const end=start+hours*3600000,step=records.length>500?60000:20000;
  const times=[];
  for(let t=start;t<=end+900000;t+=step){
    const d=new Date(t);times.push([d,satellite.gstime(d)]);
  }
  let rows=[];
  for(let i=0;i<records.length;i++){
    const rec=records[i];
    let pass;
    for(const [date,g] of times){
      if(!pass&&+date>end)break;
      const pos=satellite.propagate(rec,date)?.position;
      if(!pos)continue;
      const el=satellite.ecfToLookAngles(observer,satellite.eciToEcf(pos,g)).elevation*180/Math.PI;
      if(el>=10){
        if(!pass)pass={i,rise:+date,peak:el,at:+date};
        if(el>pass.peak){pass.peak=el;pass.at=+date}
      }else if(pass){
        rows.push({...pass,set:+date});pass=null;
      }
    }
    if(i%500===499){postMessage({rows,progress:i+1});rows=[]}
  }
  postMessage({rows,done:true});
};