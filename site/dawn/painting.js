/*
 * The Sun / Solen · a texture atlas is split into five independent indexed
 * meshes. Shared vertices are painted once and deform continuously at each
 * boundary; there is no duplicate sun in a stationary background.
 * Both renderers use the same poses and topology.
 */
const ART = new URL('./assets/art.jpg', import.meta.url).href;
const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
const smooth = (a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const SUN=[.50,.437], RADIUS=[.069,.101];
const coast=[[0,.512],[.035,.491],[.08,.478],[.125,.478],[.165,.502],[.190,.537],[.215,.54],[.243,.574],[.252,.633],[.272,.677],[.30,.706],[.34,.732],[.379,.760],[.43,.764],[.50,.759],[.59,.761],[.66,.751],[.692,.736],[.716,.708],[.741,.654],[.765,.597],[.798,.554],[.83,.521],[.86,.511],[.92,.514],[1,.513]];
function shoreAt(x){let i=1;while(i<coast.length-1&&x>coast[i][0])i++;const [a,b]=coast[i-1],[c,d]=coast[i];return b+(d-b)*(x-a)/(c-a)}
function region(u,v){const sun=Math.hypot((u-SUN[0])/RADIUS[0],(v-SUN[1])/RADIUS[1]);
  if(v>=shoreAt(u))return 'shore';if(v<.517)return sun<1.04?'sun':'rays';
  return Math.abs(u-SUN[0])<.038+.018*(v-.517)/.24?'reflection':'water'}
const presets={
 sun:{label:'太阳',x:.50,y:.437,dx:.118,up:.105,down:.051},
 water:{label:'水面',x:.54,y:.635,dx:.094,up:.032,down:.035},
 rays:{label:'天光',x:.68,y:.24,dx:.055,up:.046,down:.046},
 shore:{label:'岩岸',x:.68,y:.84,dx:.029,up:.022,down:.022}
};
function mesh(nx,ny){
  const n=(nx+1)*(ny+1),uv=new Float32Array(n*2),w=new Float32Array(n*7);
  const lists={rays:[],sun:[],water:[],reflection:[],shore:[]};
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny,k=j*(nx+1)+i,l=k*7;uv[k*2]=u;uv[k*2+1]=v;
    const edge=smooth(0,.085,u)*smooth(0,.085,1-u)*smooth(0,.105,v)*smooth(0,.105,1-v);
    const co=shoreAt(u),land=smooth(co-.025,co+.08,v), horizon=.515;
    const rd=Math.hypot((u-SUN[0])/RADIUS[0],(v-SUN[1])/RADIUS[1]);
    const sea=smooth(horizon-.018,horizon+.071,v)*(1-smooth(co-.075,co+.012,v));
    w[l]=(1-smooth(1.04,4.2,rd))*(1-smooth(.52,.625,v))*(1-land)*edge;
    w[l+1]=(1-smooth(.47,.555,v))*smooth(.98,2.10,rd)*edge;
    w[l+2]=sea*edge; w[l+3]=land*edge;
    w[l+4]=Math.exp(-Math.pow((u-SUN[0])/.095,2))*sea*edge;
    w[l+5]=Math.exp(-Math.pow((u-SUN[0])/.18,2))*sea*edge;
    w[l+6]=smooth(.51,.61,v);
  }
  const tri=(a,b,c)=>{const u=(uv[2*a]+uv[2*b]+uv[2*c])/3,v=(uv[2*a+1]+uv[2*b+1]+uv[2*c+1])/3;lists[region(u,v)].push(a,b,c)};
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;tri(a,a+1,b);tri(a+1,b+1,b)}
  return {n,uv,w,lists:Object.fromEntries(Object.entries(lists).map(([k,a])=>[k,new Uint16Array(a)]))};
}
function warp(m,xy,p,pulse,t){
  const {n,uv,w}=m,{sun,water,rays,shore}=p;
  for(let i=0;i<n;i++){
    const j=i*2,l=i*7,u=uv[j],v=uv[j+1],ws=w[l],wr=w[l+1],ww=w[l+2],wk=w[l+3],refl=w[l+4],surf=w[l+5];
    const wob=pulse?Math.sin((v-.51)*91-t*6+u*11)*surf*pulse:0;
    xy[j]=u+sun.x*ws+rays.x*wr+water.x*ww+shore.x*wk+sun.x*.63*refl+wob*.0057;
    xy[j+1]=v+sun.y*ws*(1-w[l+6]*.40)+rays.y*wr+water.y*ww+shore.y*wk+sun.y*.12*refl+wob*.0016;
  }
}
function glRenderer(canvas,img){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});if(!gl)return null;
  const sh=(kind,source)=>{const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
  const vs=sh(gl.VERTEX_SHADER,'attribute vec2 aPos; attribute vec2 aUv; uniform vec4 uFrame; varying vec2 vUv; void main(){vec2 p=uFrame.xy+aPos*uFrame.zw;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);vUv=aUv;}');
  const fs=sh(gl.FRAGMENT_SHADER,'precision mediump float; varying vec2 vUv; uniform sampler2D uArt; void main(){gl_FragColor=texture2D(uArt,vUv);}');
  const pr=gl.createProgram();gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);gl.deleteShader(vs);gl.deleteShader(fs);
  const m=mesh(105,68),pos=new Float32Array(m.uv.length),buffers=[];
  function buf(target,data,usage){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,usage);buffers.push(b);return b}
  function attr(name,data,usage){const b=buf(gl.ARRAY_BUFFER,data,usage),loc=gl.getAttribLocation(pr,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);return b}
  const pbuf=attr('aPos',m.uv,gl.DYNAMIC_DRAW);attr('aUv',m.uv,gl.STATIC_DRAW);
  const parts=Object.entries(m.lists).map(([name,idx])=>({name,n:idx.length,b:buf(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW)}));
  const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
  for(const [p,x] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,x);
  gl.uniform1i(gl.getUniformLocation(pr,'uArt'),0);const frame=gl.getUniformLocation(pr,'uFrame');
  return {kind:'webgl',draw(f,pose,pulse,t){
    if(gl.isContextLost())return;warp(m,pos,pose,pulse,t);gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform4f(frame,f.x/f.viewW,f.y/f.viewH,f.w/f.viewW,f.h/f.viewH);gl.bindBuffer(gl.ARRAY_BUFFER,pbuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,pos);
    for(const part of parts){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.b);gl.drawElements(gl.TRIANGLES,part.n,gl.UNSIGNED_SHORT,0)}
  },dispose(){for(const b of buffers)gl.deleteBuffer(b);gl.deleteTexture(tex);gl.deleteProgram(pr)}};
}
function cpuRenderer(canvas,img){
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return null;
  const m=mesh(35,23),xy=new Float32Array(m.uv.length),{uv}=m,iw=img.naturalWidth,ih=img.naturalHeight;
  return {kind:'canvas2d',draw(f,pose,pulse,t){
    const sx=canvas.width/f.viewW,sy=canvas.height/f.viewH,K=(v)=>v*2;
    if(!pulse&&Object.values(pose).every(o=>Math.abs(o.x)+Math.abs(o.y)<.00001)){ctx.setTransform(sx,0,0,sy,0,0);ctx.drawImage(img,f.x,f.y,f.w,f.h);return}
    warp(m,xy,pose,pulse,t);
    for(const ar of Object.values(m.lists))for(let j=0;j<ar.length;j+=3){
      const A=K(ar[j]),B=K(ar[j+1]),C=K(ar[j+2]);const xx=z=>(f.x+f.w*xy[z])*sx,yy=z=>(f.y+f.h*xy[z+1])*sy;
      const ax=xx(A),ay=yy(A),bx=xx(B),by=yy(B),cx=xx(C),cy=yy(C),lx=Math.min(ax,bx,cx),rx=Math.max(ax,bx,cx),ty=Math.min(ay,by,cy),dy=Math.max(ay,by,cy);
      if(rx<0||dy<0||lx>canvas.width||ty>canvas.height)continue;
      const au=uv[A]*iw,av=uv[A+1]*ih,bu=uv[B]*iw,bv=uv[B+1]*ih,cu=uv[C]*iw,cv=uv[C+1]*ih;
      const x1=bu-au,y1=bv-av,x2=cu-au,y2=cv-av,d=x1*y2-x2*y1;
      const a=((bx-ax)*y2-(cx-ax)*y1)/d,c=((cx-ax)*x1-(bx-ax)*x2)/d,b=((by-ay)*y2-(cy-ay)*y1)/d,e=((cy-ay)*x1-(by-ay)*x2)/d;
      const hx=(ax+bx+cx)/3,hy=(ay+by+cy)/3,ex=(x,h)=>x+Math.sign(x-h)*.55;
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.beginPath();ctx.moveTo(ex(ax,hx),ex(ay,hy));ctx.lineTo(ex(bx,hx),ex(by,hy));ctx.lineTo(ex(cx,hx),ex(cy,hy));ctx.closePath();ctx.clip();
      ctx.setTransform(a,b,c,e,ax-a*au-c*av,ay-b*au-e*av);const L=Math.max(0,Math.floor(Math.min(au,bu,cu))-3),T=Math.max(0,Math.floor(Math.min(av,bv,cv))-3),W=Math.min(iw,Math.ceil(Math.max(au,bu,cu))+3)-L,H=Math.min(ih,Math.ceil(Math.max(av,bv,cv))+3)-T;
      ctx.drawImage(img,L,T,W,H,L,T,W,H);ctx.restore();
    }
  },dispose(){}};
}
export function mountPainting(stage){
  let dead=false,raf=0,renderer=null,canvas=null,gesture=null,fall=0,last=0,view=null;
  const media=matchMedia('(prefers-reduced-motion: reduce)'),img=new Image(),bag=[],buttons={},pose=Object.fromEntries(Object.keys(presets).map(k=>[k,{x:0,y:0}]));
  const on=(el,ev,fn,opt)=>{el.addEventListener(ev,fn,opt);bag.push(()=>el.removeEventListener(ev,fn,opt))};
  const css=document.createElement('style');css.textContent='.munch-layer-hit{position:absolute;z-index:1;transform:translate(-50%,-50%);width:2.75rem;height:2.75rem;color:transparent;background:transparent;border:0;border-radius:50%;pointer-events:none;padding:0;} .munch-layer-hit:focus-visible{outline:1px solid #fff8ca;box-shadow:0 0 0 4px #20262262;} .munch-layer-hit:focus-visible:after{content:attr(data-label);position:absolute;left:50%;top:calc(100% + .45rem);transform:translateX(-50%);background:#242a29e8;color:#fff5db;padding:.32rem .55rem;border-radius:2px;white-space:nowrap;font:12px/1.4 sans-serif;}';stage.appendChild(css);
  const frame=()=>{const r=stage.getBoundingClientRect(),a=img.naturalWidth?img.naturalWidth/img.naturalHeight:1.72,k=Math.max(r.width/a,r.height);return {x:(r.width-k*a)/2,y:(r.height-k)/2,w:k*a,h:k,viewW:r.width,viewH:r.height,left:r.left,top:r.top}};
  const positionButtons=f=>{for(const [k,b] of Object.entries(buttons)){const p=presets[k],v=pose[k],x=f.x+(p.x+v.x)*f.w,y=f.y+(p.y+v.y)*f.h;b.style.left=clamp(x,25,Math.max(25,f.viewW-25))+'px';b.style.top=clamp(y,25,Math.max(25,f.viewH-25))+'px'}};
  function draw(now=performance.now()){
    raf=0;if(dead||!renderer)return;const f=view||frame();if(!f.viewW||!f.viewH)return;
    const pulse=media.matches?0:clamp((fall-now)/850,0,1);
    if(renderer.kind!=='canvas2d'||!pulse||now-last>36){renderer.draw(f,pose,pulse,now/1000);last=now}
    positionButtons(f);if(pulse&&!dead)raf=requestAnimationFrame(draw);
  }
  function queue(){if(!dead&&!raf)raf=requestAnimationFrame(draw)}
  function size(){view=frame();if(canvas&&view.viewW&&view.viewH){const d=Math.min(devicePixelRatio||1,1.7,Math.sqrt((renderer?.kind==='canvas2d'?1200000:2800000)/(view.viewW*view.viewH)));canvas.width=Math.max(1,Math.round(view.viewW*d));canvas.height=Math.max(1,Math.round(view.viewH*d));}positionButtons(view);queue()}
  function set(k,x,y){const p=presets[k];pose[k].x=clamp(x,-p.dx,p.dx);pose[k].y=clamp(y,-p.up,p.down);if(k==='water'&&!media.matches)fall=performance.now()+700;stage.dataset[k+'X']=pose[k].x.toFixed(5);stage.dataset[k+'Y']=pose[k].y.toFixed(5);queue()}
  for(const [k,p] of Object.entries(presets)){
    const b=document.createElement('button');b.type='button';b.className='munch-layer-hit';b.dataset.label=p.label;b.setAttribute('aria-label',p.label+'：方向键移动，Home 复位');b.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Home');stage.appendChild(b);buttons[k]=b;
    on(b,'keydown',e=>{const dd=e.shiftKey?.026:.009,delta={ArrowLeft:[-dd,0],ArrowRight:[dd,0],ArrowUp:[0,-dd],ArrowDown:[0,dd]};if(e.key==='Home'){e.preventDefault();set(k,0,0)}else if(delta[e.key]){e.preventDefault();set(k,pose[k].x+delta[e.key][0],pose[k].y+delta[e.key][1])}});
  }
  const uvOf=e=>{const f=view||frame();return [(e.clientX-f.left-f.x)/f.w,(e.clientY-f.top-f.y)/f.h]};
  function pick(u,v){if(Math.hypot((u-SUN[0]-pose.sun.x)/(RADIUS[0]*1.42),(v-SUN[1]-pose.sun.y)/(RADIUS[1]*1.25))<1)return 'sun';const q=region(u,v);return q==='reflection'||q==='sun'?'water':q}
  on(stage,'pointerdown',e=>{if(!renderer||gesture||e.button!==0||e.isPrimary===false)return;const [u,v]=uvOf(e),k=pick(u,v);gesture={id:e.pointerId,u,v,k,x:pose[k].x,y:pose[k].y};stage.style.cursor='grabbing';stage.dataset.activeLayer=k;try{stage.setPointerCapture(e.pointerId)}catch{}e.preventDefault()});
  on(stage,'pointermove',e=>{if(!renderer)return;const [u,v]=uvOf(e);if(!gesture){stage.style.cursor='grab';return}if(e.pointerId!==gesture.id)return;set(gesture.k,gesture.x+u-gesture.u,gesture.y+v-gesture.v)});
  const up=e=>{if(!gesture||e.pointerId!==gesture.id)return;const id=gesture.id;gesture=null;stage.style.cursor='grab';delete stage.dataset.activeLayer;if(stage.hasPointerCapture?.(id))stage.releasePointerCapture(id)};
  on(stage,'pointerup',up);on(stage,'pointercancel',up);on(stage,'lostpointercapture',up);
  const newCanvas=()=>{const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block';stage.insertBefore(c,stage.firstChild);return c};
  function fallback(){if(dead)return;const old=canvas;canvas=newCanvas();old?.remove();renderer=cpuRenderer(canvas,img);if(renderer){stage.dataset.paintingRenderer=renderer.kind;stage.dataset.paintingReady='true';size()}}
  img.onload=()=>{if(dead)return;canvas=newCanvas();try{renderer=glRenderer(canvas,img)}catch{}if(!renderer){fallback();return}on(canvas,'webglcontextlost',e=>{e.preventDefault();fallback()});stage.dataset.paintingReady='true';stage.dataset.paintingRenderer=renderer.kind;size()};
  img.onerror=()=>{if(!dead)stage.dataset.paintingReady='error'};img.src=ART;
  const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(size):null;ro?.observe(stage);on(window,'resize',size);size();
  return {reset(){gesture=null;fall=0;for(const k in pose){pose[k].x=pose[k].y=0;stage.dataset[k+'X']=stage.dataset[k+'Y']='0'}delete stage.dataset.activeLayer;stage.style.cursor='grab';queue()},destroy(){dead=true;img.onload=img.onerror=null;if(raf)cancelAnimationFrame(raf);ro?.disconnect();for(const fn of bag)fn();renderer?.dispose();canvas?.remove();css.remove();for(const b of Object.values(buttons))b.remove();stage.style.cursor='';delete stage.dataset.paintingReady;delete stage.dataset.paintingRenderer}};
}
