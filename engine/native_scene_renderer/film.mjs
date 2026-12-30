import {createRealmPass} from './post.mjs';
import {createTemporalPass} from './temporal.mjs';
/** Optional native finishing pass. Color input is tone-mapped sRGB, depth is hardware depth. */
import {contactBounce} from './bounce.mjs';
const vertex=`#version 300 es
out vec2 uv;
void main(){
 vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=v;gl_Position=vec4(v*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D colorTex;
uniform highp sampler2D depthTex;
uniform vec2 planes;
uniform bool ortho;
uniform float focus;
uniform vec3 finishParams;
in vec2 uv;out vec4 outputColor;
float distanceAt(vec2 st){
 float d=texture(depthTex,st).r;
 return ortho?mix(planes.x,planes.y,d):planes.x*planes.y/mix(planes.y,planes.x,d);
}
${contactBounce}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 size=vec2(textureSize(colorTex,0)),px=1./size;
 float z=distanceAt(uv);
 vec3 c=texture(colorTex,uv).rgb;
 // Opposite depth taps reject planar slopes and distant silhouettes.
 float seal=0.;
 vec3 glow=vec3(0.);
 float reach=clamp(size.y*.13/max(z,.1),2.,14.);
 // Horizon taps, scaled by the projected radius, deepen contact at joints.
 float horizon=0.;
 for(int i=0;i<6;i++){
  float a=float(i)*2.399963;
  vec2 axis=vec2(cos(a),sin(a))*px;
  vec2 d=axis*reach*(.27+.73*float(i)/5.);
  vec2 dz=z-vec2(distanceAt(uv+d),distanceAt(uv-d));
  float valid=1.-smoothstep(.32,.8,max(abs(dz.x),abs(dz.y)));
  seal+=valid*smoothstep(.008,.12,dz.x+dz.y);
  float span=length(d*size)*z/size.y;
  horizon+=valid*max(0.,max(dz.x,dz.y)-abs(dz.x-dz.y)*.48)/
    max(.015,span+max(abs(dz.x),abs(dz.y)));
  for(int k=-1;k<=1;k+=2){
   vec3 b=texture(colorTex,uv+axis*float(k)*(.003+.0029*float(i))*size.y).rgb;
   glow+=b*b*smoothstep(finishParams.y,finishParams.y+.27,max(b.r,max(b.g,b.b)));
  }
 }
 vec3 l=texture(colorTex,uv-vec2(px.x,0)).rgb,r=texture(colorTex,uv+vec2(px.x,0)).rgb;
 vec3 b=texture(colorTex,uv-vec2(0,px.y)).rgb,t=texture(colorTex,uv+vec2(0,px.y)).rgb;
 float edge=length(vec2(lum(l-r),lum(t-b)));
 c=mix(c,(l+r+b+t)*.25,smoothstep(.18,.7,edge)*.29);
 c*=1.-min(.54,(.39*seal+.86*horizon)/6.);
 if(focus>0.)c=sqrt(c*c+reflectedFill(px,z,size.y,c));
 // Depth-aware thin lens approximation. Zero focus leaves gameplay sharp.
 if(focus>0.){
  float radius=clamp(abs(1./max(z,.2)-1./focus)*size.y*.038,0.,8.);
  vec3 sum=c;float weight=1.;
  for(int i=0;i<16;i++){
   float a=float(i)*2.399963;
   vec2 sampleUV=uv+vec2(sin(a),cos(a))*px*radius*sqrt((float(i)+.5)/16.);
   float distanceSample=distanceAt(sampleUV);
   float k=smoothstep(.6,.98,distanceSample/z);
   sum+=texture(colorTex,sampleUV).rgb*k;weight+=k;
  }
  c=mix(c,sum/weight,smoothstep(.4,1.8,radius));
 }
 c=sqrt(c*c+glow*finishParams.x);
 if(finishParams.z>0.){
  if(finishParams.z==2.)c=mix(vec3(lum(c)),c,1.09);
  if(finishParams.z==3.)c=(mix(vec3(lum(c)),c,1.24)-.45)*1.12+.45;
  outputColor=vec4(c,1.);return;
 }
 if(focus>0.){
  // Anamorphic horizontal streak from bright practical lights only.
  vec3 flare=vec3(0.);
  for(int i=1;i<=6;i++){
   float u=float(i)/6.;
   vec2 dx=vec2(px.x*size.y*.145*u*u,0.);
   vec3 a=texture(colorTex,uv+dx).rgb,b=texture(colorTex,uv-dx).rgb;
   flare+=(a*smoothstep(.81,.99,lum(a))+b*smoothstep(.81,.99,lum(b)))*(1.-u);
  }
  c+=flare*vec3(.012,.021,.031);
 }
 // Cool shadows and a soft amber shoulder.
 float y=lum(c);
 c*=mix(vec3(.87,.99,1.12),vec3(1.06,1.,.93),smoothstep(.09,.76,y));
 c+=vec3(.012,.019,.027)*smoothstep(.01,.08,y)*(1.-smoothstep(.09,.36,y));
 vec2 v=uv-.5;
 c*=1.-.48*dot(v,v);
 c+=.07*c*(c-.42)*(1.-c);
 // Stable fine grain keeps flat panels from banding without temporal sparkle.
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 c+=grain*.012*smoothstep(.018,.16,lum(c));
 outputColor=vec4(c,1.);
}`;
export function createFilmPass(gl){
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const loc=name=>gl.getUniformLocation(program,name);
 const planes=loc('planes'),ortho=loc('ortho'),focal=loc('focus');
 gl.useProgram(program);gl.uniform1i(loc('colorTex'),0);gl.uniform1i(loc('depthTex'),1);
 const fbo=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createTexture();
 let realmPass=null,temporal=null;let width=0,height=0;
 function allocate(tex,format,layout,type,attachment,filter){
  gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,filter);
  gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,layout,type,null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,tex,0);
 }
 return {
  begin(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   if(w===width&&h===height)return;
   width=w;height=h;gl.activeTexture(gl.TEXTURE0);
   allocate(color,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0,gl.LINEAR);
   allocate(depth,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT,gl.NEAREST);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete film framebuffer');
  },
  resolve(camera,focus,options,matrix,world){
   if(!matrix)temporal?.reset();
   const base=world?(realmPass??=createRealmPass(gl)).draw(color,depth,width,height,world):color;
   const source=matrix?(temporal??=createTemporalPass(gl)).draw(base,depth,width,height,camera,matrix):base;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(program);
   gl.uniform3f(loc('finishParams'),Number.isFinite(options?.strength)?Math.max(0,Math.min(10,options.strength))*.06:.023,Number.isFinite(options?.threshold)?Math.max(0,Math.min(16,options.threshold))-.07:.71,
    options?['cinema','reference','mobile','vivid'].indexOf(options.profile):0);
   gl.uniform1f(focal,focus);gl.uniform2f(planes,camera.near,camera.far);gl.uniform1i(ortho,camera.type==='orthographic');
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
  },
  dispose(){realmPass?.dispose();temporal?.dispose();gl.deleteTexture(color);gl.deleteTexture(depth);gl.deleteFramebuffer(fbo);gl.deleteProgram(program)}
 };
}
