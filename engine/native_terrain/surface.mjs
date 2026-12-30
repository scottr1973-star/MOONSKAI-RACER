import {proceduralSurface} from '../pixel_intelligence/index.mjs';
import {createNativeTerrain,classifyTerrain} from './index.mjs';
export function surfaceTerrain({half=5,cells=32,surface={},layers={}}={}){
 if(!Number.isInteger(cells)||cells<2||cells>120||!Number.isFinite(half)||half<=0||half>1000)throw Error('Invalid surface resolution');
 const width=cells+1,step=2*half/cells;
 const {field,normal}=proceduralSurface({...surface,width,height:width,strength:.5/step});
 const height=(x,z)=>field.values[Math.round((z+half)/step)*width+Math.round((x+half)/step)];
 const terrain=createNativeTerrain({half,cells,height}),weights=classifyTerrain(terrain,layers);
 const mesh=terrain.mesh;
 mesh.materials=['#738057','#bda273','#736f6c','#e9f1ff'].map((color,i)=>({...mesh.materials[0],name:['Ground','Shore','Rock','Snow'][i],color}));
 for(const face of mesh.faces){
  const blend=mesh.materials.map((_,k)=>face.v.reduce((sum,v)=>sum+weights[v][k],0));
  face.m=blend.indexOf(Math.max(...blend));
 }
 return {...terrain,weights,normal,field};
}
