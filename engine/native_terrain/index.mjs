/** Native indexed heightfield authoring and exact triangle support. Y up, metres. */
import {createMeshDocument,validateMeshDocument} from '../mesh_authoring/index.mjs';
export function createNativeTerrain({half=100,cells=80,height,material={},center=[0,0]}={}){
  if(!Number.isFinite(half)||half<=0||half>1000||!Number.isInteger(cells)||cells<2||cells>120||typeof height!=='function'||!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite))throw Error('Invalid terrain');
  const mesh=createMeshDocument('empty'),side=cells+1,step=2*half/cells;
  mesh.name='Native terrain'; Object.assign(mesh.materials[0],{color:'#73716c',roughness:.94,metallic:0,smooth:true},material);
  for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
    const x=center[0]-half+i*step,z=center[1]-half+j*step,y=height(x,z);
    if(!Number.isFinite(y)||Math.abs(y)>1000)throw Error('Invalid terrain height');
    mesh.vertices.push([x,y,z]);
  }
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const a=j*side+i,b=a+1,c=a+side,d=c+1;
    mesh.faces.push({v:[a,c,b],m:0},{v:[b,c,d],m:0});
  }
  validateMeshDocument(mesh);
  const heights=mesh.vertices.map(p=>p[1]);
  function heightAt(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x-center[0])>half||Math.abs(z-center[1])>half)return null;
    const u=(x-center[0]+half)/step,v=(z-center[1]+half)/step,i=Math.min(cells-1,Math.floor(u)),j=Math.min(cells-1,Math.floor(v));
    const f=u-i,g=v-j,a=j*side+i,b=a+1,c=a+side,d=c+1;
    return f+g<=1?heights[a]+f*(heights[b]-heights[a])+g*(heights[c]-heights[a]):heights[d]+(1-f)*(heights[c]-heights[d])+(1-g)*(heights[b]-heights[d]);
  }
  return {mesh,heightAt,half,cells,step};
}

// Fixed layer order avoids undefined descending smoothstep edges.
export function terrainWeights(elevation,flatness,{water=0,shore=2,snow=40,transition=8,rockStart=.9,rockFull=.5}={}){
 if(![water,shore,snow,transition,rockStart,rockFull,elevation,flatness].every(Number.isFinite)||shore<=0||transition<=0||rockStart<=rockFull||rockStart>1||rockFull<0||flatness<0||flatness>1)throw Error('Invalid terrain blend');
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 const beach=1-smooth((elevation-water)/shore);
 const cliff=(1-beach)*(1-smooth((flatness-rockFull)/(rockStart-rockFull)));
 const cover=(1-beach-cliff)*smooth((elevation-snow)/transition);
 return [Math.max(0,1-beach-cliff-cover),beach,cliff,cover];
}
export function classifyTerrain(terrain,settings){
 const {mesh,cells}=terrain;
 if(!Number.isInteger(cells)||mesh.vertices.length!==(cells+1)**2)throw Error('Expected native terrain');
 const side=cells+1,v=mesh.vertices;
 return v.map(([x,y,z],index)=>{
  const i=index%side,j=Math.floor(index/side);
  const a=v[i?index-1:index],b=v[i<cells?index+1:index];
  const c=v[j?index-side:index],d=v[j<cells?index+side:index];
  const flat=1/Math.hypot(1,(b[1]-a[1])/(b[0]-a[0]),(d[1]-c[1])/(d[2]-c[2]));
  return terrainWeights(y,flat,settings);
 });
}
