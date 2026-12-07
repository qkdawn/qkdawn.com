// An independent implementation informed by Hankz's wired-glass lesson:
// https://shader02.hkz404.com/lessons/wired-frosted-glass/
// Visual reference: neilson, https://x.com/neilsonks/status/2118757539957633115
const vertex=`#version 300 es
out vec2 v;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(2.*p-1.,0.,1.);
 v=vec2(p.x,1.-p.y);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 v;
out vec4 outColor;
uniform sampler2D scene,depth,emboss;
uniform vec2 viewport,fit,texel;
uniform float viewX,t;
float strand(float x){return 1.-smoothstep(.61,1.46,abs(x));}
void main(){
 vec2 p=v*viewport;
 vec3 sampleN=texture(emboss,p/242.).rgb;
 vec2 slope=(sampleN.rg-.5)*1.18;
 vec3 N=normalize(vec3(slope,1.));
 vec2 st=(v-.5-vec2(viewX*.0136,0.))*fit+.5;
 float d=texture(depth,st).r;
 vec2 bending=slope*texel*(1.4+7.4*d);
 vec2 uv=st+bending;
 float lod=.22+3.25*d*d;
 vec2 prism=bending*.21;
 vec3 bg=vec3(textureLod(scene,uv+prism,lod).r,
              textureLod(scene,uv,lod).g,
              textureLod(scene,uv-prism,lod).b);
 // A refracted wire plane stays put while the image behind it moves.
 vec2 q=mod(p+slope*.95+8.,16.)-8.;
 float wire=max(strand(q.x),strand(q.y));
 float crest=max(strand(q.x+.85),strand(q.y+.85))*(1.-wire*.76);
 bg=mix(bg,vec3(.30,.35,.42),wire*.29);
 bg+=crest*vec3(.105,.107,.106);
 // A large soft light with a smaller GGX lobe catches raised granules.
 float sidelight=.5+.5*sin(t*.33);
 vec3 L=normalize(vec3(-.48+.25*sidelight+viewX*.020,.28,.91));
 vec3 V=normalize(vec3((.5-v.x)*.42, (.5-v.y)*.19,1.));
 vec3 H=normalize(L+V);
 float nh=max(dot(N,H),0.);
 float a2=.027;
 float den=1.+(a2-1.)*nh*nh;
 float ggx=a2/(3.14159*den*den);
 float soft=exp(-2.9*dot(v-vec2(.19+.13*sidelight,.23),v-vec2(.19+.13*sidelight,.23)));
 float diffuse=dot(slope,L.xy)*.12+(sampleN.b-.4)*.016;
 bg+=vec3(1.,.94,.86)*(min(ggx,.94)*(.031+.033*soft)+diffuse);
 bg=mix(bg,vec3(.95,.93,.88),(.025+.082*d)*soft);
 outColor=vec4(bg,1.);
}`;
function shader(gl,kind,src){
 const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(error);}
 return sh;
}
function img(url){
 return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=url;});
}
export async function mountWiredGlass(canvas,source,readLook,reduce,isClosed){
 if(!source)return null;
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
 if(!gl)return null;
 const controller={dead:false};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();controller.dead=true;canvas.hidden=true;},{once:true});
 const [,depth,emboss]=await Promise.all([source.decode(),img('/dawn/assets/orchid-depth.webp'),img('/dawn/assets/pebble.webp')]);
 if(!isClosed()||gl.isContextLost())return null;
 const vs=shader(gl,gl.VERTEX_SHADER,vertex),fs=shader(gl,gl.FRAGMENT_SHADER,fragment);
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const uniforms={};
 for(const n of ['scene','depth','emboss','viewport','fit','texel','viewX','t'])uniforms[n]=gl.getUniformLocation(program,n);
 const tex=[];
 for(const [i,name,im,repeat] of [[0,'scene',source,false],[1,'depth',depth,false],[2,'emboss',emboss,true]]){
  const texture=gl.createTexture();tex.push(texture);
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(uniforms[name],i);
 }
 const dims=[source.naturalWidth,source.naturalHeight];
 gl.uniform2f(uniforms.texel,1/dims[0],1/dims[1]);
 let next=0,ambient=0,last=0;
 const epoch=performance.now();
 function draw(){
  if(controller.dead||gl.isContextLost()||document.hidden)return false;
  const w=canvas.parentElement.clientWidth,h=canvas.parentElement.clientHeight;
  if(!w||!h)return false;
  const quality=Math.min(1,.78+Math.max(0,innerWidth-650)/3900,Math.sqrt(1000000/(w*h)));
  const width=Math.max(1,Math.round(w*quality)),height=Math.max(1,Math.round(h*quality));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height);}
  const cover=Math.max(1.36*w/dims[0],1.08*h/dims[1]);
  gl.uniform2f(uniforms.viewport,w,h);
  gl.uniform2f(uniforms.fit,w/(dims[0]*cover),h/(dims[1]*cover));
  gl.uniform1f(uniforms.viewX,readLook());
  last=performance.now();gl.uniform1f(uniforms.t,reduce.matches?0:(last-epoch)/1000);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return true;
 }
 function redraw(){
  if(next||controller.dead||!isClosed())return;
  next=requestAnimationFrame(()=>{next=0;draw();});
 }
 function pulse(){
  if(controller.dead||!isClosed())return;
  if(!reduce.matches&&!document.hidden&&performance.now()-last>84)redraw();
  ambient=setTimeout(pulse,105);
 }
 const resize=new ResizeObserver(redraw);
 Object.assign(controller,{
  redraw,
  snapshot(ctx,w,h){
   if(!draw())return false;
   ctx.drawImage(canvas,0,0,w,h);
   return true;
  },
  dispose(){
   cancelAnimationFrame(next);clearTimeout(ambient);resize.disconnect();
   tex.forEach(x=>gl.deleteTexture(x));gl.deleteProgram(program);controller.dead=true;
  }
 });
 if(!draw()){controller.dispose();return null;}
 canvas.hidden=false;resize.observe(canvas.parentElement);pulse();
 return controller;
}
