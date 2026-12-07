// Two nested domain warps, based on the techniques documented by Hankz
// (shader02.hkz404.com/lessons/fluid-jade-nebula/) and Inigo Quilez
// (iquilezles.org/articles/warp/warp.htm). This field does not use an image.
export const PANE_TRACK=.27;
export const jadeFragment=`#version 300 es
precision highp float;
in vec2 v;
out vec4 color;
uniform vec2 atlas;
uniform float clock,extent;
#ifdef DIRECT_JADE
uniform sampler2D depthField;
uniform vec2 screenFit;
uniform vec3 viewEye;
uniform float viewportAspect;
vec2 exposedUV(){
 float ar=viewportAspect;
 vec3 front=normalize(vec3(viewEye.xy*${PANE_TRACK},0.)-viewEye);
 vec3 right=normalize(cross(front,vec3(0.,1.,0.)));
 vec3 up=cross(right,front);
 vec2 screen=vec2((v.x-.5)*min(ar,3.4),.5-v.y);
 vec3 ray=normalize(front+(right*screen.x+up*screen.y)*.94);
 vec3 hit=viewEye-ray*(viewEye.z/ray.z);
 vec2 flip=vec2(1.,-1.);
 vec2 viewportScale=vec2(ar,1.)*(.94*2.44);
 vec2 flatUV=hit.xy*flip/viewportScale;
 vec2 offset=ray.xy*flip/(-ray.z*viewportScale);
 vec2 centre=vec2(mix(.624,.506,smoothstep(.58,1.36,ar))-.5,0.);
 vec2 scatterUV=.5+(centre+(flatUV+offset*.26)*screenFit)/extent;
 float distance=textureLod(depthField,scatterUV,2.).a;
 return .5+(centre+(flatUV+offset*(.14+.49*distance))*screenFit)/extent;
}
#endif
const mat2 turn=mat2(.8,.6,-.6,.8);

float hash(vec2 p) {
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1137,.1379));
 a+=dot(a,a.yzx+19.19);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p) {
 vec2 i=floor(p),w=fract(p);
 w=w*w*w*(w*(6.*w-15.)+10.);
 return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),
            mix(hash(i+vec2(0,1)),hash(i+1.),w.x),w.y);
}
float strata(vec2 p,int layers){
 float sum=0.,decay=1.,energy=0.;
 for(int i=0;i<6;i++){
  if(i>=layers)break;
  sum+=decay*noise(p);energy+=decay;
  p=turn*p*2.018+vec2(5.31,9.27);
  decay*=.49;
 }
 return sum/energy;
}
// Gradient of the quintic interpolation, carried through each rotated octave.
vec3 heightSample(vec2 p){
 vec3 sum=vec3(0.);
 float amplitude=1.,weight=0.;
 mat2 basis=mat2(1.);
 const mat2 stepRot=mat2(.8,.6,-.6,.8)*2.018;
 for(int j=0;j<6;j++){
  vec2 i=floor(p),f=fract(p);
  vec2 u=f*f*f*(f*(f*6.-15.)+10.);
  vec2 g=30.*f*f*(f-1.)*(f-1.);
  float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+1.);
  float sampleValue=mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
  vec2 sampleGradient=g*vec2(mix(b-a,d-c,u.y),mix(c-a,d-b,u.x));
  float soften=j==5?.40:j==4?.77:1.;
  sum+=amplitude*vec3(sampleValue,transpose(basis)*sampleGradient*soften);
  weight+=amplitude;
  amplitude*=.49; basis=stepRot*basis; p=stepRot*p+vec2(5.31,9.27);
 }
 return sum/weight;
}
vec3 displayTone(vec3 rgb){
 // Filmic highlight compression, then encode the monitor-facing color.
 rgb=max(rgb,0.);
 vec3 mapped=(rgb*(2.51*rgb+.03))/(rgb*(2.43*rgb+.59)+.14);
 return pow(clamp(mapped,0.,1.),vec3(1./2.2));
}
float softVein(float distance,float sharpness,float derivativeWidth){
 float g=max(1./sharpness,derivativeWidth*.63);
 return exp(-distance/g);
}
void main(){
 #ifdef DIRECT_JADE
 vec2 sampleUV=exposedUV();
 #else
 vec2 sampleUV=vec2(v.x,1.-v.y);
 #endif
 vec2 st=(sampleUV-.5)*vec2(atlas.x/atlas.y,1.);
 vec2 p=st*(3.42*extent)+vec2(7.13,4.51);
 float t=clock*.255;
 vec2 bends=vec2(.88*p.y+.26*p.x,1.06*p.x-.32*p.y);
 p+=.182*(sin(bends+vec2(t*.86,-t*.72))-sin(bends));
 vec2 drift=vec2(sin(t*.71),cos(t*.53))*.33;
 vec2 q=vec2(strata(p+drift*.65,4),strata(p+vec2(7.9,1.22)-drift*.53,4));
 vec2 shear=vec2(q.x-q.y,q.x+q.y-1.)*.7071;
 vec2 first=p+shear*2.62+(q-.5)*1.03;
 vec2 r=vec2(strata(first+vec2(2.42,5.18)+drift*.91,4),
             strata(first+vec2(8.9,2.12)-drift*.88,4));
 vec2 swirl=p+(r-.5)*3.54+shear*.45+drift*.23;
 vec3 heightfield=heightSample(swirl);
 float f=heightfield.x;

 // The jade is mixed as light, not directly as display colors.
 vec3 ink=vec3(.0025,.010,.012),deep=vec3(.0065,.046,.045);
 vec3 green=vec3(.017,.208,.168),translucent=vec3(.104,.507,.395),milk=vec3(.64,.79,.715);
 float veins=smoothstep(.18,.82,f);
 float body=veins*.68+q.x*.42;
 vec3 stone=mix(ink,deep,smoothstep(.19,.53,f));
 stone=mix(stone,green,smoothstep(.25,.71,body));
 float silk=smoothstep(.36,.79,r.x)*smoothstep(.25,.76,f);
 stone=mix(stone,translucent,silk*.93);
 float pale=smoothstep(.49,.86,r.x*.49+f*.63)*smoothstep(.32,.78,q.y);
 stone=mix(stone,milk,pale*.42);
 stone=mix(ink,stone,mix(.27,1.,smoothstep(.18,.56,r.y)));

 // Use the continuous field gradient rather than re-running the noise tree twice.
 vec3 N=normalize(vec3(-heightfield.yz*.403,1.));
 vec3 L=normalize(vec3(-.57+.072*sin(t*.76),-.53,.79));
 vec3 H=normalize(L+vec3(0.,0.,1.));
 float diffuse=max(dot(N,L),0.);
 float nh=max(dot(N,H),0.);
 float gloss=pow(nh,55.);
 float brightRim=pow(max(dot(N,normalize(vec3(.42,.43,1.7))),0.),24.);
 stone*= (.39+.85*diffuse)*(.42+.58*smoothstep(.11,.76,f));
 stone+=mix(milk,vec3(.96),.55)*gloss*.29+translucent*brightRim*.066;

 // Narrow contour cores with an antialiased falloff and a darker bevel.
 float ridgeA=fract(r.y*2.08+f*1.24+.13)-.5;
 float ridgeB=fract(r.x*1.58-q.y*1.12+.37)-.5;
 float a=abs(ridgeA),b=abs(ridgeB);
 float aa=clamp(fwidth(ridgeA),.003,.052),bb=clamp(fwidth(ridgeB),.003,.040);
 float main=softVein(a,82./(.72+q.x*.54),aa)*smoothstep(.23,.67,f);
 float thread=softVein(b,123.,bb)*smoothstep(.46,.78,r.x)*.56;
 float foil=min(1.,main+thread);
 float flake=.79+.33*noise(swirl*31.);
 float travelling=pow(.5+.5*sin(t*1.54+f*10.+r.y*8.2),5.);
 vec3 warmth=vec3(.94,.57,.115),shine=vec3(1.29,1.07,.54);
 vec3 metal=warmth*(.31+.96*diffuse+1.15*pow(nh,26.))*flake+shine*gloss*(1.04+.17*travelling);
 float foilShadow=exp(-abs(a-.021)*83.)*smoothstep(.28,.71,f);
 stone*=1.-foilShadow*.26;
 stone=mix(stone,metal,min(.95,foil*.93));
 stone+=shine*pow(main,3.)*(.105+.36*gloss);
 stone=displayTone(stone);
 stone*=1.-.045*smoothstep(.39,1.55,length(st));
 stone+=(hash(gl_FragCoord.xy)-.5)/255.;
 float recession=mix(.64,.32,smoothstep(.24,.73,q.x*.52+r.y*.48));
 recession-=foil*.29+pale*.10;
 #ifdef DIRECT_JADE
 color=vec4(stone,1.);
 #else
 color=vec4(stone,recession);
 #endif
}`;
