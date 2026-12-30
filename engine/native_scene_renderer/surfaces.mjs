import {waves} from './waves.mjs';
import {atmosphereShader} from './atmosphere.mjs';
export const surfaces=Object.freeze({standard:0,terrain:1,river:2,scales:3,paint:4,alloy:5,basalt:6,wing:7});
export function surfaceIndex(name='standard'){
 if(!Object.hasOwn(surfaces,name))throw RangeError('Unknown surface '+name);
 return surfaces[name];
}
// Retain fixture ordering after selection so shadow cache keys remain stable.
export function budgetLights(eye,quality,lights,colors,spots){
 const cap=[3,4,6][quality];
 if(!Array.isArray(lights)||lights.some(v=>!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[3]<=0))throw Error('Invalid point lights');
 if([colors,spots].some(v=>v!=null&&(!Array.isArray(v)||v.length!==lights.length)))throw Error('Invalid light channels');
 if(lights.length<=cap)return [lights,colors,spots];
 const ids=lights.map(([x,y,z,r],i)=>({i,rank:(colors?.[i]?.[3]??18)*r*r/(1+(x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2)}))
  .sort((a,b)=>b.rank-a.rank).slice(0,cap).sort((a,b)=>a.i-b.i);
 return [lights,colors,spots].map(list=>list==null?null:ids.map(({i})=>list[i]));
}
export function footprintMinimum(at,x,z,r,sink=.02){
 if(![x,z,r,sink].every(Number.isFinite)||r<0||sink<0)throw RangeError('Invalid footprint');
 let y=at(x,z);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8;
  y=Math.min(y,at(x+r*Math.cos(a),z+r*Math.sin(a)));
 }
 if(!Number.isFinite(y))throw Error('Unmapped footprint');
 return y-sink;
}
export const surfaceShader=`
uniform int uFinish;
uniform float uSeconds,uDepth,uAir;
${atmosphereShader}
float lattice16(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
}
float dust16(vec2 p){
 vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(lattice16(i),lattice16(i+vec2(1,0)),t.x),
            mix(lattice16(i+vec2(0,1)),lattice16(i+1.),t.x),t.y);
}
float tri16(vec3 pos,vec3 norm){
 vec3 w=pow(abs(norm),vec3(5.));w/=max(dot(w,vec3(1.)),.001);
 return dot(w,vec3(dust16(pos.zy),dust16(pos.xz),dust16(pos.xy)));
}
${waves}
void detail16(inout vec3 base,inout vec3 N,inout float metal,inout float rough,inout float ao){
 if(uFinish==0)return;
 if(uFinish==4){
  float lum=max(base.r,max(base.g,base.b));
  if(lum<.085){
   // Automotive laminated dark tinted glass
   metal=.08;rough=.04;
   base=mix(base,vec3(.015,.022,.034),.65);
  }else{
   // 2026 multi-stage metallic automotive basecoat with micro-flake shimmer
   float flake=tri16(p*92.,N);
   base*=mix(.92,1.10,flake);
   metal=.68;rough=.16;
  }
  return;
 }
 if(uFinish==2){wave16(base,N,rough,metal);return;}
 if(uFinish==1){
  // Photo-textured alpine/canyon terrain blended with snow caps at high peaks
  float up=clamp(N.y,0.,1.);
  float macro=tri16(p*.08,N);
  float mid=tri16(p*.34+macro*.25,N);
  float grit=tri16(p*2.2,N);
  if(uTextured){
   vec3 photo=base*mix(.78,1.14,macro*.55+grit*.45);
   float snow=smoothstep(30.,48.,p.y+macro*9.)*smoothstep(.42,.80,up);
   base=mix(photo,vec3(.82,.87,.93),snow*.78);
   metal=0.;rough=mix(.88,.76,snow);
   ao*=mix(.76,1.,smoothstep(.12,.68,up));
   N=surfaceGradient(N,.034*mid+.018*grit);
  }else{
   float strata=sin(p.y*.42+macro*3.2)*.5+.5;
   vec3 rockCol=mix(vec3(.20,.165,.142),vec3(.34,.285,.245),strata*.65+mid*.35);
   vec3 grassCol=mix(vec3(.065,.135,.038),vec3(.135,.215,.062),macro*.6+grit*.4);
   float grass=smoothstep(.48,.82,up)*(.62+.38*macro);
   float snow=smoothstep(26.,42.,p.y+macro*8.)*smoothstep(.35,.78,up);
   base=mix(mix(rockCol,grassCol,grass),vec3(.85,.90,.95),snow);
   metal=0.;rough=mix(.92,.78,snow);
  }
  return;
 }
 if(uFinish==3||uFinish==7){
  vec2 q=uv*vec2(52.,75.);q.x+=.5*mod(floor(q.y),2.);
  float cell=length(fract(q)-.5);
  float mask=(1.-smoothstep(.33,.51,cell))*(1.-smoothstep(.35,1.,length(fwidth(q))));
  base*=(.65+.4*mask)*(.79+.21*sin(uv.x*66.+sin(uv.y*21.)*2.));
  rough=.55-.26*mask;N=surfaceGradient(N,.0019*mask);return;
 }
 float grit=tri16(p*3.4,N),rock=tri16(p*.48+grit*.14,N);
 float micro=tri16(p*37.,N)-.5;
 float sharp=1.-smoothstep(.008,.07,length(fwidth(p)));
 if(uFinish==5){
  // Clean brushed forged alloy / machined titanium
  base*=mix(.92,1.08,grit*.6+sharp*micro*.4);
  metal=max(metal,.84);
  rough=min(rough,.20);
  N=surfaceGradient(N,.0005*micro*sharp);
 }else{
  base*=vec3(.93,.95,1.)*(.52+.52*rock+.32*grit+.18*sharp*micro);
  rough=.91;
  N=surfaceGradient(N,.055*rock+.032*grit+.002*micro*sharp);
 }
}
vec3 finish16(vec3 lit,vec3 base,vec3 V,vec3 N,float visibility){
 float ndv=clamp(dot(N,V),0.,1.);
 float rim=pow(1.-ndv,4.2);
 if(uFinish==4){
  vec3 R=reflect(-V,N);
  float lum=max(base.r,max(base.g,base.b));
  bool isGlass=lum<.085;
  // Crisp analytical HDRI automotive reflection: sky dome + bright horizon band + dark road bounce
  vec3 skyRef=sky16(normalize(vec3(R.x,max(R.y,.02),R.z)),uSun);
  vec3 roadRef=mix(vec3(.028,.032,.042),vec3(.12,.14,.18),smoothstep(-.65,-.02,R.y));
  float horizLine=exp(-abs(R.y-.02)*26.)*.32;
  vec3 envRef=mix(roadRef,skyRef*.82,smoothstep(-.04,.10,R.y))+vec3(.92,.95,1.)*horizLine;
  // Dual-layer automotive clearcoat: preserves deep metallic basecoat without washing fenders white
  float f0=isGlass?.10:.045;
  float coat=f0+(1.-f0)*pow(1.-ndv,4.2);
  float coatStr=isGlass?.88:.62;
  vec3 coatSpec=brdf(N,V,uSun,vec3(.04),0.,isGlass?.035:.055,uSunColor*1.65)*visibility;
  // Subtle deep clearcoat darkening at direct angle + vivid glossy reflection at grazing curves
  lit=lit*(1.-coat*coatStr)+envRef*coat*coatStr+coatSpec;
  if(!isGlass)lit+=base*rim*.18;
  return lit;
 }
 if(uFinish==5){
  vec3 R=reflect(-V,N);
  vec3 skyRef=sky16(normalize(vec3(R.x,max(R.y,.02),R.z)),uSun);
  vec3 envRef=mix(vec3(.05,.055,.068),skyRef*1.05,smoothstep(-.12,.15,R.y));
  lit=mix(lit,lit+envRef*base*.55,.42+rim*.35);
  return lit;
 }
 if(uFinish==3||uFinish==7)lit+=uSunColor*rim*visibility*(.10+.16*max(dot(N,uSun),0.));
 if(uFinish==7)lit+=base*(.2+rim)*max(0.,dot(-N,uSun));
 if(uFinish==2)return water16(lit,N,V,visibility);
 return lit;
}
`;
