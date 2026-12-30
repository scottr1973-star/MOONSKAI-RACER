/** Revision-checked native scene commands; shared GUI adapter, never evaluates source. */
const types=new Set(['addMesh','replaceMesh','removeMesh','addNode','pullCopy','updateNode','removeNode','camera','rename']);
const keys={layout:['type','revision','panel','bounds'],inspect:['type'],snapshot:['type'],apply:['type','revision','operations'],select:['type','revision','id'],undo:['type','revision'],redo:['type','revision']};
export function executeNativeEditorCommand(command,adapter){
 const rev=()=>adapter.revision();
 try{
  if(!command||typeof command!=='object'||Array.isArray(command)||!Object.hasOwn(keys,command.type)||Object.keys(command).some(k=>!keys[command.type].includes(k)))throw Error('Unsupported or malformed editor command');
  const type=command.type;
  if(type==='inspect'||type==='snapshot')return {ok:true,revision:rev(),...(type==='inspect'?{state:adapter.inspect()}:{scene:adapter.snapshot()})};
  if(!Number.isSafeInteger(command.revision)||command.revision!==rev())throw Error('Revision conflict: inspect the current scene and retry deliberately');
  if(type==='layout'){
   if(!adapter.layout||!command.bounds||typeof command.bounds!=='object')throw Error('Layout unavailable');
   adapter.layout(command.panel,command.bounds);
  }else if(type==='apply'){
   if(!Array.isArray(command.operations)||command.operations.length<1||command.operations.length>1024||command.operations.some(op=>!op||typeof op!=='object'||!types.has(op.type)))throw Error('Invalid or oversized native scene operation batch');
   if(!adapter.commit(command.operations))throw Error(adapter.error()||'Scene rejected transaction');
  }else if(type==='select'){
   if(command.id!==null&&(typeof command.id!=='string'||!adapter.hasNode(command.id)))throw Error('Unknown node selection');
   adapter.select(command.id);
  }else if(!adapter.history(type))throw Error('No '+type+' history available');
  return {ok:true,revision:rev(),state:adapter.inspect()};
 }catch(e){return {ok:false,revision:rev(),error:e.message??String(e)}}
}
