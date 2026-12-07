// Two nested domain warps, based on the techniques documented by Hankz
// (shader02.hkz404.com/lessons/fluid-jade-nebula/) and Inigo Quilez
// (iquilezles.org/articles/warp/warp.htm). This field does not use an image.
export const jadeFragment=`#version 300 es
precision highp float;
in vec2 v;
out vec4 color;
uniform vec2 atlas;
uniform float clock,extent;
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
float fb(vec2 p) {
 float sum=0.,a=.53;
 for(int i=0;i<5;i++){
  sum+=a*noise(p);
  p=turn*p*2.04+vec2(5.31,9.27);
  a*=.477;
 }
 return sum;
}
float line(float d,float w,float aa){
 return 1.-smoothstep(w,w+aa,abs(d));
}
void main(){
 vec2 st=(vec2(v.x,1.-v.y)-.5)*vec2(atlas.x/atlas.y,1.);
 vec2 p=st*(4.3*extent)+vec2(7.13,4.51);
 float t=clock*.075;
 vec2 drift=vec2(sin(t*.71),cos(t*.53))*.33;
 vec2 q=vec2(fb(p+drift*.65),fb(p+vec2(7.9,1.22)-drift*.53));
 vec2 phase=vec2(q.x-q.y,q.x+q.y-1.)*.7071;
 vec2 r=vec2(fb(p+phase*3.23+vec2(2.42,5.18)+drift*.91),
             fb(p+phase*3.23+vec2(8.9,2.12)-drift*.88));
 vec2 swirl=p+(r-.5)*4.8+phase*.95;
 float f=fb(swirl+drift*.23);
 float crest=r.y*1.57+f*.54+q.x*.29;
 float coarse=clamp(f*.63+q.x*.43,0.,1.);
 vec3 black=vec3(.012,.073,.072),deep=vec3(.028,.237,.214);
 vec3 jade=vec3(.034,.56,.49),mint=vec3(.62,.918,.818);
 vec3 stone=mix(black,deep,smoothstep(.27,.47,coarse));
 stone=mix(stone,jade,smoothstep(.40,.73,coarse)*smoothstep(.24,.60,r.x));
 float ribbons=.5+.5*cos(26.*(f*.70+r.x*.47+q.y*.27));
 float pale=pow(ribbons,3.0)*smoothstep(.46,.70,r.y)*smoothstep(.28,.68,f);
 stone=mix(stone,mint,pale*.89);
 stone*=.79+.25*smoothstep(.18,.82,q.y+r.x*.27);

 // Different contour families: long foil strands and broken warm hairlines.
 float edgeA=fract(crest*2.30+.13)-.5;
 float edgeB=fract((f*.73+r.x*.89)*2.73+.31)-.5;
 float activeA=smoothstep(.34,.63,q.y)*smoothstep(.25,.52,r.x);
 float activeB=smoothstep(.49,.74,q.x)*smoothstep(.38,.63,f);
 float aaA=clamp(fwidth(edgeA)*.46,.012,.062);
 float aaB=clamp(fwidth(edgeB)*.57,.013,.085);
 float foilA=line(edgeA,.044+.022*r.x,aaA)*activeA;
 float foilB=line(edgeB,.028,aaB)*activeB*.62;
 float foil=clamp(max(foilA,foilB),0.,1.);

 // Screen derivatives recover a surface normal without more field evaluations.
 float height=f*.65+r.x*.26+pale*.047+foil*.019;
 vec3 N=normalize(vec3(dFdx(height)*atlas.y*.25,dFdy(height)*atlas.y*.25,1.));
 vec3 H=normalize(vec3(-.38+.16*sin(t),.43,.91));
 float k=max(dot(H,N),0.);
 float ridge=pow(k,21.);
 stone*=.80+.28*max(dot(N,normalize(vec3(-.36,.55,.83))),0.);
 stone+=vec3(.39,.68,.61)*pow(k,28.)*(.08+.25*pale);
 float grain=noise(swirl*29.);
 vec3 gold=mix(vec3(.61,.346,.10),vec3(1.,.88,.54),.46+.52*ridge);
 gold+=vec3(.31,.27,.13)*pow(k,65.);
 gold*=.84+.29*grain;
 stone*=1.-activeA*line(edgeA+.099,.031,aaA)*.24;
 stone=mix(stone,gold,foil*.96);
 float recession=mix(.64,.32,smoothstep(.24,.73,q.x*.52+r.y*.48));
 recession-=foil*.29+pale*.10;
 color=vec4(stone,recession);
}`;
