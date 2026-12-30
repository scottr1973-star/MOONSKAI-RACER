/* Moonskai native pixel intelligence.
 * Renderer-independent RGBA8 processing.
 */

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=Number.isFinite;

export function createPixelImage(width,height,pixels=null){
  if(!Number.isInteger(width)||!Number.isInteger(height)||
     width<1||height<1||width*height>16777216)
    throw new RangeError('Invalid image dimensions');
  if(pixels!==null&&
     (!(pixels instanceof Uint8Array||
        pixels instanceof Uint8ClampedArray)||
      pixels.length!==width*height*4))
    throw new TypeError('Invalid RGBA8 pixels');
  return {
    width,height,
    pixels:pixels===null
      ?new Uint8ClampedArray(width*height*4)
      :new Uint8ClampedArray(pixels)
  };
}

function check(image){
  if(!image||!Number.isInteger(image.width)||
     !Number.isInteger(image.height)||
     image.width<1||image.height<1||
     image.width*image.height>16777216||
     !(image.pixels instanceof Uint8ClampedArray)||
     image.pixels.length!==image.width*image.height*4)
    throw new TypeError('Invalid pixel image');
  return image;
}

export function readPixel(image,x,y){
  check(image);
  if(!Number.isInteger(x)||!Number.isInteger(y)||
     x<0||y<0||x>=image.width||y>=image.height)
    throw new RangeError('Pixel outside image');
  const i=(y*image.width+x)*4;
  return Array.from(image.pixels.subarray(i,i+4));
}

export function scanPixelImage(image){
  const {width,height,pixels}=check(image);
  const histogram=new Uint32Array(256);
  const sum=[0,0,0,0];
  let opaque=0,transparent=0;
  for(let i=0;i<pixels.length;i+=4){
    for(let c=0;c<4;c++)sum[c]+=pixels[i+c];
    const l=Math.round(
      .2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
    );
    histogram[l]++;
    if(pixels[i+3]===255)opaque++;
    if(pixels[i+3]===0)transparent++;
  }
  const count=width*height;
  return {
    width,height,count,opaque,transparent,
    partial:count-opaque-transparent,
    average:sum.map(v=>v/count),
    histogram
  };
}

export function pixelHeightField(image,{
  minimum=0,maximum=1,channel='luminance'
}={}){
  const {width,height,pixels}=check(image);
  if(!finite(minimum)||!finite(maximum)||maximum<minimum)
    throw new RangeError('Invalid height range');
  const channels={red:0,green:1,blue:2,alpha:3};
  if(channel!=='luminance'&&!Object.hasOwn(channels,channel))
    throw new TypeError('Invalid channel');
  const values=new Float32Array(width*height);
  for(let i=0;i<values.length;i++){
    const p=i*4;
    const v=channel==='luminance'
      ?.2126*pixels[p]+.7152*pixels[p+1]+.0722*pixels[p+2]
      :pixels[p+channels[channel]];
    values[i]=minimum+(maximum-minimum)*v/255;
  }
  return {width,height,values};
}

function fieldCheck(field){
  if(!field||!Number.isInteger(field.width)||
     !Number.isInteger(field.height)||
     field.width<1||field.height<1||
     !(field.values instanceof Float32Array)||
     field.values.length!==field.width*field.height)
    throw new TypeError('Invalid height field');
  return field;
}

function sample(field,x,y){
  return field.values[
    clamp(y,0,field.height-1)*field.width+
    clamp(x,0,field.width-1)
  ];
}

export function pixelEdgeMap(image){
  const f=pixelHeightField(image);
  const out=createPixelImage(f.width,f.height);
  for(let y=0;y<f.height;y++){
    for(let x=0;x<f.width;x++){
      const a=sample(f,x-1,y-1);
      const b=sample(f,x,y-1);
      const c=sample(f,x+1,y-1);
      const d=sample(f,x-1,y);
      const e=sample(f,x+1,y);
      const g=sample(f,x-1,y+1);
      const h=sample(f,x,y+1);
      const j=sample(f,x+1,y+1);
      const gx=c+2*e+j-a-2*d-g;
      const gy=g+2*h+j-a-2*b-c;
      const v=clamp(Math.hypot(gx,gy)*255/4,0,255);
      out.pixels.set([v,v,v,255],(y*f.width+x)*4);
    }
  }
  return out;
}

export function pixelNormalMap(field,{strength=1}={}){
  const f=fieldCheck(field);
  if(!finite(strength)||strength<0)
    throw new RangeError('Invalid normal strength');
  const out=createPixelImage(f.width,f.height);
  for(let y=0;y<f.height;y++){
    for(let x=0;x<f.width;x++){
      const dx=(sample(f,x+1,y)-sample(f,x-1,y))*strength;
      const dy=(sample(f,x,y+1)-sample(f,x,y-1))*strength;
      const n=Math.hypot(dx,dy,1);
      out.pixels.set([
        127.5*(1-dx/n),
        127.5*(1-dy/n),
        127.5*(1+1/n),255
      ],(y*f.width+x)*4);
    }
  }
  return out;
}

export function compositePixelLayers(width,height,layers){
  const out=createPixelImage(width,height);
  if(!Array.isArray(layers))
    throw new TypeError('Invalid layers');
  for(const layer of layers){
    if(layer.visible===false)continue;
    const src=check(layer.image);
    const opacity=layer.opacity??1;
    const mask=layer.mask??null;
    if(src.width!==width||src.height!==height||
       !finite(opacity)||opacity<0||opacity>1||
       (mask!==null&&
        (!(mask instanceof Uint8Array)||
         mask.length!==width*height)))
      throw new TypeError('Invalid layer');
    for(let i=0;i<out.pixels.length;i+=4){
      const sa=src.pixels[i+3]/255*opacity*
        (mask===null?1:mask[i/4]/255);
      const da=out.pixels[i+3]/255;
      const alpha=sa+da*(1-sa);
      for(let c=0;c<3;c++){
        out.pixels[i+c]=alpha===0?0:
          (src.pixels[i+c]*sa+
           out.pixels[i+c]*da*(1-sa))/alpha;
      }
      out.pixels[i+3]=alpha*255;
    }
  }
  return out;
}

export function applyPixelBrush(image,{
  x,y,radius=8,opacity=1,hardness=.75,
  mode='paint',color=[255,255,255,255],
  sourceX=x,sourceY=y
}={}){
  const src=check(image);
  if(![x,y,radius,opacity,hardness,sourceX,sourceY].every(finite)||
     radius<=0||opacity<0||opacity>1||
     hardness<0||hardness>1||
     !['paint','erase','clone','burn','dodge'].includes(mode)||
     !Array.isArray(color)||color.length!==4||
     !color.every(v=>finite(v)&&v>=0&&v<=255))
    throw new TypeError('Invalid brush settings');

  const out=createPixelImage(src.width,src.height,src.pixels);

  for(let py=Math.max(0,Math.floor(y-radius));
      py<=Math.min(src.height-1,Math.ceil(y+radius));py++){
    for(let px=Math.max(0,Math.floor(x-radius));
        px<=Math.min(src.width-1,Math.ceil(x+radius));px++){
      const d=Math.hypot(px-x,py-y)/radius;
      if(d>1)continue;
      const a=opacity*(d<=hardness?1:
        (1-d)/Math.max(.000001,1-hardness));
      const i=(py*src.width+px)*4;

      if(mode==='erase'){
        out.pixels[i+3]*=1-a;
        continue;
      }
      if(mode==='burn'||mode==='dodge'){
        for(let c=0;c<3;c++){
          const v=src.pixels[i+c];
          out.pixels[i+c]=mode==='burn'
            ?v*(1-a):v+(255-v)*a;
        }
        continue;
      }

      let rgba=color;
      if(mode==='clone'){
        const sx=Math.round(sourceX+px-x);
        const sy=Math.round(sourceY+py-y);
        if(sx<0||sy<0||sx>=src.width||sy>=src.height)
          continue;
        const j=(sy*src.width+sx)*4;
        rgba=src.pixels.subarray(j,j+4);
      }

      const sa=a*rgba[3]/255;
      const da=src.pixels[i+3]/255;
      const oa=sa+da*(1-sa);

      for(let c=0;c<3;c++){
        out.pixels[i+c]=oa===0?0:
          (rgba[c]*sa+src.pixels[i+c]*da*(1-sa))/oa;
      }
      out.pixels[i+3]=oa*255;
    }
  }
  return out;
}

export function heightFieldGeometry(field,{
  spacing=1,heightScale=1
}={}){
  const f=fieldCheck(field);
  if(!finite(spacing)||spacing<=0||!finite(heightScale))
    throw new RangeError('Invalid geometry scale');
  if(f.width*f.height>1048576)
    throw new RangeError('Geometry exceeds vertex budget');

  const positions=new Float32Array(f.width*f.height*3);
  const indices=new Uint32Array(
    Math.max(0,f.width-1)*Math.max(0,f.height-1)*6
  );

  for(let y=0;y<f.height;y++){
    for(let x=0;x<f.width;x++){
      const i=y*f.width+x;
      const h=f.values[i]*heightScale;
      if(!finite(h))throw new RangeError('Invalid elevation');
      positions.set([x*spacing,h,y*spacing],i*3);
    }
  }

  let k=0;
  for(let y=0;y<f.height-1;y++){
    for(let x=0;x<f.width-1;x++){
      const a=y*f.width+x;
      const b=a+1,c=a+f.width,d=c+1;
      indices.set([a,c,b,b,c,d],k);
      k+=6;
    }
  }
  return {positions,indices};
}


/* Native displacement and image interpretation. */

export function createPixelDisplacement(width,height){
  createPixelImage(width,height);
  return {
    width,height,
    offsets:new Float32Array(width*height*2)
  };
}

function displacementCheck(field){
  if(!field||
     !Number.isInteger(field.width)||
     !Number.isInteger(field.height)||
     field.width<1||field.height<1||
     field.width*field.height>16777216||
     !(field.offsets instanceof Float32Array)||
     field.offsets.length!==field.width*field.height*2)
    throw new TypeError('Invalid displacement field');
  return field;
}

export function displacePixelField(field,{
  x,y,dx,dy,radius=20,strength=1
}={}){
  const f=displacementCheck(field);
  if(![x,y,dx,dy,radius,strength].every(finite)||
     radius<=0||strength<0||strength>1)
    throw new TypeError('Invalid displacement brush');

  const out={
    width:f.width,height:f.height,
    offsets:new Float32Array(f.offsets)
  };

  for(let py=Math.max(0,Math.floor(y-radius));
      py<=Math.min(f.height-1,Math.ceil(y+radius));py++){
    for(let px=Math.max(0,Math.floor(x-radius));
        px<=Math.min(f.width-1,Math.ceil(x+radius));px++){
      const d=Math.hypot(px-x,py-y)/radius;
      if(d>=1)continue;
      const t=1-d;
      const weight=t*t*(3-2*t)*strength;
      const i=(py*f.width+px)*2;
      out.offsets[i]-=dx*weight;
      out.offsets[i+1]-=dy*weight;
    }
  }
  return out;
}

export function liquifyPixelImage(image,field){
  const src=check(image);
  const f=displacementCheck(field);

  if(src.width!==f.width||src.height!==f.height)
    throw new TypeError('Displacement dimensions differ');

  const out=createPixelImage(src.width,src.height);

  for(let y=0;y<src.height;y++){
    for(let x=0;x<src.width;x++){
      const i=y*src.width+x;

      if(!finite(f.offsets[i*2])||
         !finite(f.offsets[i*2+1]))
        throw new RangeError('Invalid displacement');

      const sx=clamp(x+f.offsets[i*2],0,src.width-1);
      const sy=clamp(y+f.offsets[i*2+1],0,src.height-1);

      const x0=Math.floor(sx),y0=Math.floor(sy);
      const x1=Math.min(x0+1,src.width-1);
      const y1=Math.min(y0+1,src.height-1);
      const u=sx-x0,v=sy-y0;

      const samples=[
        [(y0*src.width+x0)*4,(1-u)*(1-v)],
        [(y0*src.width+x1)*4,u*(1-v)],
        [(y1*src.width+x0)*4,(1-u)*v],
        [(y1*src.width+x1)*4,u*v]
      ];

      let alpha=0;
      const rgb=[0,0,0];

      for(const [p,w] of samples){
        const a=src.pixels[p+3]/255*w;
        alpha+=a;
        for(let c=0;c<3;c++)
          rgb[c]+=src.pixels[p+c]*a;
      }

      for(let c=0;c<3;c++)
        out.pixels[i*4+c]=alpha>0?rgb[c]/alpha:0;

      out.pixels[i*4+3]=alpha*255;
    }
  }

  return out;
}

export function magneticPixelPath(image,start,end,{
  edgeWeight=8,maxPixels=262144
}={}){
  const src=check(image);
  const w=src.width,h=src.height,n=w*h;

  if(!finite(edgeWeight)||edgeWeight<0||
     !Number.isInteger(maxPixels)||maxPixels<1||
     n>Math.min(maxPixels,1048576))
    throw new RangeError('Invalid path budget');

  function point(p){
    if(!Array.isArray(p)||p.length!==2||
       !p.every(Number.isInteger)||
       p[0]<0||p[1]<0||p[0]>=w||p[1]>=h)
      throw new RangeError('Invalid path endpoint');
    return p[1]*w+p[0];
  }

  const first=point(start),last=point(end);
  const edge=pixelEdgeMap(src).pixels;
  const distance=new Float64Array(n);
  distance.fill(Infinity);

  const previous=new Int32Array(n);
  previous.fill(-1);

  const heap=[];

  function push(item){
    let i=heap.length;
    heap.push(item);
    while(i>0){
      const p=(i-1)>>1;
      if(heap[p][0]<=item[0])break;
      heap[i]=heap[p];
      i=p;
    }
    heap[i]=item;
  }

  function pop(){
    const first=heap[0];
    const tail=heap.pop();
    if(heap.length){
      let i=0;
      while(i*2+1<heap.length){
        let c=i*2+1;
        if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;
        if(heap[c][0]>=tail[0])break;
        heap[i]=heap[c];
        i=c;
      }
      heap[i]=tail;
    }
    return first;
  }

  distance[first]=0;
  push([0,first]);

  while(heap.length){
    const [cost,i]=pop();
    if(cost!==distance[i])continue;
    if(i===last)break;

    const x=i%w,y=Math.floor(i/w);

    for(let dy=-1;dy<=1;dy++){
      for(let dx=-1;dx<=1;dx++){
        if(dx===0&&dy===0)continue;

        const nx=x+dx,ny=y+dy;
        if(nx<0||ny<0||nx>=w||ny>=h)continue;

        const j=ny*w+nx;
        const e=(edge[i*4]+edge[j*4])/510;
        const next=cost+Math.hypot(dx,dy)*
          (1+edgeWeight*(1-e));

        if(next<distance[j]){
          distance[j]=next;
          previous[j]=i;
          push([next,j]);
        }
      }
    }
  }

  const path=[];
  let i=last;

  while(i!==-1){
    path.push([i%w,Math.floor(i/w)]);
    if(i===first)break;
    i=previous[i];
  }

  return path.reverse();
}

export function pixelPolygonMask(width,height,polygon){
  createPixelImage(width,height);

  if(!Array.isArray(polygon)||polygon.length<3||
     !polygon.every(p=>Array.isArray(p)&&
       p.length===2&&p.every(finite)))
    throw new TypeError('Invalid polygon');

  const mask=new Uint8Array(width*height);

  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      let inside=false;
      const px=x+.5,py=y+.5;

      for(let i=0,j=polygon.length-1;
          i<polygon.length;j=i++){
        const [ax,ay]=polygon[i];
        const [bx,by]=polygon[j];

        if((ay>py)!==(by>py)&&
           px<(bx-ax)*(py-ay)/(by-ay)+ax)
          inside=!inside;
      }

      mask[y*width+x]=inside?255:0;
    }
  }

  return mask;
}

export function classifyPixelPalette(image,palette,{
  tolerance=30,minimumAlpha=128
}={}){
  const src=check(image);

  if(!Array.isArray(palette)||palette.length<1||
     palette.length>256||
     !finite(tolerance)||tolerance<0||
     !finite(minimumAlpha)||minimumAlpha<0||
     minimumAlpha>255)
    throw new TypeError('Invalid palette settings');

  const ids=new Set();

  for(const entry of palette){
    if(!entry||typeof entry.id!=='string'||
       !entry.id||ids.has(entry.id)||
       !Array.isArray(entry.color)||
       entry.color.length!==3||
       !entry.color.every(v=>finite(v)&&v>=0&&v<=255))
      throw new TypeError('Invalid palette entry');

    ids.add(entry.id);
  }

  const labels=new Int32Array(src.width*src.height);
  labels.fill(-1);

  const counts=new Uint32Array(palette.length);
  let unmatched=0;

  for(let i=0;i<labels.length;i++){
    const p=i*4;

    if(src.pixels[p+3]<minimumAlpha){
      unmatched++;
      continue;
    }

    let best=-1,distance=Infinity;

    for(let j=0;j<palette.length;j++){
      const c=palette[j].color;

      const d=Math.hypot(
        src.pixels[p]-c[0],
        src.pixels[p+1]-c[1],
        src.pixels[p+2]-c[2]
      );

      if(d<distance){
        best=j;
        distance=d;
      }
    }

    if(distance<=tolerance){
      labels[i]=best;
      counts[best]++;
    }else unmatched++;
  }

  return {
    width:src.width,height:src.height,
    ids:palette.map(p=>p.id),
    labels,counts,unmatched
  };
}

// Periodic seam with a shortened period. Blend corresponding samples in the
// overlap, leaving the last and first output samples adjacent in source space.
export function wrapPixelImage(image,{axis='x',fraction=.14,curve='cosine',field='color'}={}){
 check(image);
 if(!['x','y'].includes(axis)||!['cosine','linear'].includes(curve)||!['normal','color'].includes(field)||!Number.isFinite(fraction)||fraction<=0||fraction>.5)throw Error('Invalid wrap settings');
 const horizontal=axis==='x',n=horizontal?image.width:image.height;
 const band=Math.round(n*fraction),period=n-band;
 if(band<2||band>period)throw Error('Overlap needs at least two samples per side');
 const out=createPixelImage(horizontal?period:image.width,horizontal?image.height:period),p=image.pixels;
 const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
 const srgb=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
 for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){
  const i=horizontal?x:y,a=4*(y*image.width+x),o=4*(y*out.width+x);
  if(i>=band){out.pixels.set(p.subarray(a,a+4),o);continue}
  const b=a+4*period*(horizontal?1:image.width),t=i/(band-1),w=curve==='linear'?t:(1-Math.cos(Math.PI*t))/2;
  const u=w*p[a+3],v=(1-w)*p[b+3],sum=u+v;
  out.pixels[o+3]=sum;
  if(!sum)continue;
  if(field==='normal'){
   const xyz=[0,1,2].map(k=>(u*p[a+k]+v*p[b+k])/sum/127.5-1);
   const length=Math.hypot(...xyz);
   for(let k=0;k<3;k++)out.pixels[o+k]=127.5*(1+(length>1e-6?xyz[k]/length:Number(k===2)));
  }else for(let k=0;k<3;k++)out.pixels[o+k]=255*srgb((u*linear(p[a+k]/255)+v*linear(p[b+k]/255))/sum);
 }
 return out;
}

// One displacement authority for visible detail and native terrain support.
// All coordinates and stamp radii are in samples. Work is bounded before drawing.
export function proceduralSurface({width=256,height=256,seed=1,wavelength=24,amplitude=.04,grain=.01,stamps=[],strength=1}={}){
 if(![width,height,seed].every(Number.isSafeInteger)||width<2||height<2||width>2048||height>2048||
    ![wavelength,amplitude,grain,strength].every(finite)||wavelength<2||Math.abs(amplitude)>100||grain<0||grain>10||strength<0||strength>1000||
    !Array.isArray(stamps)||stamps.length>4096)throw Error('Invalid surface budget');
 let work=0;
 for(const {x,y,rx,ry,depth} of stamps){
  if(![x,y,rx,ry,depth].every(finite)||rx<=0||ry<=0||Math.abs(depth)>100||
   (work+=(Math.ceil(rx)*2+1)*(Math.ceil(ry)*2+1))>16777216)throw Error('Invalid surface stamp');
 }
 const values=new Float32Array(width*height),field={width,height,values};
 let rng=seed>>>0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  rng=(Math.imul(1664525,rng)+1013904223)>>>0;
  values[y*width+x]=amplitude*Math.sin(2*Math.PI*x/wavelength+.6*Math.sin(y/wavelength))+(rng/4294967296-.5)*grain;
 }
 for(const {x,y,rx,ry,depth} of stamps)
  for(let j=Math.max(0,Math.ceil(y-ry));j<=Math.min(height-1,y+ry);j++)
   for(let i=Math.max(0,Math.ceil(x-rx));i<=Math.min(width-1,x+rx);i++){
    const w=Math.max(0,1-((i-x)/rx)**2-((j-y)/ry)**2);
    values[j*width+i]-=depth*w*w;
   }
 return {field,normal:pixelNormalMap(field,{strength})};
}
