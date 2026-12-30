/** Values are SI unless specified. Typed presets, no eval or runtime package imports. */
const schema={};
function scalar(key,min,max,value,unit='ratio'){schema[key]={min,max,value,unit,type:'number'}}
for(const [k,v,unit] of [['position',[0,0,0],'m'],['orientation',[0,0,0],'degrees XYZ'],['dimensions',[1,1,1],'m'],['velocity',[0,0,0],'m/s'],['acceleration',[0,0,0],'m/s²']])
 schema[k]={type:'vec3',value:v,unit,min:k==='dimensions'?.001:-1e6,max:1e6};
for(const k of ['color','endColor'])schema[k]={type:'color',value:'#ffffff',unit:'sRGB'};
for(const [k,v] of Object.entries({shape:['box','sphere','point','disc'],collision:['none','stop','bounce','splash'],quality:['high','medium','low'],interaction:['physical','visual']}))
 schema[k]={type:'enum',options:v,value:v[0]};
for(const k of ['sound','attach','zone'])schema[k]={type:'string',value:''};
for(const args of [
 ['seed',0,4294967295,1,'integer'],['intensity',0,10,1],['density',0,10,1],['opacity',0,1,1],
 ['temperature',-273.15,10000,20,'°C'],['rate',0,5000,30,'particles/s'],['size',.001,200,.1,'m'],
 ['spread',0,100,.2,'m/s'],['turbulence',0,40,.1,'m/s²'],['wind',0,5,1],['gravity',-5,5,0],
 ['buoyancy',-40,40,0,'m/s²'],['lifetime',.02,120,2,'s'],['duration',0,86400,0,'s; zero loops'],
 ['expansion',-1,80,0,'m/s'],['dissipation',0,10,1],['light',0,100,0],['shadow',0,1,0],
 ['reflectivity',0,1,0],['distortion',0,1,0],['accuracy',1,8,1,'integer'],['impulse',0,500,0,'N·s'],
 ['scale',.01,100,1],['delay',0,86400,0,'s'],['repeat',0,86400,0,'s']
])scalar(...args);
export {schema};
const defaults=Object.fromEntries(Object.entries(schema).map(([k,v])=>[k,v.value]));
export const library=Object.create(null);
const V=(y)=>[0,y,0];
function family(group,kind,list,base,extra={}){
 for(const [id,scale] of Object.entries(list)){
  library[id]={group,kind,params:{...defaults,...base,scale,...extra[id]}};
 }
}
family('Thermal','flame',{candle:.18,torch:.55,campfire:1,fireplace:1.25,'structural-fire':3,'forest-fire':7,'electrical-fire':.6,fire:1},
 {dimensions:[.46,.1,.46],shape:'disc',velocity:V(.85),size:.35,spread:.14,rate:68,buoyancy:1.8,turbulence:.42,lifetime:.88,expansion:-.27,color:'#fff2ac',endColor:'#ff4308',temperature:980,light:7,distortion:.22},
 {'electrical-fire':{color:'#efffff',endColor:'#446aff'}});
family('Thermal','spark',{sparks:1,embers:.6,'rocket-exhaust':2,'thruster-emissions':1},
 {dimensions:[.09,.1,.09],velocity:V(3.5),gravity:.8,size:.032,spread:2.8,lifetime:1.5,color:'#fffbc0',endColor:'#ff4c00',collision:'bounce',rate:55},
 {embers:{buoyancy:.65,gravity:0,velocity:V(1.2),spread:.9},'rocket-exhaust':{velocity:V(9),gravity:0,size:.19,rate:220,spread:1,lifetime:.47},'thruster-emissions':{velocity:V(7),gravity:0,rate:200,spread:.65,size:.15,lifetime:.45,endColor:'#529bff'}});
family('Atmosphere','cloud',{smoke:1,steam:.7,'heat-distortion':.55,'escaping-gas':.65},
 {dimensions:[.25,.12,.25],velocity:V(.8),spread:.18,expansion:.58,buoyancy:.32,opacity:.38,color:'#79787a',endColor:'#313646',size:.65,lifetime:4,turbulence:.32,rate:13},
 {steam:{color:'#e4f6ff',endColor:'#b5d8ee',temperature:105},'heat-distortion':{distortion:.85,opacity:.07},'escaping-gas':{color:'#e4f9ff',velocity:V(3),lifetime:.75,spread:.52}});
family('Atmosphere','volume',{fog:1,'ground-fog':1,mist:.75,haze:1,clouds:1,'atmospheric-scattering':1,'light-shafts':1,sandstorm:1},
 {dimensions:[12,4,12],rate:16,spread:0,velocity:[.08,0,0],size:3.8,opacity:.12,lifetime:7,color:'#ccdce7',endColor:'#a8becd'},
 {'ground-fog':{dimensions:[12,2,12],size:2.4},haze:{opacity:.045},clouds:{position:V(3),opacity:.36},'light-shafts':{dimensions:[.35,6,.35],size:.55,color:'#ffeabe'},sandstorm:{velocity:[3,0,0],opacity:.26,color:'#c59965',endColor:'#8a6341'}});
family('Weather','rain',{drizzle:.68,rain:1,'heavy-rain':1,sleet:1,hail:1,'storm-rain':1},
 {dimensions:[13,5,13],velocity:V(-6),size:.017,color:'#bddfff',endColor:'#adc8ef',gravity:.55,lifetime:1.4,rate:700,opacity:.74,collision:'splash'},
 {drizzle:{rate:330},'heavy-rain':{rate:1550},'storm-rain':{rate:1350},hail:{collision:'bounce',size:.065,temperature:-3},sleet:{temperature:-1,size:.035}});
family('Weather','flake',{snow:1,blizzard:1,frost:1,condensation:1},
 {dimensions:[12,6,12],velocity:V(-1),size:.049,spread:.3,temperature:-5,rate:260,turbulence:.35,lifetime:6,collision:'stop'},
 {blizzard:{velocity:[3,-2,0],rate:580},frost:{dimensions:[6,.1,6],lifetime:12},condensation:{size:.018,temperature:4,dimensions:[4,2,.1]}});
family('Weather','vortex',{tornado:1,'dust-devil':.4,wind:1},
 {dimensions:[2,5,2],velocity:V(.96),lifetime:5,size:.67,rate:88,opacity:.36,color:'#b5b1a4',endColor:'#56626f'},
 {wind:{dimensions:[6,2,5],velocity:[3,0,0],size:.035,opacity:.5}});
family('Impact','burst',{'small-explosion':.5,'large-explosion':2,fireball:1,'electrical-burst':.6,'volcanic-activity':2},
 {shape:'point',rate:800,duration:.19,size:.51,expansion:.9,spread:4,lifetime:.86,color:'#fff6a5',endColor:'#ff4008',impulse:45,light:25},
 {'electrical-burst':{color:'#dbfaff',endColor:'#456dff',size:.13},'volcanic-activity':{velocity:V(5),duration:0,gravity:.8,rate:50}});
family('Impact','shard',{debris:1,'impact-particles':.45,'ground-impact':.8,'structural-destruction':1,'falling-rocks':1,avalanche:2,dust:1,'dust-displacement':1,'lunar-dust':1},
 {shape:'point',rate:330,duration:.32,velocity:V(3),gravity:1,size:.09,spread:2.4,lifetime:2,collision:'bounce',color:'#ad9072',endColor:'#807a79'},
 {'falling-rocks':{position:V(5),duration:0,rate:14,velocity:V(-1),size:.31},avalanche:{position:V(6),rate:70,duration:0,color:'#e5faff'},dust:{gravity:.02,velocity:V(.35),spread:.5,duration:0,size:.02,rate:180},'lunar-dust':{velocity:V(.45),spread:.75,size:.026,color:'#e2d9c0',endColor:'#918877',duration:.14,collision:'stop'}});
family('Water','drop',{waterfall:1,fountain:1,splash:1,'ocean-spray':1,'leaking-pipe':.5,drips:1,geyser:1},
 {dimensions:[.18,.05,.18],velocity:V(6),spread:1,gravity:1,collision:'splash',size:.07,rate:200,lifetime:2,color:'#b7f6ff',endColor:'#328dd4'},
 {waterfall:{dimensions:[3,.2,.3],position:V(4),velocity:V(-2),rate:580},splash:{velocity:V(3),spread:3,duration:.16},'leaking-pipe':{velocity:[3,0,0],position:V(1)},drips:{position:V(2),velocity:V(0),rate:2,spread:0},geyser:{velocity:V(10),rate:400,lifetime:3}});
family('Water','surface',{waves:1,'flowing-water':1,flooding:1,'surface-accumulation':1,lava:1,'molten-material':1},
 {dimensions:[6,.14,6],rate:1,size:.12,opacity:.78,color:'#2486ad',endColor:'#acebff',reflectivity:.65,turbulence:.45},
 {lava:{color:'#670f02',endColor:'#ffb928',temperature:1150,light:8},'molten-material':{color:'#ff5c04',endColor:'#ffe376',temperature:1300},flooding:{velocity:V(.16)},'surface-accumulation':{turbulence:.03}});
family('Nature','drift',{'falling-leaves':1,pollen:1,'floating-seeds':1,'airborne-insects':1,'underwater-particles':1,bubbles:1,'magical-particles':1},
 {dimensions:[7,3,7],velocity:V(.14),rate:72,lifetime:5,turbulence:.28,size:.035,color:'#ffdf78',endColor:'#fff3ba'},
 {'falling-leaves':{velocity:V(-.54),size:.14,color:'#eea33c',endColor:'#a33118'},bubbles:{velocity:V(.73),color:'#8de7ff',size:.11},'underwater-particles':{color:'#7ddffb'},'airborne-insects':{turbulence:1.2},'magical-particles':{color:'#f793ff',endColor:'#756cff'}});
family('Nature','grass',{'windblown-vegetation':1},{dimensions:[7,.01,6],color:'#315929',endColor:'#bcde67',rate:900,lifetime:1,size:.57,spread:0});
family('Energy','ring',{ripples:1,shockwave:1,'pressure-wave':1,portal:1,'energy-shield':1,'energy-field':1,teleportation:1},
 {size:.08,expansion:2.6,rate:2,lifetime:1.45,color:'#a4edff',endColor:'#5c92ff',shape:'point',spread:0,position:V(.04)},
 {shockwave:{impulse:26,duration:.15,rate:8},'pressure-wave':{duration:.18,impulse:33,rate:6},portal:{orientation:[90,0,0],position:V(1.65),size:2.7,expansion:.3,rate:7},'energy-shield':{size:2,position:V(1),rate:10},teleportation:{velocity:V(1.35),rate:14,duration:1.4}});
family('Energy','arc',{lightning:1,'electrical-arcs':.4,plasma:.65,'photon-trails':.55,'alien-atmosphere':1},
 {dimensions:[.4,4,.4],position:[0,0,0],rate:24,light:14,size:.046,color:'#ebfbff',endColor:'#579fff',lifetime:.13},
 {lightning:{duration:.25,light:65,dimensions:[2,7,2]},plasma:{size:.15},'photon-trails':{orientation:[90,0,0]},'alien-atmosphere':{dimensions:[5,5,4],color:'#e18eff'}});
export const compounds={
 thunderstorm:[{preset:'storm-rain'},{preset:'lightning',params:{repeat:5,delay:1}}],
 'vehicle-explosion':[{preset:'fireball'},{preset:'heat-distortion',params:{duration:2}},{preset:'shockwave'},{preset:'sparks',params:{duration:.42}},{preset:'debris'},{preset:'smoke',params:{delay:.12,duration:7}},{preset:'fire',params:{delay:.4,duration:5}}],
 'summer-storm':[{preset:'heavy-rain'},{preset:'windblown-vegetation'},{preset:'ground-fog',params:{opacity:.055}},{preset:'lightning',params:{repeat:5,delay:1}},{preset:'waves',params:{scale:.54}}],
 'winter-front':[{preset:'blizzard'},{preset:'mist'},{preset:'wind'}]
};
export const examples={
 valley:{preset:'ground-fog',params:{dimensions:[30,2,30],velocity:[.12,0,0],turbulence:.24,density:1.8}},
 storm:{preset:'summer-storm',curves:{intensity:[[0,.1],[6,1]]}},
 crash:{preset:'vehicle-explosion',on:'collision'}
};
