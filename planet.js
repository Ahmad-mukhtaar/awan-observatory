// Orthographic ray / sphere intersection. Both renderers use east, north, view basis.
function makePlanet(canvas){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:false});
  const images=[],url='https://cdn.jsdelivr.net/npm/three-globe/example/';
  const files=['img/earth-blue-marble.jpg','img/earth-night.jpg','clouds/clouds.png'];
  const textures=[],maps=[];
  let program,dirty=true;
  const uniform=name=>gl.getUniformLocation(program,name);
  if(gl){
    program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,`
precision highp float;
uniform vec3 E,N,V,S,eye,forwardDir,upDir,rightDir;
uniform float styleId,closeView,densityMix;
uniform vec2 center;
uniform float radius,cloudShift,relief,waterMask;
uniform sampler2D dayMap,nightMap,cloudMap,oval,normalMap,specMap,densityMap;
void main(){
  vec2 q=(gl_FragCoord.xy-center)/radius;
  float d=length(q);
  if(closeView<.5&&d>1.085)discard;
  float z=sqrt(max(0.,1.-d*d));
  vec3 n=normalize(q.x*E+q.y*N+z*V);
  if(closeView>.5){
    vec3 ray=normalize(forwardDir+.7*(q.x*rightDir+q.y*upDir));
    float b=dot(eye,ray);
    float hit=b*b-dot(eye,eye)+1.;
    if(hit<0.||b>0.)discard;
    n=normalize(eye+ray*(-b-sqrt(hit)));
    d=0.;z=max(.001,dot(-ray,n));
  }
  float mu=dot(n,S);
  float light=smoothstep(-.105,.075,mu);
  vec3 rayleigh=vec3(.24,.57,.99);
  vec3 sunset=vec3(1.,.34,.10);
  float twilight=exp(-abs(mu+.03)*14.);
  vec3 air=mix(rayleigh,sunset,.72*twilight);
  if(d>1.){
    float a=(exp(-112.*(d-1.))*.65+exp(-44.*(d-1.))*.28)*(.08+.76*light+.23*twilight);
    gl_FragColor=vec4(air*a,a);return;
  }
  vec2 uv=vec2(atan(n.y,n.x)/6.2831853+.5,.5-asin(clamp(n.z,-1.,1.))/3.14159265);
  vec3 day=texture2D(dayMap,uv).rgb;
  vec3 night=texture2D(nightMap,uv).rgb;
  float water=mix(smoothstep(.02,.18,day.b-day.r),texture2D(specMap,uv).r,waterMask);
  vec3 east=normalize(vec3(-n.y,n.x,0.)+vec3(1e-6,0.,0.));
  vec3 north=cross(n,east);
  vec2 bump=texture2D(normalMap,uv).rg*2.-1.;
  vec3 terrain=normalize(n+relief*(1.-water)*1.8*(bump.x*east-bump.y*north));
  float direct=max(0.,dot(terrain,S));
  float glint=pow(max(0.,dot(reflect(-S,n),V)),110.)*water*max(0.,mu);
  vec2 cloudUV=vec2(fract(uv.x+cloudShift+.0035*sin(n.z*6.+cloudShift*6.2831853)),uv.y);
  vec4 clouds=texture2D(cloudMap,cloudUV);
  float c=clouds.a*clouds.r;
  vec4 shadow=texture2D(cloudMap,cloudUV+vec2(dot(S,east),-dot(S,north))*.0018);
  vec3 lit=day*(.31+.85*sqrt(direct))*(1.-shadow.a*shadow.r*.22);
  lit+=vec3(.28,.26,.23)*glint*(1.-c);
  lit=mix(lit,vec3(.94,.97,1.)*(.46+.64*sqrt(max(mu,0.))),c*.88);
  vec3 dark=night*vec3(1.24,1.10,.96)*(1.-.6*c)+day*vec3(.036,.064,.11)+vec3(.004,.012,.033)+c*.045;
  vec3 color=mix(dark,lit,light);
  float optical=1.-exp(-.048/max(.025,z));
  color=mix(color,air,optical*(.15+.68*light));
  color+=sunset*twilight*(.085+.26*pow(1.-z,2.));
  color+=air*pow(1.-z,5.)*(.09+.31*light);
  if(styleId>.5&&styleId<1.5){
    vec2 g=abs(fract(uv*vec2(36.,18.)+.5)-.5);
    float grid=1.-smoothstep(.0,.015,min(g.x,g.y));
    color=vec3(.024,.068,.11)+(1.-water)*vec3(.12,.22,.23)+grid*vec3(.06,.13,.15)+.15*day;
  }else if(styleId>1.5)color=night*vec3(1.35,1.15,.85)+vec3(.006,.02,.048)+.4*air*pow(1.-z,4.);
  vec4 aur=texture2D(oval,uv);
  color=mix(color,aur.rgb,aur.a*.78);
  if(densityMix>0.){
    vec4 density=texture2D(densityMap,vec2((uv.x*128.+1.)/130.,uv.y));
    color=mix(color,density.rgb,densityMix*density.a);
  }
  gl_FragColor=vec4(color,1.);
}`);
    gl.linkProgram(program);gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const p=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
    ['dayMap','nightMap','cloudMap','oval','normalMap','specMap','densityMap'].forEach((name,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);textures[i]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.uniform1i(uniform(name),i);
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    });
  }
  function upload(i,img){
    if(gl){
      if(img.width>gl.getParameter(gl.MAX_TEXTURE_SIZE))return;
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    }else{
      const c=document.createElement('canvas');c.width=2048;c.height=1024;
      const a=c.getContext('2d');a.drawImage(img,0,0,c.width,c.height);maps[i]=a.getImageData(0,0,c.width,c.height).data;
    }
    images[i]=img;dirty=true;
    if(i<2)document.getElementById(i?'nightRes':'dayRes').textContent=img.width+' px';
  }
  files.forEach((file,i)=>{
    const im=new Image();im.crossOrigin='anonymous';im.onload=()=>{if(!images[i]||images[i].width<im.width)upload(i,im)};
    im.onerror=()=>{im.onerror=null;im.src='https://unpkg.com/three-globe/example/'+file};
    im.src=url+file;
  });
  if(gl){
    const fetchMap=(i,path)=>{
      const im=new Image();im.crossOrigin='anonymous';
      im.onload=()=>{if(!images[i]||images[i].width<im.width)upload(i,im)};
      im.src=path;
    };
    const base='https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/';
    fetchMap(4,base+'earth_normal_2048.jpg');fetchMap(5,base+'earth_specular_2048.jpg');
    if(gl.getParameter(gl.MAX_TEXTURE_SIZE)>=8192&&(navigator.deviceMemory||8)>=6&&!navigator.connection?.saveData){
      const root='https://upload.wikimedia.org/wikipedia/commons/';
      fetchMap(0,root+'0/04/Solarsystemscope_texture_8k_earth_daymap.jpg');
      fetchMap(1,root+'b/b3/Solarsystemscope_texture_8k_earth_nightmap.jpg');
    }
  }
  const soft=document.createElement('canvas'),out=gl?null:canvas.getContext('2d');
  let previous=0;
  function render(x,y,r,basis,sun,shift,ms,cam,densityMix=0){
    if(!images[0])return false;
    const [E,N,V]=basis;
    if(gl){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
      for(const [k,v] of Object.entries({E,N,V,S:sun}))gl.uniform3fv(uniform(k),v);
      gl.uniform2f(uniform('center'),x,canvas.height-y);
      gl.uniform1f(uniform('radius'),r);gl.uniform1f(uniform('cloudShift'),shift);
      gl.uniform1f(uniform('relief'),images[4]?1:0);
      gl.uniform1f(uniform('waterMask'),images[5]?1:0);
      gl.uniform1f(uniform('styleId'),document.getElementById('surface').selectedIndex);
      gl.uniform1f(uniform('densityMix'),densityMix);
      gl.uniform1f(uniform('closeView'),cam?1:0);
      if(cam)for(const [k,v] of Object.entries(cam))gl.uniform3fv(uniform(k),v);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }else if(dirty||ms-previous>55){
      previous=ms;dirty=false;
      const m=Math.min(620,Math.ceil(r*2));soft.width=soft.height=m;
      const a=soft.getContext('2d'),frame=a.createImageData(m,m),buf=frame.data;
      const [day,night,cloud,oval]=maps;
      for(let j=0;j<m;j++)for(let i=0;i<m;i++){
        const u=(i+.5)*2/m-1,v=1-(j+.5)*2/m,k=1-u*u-v*v;
        if(k<0)continue;
        const z=Math.sqrt(k),X=E[0]*u+N[0]*v+V[0]*z,Y=E[1]*u+N[1]*v+V[1]*z,Z=N[2]*v+V[2]*z;
        const index=4*((1024+Math.atan2(Y,X)*1024/Math.PI&2047)+2048*Math.min(1023,Math.floor(512-Math.asin(Z)*1024/Math.PI)));
        const l=X*sun[0]+Y*sun[1]+Z*sun[2],f=Math.min(1,Math.max(0,(l+.105)/.18)),ptr=4*(i+m*j);
        const ci=(index&~8191)+((index+4*Math.floor(shift*2048))&8191);
        const c=cloud?cloud[ci]*cloud[ci+3]/65025:0;
        for(let b=0;b<3;b++){
          let value=(day[index+b]*(1-c*.74)+190*c)*(.53+.65*Math.sqrt(Math.max(0,l)))*f+((night?.[index+b]||0)+day[index+b]*.12+5+c*18)*(1-f)+(40+b*85)*(1-z)**4;
          if(oval)value+=(oval[index+b]-value)*oval[index+3]/330;
          if(densityMix&&maps[6])value+=(maps[6][index+b]-value)*densityMix*maps[6][index+3]/255;
          buf[ptr+b]=value;
        }
        buf[ptr+3]=255;
      }
      a.putImageData(frame,0,0);out.clearRect(0,0,canvas.width,canvas.height);out.drawImage(soft,x-r,y-r,2*r,2*r);
    }
    return true;
  }
  return {gpu:!!gl,render,aurora:c=>upload(3,c),density:c=>upload(6,c)};
}
