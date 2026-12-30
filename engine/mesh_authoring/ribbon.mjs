import {cameraRail} from '../native_scene_renderer/motion.mjs';
import {createMeshDocument,validateMeshDocument} from './index.mjs';

// Use a single set of arc-length samples for adjacent horizontal strips.
// A vertical or folded span needs a transported frame instead of this Y-up tool.
export function ribbonSections(points,segments=64){
 if(!Array.isArray(points)||points.length>512||!Number.isInteger(segments)||segments<2||segments>1024)throw Error('Invalid ribbon resolution');
 const rail=cameraRail(points),centers=Array.from({length:segments+1},(_,i)=>rail.at(i/segments));
 const samples=centers.map((center,i)=>{
  const prev=centers[Math.max(0,i-1)],next=centers[Math.min(segments,i+1)];
  const x=next[0]-prev[0],z=next[2]-prev[2],length=Math.hypot(x,z);
  if(!(length>1e-6))throw Error('Degenerate or vertical ribbon');
  return {center,right:[z/length,0,-x/length]};
 });
 return ({left=-1,right=1,drop=0}={})=>{
  if(![left,right,drop].every(Number.isFinite)||left>=right)throw Error('Invalid ribbon offsets');
  const mesh=createMeshDocument('empty');mesh.name='Rail surface';
  for(const s of samples){
   const n=mesh.vertices.length;
   for(const offset of [left,right])mesh.vertices.push(s.center.map((x,k)=>x+s.right[k]*offset-(k===1?drop:0)));
   if(!n)continue;
   for(const v of [[n-2,n,n-1],[n-1,n,n+1]]){
    const [a,b,c]=v.map(i=>mesh.vertices[i]);
    if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<=1e-9)throw Error('Ribbon folds across its local radius');
    mesh.faces.push({v,m:0});
   }
  }
  return validateMeshDocument(mesh);
 };
}
