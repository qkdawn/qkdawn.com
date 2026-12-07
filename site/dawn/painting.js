/**
 * Solen — independently composited painted rasters.
 * The backdrop has been repaired beneath the disc, its near rays, the reflection, and surface;
 * it has no second sun. Positions and angles never deform any image pixels.
 */
const W = 3568, H = 2074;
const url = (name) => new URL('./assets/art-' + name + '.webp', import.meta.url).href;
const geometry = {
  water:      { box: [999, 1255, 1629, 357], center: [.50, .685] },
  reflection: { box: [1573, 1032, 496, 580] },
  sun:        { box: [1011, 143, 1558, 1406], center: [.502, .420], pivot: [50, 51.8] },
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const css = `
.dawn-plate,.dawn-sheet{pointer-events:none;position:absolute;margin:0;padding:0;user-select:none}
.dawn-plate{overflow:hidden;isolation:isolate}
.dawn-base,.dawn-texture{display:block;width:100%;height:100%;position:absolute;inset:0;pointer-events:none;user-select:none}
.dawn-layer-focus{position:absolute;z-index:1;pointer-events:none;transform:translate(-50%,-50%);width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:transparent}
.dawn-layer-focus:focus-visible{outline:1px solid #fff7da;box-shadow:0 0 0 3px #1e2b3366}
.dawn-layer-focus:focus-visible::after{content:attr(data-tip);position:absolute;left:50%;top:calc(100% + .5rem);transform:translateX(-50%);padding:.32rem .5rem;border-radius:2px;background:#293237ed;color:#fff3d1;white-space:nowrap;font:12px/1.4 sans-serif}
@keyframes dawnSunTurn{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
@keyframes dawnWaterDrift{0%,100%{transform:translateX(0)}37%{transform:translateX(.46%)}69%{transform:translateX(-.37%)}}
@keyframes dawnReflectionLight{0%,100%{opacity:0;transform:translateX(-4%)}52%{opacity:.22;transform:translateX(4%)}}
.dawn-sun .dawn-texture{animation:dawnSunTurn 58s linear infinite paused}
.dawn-water .dawn-texture{animation:dawnWaterDrift 10.5s ease-in-out infinite paused}
.dawn-glint{position:absolute;inset:53% 12% 14%;background:radial-gradient(ellipse,#fffae8a9 0%,#fff6d249 29%,transparent 70%);pointer-events:none;opacity:0;animation:dawnReflectionLight 6.8s ease-in-out infinite paused}
.dawn-plate[data-moving] .dawn-texture,.dawn-plate[data-moving] .dawn-glint{animation-play-state:running}
.dawn-plate[data-held] .dawn-texture,.dawn-plate[data-held] .dawn-glint{animation-play-state:paused}
@media(prefers-reduced-motion:reduce){.dawn-plate .dawn-texture,.dawn-plate .dawn-glint{animation:none!important}}
`;
function image(src, priority) {
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.fetchPriority = priority;
  img.src = src;
  return img;
}
function decoded(img) {
  if (img.decode) return img.decode();
  if (img.complete) return img.naturalWidth ? Promise.resolve() : Promise.reject();
  return new Promise((resolve, reject) => {
    img.addEventListener('load', resolve, {once:true});
    img.addEventListener('error', reject, {once:true});
  });
}

export function mountPainting(stage) {
  let disposed = false, loaded = false, visible = true, gesture = null, frame;
  let sunY = 0, waterX = 0;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const sheet = document.createElement('div');
  sheet.className = 'dawn-plate';
  sheet.setAttribute('aria-hidden','true');
  const rules = document.createElement('style');
  rules.textContent = css;
  const watchers = [], textures = {}, hitButtons = {};
  const on = (node, type, f, options) => {
    node.addEventListener(type, f, options);
    watchers.push(() => node.removeEventListener(type, f, options));
  };
  function motion() {
    sheet.toggleAttribute('data-moving', visible && !document.hidden && !media.matches);
    sheet.toggleAttribute('data-held', !!gesture);
  }
  function geometryForStage() {
    const r = stage.getBoundingClientRect(), scale = Math.max(r.width/W, r.height/H);
    const w = W*scale, h = H*scale;
    return {r, w, h, x:(r.width-w)/2, y:(r.height-h)/2};
  }
  function translate() {
    if (!loaded || !frame) return;
    const {w,h,x,y,r} = frame;
    textures.sun.style.transform = 'translate3d(0,' + (sunY*h) + 'px,0)';
    textures.water.style.transform = 'translate3d(' + (waterX*w) + 'px,0,0)';
    textures.reflection.style.transform = 'translate3d(' + (waterX*w*.46) + 'px,' + (sunY*h*-.07) + 'px,0)';
    for (const layer of ['sun','water']) {
      const [u,v] = geometry[layer].center;
      const b = hitButtons[layer];
      b.style.left = clamp(x+(u+(layer==='water'?waterX:0))*w,22,r.width-22) + 'px';
      b.style.top = clamp(y+(v+(layer==='sun'?sunY:0))*h,22,r.height-22) + 'px';
    }
  }
  function size() {
    if (disposed) return;
    frame = geometryForStage();
    const {x,y,w,h} = frame;
    Object.assign(sheet.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    translate();
  }
  function setPose(nextSun,nextWater) {
    sunY = clamp(nextSun,-.169,.081);
    waterX = clamp(nextWater,-.032,.032);
    stage.dataset.sunX = stage.dataset.waterY = '0';
    stage.dataset.sunY = sunY.toFixed(5);
    stage.dataset.waterX = waterX.toFixed(5);
    translate();
  }
  function layerAt(e) {
    if (!frame) return null;
    const {r,x,y,w,h}=frame;
    const u=(e.clientX-r.left-x)/w, v=(e.clientY-r.top-y)/h;
    const dSun = v-.420-sunY;
    if (Math.hypot((u-.502)/.079,dSun/.135)<1
        || (v<.540 && Math.hypot((u-.502)/.174,dSun/.235)<1)) return {layer:'sun',u,v};
    if (v>.543 && v<.759 && u>.265 && u<.75 && Math.abs(u-.5)<.247-Math.max(0,v-.66)*.5) {
      return {layer:'water',u,v};
    }
    return {layer:null,u,v};
  }
  function stopGesture() {
    if (gesture && stage.hasPointerCapture?.(gesture.id)) stage.releasePointerCapture(gesture.id);
    gesture=null;
    delete stage.dataset.activeLayer;
    stage.style.cursor='';
    motion();
  }
  on(stage,'pointerdown',e=>{
    if (!loaded || gesture || e.button!==0 || e.isPrimary===false) return;
    const hit=layerAt(e);
    if (!hit?.layer) return;
    gesture={id:e.pointerId,...hit,sunY,waterX};
    stage.dataset.activeLayer=hit.layer;
    stage.style.cursor='grabbing';
    motion();
    try {stage.setPointerCapture(e.pointerId);} catch {}
    e.preventDefault();
  });
  on(stage,'pointermove',e=>{
    if (!loaded) return;
    const hit=layerAt(e);
    if (!gesture) {stage.style.cursor=hit?.layer?'grab':'';return;}
    if (e.pointerId!==gesture.id || !hit) return;
    if (gesture.layer==='sun') setPose(gesture.sunY+hit.v-gesture.v,waterX);
    else setPose(sunY,gesture.waterX+hit.u-gesture.u);
  });
  const pointerEnd=e=>{if(e.pointerId===gesture?.id) stopGesture();};
  on(stage,'pointerup',pointerEnd);
  on(stage,'pointercancel',pointerEnd);
  on(stage,'lostpointercapture',pointerEnd);
  on(stage,'pointerleave',()=>{if(!gesture)stage.style.cursor='';});

  function addKeyboard(layer,label,axis) {
    const b=document.createElement('button');
    b.type='button'; b.className='dawn-layer-focus'; b.dataset.tip=label+' · '+axis+'键';
    b.setAttribute('aria-label',label+'：'+axis+'键移动，Home 复原');
    b.setAttribute('aria-keyshortcuts',layer==='sun'?'ArrowUp ArrowDown Home':'ArrowLeft ArrowRight Home');
    on(b,'keydown',e=>{
      const step=e.shiftKey?.026:.009;
      if(e.key==='Home'){
        layer==='sun'?setPose(0,waterX):setPose(sunY,0);
      }else if(layer==='sun'&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
        setPose(sunY+(e.key==='ArrowUp'?-step:step),waterX);
      }else if(layer==='water'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
        setPose(sunY,waterX+(e.key==='ArrowLeft'?-step:step));
      }else return;
      e.preventDefault();
    });
    hitButtons[layer]=b;
  }
  addKeyboard('sun','太阳','上下方向');
  addKeyboard('water','水面','左右方向');
  const observe = typeof ResizeObserver==='undefined'?null:new ResizeObserver(size);
  observe?.observe(stage);
  on(window,'resize',size);
  on(document,'visibilitychange',motion);
  if(media.addEventListener)on(media,'change',motion);
  const exposure = typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    motion();
  });
  exposure?.observe(stage);

  const back = image(url('plate'),'high');
  back.className='dawn-base';
  sheet.append(back);
  const files=[back];
  for(const [key,part] of Object.entries(geometry)){
    const carrier=document.createElement('div');
    carrier.className='dawn-sheet dawn-'+key;
    carrier.dataset.layer=key;
    const [x,y,w,h]=part.box;
    Object.assign(carrier.style,{left:x/W*100+'%',top:y/H*100+'%',width:w/W*100+'%',height:h/H*100+'%'});
    const pic=image(url(key),key==='sun'?'high':'auto');pic.className='dawn-texture';
    if(part.pivot)pic.style.transformOrigin=part.pivot.join('% ')+'%';
    carrier.append(pic);
    if(key==='reflection'){
      const glint=document.createElement('i');
      glint.className='dawn-glint';carrier.append(glint);
    }
    sheet.append(carrier);
    textures[key]=carrier;
    files.push(pic);
  }
  stage.dataset.paintingReady='loading';
  Promise.all(files.map(decoded)).then(()=>{
    if(disposed)return;
    loaded=true;
    size();
    setPose(sunY,waterX);
    motion();
    stage.append(rules,sheet,...Object.values(hitButtons));
    stage.dataset.paintingRenderer='rigid-raster-layers';
    stage.dataset.paintingReady='true';
  }).catch(()=>{
    if(disposed)return;
    // The small entry placeholder is never covered by a broken or blank asset.
    const full=image(new URL('./assets/art.jpg',import.meta.url).href,'auto');
    full.className='dawn-base';
    decoded(full).then(()=>{
      if(disposed)return;
      sheet.replaceChildren(full);size();stage.append(rules,sheet);
      stage.dataset.paintingReady='static';
    }).catch(()=>{if(!disposed)stage.dataset.paintingReady='error';});
  });
  return {
    reset() {
      stopGesture();
      setPose(0,0);
      for(const animation of sheet.getAnimations?.({subtree:true})??[]) animation.currentTime=0;
    },
    destroy() {
      disposed=true;
      stopGesture();
      for(const undo of watchers)undo();
      observe?.disconnect();exposure?.disconnect();
      rules.remove();sheet.remove();
      for(const hit of Object.values(hitButtons)) hit.remove();
      delete stage.dataset.paintingReady;delete stage.dataset.paintingRenderer;
    },
  };
}
