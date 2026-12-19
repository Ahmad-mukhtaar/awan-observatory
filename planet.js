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
uniform vec3 E,N,V,S;
uniform vec2 center;
uniform float radius,cloudShift;
uniform sampler2D dayMap,nightMap,cloudMap,oval;
void main(){
  vec2 q=(gl_FragCoord.xy-center)/radius;
  float d=length(q);
  if(d>1.085)discard;
  float z=sqrt(max(0.,1.-d*d));
  vec3 n=normalize(q.x*E+q.y*N+z*V);
  float mu=dot(n,S);
  float light=smoothstep(-.15,.18,mu);
  vec3 blue=vec3(.18,.53,1.);
  if(d>1.){
    float a=exp(-58.*(d-1.))*(.15+.6*light);
    gl_FragColor=vec4(blue*a,a);return;
  }
  vec2 uv=vec2(atan(n.y,n.x)/6.2831853+.5,.5-asin(clamp(n.z,-1.,1.))/3.14159265);
  vec3 day=texture2D(dayMap,uv).rgb;
  vec3 night=texture2D(nightMap,uv).rgb;
  vec4 clouds=texture2D(cloudMap,vec2(fract(uv.x+cloudShift),uv.y));
  float c=clouds.a*clouds.r;
  vec3 lit=mix(day,vec3(.97,.99,1.),c*.78)*(.48+.72*sqrt(max(mu,0.)));
  vec3 dark=night*vec3(1.25,1.1,.94)+day*vec3(.055,.105,.18)+vec3(.006,.016,.042)+c*.06;
  vec3 color=mix(dark,lit,light);
  color+=vec3(.38,.115,.025)*exp(-abs(mu)*19.)*(.25+.75*(1.-z));
  color+=blue*pow(1.-z,3.8)*(.25+.7*light);
  vec4 aur=texture2D(oval,uv);
  color=mix(color,aur.rgb,aur.a*.78);
  gl_FragColor=vec4(color,1.);
}`);
    gl.linkProgram(program);gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const p=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
    ['dayMap','nightMap','cloudMap','oval'].forEach((name,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);textures[i]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.uniform1i(uniform(name),i);
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    });
  }
  function upload(i,img){
    if(gl){
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    }else{
      const c=document.createElement('canvas');c.width=2048;c.height=1024;
      const a=c.getContext('2d');a.drawImage(img,0,0,c.width,c.height);maps[i]=a.getImageData(0,0,c.width,c.height).data;
    }
    images[i]=img;dirty=true;
  }
  files.forEach((file,i)=>{
    const im=new Image();im.crossOrigin='anonymous';im.onload=()=>upload(i,im);
    im.onerror=()=>{im.onerror=null;im.src='https://unpkg.com/three-globe/example/'+file};
    im.src=url+file;
  });
  const soft=document.createElement('canvas'),out=gl?null:canvas.getContext('2d');
  let previous=0;
  function render(x,y,r,basis,sun,shift,ms){
    if(!images[0])return false;
    const [E,N,V]=basis;
    if(gl){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
      for(const [k,v] of Object.entries({E,N,V,S:sun}))gl.uniform3fv(uniform(k),v);
      gl.uniform2f(uniform('center'),x,canvas.height-y);
      gl.uniform1f(uniform('radius'),r);gl.uniform1f(uniform('cloudShift'),shift);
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
        const l=X*sun[0]+Y*sun[1]+Z*sun[2],f=Math.min(1,Math.max(0,l*3+.46)),ptr=4*(i+m*j);
        const c=cloud?cloud[index]*cloud[index+3]/65025:0;
        for(let b=0;b<3;b++){
          let value=(day[index+b]*(1-c*.74)+190*c)*(.53+.65*Math.sqrt(Math.max(0,l)))*f+((night?.[index+b]||0)+day[index+b]*.12+5+c*18)*(1-f)+(40+b*85)*(1-z)**4;
          if(oval)value+=(oval[index+b]-value)*oval[index+3]/330;
          buf[ptr+b]=value;
        }
        buf[ptr+3]=255;
      }
      a.putImageData(frame,0,0);out.clearRect(0,0,canvas.width,canvas.height);out.drawImage(soft,x-r,y-r,2*r,2*r);
    }
    return true;
  }
  return {render,aurora:c=>upload(3,c)};
}