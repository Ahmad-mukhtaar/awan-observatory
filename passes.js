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
    function elevation(t){
      const date=new Date(t),pos=satellite.propagate(rec,date)?.position;
      return pos?satellite.ecfToLookAngles(observer,satellite.eciToEcf(pos,satellite.gstime(date))).elevation*180/Math.PI:-90;
    }
    function crossing(a,b,rising){
      while(b-a>900){
        const m=(a+b)/2;
        if((elevation(m)>=10)===rising)b=m;else a=m;
      }
      return Math.round((a+b)/2);
    }
    for(const [date,g] of times){
      if(!pass&&+date>end)break;
      const pos=satellite.propagate(rec,date)?.position;
      if(!pos)continue;
      const el=satellite.ecfToLookAngles(observer,satellite.eciToEcf(pos,g)).elevation*180/Math.PI;
      if(el>=10){
        if(!pass){
          let before=+date-step;
          if(+date===start)while(before>start-900000&&elevation(before)>=10)before-=step;
          pass={i,rise:crossing(before,+date,true),peak:el,at:+date};
        }
        if(el>pass.peak){pass.peak=el;pass.at=+date}
      }else if(pass){
        const set=crossing(+date-step,+date,false);
        let a=pass.rise,b=set;
        while(b-a>1200){
          const l=a+(b-a)/3,r=b-(b-a)/3;
          if(elevation(l)<elevation(r))a=l;else b=r;
        }
        const at=Math.round((a+b)/2);
        rows.push({i,rise:pass.rise,peak:elevation(at),at,set});pass=null;
      }
    }
    if(i%500===499){postMessage({rows,progress:i+1});rows=[]}
  }
  postMessage({rows,done:true});
};