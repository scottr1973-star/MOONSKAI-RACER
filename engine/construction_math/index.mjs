/* Moonskai native construction mathematics.
 * No renderer-specific objects or dependencies.
 */

const finite=Number.isFinite;

function vector3(v){
  if(!Array.isArray(v)||v.length!==3||!v.every(finite))
    throw new TypeError('Expected finite XYZ vector');
  return v;
}

export function snapConstructionPoint(point,{
  step=[1,1,1],origin=[0,0,0],
  axes=[true,true,true]
}={}){
  vector3(point);
  vector3(step);
  vector3(origin);

  if(step.some(v=>v<=0)||
     !Array.isArray(axes)||axes.length!==3)
    throw new RangeError('Invalid snapping configuration');

  return point.map((v,i)=>axes[i]
    ?origin[i]+Math.round((v-origin[i])/step[i])*step[i]
    :v);
}

export function constructionDimensions(positions){
  if(!(positions instanceof Float32Array||
       positions instanceof Float64Array)||
     positions.length<3||positions.length%3!==0)
    throw new TypeError('Invalid geometry positions');

  const min=[Infinity,Infinity,Infinity];
  const max=[-Infinity,-Infinity,-Infinity];

  for(let i=0;i<positions.length;i++){
    const v=positions[i],a=i%3;

    if(!finite(v))throw new RangeError('Invalid vertex');

    min[a]=Math.min(min[a],v);
    max[a]=Math.max(max[a],v);
  }

  return {
    min,max,
    size:max.map((v,i)=>v-min[i]),
    center:max.map((v,i)=>(v+min[i])/2)
  };
}

export function resizeConstructionGeometry(positions,target,{
  anchor='center'
}={}){
  vector3(target);

  if(target.some(v=>v<0)||
     !['center','minimum'].includes(anchor))
    throw new RangeError('Invalid target dimensions');

  const bounds=constructionDimensions(positions);
  const pivot=anchor==='center'?bounds.center:bounds.min;

  const scale=bounds.size.map((v,i)=>{
    if(v===0&&target[i]!==0)
      throw new RangeError('Cannot expand collapsed axis');
    return v===0?1:target[i]/v;
  });

  const out=new Float32Array(positions.length);

  for(let i=0;i<out.length;i++){
    const a=i%3;
    out[i]=pivot[a]+(positions[i]-pivot[a])*scale[a];

    if(!finite(out[i]))
      throw new RangeError('Geometry overflow');
  }

  return out;
}

export function createConstructionVolume({
  dimensions=[32,32,32],
  spacing=1,
  origin=[0,0,0],
  filled=false
}={}){
  vector3(dimensions);
  vector3(origin);

  if(!dimensions.every(v=>Number.isInteger(v)&&v>0)||
     dimensions.reduce((a,b)=>a*b,1)>4194304||
     !finite(spacing)||spacing<=0)
    throw new RangeError('Invalid volume configuration');

  const cells=new Uint8Array(
    dimensions.reduce((a,b)=>a*b,1)
  );

  if(filled)cells.fill(1);

  return {
    dimensions:[...dimensions],
    spacing,
    origin:[...origin],
    cells
  };
}

function volumeCheck(volume){
  if(!volume)throw new TypeError('Invalid volume');

  const {dimensions,spacing,origin,cells}=volume;
  vector3(dimensions);
  vector3(origin);

  if(!dimensions.every(v=>Number.isInteger(v)&&v>0)||
     dimensions.reduce((a,b)=>a*b,1)>4194304||
     !finite(spacing)||spacing<=0||
     !(cells instanceof Uint8Array)||
     cells.length!==dimensions.reduce((a,b)=>a*b,1))
    throw new TypeError('Invalid volume');

  return volume;
}

export function editConstructionVolume(volume,{
  center=[0,0,0],
  radius=1,
  operation='subtract'
}={}){
  const v=volumeCheck(volume);
  vector3(center);

  if(!finite(radius)||radius<=0||
     !['add','subtract'].includes(operation))
    throw new RangeError('Invalid volume operation');

  const out={
    dimensions:[...v.dimensions],
    spacing:v.spacing,
    origin:[...v.origin],
    cells:new Uint8Array(v.cells)
  };

  const [w,h,d]=v.dimensions;
  const lo=center.map((p,i)=>Math.max(0,
    Math.floor((p-radius-v.origin[i])/v.spacing)));

  const hi=center.map((p,i)=>Math.min(v.dimensions[i]-1,
    Math.ceil((p+radius-v.origin[i])/v.spacing)));

  for(let z=lo[2];z<=hi[2];z++){
    for(let y=lo[1];y<=hi[1];y++){
      for(let x=lo[0];x<=hi[0];x++){
        const p=[x,y,z].map((a,i)=>
          v.origin[i]+(a+.5)*v.spacing);

        if(Math.hypot(...p.map((a,i)=>a-center[i]))<=radius)
          out.cells[(z*h+y)*w+x]=operation==='add'?1:0;
      }
    }
  }

  return out;
}

export function constructionVolumeContains(volume,point){
  const v=volumeCheck(volume);
  vector3(point);

  const p=point.map((a,i)=>
    Math.floor((a-v.origin[i])/v.spacing));

  if(p.some((a,i)=>a<0||a>=v.dimensions[i]))
    return false;

  const [w,h]=v.dimensions;
  return v.cells[(p[2]*h+p[1])*w+p[0]]!==0;
}

export function constructionVolumeMesh(volume,{
  maxFaces=250000
}={}){
  const v=volumeCheck(volume);

  if(!Number.isInteger(maxFaces)||maxFaces<1||
     maxFaces>1000000)
    throw new RangeError('Invalid face budget');

  const [w,h,d]=v.dimensions;
  const positions=[],indices=[];

  const sides=[
    [[-1,0,0],[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]],
    [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]],
    [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
    [[0,1,0],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]],
    [[0,0,-1],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]],
    [[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]]
  ];

  function solid(x,y,z){
    return x>=0&&y>=0&&z>=0&&
      x<w&&y<h&&z<d&&v.cells[(z*h+y)*w+x]!==0;
  }

  for(let z=0;z<d;z++){
    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){
        if(!solid(x,y,z))continue;

        for(const [normal,corners] of sides){
          if(solid(x+normal[0],y+normal[1],z+normal[2]))
            continue;

          if(indices.length/6>=maxFaces)
            throw new RangeError('Volume face budget exceeded');

          const base=positions.length/3;

          for(const corner of corners){
            const p=[x,y,z].map((a,i)=>
              v.origin[i]+(a+corner[i])*v.spacing);
            positions.push(...p);
          }

          indices.push(base,base+1,base+2,
                       base,base+2,base+3);
        }
      }
    }
  }

  return {
    positions:new Float32Array(positions),
    indices:new Uint32Array(indices)
  };
}

export function evaluateMultiplaneLayers(layers,{
  camera=[0,0],focalDistance=10
}={}){
  if(!Array.isArray(layers)||
     !Array.isArray(camera)||camera.length!==2||
     !camera.every(finite)||
     !finite(focalDistance)||focalDistance<=0)
    throw new TypeError('Invalid multiplane settings');

  const ids=new Set();

  const result=layers.map(layer=>{
    if(!layer||typeof layer.id!=='string'||
       !layer.id||ids.has(layer.id))
      throw new TypeError('Invalid layer identity');

    ids.add(layer.id);

    const {
      depth=0,x=0,y=0,opacity=1,
      scale=1,visible=true
    }=layer;

    if(![depth,x,y,opacity,scale].every(finite)||
       depth<=-focalDistance||
       opacity<0||opacity>1||scale<=0)
      throw new RangeError('Invalid multiplane layer');

    const perspective=focalDistance/(focalDistance+depth);

    return {
      id:layer.id,depth,opacity,visible,
      x:(x-camera[0])*perspective,
      y:(y-camera[1])*perspective,
      scale:scale*perspective
    };
  });

  return result.sort((a,b)=>b.depth-a.depth);
}


/* Native parametric and physical construction. */

export function createParametricSolid({
  shape='box',
  dimensions=[32,32,32],
  spacing=1,
  origin=[0,0,0],
  center=null,
  size=null
}={}){
  if(!['box','sphere','ellipsoid','cylinder'].includes(shape))
    throw new TypeError('Unsupported solid shape');

  const volume=createConstructionVolume({
    dimensions,spacing,origin
  });

  const extent=dimensions.map(v=>v*spacing);

  const c=center??origin.map(
    (v,i)=>v+extent[i]/2
  );

  const s=size??extent;

  vector3(c);
  vector3(s);

  if(s.some(v=>v<=0))
    throw new RangeError('Invalid solid size');

  const [w,h,d]=dimensions;

  for(let z=0;z<d;z++){
    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){
        const q=[x,y,z].map((v,i)=>
          (origin[i]+(v+.5)*spacing-c[i])/(s[i]/2)
        );

        let inside=false;

        if(shape==='box')
          inside=q.every(v=>Math.abs(v)<=1);

        if(shape==='ellipsoid')
          inside=q.reduce((n,v)=>n+v*v,0)<=1;

        if(shape==='sphere'){
          const r=Math.min(...s)/2;
          inside=Math.hypot(
            ...q.map((v,i)=>v*s[i]/2)
          )<=r;
        }

        if(shape==='cylinder')
          inside=Math.abs(q[1])<=1&&
            q[0]*q[0]+q[2]*q[2]<=1;

        if(inside)
          volume.cells[(z*h+y)*w+x]=1;
      }
    }
  }

  return volume;
}

export function constructionCrossSection(volume,{
  axis='y',index=0
}={}){
  const v=volumeCheck(volume);
  const a=['x','y','z'].indexOf(axis);

  if(a<0||!Number.isInteger(index)||
     index<0||index>=v.dimensions[a])
    throw new RangeError('Invalid cross section');

  const axes=[0,1,2].filter(i=>i!==a);
  const width=v.dimensions[axes[0]];
  const height=v.dimensions[axes[1]];

  const pixels=new Uint8Array(width*height);
  const [w,h]=v.dimensions;

  let occupied=0;

  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const p=[0,0,0];
      p[a]=index;
      p[axes[0]]=x;
      p[axes[1]]=y;

      const solid=v.cells[
        (p[2]*h+p[1])*w+p[0]
      ]!==0;

      pixels[y*width+x]=solid?255:0;
      if(solid)occupied++;
    }
  }

  return {
    axis,index,width,height,pixels,
    occupied,
    area:occupied*v.spacing*v.spacing
  };
}

function segmentDistanceSquared(p,a,b){
  const ab=b.map((v,i)=>v-a[i]);
  const ap=p.map((v,i)=>v-a[i]);

  const length=ab.reduce((n,v)=>n+v*v,0);

  const t=length===0?0:Math.max(0,Math.min(1,
    ap.reduce((n,v,i)=>n+v*ab[i],0)/length
  ));

  return p.reduce((n,v,i)=>{
    const delta=v-a[i]-ab[i]*t;
    return n+delta*delta;
  },0);
}

export function sweepConstructionVolume(volume,{
  start,end,radius=1,operation='subtract'
}={}){
  const v=volumeCheck(volume);

  vector3(start);
  vector3(end);

  if(!finite(radius)||radius<=0||
     !['add','subtract'].includes(operation))
    throw new RangeError('Invalid sweep operation');

  const out={
    dimensions:[...v.dimensions],
    spacing:v.spacing,
    origin:[...v.origin],
    cells:new Uint8Array(v.cells)
  };

  const lo=start.map((p,i)=>Math.max(0,
    Math.floor(
      (Math.min(p,end[i])-radius-v.origin[i])/v.spacing
    )
  ));

  const hi=start.map((p,i)=>Math.min(v.dimensions[i]-1,
    Math.floor(
      (Math.max(p,end[i])+radius-v.origin[i])/v.spacing
    )
  ));

  const [w,h]=v.dimensions;
  const r2=radius*radius;

  for(let z=lo[2];z<=hi[2];z++){
    for(let y=lo[1];y<=hi[1];y++){
      for(let x=lo[0];x<=hi[0];x++){
        const p=[x,y,z].map((n,i)=>
          v.origin[i]+(n+.5)*v.spacing
        );

        if(segmentDistanceSquared(p,start,end)<=r2)
          out.cells[(z*h+y)*w+x]=
            operation==='add'?1:0;
      }
    }
  }

  return out;
}

export function constructionVolumeStatistics(volume){
  const v=volumeCheck(volume);

  let occupied=0;

  for(const cell of v.cells)
    if(cell!==0)occupied++;

  const cellVolume=v.spacing**3;

  return {
    cells:v.cells.length,
    occupied,
    empty:v.cells.length-occupied,
    solidVolume:occupied*cellVolume,
    emptyVolume:(v.cells.length-occupied)*cellVolume,
    fillRatio:occupied/v.cells.length
  };
}

export function constructionVolumeIntersectsBox(volume,{
  minimum,maximum
}={}){
  const v=volumeCheck(volume);

  vector3(minimum);
  vector3(maximum);

  if(maximum.some((p,i)=>p<=minimum[i]))
    throw new RangeError('Invalid collision box');

  const lo=minimum.map((p,i)=>Math.max(0,
    Math.floor((p-v.origin[i])/v.spacing)
  ));

  const hi=maximum.map((p,i)=>Math.min(v.dimensions[i]-1,
    Math.ceil((p-v.origin[i])/v.spacing)-1
  ));

  const [w,h]=v.dimensions;

  for(let z=lo[2];z<=hi[2];z++){
    for(let y=lo[1];y<=hi[1];y++){
      for(let x=lo[0];x<=hi[0];x++){
        if(v.cells[(z*h+y)*w+x]!==0)
          return true;
      }
    }
  }

  return false;
}
