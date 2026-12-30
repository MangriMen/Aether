import {
  FLOOR_DEPTH,
  FLOOR_PAD,
  FLOOR_RAYS,
  FLOOR_WIDTH,
  SHADOW_RAYS,
} from './islandCamera';
import {
  BLOCK,
  FLYING_FLAG,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
} from './islandGrid';
import { BLOCK_KINDS, MAX_LAMPS, SCENE_LOOKS } from './islandScene';

// Texture pixels along a block edge.
const BLOCK_PIXELS = '4.';

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp usampler3D;precision highp sampler2D;precision highp sampler2DArrayShadow;
const ivec3 G=ivec3(${ISLAND_WIDTH},${ISLAND_DEPTH},${ISLAND_HEIGHT});
float hs(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}`;

/**
 * The vertices of a face, one of `a` per face. V holds the blocks, P the lift and cut of every
 * column. The shadow passes (`isDepth`) need the position only.
 */
export const getFaceVertexShader = (isDepth: boolean): string => `${HEAD}
uniform usampler3D V;uniform sampler2D P;uniform mat4 M;
layout(location=0) in uvec4 a;
${isDepth ? '' : 'out vec3 h;out vec2 uv;flat out vec3 n,e1,e2;flat out vec4 ao,rim;flat out ivec4 c;flat out int look;'}
uint cell(ivec3 v){return v.z<0||v.z>=G.z?0u:texelFetch(V,v,0).r;}
bool inside(ivec2 i){return i.x>=0&&i.y>=0&&i.x<G.x&&i.y<G.y;}
float full(vec3 p){ivec2 i=ivec2(floor(p.xy));if(!inside(i))return 0.;vec2 q=texelFetch(P,i,0).rg;float z=p.z-q.x;if(z>=q.y)return 0.;uint u=cell(ivec3(i,int(floor(z))));return u>0u&&u<${FLYING_FLAG}u?1.:0.;}
void main(){
  gl_Position=vec4(2.,2.,2.,1.);ivec3 v=ivec3(a.xyz);int D=int(a.w);vec4 q=texelFetch(P,v.xy,0);
  uint u=cell(v);if(u==0u)return;
  vec3 b0=vec3(v),N=D==0?vec3(0,0,1):D==1?vec3(1,0,0):D==2?vec3(-1,0,0):D==3?vec3(0,1,0):vec3(0,-1,0);
  float off=q.x+(u<${FLYING_FLAG}u?0.:q.w),z1=q.y>.01?min(b0.z+1.,q.y):0.;if(z1<=b0.z)return;
  vec3 E1=D<3?vec3(0,1,0):vec3(1,0,0),E2=D==0?vec3(1,0,0):vec3(0,0,1);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);
  // What has sunk under the floor goes into it
  float hh=z1-b0.z,low=max(0.,-b0.z-off);if(low>=hh)return;if(D>0)k.y=mix(low,hh,k.y);
  vec3 p=b0+vec3(0.,0.,off)+max(N,vec3(0.))*vec3(1.,1.,hh)+E1*k.x+E2*k.y;gl_Position=M*vec4(p,1.);
  ${
    isDepth
      ? ''
      : `h=p;uv=k;n=N;e1=E1;e2=E2;c=ivec4(v,int(u));look=int(q.z);
  vec3 b=b0+.5+vec3(0.,0.,off)+N;float l=full(b-e1),r=full(b+e1),dn=full(b-e2),up=full(b+e2),q0=full(b-e1-e2),q1=full(b+e1-e2),q2=full(b-e1+e2),q3=full(b+e1+e2);
  ao=vec4(l+dn>1.5?3.:l+dn+q0,r+dn>1.5?3.:r+dn+q1,l+up>1.5?3.:l+up+q2,r+up>1.5?3.:r+up+q3)/3.;
  rim=D==0?1.-vec4(full(b-e1-N),full(b+e1-N),full(b-e2-N),full(b+e2-N)):vec4(0.);`
  }
}`;

/** The color of a face: a pixel texture, the shadow of the sun, the light of the lamps. */
export const FACE_FRAGMENT_SHADER = `${HEAD}
uniform sampler2DArrayShadow S;uniform mat4 SM[${SHADOW_RAYS}];
uniform vec3 C[${BLOCK_KINDS * SCENE_LOOKS}],sun,cz;uniform vec4 L[${MAX_LAMPS}];uniform int nL;uniform float night,unit,on[${SCENE_LOOKS}],dead[${SCENE_LOOKS}];
in vec3 h;in vec2 uv;flat in vec3 n,e1,e2;flat in vec4 ao,rim;flat in ivec4 c;flat in int look;out vec4 o;
float seen(vec3 p,int k){vec3 q=(SM[k]*vec4(p,1.)).xyz;return texture(S,vec4(q.xy,float(k),min(q.z,.9999)));}
void main(){
  int m=c.w,id=m&31,kinds=look*${BLOCK_KINDS};bool raw=(m&32)>0;float top=n.z,tx=${BLOCK_PIXELS},ON=on[look],DEAD=dead[look];
  float nl=max(0.,dot(n,sun)),lit=0.;if(nl>0.){for(int k=0;k<${SHADOW_RAYS};k++)lit+=seen(h+n*.05,k);lit/=${SHADOW_RAYS}.;}
  // The texture of a face is finer than what the canvas smooths: it is taken at four points of the pixel
  vec3 col=vec3(0);float ed=0.;vec2 dx=dFdx(uv),dy=dFdy(uv),E=vec2(.75/unit)/max(vec2(length(cross(e1,cz)),length(cross(e2,cz))),.2);vec3 hx=dFdx(h),hy=dFdy(h);
  float rough=id==${BLOCK.water}||id==${BLOCK.cloud}||id==${BLOCK.snow}?.045:id==${BLOCK.lamp}?.0:id==${BLOCK.cobble}||id==${BLOCK.stone}?.2:.15,cs=float(c.z)*7.+dot(n,vec3(1,2,3))+40.;
  for(int k=0;k<4;k++){float a=float(k)*1.5708+.32;vec2 s=vec2(cos(a),sin(a))*.39,u=clamp(uv+dx*s.x+dy*s.y,0.,.999),tp=floor(u*tx),cc=vec2(c.xy)*tx;vec3 q=C[kinds+id];
    float g4=floor(hs(vec3(cc+tp,cs))*5.)/4.-.5;
    if(id<${BLOCK.dirt}&&top<.5&&u.y<1.-(1.+floor(hs(vec3(cc+tp.x,3.))*2.2))/tx)q=C[kinds+${BLOCK.dirt}];
    q*=1.+g4*rough;if(id==${BLOCK.plank}||id==${BLOCK.roof})q*=1.-mod(tp.y,2.)*.07;
    if(id==${BLOCK.water}){vec3 w=h+hx*s.x+hy*s.y;q=mix(q,vec3(1),top>.5&&hs(vec3(floor(w.x*1.5),floor(w.y*tx),9.))>.9?.22:0.);if(top<.5)q*=.86;}
    if(id==${BLOCK.crop})q*=tp.y<1.?.8:1.05;
    if(raw)q=mix(vec3(.62,.66,.71),vec3(dot(C[kinds+id],vec3(.3,.59,.11))),.25)*mix(1.,.62,night)*(1.+g4*.08);
    if(top>.5&&((u.x<E.x&&rim.x>.5)||(u.x>1.-E.x&&rim.y>.5)||(u.y<E.y&&rim.z>.5)||(u.y>1.-E.y&&rim.w>.5)))ed+=.25;
    col+=q*.25;}
  vec2 w=clamp(uv,0.,1.);float A=mix(mix(ao.x,ao.y,w.x),mix(ao.z,ao.w,w.x),w.y),S0=nl*lit;
  col=mix(col,vec3(dot(col,vec3(.3,.59,.11))),DEAD);
  vec3 sky=mix(vec3(.63,.68,.77),vec3(.36,.40,.50),night)*(.80+.2*n.z),beam=mix(vec3(.62,.56,.46),vec3(.47,.49,.52),night)*1.12,k=col*(sky*(1.-A*.62)+beam*S0);
  k=mix(k,vec3(1),ed*mix(.26,.13,night)*(.3+.7*S0));
  vec3 warm=vec3(0);for(int i=0;i<nL;i++){vec3 v=L[i].xyz-h;float q=dot(v,v);warm+=vec3(1.,.62,.28)*L[i].w*max(0.,.25+.75*dot(normalize(v),n))/(1.+q*.42);}k+=col*warm;
  if(id==${BLOCK.lamp}&&!raw)k=mix(mix(vec3(.30,.40,.48),vec3(.42,.52,.60),w.y)*mix(1.,.45,DEAD),mix(vec3(1.,.70,.32),vec3(1.,.88,.58),w.y),ON);
  o=vec4(clamp(k,0.,1.),1);}`;

/** One copy of the flattened island: the copies add up to a soft shadow. */
export const FLOOR_COPY_FRAGMENT_SHADER = `#version 300 es
precision highp float;out vec4 o;void main(){o=vec4(${(1 / FLOOR_RAYS).toFixed(6)});}`;

/** The shadow of the island on the page under it, over the whole canvas. */
export const FLOOR_FRAGMENT_SHADER = `${HEAD}
uniform sampler2D FS_;uniform vec3 cx,cy,cz;uniform vec2 size,mid;uniform float unit,night;out vec4 o;
void main(){vec2 px=gl_FragCoord.xy,s=(px-mid)/unit;vec3 p=cx*s.x+cy*s.y+cz*90.+vec3(vec2(G.xy)*.5,0.),h=p-cz*(p.z/cz.z);
  vec2 f=max(vec2(0),abs(h.xy-vec2(G.xy)*.5)-vec2(G.xy)*.5),b=min(px,size-px);float far=mix(.34,.55,night)*exp(-dot(f,f)*.03)*smoothstep(0.,unit*1.5,min(b.x,b.y));o=vec4(0);if(far<.004)return;
  // The farther from the island, the higher what cast the shadow, and the softer it is
  float dark=0.,g=hs(vec3(px,1.))*6.3,wide=.12+.05*length(f);for(int i=0;i<4;i++){float a=g+float(i)*2.4;dark+=texture(FS_,(h.xy+vec2(cos(a),sin(a))*wide*sqrt((float(i)+.5)*.25)+${FLOOR_PAD}.)/vec2(${FLOOR_WIDTH}.,${FLOOR_DEPTH}.)).r*.25;}
  float k=dark*far;o=vec4(mix(vec3(.10,.17,.30),vec3(.03,.045,.09),night)*.5*k,k);}`;

/** The shadow maps need no color. */
export const DEPTH_FRAGMENT_SHADER = `#version 300 es
void main(){}`;
