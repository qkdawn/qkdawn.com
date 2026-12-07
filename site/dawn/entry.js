import { mountGlass } from './glass.js';
const page=document.querySelector('#experience'), world=document.querySelector('#world'), veil=document.querySelector('#veil'), glass=document.querySelector('#glass'), frost=document.querySelector('#fracture');
const enter=document.querySelector('#enter'), skip=document.querySelector('#skip');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let painting;
import('./painting.js')
  .then(({mountPainting})=>{painting=mountPainting(document.querySelector('#painting'));})
  .catch(err=>{console.info('Using static artwork fallback:',err.message);document.querySelector('#layer-hint').textContent='日出画面';document.querySelector('#reset').hidden=true;});
let renderer, state='closed', active=0;
const artwork=new URL('./assets/art.jpg',import.meta.url).href;
const backup=new Image(); backup.src=artwork;
function startGlass(){try{renderer=mountGlass(glass,artwork)}catch(e){console.info('Using wired-glass fallback',e.message);glass.hidden=true}}
startGlass();
const mix=(a,b,t)=>a+(b-a)*t, clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
function cells(w,h,x,y){
  const pts=[];const d=Math.min(w,h);
  const add=(px,py)=>{if(!pts.some(([a,b])=>Math.hypot(a-px,b-py)<.04))pts.push([px,py])};
  for(const [ring,count] of [[.065,5],[.19,8],[.39,9]])for(let i=0;i<count;i++){
    const angle=2*Math.PI*(i/count+ring), r=d*ring*(.76+.43*Math.sin(i*31+ring)**2);
    add(clamp(x+Math.cos(angle)*r,1,w-1),clamp(y+Math.sin(angle)*r,1,h-1))
  }
  for(let u=0;u<4;u++)for(let v=0;v<3;v++)if(u===0||u===3||v===0||v===2)add((u+.21)*w/3.5,(v+.13)*h/2.3);
  return pts.map(([a,b],i)=>{
    let poly=[[0,0],[w,0],[w,h],[0,h]];
    for(let j=0;j<pts.length&&poly.length;j++){
      if(i===j)continue;const [c,d]=pts[j],dx=c-a,dy=d-b,mx=(a+c)/2,my=(b+d)/2;
      const f=([p,q])=>(p-mx)*dx+(q-my)*dy;const out=[];
      for(let k=0;k<poly.length;k++){
        const p=poly[k],q=poly[(k+1)%poly.length],fp=f(p),fq=f(q);
        if(fp<=0)out.push(p);
        if((fp<0&&fq>0)||(fp>0&&fq<0)){const t=fp/(fp-fq);out.push([mix(p[0],q[0],t),mix(p[1],q[1],t)])}
      }
      poly=out;
    }
    return {poly,x:a,y:b,i};
  }).filter(o=>o.poly.length>2);
}
function reveal(animate,x,y){
  if(state!=='closed')return;
  state='opening'; veil.inert=true;world.inert=false;
  const token=++active;
  function finish(){
    if(token!==active)return;
    state='open';page.classList.remove('opening');page.classList.add('open');
    renderer?.destroy();renderer=null;
    document.querySelector('#world-title').focus({preventScroll:true});
  }
  if(!animate||reduce.matches){finish();return}
  const w=frost.clientWidth||innerWidth,h=frost.clientHeight||innerHeight;
  const dpr=Math.min(2,devicePixelRatio||1);
  frost.width=Math.round(w*dpr);frost.height=Math.round(h*dpr);
  const snap=document.createElement('canvas');snap.width=frost.width;snap.height=frost.height;
  const sc=snap.getContext('2d');sc.scale(dpr,dpr);
  sc.fillStyle='#586a63';sc.fillRect(0,0,w,h);
  if(backup.naturalWidth){
    const cover=Math.max(w/backup.width,h/backup.height);
    sc.filter='blur(7px) saturate(.7)';sc.drawImage(backup,(w-backup.width*cover)/2,(h-backup.height*cover)/2,backup.width*cover,backup.height*cover);sc.filter='none';
  }
  const frameImage=renderer?.frameCanvas?.();
  if(frameImage){
    sc.drawImage(frameImage,0,0,w,h);
  } else {
    sc.strokeStyle='#1d333b48';sc.lineWidth=.55;sc.beginPath();
    for(let a=0;a<w;a+=6){sc.moveTo(a,0);sc.lineTo(a,h)}
    for(let b=0;b<h;b+=6){sc.moveTo(0,b);sc.lineTo(w,b)}sc.stroke();
  }
  const gr=sc.createRadialGradient(w*.48,h*.44,0,w*.48,h*.44,Math.hypot(w,h)*.64);
  gr.addColorStop(0,'#12252b12');gr.addColorStop(1,'#101b2482');
  sc.fillStyle=gr;sc.fillRect(0,0,w,h);
  const ctx=frost.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);const pieces=cells(w,h,x,y),begin=performance.now();
  page.classList.add('opening');
  function frame(now){
    if(token!==active)return;const s=(now-begin)/920;
    ctx.clearRect(0,0,w,h);
    if(s>=1){finish();return}
    for(const o of pieces){
      const dist=Math.hypot(o.x-x,o.y-y)/Math.hypot(w,h);
      const t=clamp((s-.09-dist*.14)/.77,0,1), v=t*t*(2-t);
      const dx=(o.x-x)*v*.64,dy=(o.y-y)*v*.30+v*v*h*.24;
      ctx.save();ctx.translate(o.x+dx,o.y+dy);ctx.rotate(v*(o.i%2?1:-1)*(.06+.021*(o.i%8)));ctx.scale(1+v*.12,1+v*.12);ctx.translate(-o.x,-o.y);
      ctx.globalAlpha=1-clamp((t-.39)/.61,0,1);
      ctx.beginPath();o.poly.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();
      ctx.save();ctx.clip();ctx.drawImage(snap,0,0,w,h);ctx.restore();
      const flash=clamp((s-dist*.21)/.056,0,1)*(1-t);
      ctx.lineWidth=.55+flash;ctx.strokeStyle='rgba(220,239,225,'+(.15+flash*.62)+')';ctx.stroke();ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
enter.addEventListener('click',e=>reveal(true,e.detail?e.clientX:innerWidth/2,e.detail?e.clientY:innerHeight/2));
skip.addEventListener('click',()=>reveal(false));
veil.addEventListener('click',e=>{if(!e.target.closest('button'))reveal(true,e.clientX,e.clientY)});
document.querySelector('#replay').addEventListener('click',()=>{
  if(state!=='open')return;active++;state='closed';painting?.reset();world.inert=true;veil.inert=false;page.classList.remove('open','opening');glass.hidden=false;startGlass();enter.focus({preventScroll:true});
});
document.querySelector('#reset').addEventListener('click',()=>painting?.reset());
