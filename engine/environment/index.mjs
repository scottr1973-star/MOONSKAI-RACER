import {library,compounds,schema,examples} from './catalog.mjs';
import {createSignalBus} from '../signals/index.mjs';
export {library,compounds,schema,examples};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const plus=(a,b)=>a.map((x,i)=>x+b[i]);
const zero=[0,0,0];
const rgb=c=>[1,3,5].map(i=>Number.parseInt(c.slice(i,i+2),16)/255);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function check(ok,msg){if(!ok)throw Error('Environment: '+msg)}
function valid(k,v){
 const s=schema[k];check(Object.hasOwn(schema,k),'unknown parameter '+k);
 check(s.type==='vec3'?vec(v)&&v.every(x=>x>=s.min&&x<=s.max):
  s.type==='enum'?s.options.includes(v):s.type==='color'?typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v):
  s.type==='string'?typeof v==='string'&&v.length<160:
  Number.isFinite(v)&&v>=s.min&&v<=s.max&&(s.unit!=='integer'||Number.isInteger(v)),'invalid '+k);
}
function zoneMap(zones){
 check(Array.isArray(zones)&&zones.length<=128,'zone limit');
 const bounds=new Map();
 for(const zone of zones){
  check(typeof zone?.id==='string'&&zone.id&&!bounds.has(zone.id)&&vec(zone.min)&&vec(zone.max)&&zone.min.every((x,i)=>x<zone.max[i])&&(!zone.wind||vec(zone.wind)),'zone');
  for(const k of ['pressure','cover','temperature','gravity','fade'])if(k in zone){
   check(Number.isFinite(zone[k])&&(k==='temperature'||zone[k]>=0)&&(k!=='cover'||zone[k]<=1),'zone '+k);
  }
  bounds.set(zone.id,zone);
 }
 return bounds;
}
export function validateEnvironment(doc){
 check(doc?.version===1&&Array.isArray(doc.effects),'expected version 1 effects');
 check(Object.keys(doc).every(k=>['version','effects','world','zones'].includes(k)),'unknown document property');
 if(doc.zones!==undefined)zoneMap(doc.zones);
 if(doc.world!==undefined){
  check(doc.world&&typeof doc.world==='object'&&!Array.isArray(doc.world),'world');
  for(const [k,v] of Object.entries(doc.world)){
   check(k==='wind'?vec(v):['temperature','gravity','pressure'].includes(k)&&Number.isFinite(v)&&
    (k==='temperature'?v>=-273.15:v>=0),'invalid world '+k);
  }
 }
 let count=0;
 function validate(e,depth){
  check(depth<9&&++count<=128,'composition budget');
  check(e&&typeof e==='object'&&!Array.isArray(e),'invalid effect');
  check(Object.keys(e).every(k=>['preset','params','children','on','curves','condition'].includes(k)),'unknown effect property');
  check(('preset' in e)!==('children' in e),'expected exactly one preset or group');
  for(const prop of ['params','curves'])if(prop in e)check(e[prop]&&typeof e[prop]==='object'&&!Array.isArray(e[prop]),prop);
  const group=Object.hasOwn(compounds,e.preset)?compounds[e.preset]:e.children;
  check((group&&Array.isArray(group)&&group.length>0)||Object.hasOwn(library,e.preset),'unknown preset '+e.preset);
  if(e.on!==undefined)check(typeof e.on==='string'&&e.on.length>0&&e.on.length<160,'trigger');
  if(e.condition)check(['wet','dry','air','vacuum','freezing'].includes(e.condition),'condition');
  for(const [k,v] of Object.entries(e.params??{}))valid(k,v);
  for(const [k,points] of Object.entries(e.curves??{})){
   check(schema[k]?.type==='number'&&schema[k].unit!=='integer'&&Array.isArray(points)&&points.length&&points.length<=64,'curve '+k);
   let prev=-1;
   for(const pair of points){
    check(Array.isArray(pair)&&pair.length===2&&Number.isFinite(pair[0])&&pair[0]>prev&&pair[0]>=0,'curve time');
    valid(k,pair[1]);prev=pair[0];
   }
  }
  if(group)for(const child of group)validate(child,depth+1);
 }
 doc.effects.forEach(e=>validate(e,0));return structuredClone(doc);
}
export function preset(name,params={}){
 const children=Object.hasOwn(compounds,name)?structuredClone(compounds[name]):null;
 return validateEnvironment({version:1,effects:[children?{children,params}:{preset:name,params}]}).effects[0];
}
function sample(points,t){
 if(t<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
  const [a,x]=points[i-1],[b,y]=points[i];
  if(t<=b)return x+(y-x)*(t-a)/(b-a);
 }
 return points.at(-1)[1];
}
function rotate(v,angles){
 let [x,y,z]=v;
 for(const [k,a] of angles.entries()){
  if(!a)continue;
  const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180);
  if(k===0)[y,z]=[c*y-s*z,s*y+c*z];
  if(k===1)[z,x]=[c*z-s*x,s*z+c*x];
  if(k===2)[x,y]=[c*x-s*y,s*x+c*y];
 }
 return [x,y,z];
}
const precipitation=['rain','flake'];
function weight(p,zone){
 const d=Math.min(...p.map((x,i)=>Math.min(x-zone.min[i],zone.max[i]-x)));
 return d<0?0:zone.fade?clamp(d/zone.fade):1;
}
export function createEnvironment({budget=4096,pressure=1,gravity=9.81,temperature=18,wind=[0,0,0],zones=[],ground=()=>0,
 anchor=()=>null,audio=null,signals=createSignalBus(),impulse=()=>{},blocked=()=>false,quality='high'}={}){
 check(Number.isInteger(budget)&&budget>=1&&budget<=65536,'particle budget');
 check(vec(wind)&&Number.isFinite(pressure)&&pressure>=0&&Number.isFinite(gravity)&&Number.isFinite(temperature),'world');
 valid('quality',quality);
 let bounds=zoneMap(zones),authoredZones;
 const handles=new Map(),active=[],free=[],lights=[],surfaces=new Map();
 let clock=0,serial=0,dropped=0,closed=false,lastMs=0,spawned=0;
 const initial={wind:[...wind],pressure,temperature,gravity},world=structuredClone(initial);
 let authoredWorld;
 function conditions(point){
  const r={...world,wind:[...world.wind],cover:0};
  for(const z of bounds.values()){
   const w=weight(point,z);if(!w)continue;
   for(const k of ['pressure','temperature','gravity','cover'])if(z[k]!==undefined)r[k]+=(z[k]-r[k])*w;
   if(z.wind)r.wind=r.wind.map((v,i)=>v+(z.wind[i]-v)*w);
  }
  return r;
 }
 function add(spec,params={}){
  check(!closed&&handles.size<128,'emitter limit or disposed');
  const e=typeof spec==='string'?preset(spec,params):validateEnvironment({version:1,effects:[spec]}).effects[0];
  const h={id:++serial,spec:e,emitters:[],off:[]};
  function expand(node,parents){
   const group=node.children??compounds[node.preset];
   const chain=[...parents,node];
   if(group){for(const child of group)expand(child,chain);return}
   const def=library[node.preset],em={name:node.preset,kind:def.kind,chain,start:clock,fraction:0,cycle:-1,eventOffset:zero};
   for(const n of chain){
    if(n.params?.zone)check(bounds.has(n.params.zone),'zone '+n.params.zone);
    if(n.on){
     em.start=Infinity;
     h.off.push(signals.on(n.on,payload=>{
      em.start=clock;em.cycle=-1;em.fraction=0;em.eventOffset=vec(payload?.position)?[...payload.position]:zero;
     }));
    }
   }
   h.emitters.push(em);
  }
  try{expand(e,[])}catch(err){h.off.forEach(f=>f());throw err}
  handles.set(h.id,h);return h.id;
 }
 function remove(id){
  const h=handles.get(id);if(!h)return false;
  h.off.forEach(f=>f());handles.delete(id);
  for(let i=active.length-1;i>=0;i--)if(active[i].id===id)retire(i);
  return true;
 }
 function patch(id,params){
  const h=handles.get(id);check(h,'missing handle');
  for(const [k,v] of Object.entries(params)){valid(k,v);if(k==='zone'&&v)check(bounds.has(v),'zone')}
  h.spec.params={...h.spec.params,...structuredClone(params)};
 }
 function retire(i){
  const p=active[i],tail=active.pop();if(i<active.length)active[i]=tail;
  p.em=null;free.push(p);
 }
 function resolve(em){
  let t=clock-em.start;if(t<0)return null;
  const params={...library[em.name].params};let pos=em.eventOffset,scale=1,delay=0;
  for(const node of em.chain){
   const v=node.params??{};
   Object.assign(params,v);
   if(v.position)pos=plus(pos,v.position.map(x=>x*scale));
   scale*=v.scale??1;delay+=v.delay??0;
  }
  if(!em.chain.at(-1).params?.position)pos=plus(pos,library[em.name].params.position);
  if(em.chain.at(-1).params?.scale===undefined)scale*=library[em.name].params.scale;
  t-=delay;if(t<0)return null;
  const cycle=params.repeat?Math.floor(t/params.repeat):0;
  if(params.repeat)t%=params.repeat;
  for(const node of em.chain)for(const [k,points] of Object.entries(node.curves??{})){
   const v=sample(points,t);if(k==='scale')scale=v;else params[k]=v;
  }
  if(params.duration&&t>params.duration&&!params.repeat&&em.cycle>=0){em.done=true;return null}
  if(params.duration&&t>params.duration&&em.cycle===cycle)return null;
  if(params.attach){const a=anchor(params.attach);if(!vec(a))return null;pos=plus(pos,a)}
  const zone=bounds.get(params.zone),env=conditions(pos);
  if(params.duration&&t>params.duration&&!params.repeat&&em.cycle<0)em.done=true;
  if(zone&&!weight(pos,zone))return null;
  const vac=env.pressure<.01;
  if(vac&&(['flame','volume','rain','flake','grass'].includes(em.kind)||['smoke','steam','wind','tornado','dust-devil'].includes(em.name)))return null;
  if(em.kind==='flame'&&env.pressure<.14)return null;
  for(const n of em.chain)if(n.condition&&!({wet:wetness(pos)>0,dry:!wetness(pos),air:!vac,vacuum:vac,freezing:env.temperature<=0})[n.condition])return null;
  const physical=params.interaction==='physical';

  const p={...params,scale,position:pos,env,physical,t,cycle,zone,kind:em.kind,name:em.name};
  if(params.zone)p.intensity*=weight(pos,zone);
  return p;
 }
 function wetness(pos){
  let result=0;
  for(const h of handles.values())for(const em of h.emitters){
   const p=em.current;if(!p||p.kind!=='rain'||!p.physical)continue;
   if(p.zone&&!weight(pos,p.zone)||conditions(pos).pressure<.01||blocked(pos,'sky'))continue;
   if([0,2].every(i=>Math.abs(pos[i]-p.position[i])<p.dimensions[i]*p.scale/2)&&pos[1]<=p.position[1]+p.dimensions[1]*p.scale)
    result+=p.density*p.intensity*(1-conditions(pos).cover);
  }
  return result;
 }
 function emit(id,em,p,kind=p.kind){
  if(active.length>=budget){dropped++;return}
  const rand=()=>((em.seed=(Math.imul(em.seed,1664525)+1013904223)>>>0)/4294967296);
  let offset=[rand()-.5,rand(),rand()-.5];
  if(p.shape==='point')offset=[0,0,0];
  if(p.shape==='sphere'||p.shape==='disc'){
   const a=rand()*Math.PI*2,r=Math.sqrt(rand())*.5;
   offset=[r*Math.cos(a),p.shape==='disc'?0:rand()-.5,r*Math.sin(a)];
   if(p.shape==='sphere'){const f=Math.sqrt(1-4*offset[1]**2);offset[0]*=f;offset[2]*=f}
  }
  if(precipitation.includes(kind))offset[1]=.65+.35*rand();
  const x=plus(p.position,rotate(offset.map((v,i)=>v*p.scale*p.dimensions[i]),p.orientation));
  if(p.zone&&!weight(x,p.zone))return;
  if(conditions(x).pressure<.01&&['rain','flake','volume','flame'].includes(kind))return;
  if(precipitation.includes(kind)&&(conditions(x).cover>rand()||blocked(x,'sky')))return;
  const v=rotate(p.velocity.map(a=>(a+(rand()*2-1)*p.spread)*p.scale),p.orientation);
  const seed=rand(),q=free.pop()??{};
  Object.assign(q,{id,em,kind,x,v,seed,age:0,life:p.lifetime*(.76+.24*seed),size:p.size*p.scale*(.73+.45*rand()),p,
   color:rgb(p.color),end:rgb(p.endColor),hit:false});
  active.push(q);spawned++;
 }
 function surface(x){
  const key=Math.floor(x[0])+','+Math.floor(x[2]);
  if(!surfaces.has(key)){
   if(surfaces.size>=1024)surfaces.delete(surfaces.keys().next().value);
   surfaces.set(key,{wet:0,snow:0,dust:0,x:[...x]});
  }
  return surfaces.get(key);
 }
 function update(dt){
  check(!closed&&Number.isFinite(dt)&&dt>=0&&dt<=1,'invalid step');
  const began=performance.now();clock+=dt;lights.length=0;
  const work=[];
  for(const h of handles.values())for(const em of h.emitters){
   const p=em.current=resolve(em);if(p)work.push([h.id,em,p]);
  }
  for(const [id,em,p] of work){
   if(em.kind==='flame'&&p.physical)p.intensity*=1-clamp(wetness(p.position)*2);
   if(em.cycle!==p.cycle){
    em.fraction=p.duration&&p.rate>0?.5:0;em.cycle=p.cycle;em.seed=(p.seed+em.cycle)>>>0;em.done=false;
    if(p.sound&&audio)audio.play(p.sound,{position:p.position});
    if(p.physical&&p.impulse)impulse({position:p.position,radius:p.scale*5,strength:p.impulse*p.scale});
    signals.emit('environment:start',{id,preset:p.name,position:p.position});
   }
   if(!p.intensity)continue;
   if(p.light&&lights.length<12)lights.push({position:plus(p.position,[0,p.size*p.scale,0]),radius:Math.max(1,p.scale*4),color:rgb(p.color),energy:p.light*p.intensity*(p.kind==='flame'?.87+.13*Math.sin(clock*17):1),shadow:p.shadow});
   if(p.kind==='surface'||p.kind==='arc')continue;
   const factor=({high:1,medium:.65,low:.34})[p.quality==='high'?quality:p.quality];
   em.fraction+=Math.min(dt,p.duration||dt)*p.rate*p.density*p.intensity*factor;
   const n=Math.floor(em.fraction);em.fraction-=n;
   const available=Math.min(n,budget-active.length);dropped+=n-available;
   for(let k=0;k<available;k++){
    emit(id,em,p);
    if(p.kind==='flame'&&k===0&&p.scale>.25&&em.seed%3===0){
     emit(id,em,{...p,size:.2,velocity:[0,1.2,0],color:'#736963',endColor:'#333343',opacity:.22,expansion:.46,lifetime:2.6},'cloud');
     emit(id,em,{...p,size:.024,spread:.72,expansion:0,lifetime:1.8},'spark');
    }
   }
  }
  for(let i=active.length-1;i>=0;i--){
   const q=active[i],{x,v,p,kind}=q;q.age+=dt;
   if(q.age>=q.life){retire(i);continue}
   const env=bounds.size?conditions(x):world;
   if(env.pressure<.01&&(['flame','volume'].includes(kind)||['smoke','steam'].includes(p.name))){retire(i);continue}
   const air=clamp(env.pressure),step=dt/p.accuracy;
   const shelter=air&&blocked(x,'wind')?0:air;
   for(let j=0;j<p.accuracy;j++){
    for(let a=0;a<3;a++){
     v[a]+=step*(p.acceleration[a]+(a===1?p.buoyancy*air-env.gravity*p.gravity:Math.sin(q.seed*85+a+clock*4)*p.turbulence*air));
     if(kind!=='grass')x[a]+=(v[a]+env.wind[a]*p.wind*shelter)*step;
    }
   }
   if((precipitation.includes(kind)&&(env.cover>=1||env.pressure<.01))||(p.zone&&!weight(x,p.zone))){retire(i);continue}
   if(p.collision==='none')continue;
   const y=ground(x[0],x[2]);
   if(Number.isFinite(y)&&x[1]<=y){
    x[1]=y+.008;
    if(p.physical&&!q.hit){
     const s=surface(x);
     if(kind==='flake'||(kind==='rain'&&env.temperature<0))s.snow=clamp(s.snow+.022);
     if(kind==='rain'||kind==='drop')s.wet=clamp(s.wet+.035);
     if(p.name.includes('dust'))s.dust=clamp(s.dust+.012);
     signals.emit('environment:impact',{position:[...x],preset:p.name});
    }
    q.hit=true;
    if(p.collision==='bounce'&&Math.abs(v[1])>.4)v[1]=Math.abs(v[1])*.38;
    else if(p.collision==='splash'){
     q.kind='ring';q.size=.02;q.age=0;q.life=.28;q.v=[0,0,0];q.p={...p,gravity:0,wind:0,turbulence:0,collision:'none',expansion:1};
    }else retire(i);
   }
  }
  for(const s of [...surfaces.values()]){
   const temp=conditions(s.x).temperature;
   const melt=Math.min(s.snow,dt*Math.max(0,temp)*.001);
   s.wet=clamp(s.wet+melt-dt*Math.max(0,temp)*.0004);
   s.snow-=melt;
   if(s.wet>.72){
    // Transfer overflow only to a downhill neighbour, capped to avoid oscillation.
    let x=s.x[0],z=s.x[2],low=s.x[1]-.01;
    for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
     const h=ground(s.x[0]+dx,s.x[2]+dz);
     if(Number.isFinite(h)&&h<low){low=h;x=s.x[0]+dx;z=s.x[2]+dz}
    }
    if(low<s.x[1]-.01){
     const target=surface([x,low,z]),flow=Math.min(dt*.18,s.wet-.72,1-target.wet);
     target.wet+=flow;s.wet-=flow;
    }
   }
  }
  for(const [id,h] of handles)if(h.emitters.every(e=>e.done)&&!h.off.length&&!active.some(q=>q.id===id))remove(id);
  lastMs=performance.now()-began;
 }
 function visibility(pos){
  let extinction=0;
  for(const h of handles.values())for(const em of h.emitters){
   const p=em.current;if(!p?.physical||!['volume','cloud'].includes(p.kind))continue;
   if(p.zone&&!weight(pos,p.zone))continue;
   const center=plus(p.position,[0,p.dimensions[1]*p.scale/2,0]);
   const d=Math.max(...pos.map((x,i)=>Math.abs(x-center[i])/(p.dimensions[i]*p.scale/2+p.size*.25)));
   extinction+=clamp((1-d)*4)*p.opacity*p.density*p.intensity;
  }
  return Math.exp(-extinction*3);
 }
 function load(doc){
  const validDoc=validateEnvironment(doc);
  const old=[...handles.keys()],ids=[];
  const oldBounds=bounds;
  bounds=zoneMap(validDoc.zones??zones);
  const originals=new Map(handles),previous=clock;handles.clear();clock=0;
  try{for(const e of validDoc.effects)ids.push(add(e))}catch(err){
   bounds=oldBounds;clock=previous;ids.forEach(remove);originals.forEach((h,id)=>handles.set(id,h));throw err;
  }
  originals.forEach((h,id)=>handles.set(id,h));
  old.forEach(remove);surfaces.clear();lights.length=0;spawned=dropped=lastMs=0;
  authoredZones=validDoc.zones;authoredWorld=validDoc.world;Object.assign(world,structuredClone(initial),structuredClone(authoredWorld??{}));return ids;
 }
 return {add,patch,remove,update,load,world,conditions,visibility,wetness,signals,lights,particles:active,surfaces,
  emitters:()=>[...handles.values()].flatMap(h=>h.emitters.map(e=>e.current).filter(Boolean)),
  save:()=>structuredClone({version:1,...(authoredZones?{zones:authoredZones}:{}),...(authoredWorld?{world:authoredWorld}:{}),effects:[...handles.values()].map(h=>h.spec)}),
  metrics:()=>({seconds:clock,handles:handles.size,particles:active.length,capacity:budget,pooled:free.length,dropped,spawned,cpuMs:lastMs,cells:surfaces.size}),
  dispose(){for(const id of [...handles.keys()])remove(id);free.length=0;surfaces.clear();lights.length=0;closed=true}};
}
