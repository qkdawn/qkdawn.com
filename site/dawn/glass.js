/* Wired + rolled glass. Original, dependency-free WebGL material. */
const VS = `
attribute vec2 aPosition;
varying vec2 vUV;
void main(){vUV=aPosition*.5+.5;gl_Position=vec4(aPosition,0.,1.);}
`;
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uArt, uRelief;
uniform vec2 uSize, uCover, uPointer;
uniform float uTime, uPixel, uPitch;
varying vec2 vUV;

float wire(vec2 p,float pitch,float width,float aa){
  vec2 seam=abs(fract(p/pitch+.5)-.5)*pitch;
  return 1.-smoothstep(width,width+aa,min(seam.x,seam.y));
}
void main() {
  vec2 P=vUV*uSize;
  float pitch=uPitch;
  // The rolled relief, the embedded wire, and the transmitted painting
  // occupy three different optical planes; they never move in lockstep.
  vec2 roll=P/max(165.,pitch*15.);
  mat2 turn=mat2(.8,-.6,.6,.8);
  vec4 n1=texture2D(uRelief,roll);
  vec4 n2=texture2D(uRelief,(turn*roll)*2.23+vec2(.36,.11));
  vec2 pebble=(n1.rg*2.-1.)*.85 + (n2.rg*2.-1.)*turn*.32;
  vec2 bend=vec2(sin(roll.y*1.32+roll.x*.73)+.5*sin(roll.x*3.2),
                 cos(roll.x*1.17-roll.y*.53)+.43*sin(roll.y*4.7));
  vec2 normal=pebble+bend*.055;
  vec2 wireP=P+vec2(.46*sin(P.y*.019)+.69*sin(P.y*.004),
                     .38*sin(P.x*.016)+.50*cos(P.x*.0073)) + normal*1.7;
  // The soft background is sampled THROUGH each tiny facet, not blurred
  // on top of a grid. A short aperture integrates the transmitted light.
  vec2 artPx=uCover/uSize;
  vec2 look=vec2(sin(uTime*.15),cos(uTime*.11))*.75+uPointer*2.8;
  vec2 uv=(vUV-.5)*uCover+.5+(normal*(pitch*1.22)+bend*2.45+look)*artPx;
  float aperture=clamp(pitch*.50,3.8,7.5)*(1.+n1.b*.35);
  vec2 disk=aperture*artPx;
  vec3 col=texture2D(uArt,uv).rgb*.26;
  col+=texture2D(uArt,uv+disk*vec2(.93,.24)).rgb*.125;
  col+=texture2D(uArt,uv+disk*vec2(.24,1.04)).rgb*.12;
  col+=texture2D(uArt,uv+disk*vec2(-.72,.70)).rgb*.125;
  col+=texture2D(uArt,uv+disk*vec2(-.94,-.26)).rgb*.125;
  col+=texture2D(uArt,uv+disk*vec2(-.20,-.94)).rgb*.12;
  col+=texture2D(uArt,uv+disk*vec2(.69,-.67)).rgb*.125;

  // An old green-tinted pane absorbs warm pigments in the shadows but
  // transmits the painting's sun. Soft ambient light lives on the glass.
  float y=dot(col,vec3(.2126,.7152,.0722));
  vec3 tint=mix(vec3(.058,.117,.099),vec3(.91,.937,.818),smoothstep(.03,1.,y));
  col=mix(col*vec3(.897,.976,.911),tint,.40);
  vec2 lamp=vec2(.18,.87)+uPointer*vec2(.17,.115)+vec2(sin(uTime*.14)*.022,cos(uTime*.12)*.018);
  vec2 L=(vUV-lamp)*vec2(clamp(uSize.x/uSize.y,.8,1.8),1.);
  float pool=exp(-dot(L,L)*2.65);
  float thickness=smoothstep(.03,1.21,(vUV.x*.70+(1.-vUV.y)*.65));
  col*=1.-.16*thickness;
  col+=vec3(.085,.107,.091)*pool;
  vec2 lightDir=normalize(vec2(-.64,.82)-L*.48);
  float shade=dot(normal,lightDir);
  col*=1.+shade*(.055+.12*pool)+.015*(n1.b-.5);
  vec3 norm=normalize(vec3(normal*.79,1.));
  vec3 halfV=normalize(vec3(lightDir*(.24+.42*length(L)),1.));
  float pin=pow(max(dot(norm,halfV),0.),48.);
  col+=vec3(.86,.93,.89)*pin*(.014+.115*pool);
  // A subdued contact shadow, a dark steel centre and one oblique glint
  // let fine, almost submerged wire read as metal, not graph paper.
  float aa=clamp(uPixel*.72,.36,1.20);
  float shadow=wire(wireP+vec2(.87,-.97),pitch,.38,aa+.78);
  float centre=wire(wireP,pitch,.22,aa);
  float edge=wire(wireP+vec2(-.64,.63),pitch,.16,aa);
  col=mix(col,col*vec3(.65,.74,.70),shadow*.22);
  col=mix(col,vec3(.11,.165,.143),centre*(.24+.06*(1.-pool)));
  col+=vec3(.085,.099,.087)*edge*(.33+.51*pool)*(1.-centre*.75);
  col+=(n2.a-.5)*.018;
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
`;
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
function reliefTexture(gl){
  const SZ=256,N=29;
  const rng=(a,b,s)=>{
    let z=Math.imul(a+113,501125321)^Math.imul(b+197,1136930381)^s;
    z=Math.imul(z^(z>>>13),1274126177);return ((z^(z>>>16))>>>0)/4294967296;
  };
  const centers=new Float32Array(N*N*2);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    let k=(j*N+i)*2;
    centers[k]=.12+.76*rng(i,j,79);
    centers[k+1]=.12+.76*rng(i,j,977);
  }
  const h=new Float32Array(SZ*SZ), bytes=new Uint8Array(SZ*SZ*4);
  for(let j=0;j<SZ;j++) for(let i=0;i<SZ;i++){
    const X=i/SZ*N,Y=j/SZ*N,ix=Math.floor(X),iy=Math.floor(Y);
    let a=9,b=9;
    for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
      const x=ix+col,y=iy+row,k=(((y+N)%N)*N+((x+N)%N))*2;
      const dx=(X-x-centers[k])*.96,dy=Y-y-centers[k+1];
      const r=dx*dx+dy*dy;
      if(r<a){b=a;a=r;}else if(r<b)b=r;
    }
    const seam=clip((Math.sqrt(b)-Math.sqrt(a))/.35,0,1);
    h[j*SZ+i]=.74*Math.exp(-2.65*a)+.26*seam*seam*(3.-2.*seam);
  }
  for(let j=0;j<SZ;j++)for(let i=0;i<SZ;i++){
    const k=j*SZ+i,dx=(h[j*SZ+((i+1)&255)]-h[j*SZ+((i-1)&255)])*3.1;
    const dy=(h[((j+1)&255)*SZ+i]-h[((j-1)&255)*SZ+i])*3.1;
    bytes[k*4]=Math.round((clip(dx,-1,1)*.5+.5)*255);
    bytes[k*4+1]=Math.round((clip(dy,-1,1)*.5+.5)*255);
    bytes[k*4+2]=Math.round(h[k]*255);
    bytes[k*4+3]=Math.round(rng(i,j,12431)*255);
  }
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SZ,SZ,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D); return tex;
}
/**
 * Attach to a screen-filling, transparent canvas. Put the cover image and
 * no-WebGL glass CSS below it. No global animation loop survives destroy().
 * ready resolves false on missing graphics/texture; snapshot() is optional.
 */
export function mountGlass(canvas,artworkUrl){
  let closed=false,ok=false,failed=false,raf=0,ro=null,io=null,visible=true;
  let gl,program,buf,bump,art,img,loc={},attr,artAspect=1;
  let screenW=0,screenH=0,prev=-1,clock=0,px=0,py=0,tx=0,ty=0;
  let settle;const ready=new Promise(r=>{settle=r});
  const parent=canvas.parentElement||canvas;
  const mq=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  const reduce=()=>!!(mq&&mq.matches);
  const fail=()=>{
    failed=true;ok=false;canvas.dataset.glass='fallback';
    if(raf)cancelAnimationFrame(raf);raf=0;settle(false);
  };
  function frame(now,force=false){
    if(!ok||closed||failed||!screenW||!screenH)return;
    const dt=prev<0?0:Math.min(.075,Math.max(0,(now-prev)/1000));prev=now;
    if(!reduce()){
      clock+=dt;const k=1.-Math.exp(-dt*6.);
      px+=(tx-px)*k;py+=(ty-py)*k;
    }else{clock=0;px=py=0;}
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(loc.Size,screenW,screenH);
    const aspect=screenW/screenH;
    gl.uniform2f(loc.Cover,Math.min(1,aspect/artAspect),Math.min(1,artAspect/aspect));
    gl.uniform2f(loc.Pointer,px,py);gl.uniform1f(loc.Time,clock%10000);
    gl.uniform1f(loc.Pixel,screenW/canvas.width);
    gl.uniform1f(loc.Pitch,clip(Math.min(screenW,screenH)/42.,8.3,15.2));
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function run(now){
    raf=0;
    if(!ok||closed||failed||!visible||document.hidden||!screenW||!screenH)return;
    // The light moves very slowly. 24 fps is enough: parallax is eased.
    if(prev<0||now-prev>=40.5)frame(now);
    if(!reduce())raf=requestAnimationFrame(run);
  }
  function wake(){
    if(ok&&!closed&&!failed&&visible&&!document.hidden&&!raf){
      prev=-1;raf=requestAnimationFrame(run);
    }
  }
  function size(){
    if(!gl||closed||failed)return;
    // client size stays stable while the enclosing pane is transforming.
    const rect=canvas.getBoundingClientRect();
    screenW=Math.round(canvas.clientWidth||rect.width);
    screenH=Math.round(canvas.clientHeight||rect.height);
    if(!screenW||!screenH)return;
    const ratio=Math.min(window.devicePixelRatio||1,1.65,Math.sqrt(1500000/(screenW*screenH)));
    const w=Math.max(1,Math.round(screenW*ratio)),h=Math.max(1,Math.round(screenH*ratio));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(ok)frame(performance.now(),true);
    wake();
  }
  function point(ev){
    if(reduce()||ev.pointerType==='touch') return;
    const r=canvas.getBoundingClientRect();
    if(r.width&&r.height){
      tx=clip((ev.clientX-r.left)/r.width*2-1,-1,1);
      ty=clip(1-(ev.clientY-r.top)/r.height*2,-1,1);wake();
    }
  }
  function leave(){tx=ty=0;wake();}
  function currentMotion(){if(ok)frame(performance.now(),true);wake();}
  function visibility(){if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;}else wake();}
  function lost(e){fail();}
  const effect={
    ready,
    frameCanvas(){
      if(!ok||closed||failed||!screenW||!screenH)return null;
      frame(performance.now(),true);return canvas;
    },
    snapshot(){
      if(!ok||closed||failed||!screenW||!screenH)return null;
      // The synchronous draw and capture avoid a permanent, costly
      // preserveDrawingBuffer on every idle frame.
      try{frame(performance.now(),true);return canvas.toDataURL('image/png');}catch{return null;}
    },
    destroy(){
      if(closed)return;closed=true;if(raf)cancelAnimationFrame(raf);
      if(ro)ro.disconnect();if(io)io.disconnect();
      parent.removeEventListener('pointermove',point);parent.removeEventListener('pointerleave',leave);
      window.removeEventListener('resize',size);document.removeEventListener('visibilitychange',visibility);
      if(mq&&mq.removeEventListener)mq.removeEventListener('change',currentMotion);
      canvas.removeEventListener('webglcontextlost',lost);
      if(img)img.onload=img.onerror=null;
      if(gl&&!gl.isContextLost()){
        if(buf)gl.deleteBuffer(buf);if(art)gl.deleteTexture(art);if(bump)gl.deleteTexture(bump);
        if(program)gl.deleteProgram(program);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      }
      ok=false;settle(false);canvas.dataset.glass='off';
    }
  };
  try{
    canvas.dataset.glass='loading';
    gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,
      premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
    if(!gl){fail();return effect;}
    const shader=(type,source)=>{
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){
        const why=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(why||'Shader');
      }return s;
    };
    program=gl.createProgram();const vs=shader(gl.VERTEX_SHADER,VS),fs=shader(gl.FRAGMENT_SHADER,FS);
    gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
    gl.deleteShader(vs);gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Link');
    gl.useProgram(program);
    for(const name of ['Art','Relief','Size','Cover','Pointer','Time','Pixel','Pitch'])
      loc[name]=gl.getUniformLocation(program,'u'+name);
    attr=gl.getAttribLocation(program,'aPosition');
    // One oversize triangle avoids an interpolation seam through the lamp.
    buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
    gl.activeTexture(gl.TEXTURE1);bump=reliefTexture(gl);gl.uniform1i(loc.Relief,1);
    gl.activeTexture(gl.TEXTURE0);art=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,art);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(loc.Art,0);
    parent.addEventListener('pointermove',point,{passive:true});parent.addEventListener('pointerleave',leave);
    window.addEventListener('resize',size,{passive:true});
    document.addEventListener('visibilitychange',visibility);
    if(mq&&mq.addEventListener)mq.addEventListener('change',currentMotion);
    canvas.addEventListener('webglcontextlost',lost);
    if(window.ResizeObserver){ro=new ResizeObserver(size);ro.observe(canvas);}
    if(window.IntersectionObserver){
      io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(!visible){if(raf)cancelAnimationFrame(raf);raf=0;}else wake();});
      io.observe(canvas);
    }
    size();
    img=new Image();img.decoding='async';img.crossOrigin='anonymous';
    img.onload=()=>{
      if(closed||failed)return;
      try{
        const w=img.naturalWidth,h=img.naturalHeight;artAspect=w/h;
        const low=document.createElement('canvas'),s=Math.min(1,512/Math.max(w,h));
        low.width=Math.max(1,Math.round(w*s));low.height=Math.max(1,Math.round(h*s));
        const ctx=low.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(img,0,0,low.width,low.height);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,art);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,low);
        if(gl.getError()!==gl.NO_ERROR)throw Error('Texture');
        ok=true;size();canvas.dataset.glass='ready';settle(true);
      }catch{fail();}
    };
    img.onerror=fail;img.src=artworkUrl;
  } catch{fail();}
  return effect;
}
