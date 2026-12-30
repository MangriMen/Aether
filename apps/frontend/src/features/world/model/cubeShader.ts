import { CUBE_AIR, DROP_BLOCKS } from './cubeFlight';
import { CUBE_BLOCKS, CUBE_VOLUME } from './cubeGrid';

// How many units of the cube's own space the picture is wide.
const CUBE_VIEW_WIDTH = 16.6;

/**
 * A ray march through the voxels of the cube, seen from above at a corner. `px` is the width of
 * the picture in pixels, `tx` the texture pixels along a block edge, `LC` the color and half
 * width in pixels of the outline of a cube being installed (0 for none).
 */
export const CUBE_FRAGMENT_SHADER = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;
uniform sampler3D V;uniform float px,night,tx;uniform vec4 LC;out vec4 o;
uniform int na;uniform vec4 FA[${CUBE_AIR}];uniform vec3 FC[${CUBE_AIR}];
const float S=${CUBE_VOLUME}.;const float W=${CUBE_VIEW_WIDTH};
float hs(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
bool outside(ivec3 c){return any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,ivec3(${CUBE_VOLUME})));}
vec4 at(ivec3 c){return outside(c)?vec4(0):texelFetch(V,c,0);}
// Is there a block on the way to the sun
bool hit(vec3 p,vec3 d){
  vec3 inv=1./max(abs(d),vec3(1e-5));ivec3 c=ivec3(floor(p)),st=ivec3(sign(d));vec3 t=mix(p-floor(p),1.-(p-floor(p)),step(0.,d))*inv;
  for(int i=0;i<16;i++){
    if(t.x<t.y&&t.x<t.z){c.x+=st.x;t.x+=inv.x;}else if(t.y<t.z){c.y+=st.y;t.y+=inv.y;}else{c.z+=st.z;t.z+=inv.z;}
    if(outside(c))return false;
    if(at(c).a>.5)return true;
  }
  return false;
}
// The color of a visible face: p is the point on it in the place of its block, s where it is in
// fact, n its normal, m the block itself; a block in the air has no neighbors
vec3 shade(vec3 p,vec3 s,vec3 n,ivec3 c,vec4 m,bool fly,vec2 q,vec2 h,vec3 r,vec3 u){
  // The sun is up and to the left of the view
  vec3 sun=normalize(-r*.5-vec3(h,0)*.38+vec3(0,0,.9));float nl=max(0.,dot(n,sun)),lit=0.;
  if(nl>0.){for(int i=0;i<7;i++){float g=float(i)*2.39996,e=sqrt((float(i)+.5)/7.)*.16;if(!hit(s+n*.01,sun+r*cos(g)*e+u*sin(g)*e))lit+=1./7.;}}
  // The joint with a neighbor is darker
  ivec3 k=c+ivec3(n),e1=ivec3(abs(n.yzx)),e2=ivec3(abs(n.zxy));vec3 l=clamp(p-vec3(c),0.,1.);float x=dot(l,vec3(e1)),y=dot(l,vec3(e2));
  float ao=fly?0.:at(k+e1).a*exp(-(1.-x)/.22)+at(k-e1).a*exp(-x/.22)+at(k+e2).a*exp(-(1.-y)/.22)+at(k-e2).a*exp(-y/.22);
  vec3 deep=mix(vec3(.11,.19,.36),vec3(.035,.055,.12),night),col=m.rgb;
  // Grain of a pixel texture; the light blocks (a < 1) stay almost smooth
  if(tx>0.){float g=floor(hs(floor((p-n*.01)*tx)+3.)*5.)/4.-.5;col*=1.+g*(m.a<.95?.07:.2);}
  float L=nl*lit/.83;col=mix(col,deep,min(.8,mix(.4,.45,night)*(1.-min(1.,L))+ao*.18));
  col=mix(col,vec3(1),L*mix(.1,.03,night)+(q.y+q.x*-.4)*mix(.007,.004,night));
  float rim=W/px*1.3; // a light edge where the blocks end
  if((x>1.-rim&&(fly||at(c+e1).a<.5))||(x<rim&&(fly||at(c-e1).a<.5))||(y>1.-rim&&(fly||at(c+e2).a<.5))||(y<rim&&(fly||at(c-e2).a<.5)))col=mix(col,vec3(1),mix(.3,.16,night)*(.3+.7*L));
  return clamp(col,0.,1.);
}
void main(){
  vec2 q=(gl_FragCoord.xy/px-.5)*W;vec2 h=vec2(.70710678);const float ce=.8165,se=.57735;
  vec3 f=vec3(h*ce,-se),r=vec3(h.y,-h.x,0),u=vec3(h*se,ce),p=vec3(S*.5)+r*q.x+u*q.y-f*20.,eye=p;
  vec3 ad=max(abs(f),vec3(1e-5))*sign(f+1e-9),a=(vec3(0)-p)/ad,b=(vec3(S)-p)/ad,lo=min(a,b),hi=max(a,b);
  float t0=max(lo.x,max(lo.y,lo.z)),t1=min(hi.x,min(hi.y,hi.z)),near=1e9;o=vec4(0);
  if(t0<t1){
    p+=f*(t0+1e-4);vec3 n=step(vec3(t0-1e-5),lo)*-sign(f),inv=1./abs(ad);ivec3 c=clamp(ivec3(floor(p)),ivec3(0),ivec3(${CUBE_VOLUME - 1})),st=ivec3(sign(f));
    vec3 w=p-vec3(c),t=mix(w,1.-w,step(0.,f))*inv;float T=0.;vec4 m=at(c);
    for(int i=0;i<34&&m.a<.5;i++){
      if(t.x<t.y&&t.x<t.z){T=t.x;c.x+=st.x;t.x+=inv.x;n=vec3(-st.x,0,0);}else if(t.y<t.z){T=t.y;c.y+=st.y;t.y+=inv.y;n=vec3(0,-st.y,0);}else{T=t.z;c.z+=st.z;t.z+=inv.z;n=vec3(0,0,-st.z);}
      if(outside(c))break;
      m=at(c);
    }
    if(m.a>=.5){p+=f*T;near=t0+1e-4+T;o=vec4(shade(p,p,n,c,m,false,q,h,r,u),1);}
  }
  if(LC.w>0.){
    // Twelve lines of the cube to be: hidden where a block stands, the far ones paler
    float wa=0.;
    for(int i=0;i<12;i++){
      int a=i/4,b=(a+1)%3,e=(a+2)%3;vec3 A=vec3(1),D=vec3(0);D[a]=${CUBE_BLOCKS}.;if((i&1)>0)A[b]=${CUBE_VOLUME - 1}.;if((i&2)>0)A[e]=${CUBE_VOLUME - 1}.;
      vec3 A0=A-S*.5;vec2 p0=vec2(dot(A0,r),dot(A0,u)),d2=vec2(dot(D,r),dot(D,u));float s=clamp(dot(q-p0,d2)/dot(d2,d2),0.,1.),cov=clamp(LC.w+.5-length(q-p0-d2*s)*px/W,0.,1.);
      if(cov<=0.)continue;
      vec3 X=A+D*s;
      if(at(ivec3(clamp(X,vec3(1),vec3(${CUBE_VOLUME - 1}.-1e-3)))).a>.5||near<dot(X-eye,f)-.02)continue;
      wa=max(wa,cov*((A[b]-S*.5)*f[b]<0.||(A[e]-S*.5)*f[e]<0.?.9:.4));
    }
    o=vec4(LC.rgb,1)*wa+o*(1.-wa);
  }
  if(na==0)return;
  // Blocks in the air, the nearest first: up to three show through one another
  vec4 acc=vec4(0);float prev=-1e9;
  for(int k=0;k<3&&acc.a<.99;k++){
    int got=-1;float best=near;vec3 gn=vec3(0);
    for(int i=0;i<na;i++){
      vec3 at0=FA[i].xyz+vec3(0,0,FA[i].w),a1=(at0-eye)/ad,b1=(at0+1.-eye)/ad,l1=min(a1,b1),h1=max(a1,b1);
      float tn=max(l1.x,max(l1.y,l1.z)),tf=min(h1.x,min(h1.y,h1.z));
      if(tn<tf&&tn>prev+1e-4&&tn<best){best=tn;got=i;gn=step(vec3(tn-1e-5),l1)*-sign(f);}
    }
    if(got<0)break;
    prev=best;vec4 g=FA[got];vec3 s=eye+f*best;
    // Comes in over the first quarter of the way and melts at the top edge of the picture
    float al=clamp((1.-g.w/${DROP_BLOCKS.toFixed(1)})/.25,0.,1.)*clamp((W*.5-q.y)/1.4,0.,1.)*(1.-acc.a);
    if(al>0.)acc+=vec4(shade(s-vec3(0,0,g.w),s,gn,ivec3(g.xyz),vec4(FC[got],1),true,q,h,r,u),1)*al;
  }
  o=acc+o*(1.-acc.a);
}`;
