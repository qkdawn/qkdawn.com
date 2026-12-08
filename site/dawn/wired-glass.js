// An independent implementation informed by Hankz's wired-glass lesson:
// https://shader02.hkz404.com/lessons/wired-frosted-glass/
// Visual reference: neilson, https://x.com/neilsonks/status/2118757539957633115
import {jadeFragment,PANE_TRACK} from './jade-field.js?v=8';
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
uniform sampler2D scene,sceneNext,emboss;
uniform float sceneBlend;
uniform vec2 viewport,fit,texel;
uniform vec3 eye;
uniform float phase,cleared,extent;
vec4 readJade(vec2 uv,float lod){
 return mix(textureLod(scene,uv,lod),textureLod(sceneNext,uv,lod),sceneBlend);
}
vec3 coneColor(vec2 uv,vec2 c,float lod){
 vec3 base=readJade(uv,lod).rgb;
 vec3 split=readJade(uv+c,lod).rgb;
 return mix(base,vec3(split.r,base.g,2.*base.b-split.b),.55);
}
float ggx(float nh,float r){
 float a2=r*r*r*r;
 float s=1.-(1.-a2)*nh*nh;
 return a2/(3.14159*s*s);
}
float visibility(float c,float a){return c/(c*(1.-a)+a);}
float strand(float p){
 float d=abs(fract(p+.5)-.5);
 float aa=clamp(fwidth(p)*.58,.009,.12);
 return 1.-smoothstep(.025-aa,.025+aa,d);
}
void main(){
 float ar=viewport.x/viewport.y;
 vec3 front=normalize(vec3(eye.xy*${PANE_TRACK},0.)-eye);
 vec3 right=normalize(cross(front,vec3(0.,1.,0.)));
 vec3 up=cross(right,front);
 vec2 screen=vec2((v.x-.5)*min(ar,3.4),.5-v.y);
 vec3 ray=normalize(front+(right*screen.x+up*screen.y)*.94);
 vec3 pane=eye-ray*(eye.z/ray.z);
 vec2 glass=pane.xy*vec2(1.,-1.);
 float apparentHeight=.94*2.44;
 vec2 glassPixels=glass*(viewport.y/apparentHeight);
 // Satin relief: one soft scale, without a second layer of tiny flecks.
 vec3 emb=textureLod(emboss,glassPixels/258.,.75).rgb;
 vec2 slope=(emb.rg-.5)*.42;
 vec3 N=normalize(vec3(slope.x,-slope.y,1.));
 // The view ray intersects the glass, then projects again onto the scene
 // behind it. The second projection uses the authored scene depth.
 vec2 planeUV=glass/(vec2(ar,1.)*apparentHeight);
 vec2 behind=ray.xy*vec2(1.,-1.)/(-ray.z*vec2(ar,1.)*apparentHeight);
 vec2 composition=vec2(mix(.624,.506,smoothstep(.58,1.36,ar)),.50);
 // The procedural field extends beyond the view, even at maximum tilt and zoom out.
 vec2 centre=vec2(.5);
 vec2 sceneUV=centre+(composition-centre+(planeUV+behind*.26)*fit)/extent;
 float dist=readJade(sceneUV,2.).a;
 sceneUV=centre+(composition-centre+(planeUV+behind*(.14+.49*dist))*fit)/extent;
 if(cleared>.5){
  vec3 jade=readJade(sceneUV,0.).rgb;
  outColor=vec4(jade,1.);
  return;
 }
 vec2 bending=slope*texel*(1.55+7.8*dist);
 vec2 uv=sceneUV+bending;
 float lod=.12+1.75*dist;
 vec3 bg=coneColor(uv,bending*.16,lod);
 vec3 mist=readJade(uv,4.35).rgb;
 bg=mix(bg,mist,.065+.085*dist);
 bg*=1.+dot(slope,vec2(-.14,-.12))+.020*(emb.b-.46);
 // The galvanized grid lives within the glass, not on the scene.
 vec2 wireP=glassPixels/17.5+slope*.045;
 float sx=strand(wireP.x),sy=strand(wireP.y);
 float wire=max(sx,sy),node=sx*sy;
 float edge=max(strand(wireP.x+.058),strand(wireP.y+.058))*(1.-wire*.61);
 float wireMetal=.57+.14*sin(slope.x*9.+slope.y*6.);
 // Fixed window light, viewed from the same eye as the optics.
 vec3 light=vec3(-.89+.08*sin(phase*.38),.93,2.03);
 vec3 L=normalize(light-pane),V=normalize(eye-pane);
 vec3 H=normalize(L+V);
 float align=H.z;
 float lightPatch=smoothstep(.885,.998,align);
 bg=mix(bg,bg*.67+vec3(.12,.146,.169)+(.14+.14*lightPatch)*wireMetal,wire*(.59+.08*node));
 bg+=edge*(.06+.065*lightPatch)*vec3(.92,.97,1.);
 float nv=max(dot(N,V),.001),nl=max(dot(N,L),0.);
 float nh=max(dot(N,H),0.);
 float f=.051+.949*pow(1.-max(dot(V,H),0.),5.);
 float brdf=ggx(nh,.475)*visibility(nv,.24)*visibility(nl,.24)/(4.*nv+.12);
 float sheen=min(.135,brdf*f*4.2*pow(lightPatch,1.52));
 vec3 warm=vec3(1.,.957,.884);
 bg+=warm*(sheen+pow(lightPatch,3.9)*.057);
 // Cool shallow scatter away from the key, warm forward scatter under it.
 bg+=mix(vec3(.13,.20,.30),vec3(.86,.80,.69),lightPatch)*(.059*dist+.026);
 bg*=mix(.84,1.,1.-smoothstep(.28,1.04,length(screen)));
 bg=1.-(1.-clamp(bg,0.,1.))*exp(-max(bg-1.,0.)*.25);
 outColor=vec4(bg,1.);
}`;
const presentJade=`#version 300 es
precision highp float;
in vec2 v;
out vec4 outColor;
uniform sampler2D firstFrame,secondFrame;
uniform float fraction;
void main(){
 vec2 uv=vec2(v.x,1.-v.y);
 outColor=vec4(mix(texture(firstFrame,uv).rgb,texture(secondFrame,uv).rgb,fraction),1.);
}
`;
function shader(gl,kind,src){
 const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(error);}
 return sh;
}
function img(url){
 return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=url;});
}
export async function mountWiredGlass(canvas,mark,readLook,reduce,isClosed){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power',preserveDrawingBuffer:true});
 if(!gl)return null;
 const controller={dead:false};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();controller.dead=true;canvas.hidden=true;mark.setAttribute('hidden','');},{once:true});
 const emboss=await img('/dawn/assets/pebble.webp');
 if(!isClosed()||gl.isContextLost())return null;
 function make(frag){
  const vs=shader(gl,gl.VERTEX_SHADER,vertex),fs=shader(gl,gl.FRAGMENT_SHADER,frag);
  const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
 }
 const program=make(fragment),jade=make(jadeFragment);
 gl.useProgram(program);
 const uniforms={};
 for(const n of ['scene','sceneNext','sceneBlend','emboss','viewport','fit','texel','eye','phase','cleared','extent'])uniforms[n]=gl.getUniformLocation(program,n);
 // Draw the procedural scene at bounded resolution, then build its mip
 // pyramid in the same texture used for depth-dependent glass scattering.
 const dims=innerWidth<600?[480,360]:[704,442];
 const atlases=[gl.createTexture(),gl.createTexture()],normal=gl.createTexture(),fbo=gl.createFramebuffer();
 gl.activeTexture(gl.TEXTURE0);
 for(const atlas of atlases){
  gl.bindTexture(gl.TEXTURE_2D,atlas);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,dims[0],dims[1],0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 }
 gl.uniform1i(uniforms.scene,0);gl.uniform1i(uniforms.sceneNext,2);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,normal);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,emboss);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.uniform1i(uniforms.emboss,1);
 const type=document.createElement('canvas');type.width=420;type.height=88;
 const brush=type.getContext('2d');
 const ink=mark.querySelector('text');
 const spacing=Number(ink.getAttribute('letter-spacing'));
 const label=ink.textContent;
 const enamel=brush.createLinearGradient(0,23,0,68);
 for(const stop of mark.querySelectorAll('stop'))enamel.addColorStop(Number(stop.getAttribute('offset')),stop.getAttribute('stop-color'));
 brush.font=ink.getAttribute('font-weight')+' '+ink.getAttribute('font-size')+'px '+ink.getAttribute('font-family');
 brush.textBaseline='middle';brush.fillStyle=enamel;brush.strokeStyle=ink.getAttribute('stroke');brush.lineWidth=Number(ink.getAttribute('stroke-width'));brush.lineJoin='round';
 let pen=(type.width-brush.measureText(label).width-spacing*(label.length-1))*.5;
 for(const glyph of label){brush.strokeText(glyph,pen,46);brush.fillText(glyph,pen,46);pen+=brush.measureText(glyph).width+spacing;}
 gl.uniform2f(uniforms.texel,1/dims[0],1/dims[1]);
 const jadeSize=gl.getUniformLocation(jade,'atlas'),jadeTime=gl.getUniformLocation(jade,'clock'),jadeExtent=gl.getUniformLocation(jade,'extent');
 let front=0,start=0,end=0,extentOfField=0,readyPair=false;
 const step=.25;
 function makeSample(index,t,extent){
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,atlases[index],0);
  gl.viewport(0,0,...dims);
  gl.useProgram(jade);gl.uniform2f(jadeSize,...dims);
  gl.uniform1f(jadeTime,t);gl.uniform1f(jadeExtent,extent);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlases[index]);gl.generateMipmap(gl.TEXTURE_2D);
 }
 function updateField(phase,extent){
  if(extent!==extentOfField){
   extentOfField=extent;start=phase;end=phase;readyPair=false;
   makeSample(front,phase,extent);
  }else if(!readyPair&&!reduce.matches){
   end=phase+step;makeSample(1-front,end,extent);readyPair=true;
  }else if(readyPair&&phase>=end){
   front=1-front;start=end;end=Math.max(start,phase)+step;
   makeSample(1-front,end,extent);
  }
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlases[front]);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,atlases[readyPair?1-front:front]);
  return readyPair?Math.max(0,Math.min(1,(phase-start)/(end-start))):0;
 }
 let next=0,last=performance.now();
 const eye=[0,0,2.44];
 let moving=false,cleared=false,detail=null,detailSoon=0,gpuFence=null,fixedEye=null;
 const depthFrames=[gl.createTexture(),gl.createTexture()];
 let detailPair={head:0,low:0,high:0,paired:false,w:0,h:0,view:null};
 let phaseMs=0,clockAt=performance.now(),wasPlaying=!reduce.matches;
 let markMatrix=[1,0,0,1,0,0];
 function projectMark(w,h){
  const ar=w/h,span=.94*2.44;
  const logoW=Math.min(490,Math.max(235,w*.36),w*.70-Math.max(0,h-w*1.9)*.34),logoH=logoW*88/420;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const n=Math.hypot(...a);return a.map(k=>k/n);};
  const forward=unit([-eye[0]*(1-PANE_TRACK),-eye[1]*(1-PANE_TRACK),-eye[2]]),right=unit(cross(forward,[0,1,0])),up=cross(right,forward);
  const origin=[-logoW*.5,h*(.5-.43)+logoH*.5];
  const screen=(x,y)=>{
   const delta=[x*span/h-eye[0],y*span/h-eye[1],-eye[2]],z=dot(delta,forward);
   return [w*(.5+dot(delta,right)/(z*.94*Math.min(ar,3.4))),
           h*(.5-dot(delta,up)/(z*.94))];
  };
  const [x,y]=origin;
  const tl=screen(x,y),tr=screen(x+logoW,y),br=screen(x+logoW,y-logoH),bl=screen(x,y-logoH);
  const centre=screen(x+logoW*.5,y-logoH*.5);
  const dx1=tr[0]-br[0],dx2=bl[0]-br[0],dx3=tl[0]-tr[0]+br[0]-bl[0];
  const dy1=tr[1]-br[1],dy2=bl[1]-br[1],dy3=tl[1]-tr[1]+br[1]-bl[1];
  const determinant=dx1*dy2-dx2*dy1;
  const gx=(dx3*dy2-dx2*dy3)/determinant,gy=(dx1*dy3-dx3*dy1)/determinant;
  // All four corners use the same camera and world plane as the wire grid.
  const xform='matrix3d('+[
   (tr[0]*(1+gx)-tl[0])/420,(tr[1]*(1+gx)-tl[1])/420,0,gx/420,
   (bl[0]*(1+gy)-tl[0])/88,(bl[1]*(1+gy)-tl[1])/88,0,gy/88,
   0,0,1,0,tl[0],tl[1],0,1
  ].map(n=>n.toFixed(8)).join(',')+')';
  // The flying fragments use a matching local image of the ink at impact.
  const l=screen(x,y-logoH*.5),r=screen(x+logoW,y-logoH*.5);
  const t=screen(x+logoW*.5,y),b=screen(x+logoW*.5,y-logoH);
  markMatrix=[(r[0]-l[0])/420,(r[1]-l[1])/420,(b[0]-t[0])/88,(b[1]-t[1])/88,
   centre[0]-(r[0]-l[0]+b[0]-t[0])*.5,centre[1]-(r[1]-l[1]+b[1]-t[1])*.5];
  if(mark.style.transform!==xform)mark.style.transform=xform;
 }
 function drawDetail(w,h,width,height,fit,extent,phase){
  const {p,u,display,fraction}=detail;
  const d=detailPair;
  const resized=d.w!==width||d.h!==height;
  if(resized){
   for(const tex of depthFrames){
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   }
   d.w=width;d.h=height;
  }
  function capture(index,moment){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,depthFrames[index],0);
   gl.viewport(0,0,width,height);
   gl.useProgram(p);
   gl.uniform2f(u.atlas,...dims);gl.uniform1f(u.clock,moment);
   gl.uniform1f(u.extent,extent);gl.uniform1f(u.viewportAspect,w/h);
   gl.uniform2f(u.screenFit,...fit);gl.uniform3fv(u.viewEye,eye);
   gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  const moved=!d.view||Math.max(...eye.map((value,i)=>Math.abs(value-d.view[i])))>.006;
  const gap=.185;
  if(resized||moved){
   d.view=eye.slice();d.low=d.high=phase;d.paired=false;
   capture(d.head,phase);
  }else if(!d.paired&&!reduce.matches){
   d.high=phase+gap;capture(1-d.head,d.high);d.paired=true;
  }else if(d.paired&&phase>=d.high){
   d.head=1-d.head;d.low=d.high;d.high=Math.max(phase,d.low)+gap;
   capture(1-d.head,d.high);
  }
  gl.viewport(0,0,width,height);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,depthFrames[d.head]);
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,depthFrames[d.paired?1-d.head:d.head]);
  gl.useProgram(display);
  gl.uniform1f(fraction,d.paired?Math.max(0,Math.min(1,(phase-d.low)/(d.high-d.low))):0);
  gl.drawArrays(gl.TRIANGLES,0,3);
 }
 function draw(){
  if(controller.dead||gl.isContextLost()||document.hidden)return false;
  const w=canvas.parentElement.clientWidth,h=canvas.parentElement.clientHeight;
  if(!w||!h)return false;
  if(gpuFence){
   if(gl.clientWaitSync(gpuFence,0,0)===gl.TIMEOUT_EXPIRED)return false;
   gl.deleteSync(gpuFence);gpuFence=null;
  }
  const quality=detail
    ?Math.min(1,Math.sqrt(900000/(w*h)))
    :Math.min(1,.78+Math.max(0,innerWidth-650)/3900,Math.sqrt(455000/(w*h)));
  const width=Math.max(1,Math.round(w*quality)),height=Math.max(1,Math.round(h*quality));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const now=performance.now(),playing=!reduce.matches;
  if(playing&&wasPlaying)phaseMs+=Math.min(240,Math.max(0,now-clockAt));
  clockAt=now;wasPlaying=playing;
  const phase=phaseMs/1000;
  const extent=2.02+Math.max(0,w/h-2.17)*.57;
  gl.viewport(0,0,width,height);
  const cover=Math.max(1.36*w/dims[0],1.08*h/dims[1]);
  const fit=[w/(dims[0]*cover),h/(dims[1]*cover)];
  const ease=reduce.matches?1:1-Math.exp(-Math.max(12,Math.min(68,now-last))*.013);
  const [x,y,z]=readLook();
  const dest=fixedEye??[x*.57,y*.41,2.44-z*.60];
  moving=false;
  for(let i=0;i<3;i++){eye[i]+=(dest[i]-eye[i])*ease;if(Math.abs(eye[i]-dest[i])>.002)moving=true;}
  last=now;
  if(detail){
   drawDetail(w,h,width,height,fit,extent,phase);
   canvas.dataset.render='direct';
  }else{
   const weight=updateField(phase,extent);
   gl.viewport(0,0,width,height);
   gl.useProgram(program);
   gl.uniform1f(uniforms.extent,extent);gl.uniform1f(uniforms.sceneBlend,weight);
   gl.uniform2f(uniforms.viewport,w,h);gl.uniform2f(uniforms.fit,...fit);
   gl.uniform3fv(uniforms.eye,eye);
   gl.uniform1f(uniforms.phase,phase);gl.uniform1f(uniforms.cleared,cleared?1:0);
   gl.drawArrays(gl.TRIANGLES,0,3);
   canvas.dataset.render='optics';
  }
  gpuFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
  if(!cleared)projectMark(w,h);
  canvas.dataset.jadeFrame=last.toFixed(0);
  canvas.dataset.jadeClock=phase.toFixed(3);
  canvas.dataset.layer=cleared?'jade':'glass';
  canvas.dataset.camera=eye.map(x=>x.toFixed(3)).join(',');
  return true;
 }
 function redraw(){
  if(next||controller.dead||!isClosed()||document.hidden)return;
  next=requestAnimationFrame(now=>{
   next=0;
   if(now-last<31){redraw();return;}
   const drawn=draw();
   if(!drawn||moving||!reduce.matches)redraw();
  });
 }
 document.addEventListener('visibilitychange',redraw);
 const resize=new ResizeObserver(redraw);
 Object.assign(controller,{
  redraw,
  reveal(){
   if(cleared)return;
   fixedEye=eye.slice();cleared=true;mark.setAttribute('hidden','');if(!draw())redraw();
   // Render the uncovered artwork directly at output resolution, after shatter.
   detailSoon=setTimeout(()=>{
    if(controller.dead||gl.isContextLost())return;
    try{
     const p=make(jadeFragment.replace('#version 300 es','#version 300 es\n#define DIRECT_JADE'));
     const u={};
     for(const n of ['atlas','clock','extent','viewportAspect','screenFit','viewEye','depthField'])u[n]=gl.getUniformLocation(p,n);
     gl.useProgram(p);gl.uniform1i(u.depthField,0);
     const display=make(presentJade);
     gl.useProgram(display);
     gl.uniform1i(gl.getUniformLocation(display,'firstFrame'),3);
     gl.uniform1i(gl.getUniformLocation(display,'secondFrame'),4);
     detail={p,u,display,fraction:gl.getUniformLocation(display,'fraction')};redraw();
    }catch(error){console.warn('Direct jade fallback:',error);}
   },reduce.matches?0:1070);
  },
  snapshot(ctx,w,h){
   if(controller.dead||gl.isContextLost()||canvas.hidden)return false;
   ctx.drawImage(canvas,0,0,w,h);
   if(!cleared){ctx.save();ctx.transform(...markMatrix);ctx.drawImage(type,0,0);ctx.restore();}
   return true;
  },
  dispose(){
   cancelAnimationFrame(next);clearTimeout(detailSoon);resize.disconnect();document.removeEventListener('visibilitychange',redraw);
   [...atlases,...depthFrames,normal].forEach(x=>gl.deleteTexture(x));gl.deleteFramebuffer(fbo);gl.deleteProgram(jade);gl.deleteProgram(program);if(detail){gl.deleteProgram(detail.p);gl.deleteProgram(detail.display);}if(gpuFence)gl.deleteSync(gpuFence);controller.dead=true;
  }
 });
 if(!draw()){controller.dispose();return null;}
 canvas.hidden=false;mark.removeAttribute('hidden');resize.observe(canvas.parentElement);if(!reduce.matches)redraw();
 return controller;
}
