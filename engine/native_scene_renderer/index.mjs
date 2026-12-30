import {createResidencyBudget} from '../native_scene/relevance.mjs';
/** Native WebGL2 static scene backend. No Three.js. Opaque preview materials. */
import {collectNativeScene} from '../native_scene/index.mjs';
const VERT=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 texCoord;
layout(location=3) in mat4 instanceWorld;
uniform mat4 uViewProjection,uWorld;uniform bool uInstanced;
out vec3 p,n;out vec2 uv;
void main(){mat4 world=uInstanced?instanceWorld:uWorld;vec4 w=world*vec4(position,1.);p=w.xyz;n=transpose(inverse(mat3(world)))*normal;uv=texCoord;gl_Position=uViewProjection*w;}`;
const FRAG=`#version 300 es
precision highp float;
in vec3 p,n;in vec2 uv;out vec4 outColor;
uniform vec3 uColor,uEmissive,uEye,uView;uniform float uMetal,uRough;uniform bool uTextured,uOrtho,uUnlit,uSelected;
uniform sampler2D uAtlas;
vec3 srgb(vec3 x){return mix(12.92*x,1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),x));}
void main(){vec3 base=uTextured?texture(uAtlas,uv).rgb:uColor;vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);vec3 L=normalize(vec3(.45,.85,.62));vec3 V=uOrtho?uView:normalize(uEye-p);vec3 H=normalize(L+V);float ndl=max(dot(N,L),0.),ndh=max(dot(N,H),0.);vec3 f0=mix(vec3(.04),base,uMetal);float spec=pow(ndh,mix(120.,4.,uRough))*(1.-uRough*.6);vec3 lit=base*(.30+ndl*.83)*(1.-uMetal*.60)+f0*spec*.95+uEmissive+base*max(dot(N,normalize(vec3(-.6,.25,-.65))),0.)*.22;vec3 c=uUnlit?base:lit;if(uSelected)c=mix(c,vec3(.12,.82,.73),.30);outColor=vec4(srgb(clamp(c,0.,1.)),1.);}`;
const rgb=s=>[1,3,5].map(i=>{const x=parseInt(s.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});
const equal=(a,b)=>a&&a.length===b.length&&b.every((v,i)=>a[i]===v);
export function createNativeSceneRenderer(canvas,{pixelRatio=1,antialias=true,preserveDrawingBuffer=false,editorGrid=false}={}){
 if(!Number.isFinite(pixelRatio)||pixelRatio<=0||pixelRatio>3)throw Error('Invalid render pixel ratio');
 const gl=canvas.getContext('webgl2',{alpha:editorGrid,antialias,preserveDrawingBuffer});if(!gl)throw Error('WebGL2 is required for the native scene renderer');
 let program,loc,white,disposed=false,lost=false,resources=new Map(),frame={};let totals={geometryUploads:0,textureUploads:0,instanceUploads:0,resourceDisposals:0,contextRestores:0};
 function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e)}return s}
 function texture(size,pixels){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);gl.generateMipmap(gl.TEXTURE_2D);return t}
 function setup(){const v=compile(gl.VERTEX_SHADER,VERT),f=compile(gl.FRAGMENT_SHADER,FRAG);program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));loc={};for(const k of ['uViewProjection','uWorld','uInstanced','uColor','uEmissive','uEye','uView','uMetal','uRough','uTextured','uOrtho','uUnlit','uSelected','uAtlas'])loc[k]=gl.getUniformLocation(program,k);gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);white=texture(1,new Uint8Array([255,255,255,255]));gl.uniform1i(loc.uAtlas,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND)}
 function upload(data,resource){const asset={resource,primitives:[],tex:null,bytes:0};for(const p of data.primitives){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffers=[];for(const [i,a] of [p.positions,p.normals,p.uv].entries()){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,0,0);asset.bytes+=a.byteLength;totals.geometryUploads++}const ib=gl.createBuffer();buffers.push(ib);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,p.indices,gl.STATIC_DRAW);asset.bytes+=p.indices.byteLength;totals.geometryUploads++;const instance=gl.createBuffer();buffers.push(instance);gl.bindBuffer(gl.ARRAY_BUFFER,instance);gl.bufferData(gl.ARRAY_BUFFER,64,gl.DYNAMIC_DRAW);for(let j=0;j<4;j++){gl.enableVertexAttribArray(3+j);gl.vertexAttribPointer(3+j,4,gl.FLOAT,false,64,j*16);gl.vertexAttribDivisor(3+j,1)}asset.primitives.push({vao,buffers,instance,capacity:64,previous:null,count:p.indices.length,indexType:p.indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,material:p.material});}gl.bindVertexArray(null);if(data.texture){asset.tex=texture(data.texture.size,data.texture.pixels);totals.textureUploads++;asset.bytes+=data.texture.pixels.byteLength;}resources.set(resource.id,asset);return asset}
 function release(asset){for(const p of asset.primitives){gl.deleteVertexArray(p.vao);for(const b of p.buffers)gl.deleteBuffer(b)}if(asset.tex)gl.deleteTexture(asset.tex);totals.resourceDisposals++}
 function synchronize(graph){for(const [id,r] of resources)if(graph.mesh(id)!==r.resource){release(r);resources.delete(id)}}
 function material(asset,p,selected,unlit){const m=p.material;gl.uniform3fv(loc.uColor,rgb(m.color));gl.uniform3fv(loc.uEmissive,rgb(m.emissive??'#000000'));gl.uniform1f(loc.uMetal,m.metallic??0);gl.uniform1f(loc.uRough,m.roughness??.5);gl.uniform1i(loc.uTextured,!!asset.tex);gl.uniform1i(loc.uUnlit,unlit);gl.uniform1i(loc.uSelected,selected);gl.bindTexture(gl.TEXTURE_2D,asset.tex??white);gl.bindVertexArray(p.vao)}
 function instantiate(p,items){const data=new Float32Array(items.length*16);items.forEach((item,i)=>data.set(item.matrix,i*16));if(!equal(p.previous,data)){gl.bindBuffer(gl.ARRAY_BUFFER,p.instance);if(data.byteLength>p.capacity){p.capacity=2**Math.ceil(Math.log2(data.byteLength));gl.bufferData(gl.ARRAY_BUFFER,p.capacity,gl.DYNAMIC_DRAW)}gl.bufferSubData(gl.ARRAY_BUFFER,0,data);p.previous=data;totals.instanceUploads++}gl.uniform1i(loc.uInstanced,1);gl.drawElementsInstanced(gl.TRIANGLES,p.count,p.indexType,0,items.length)}
 function drawSingle(p,item){gl.uniform1i(loc.uInstanced,0);gl.uniformMatrix4fv(loc.uWorld,false,item.matrix);gl.drawElements(gl.TRIANGLES,p.count,p.indexType,0)}
 function dimensions(width,height){const w=Math.max(1,Math.round((width??canvas.clientWidth??canvas.width)*pixelRatio)),h=Math.max(1,Math.round((height??canvas.clientHeight??canvas.height)*pixelRatio));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;gl.viewport(0,0,w,h);return w/h}
 const residency=createResidencyBudget(resources,asset=>{
   frame.gpuBuffers-=asset.primitives.length*5;
   frame.estimatedStaticAndInstanceBytes-=asset.bytes+asset.primitives.reduce((sum,p)=>sum+p.capacity,0);
   if(asset.vertexSavings)frame.vertexBytesSaved-=asset.vertexSavings;
   release(asset);
 });
 function render(graph,camera,options={}){
   const limit=options.residencyBytes;
   if(limit!=null&&(!Number.isSafeInteger(limit)||limit<0))throw RangeError('Invalid residency budget');
   residency.begin();
   const result=renderViews(graph,camera,options);
   if(limit==null||result.contextLost)return result;
   const t=performance.now(),allocation=residency.finish(limit);
   Object.assign(frame,allocation,{resources:resources.size,cpuResidencyMs:performance.now()-t});
   return {...frame,...totals};
 }
 function renderViews(graph,camera=graph.document().camera,{width,height,instancing=true,cull=true,relevance,cast,selectedId=null,unlit=false}={}){if(disposed)throw Error('Native scene renderer disposed');if(lost||gl.isContextLost())return {...frame,contextLost:true};const started=performance.now(),aspect=dimensions(width,height),scene=collectNativeScene(graph,camera,aspect,{cull,relevance});synchronize(graph);gl.useProgram(program);if(editorGrid)gl.clearColor(0,0,0,0);else gl.clearColor(.035,.055,.079,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.activeTexture(gl.TEXTURE0);gl.uniformMatrix4fv(loc.uViewProjection,false,scene.matrices.viewProjection);gl.uniform3fv(loc.uEye,scene.matrices.camera.eye);gl.uniform3fv(loc.uView,scene.matrices.back);gl.uniform1i(loc.uOrtho,scene.matrices.camera.type==='orthographic');let draws=0,triangles=0,instancedDraws=0;const groups=new Map();for(const item of scene.items){if(cast?.has(item.resource.id))continue;let asset=resources.get(item.resource.id);if(!asset)asset=upload(item.data,item.resource);residency.touch(asset);const key=item.resource.id+(item.node.id===selectedId?':selected':'');if(!groups.has(key))groups.set(key,{asset,items:[],selected:item.node.id===selectedId});groups.get(key).items.push(item)}for(const {asset,items,selected} of groups.values()){for(const p of asset.primitives){material(asset,p,selected,unlit);if(instancing&&items.length>1){instantiate(p,items);draws++;instancedDraws++}else for(const item of items){drawSingle(p,item);draws++}triangles+=p.count/3*items.length}}gl.bindVertexArray(null);
 if(cast){
  const actors=cast.render(scene.items,scene.matrices.viewProjection,scene.matrices.camera.eye);
  draws+=actors.draws;triangles+=actors.triangles;
 }
 frame={drawCalls:draws,instancedDraws,triangles,...scene.counts,resources:resources.size,gpuBuffers:[...resources.values()].reduce((n,r)=>n+r.primitives.length*5,0),estimatedStaticAndInstanceBytes:[...resources.values()].reduce((n,r)=>n+r.bytes+r.primitives.reduce((a,p)=>a+p.capacity,0),0),cpuSubmissionMs:performance.now()-started,contextLost:false};return {...frame,...totals}}
 function onLost(e){e.preventDefault();lost=true;resources.clear()}function onRestore(){if(disposed)return;setup();lost=false;totals.contextRestores++}canvas.addEventListener('webglcontextlost',onLost);canvas.addEventListener('webglcontextrestored',onRestore);setup();
 return {render,metrics:()=>({...frame,...totals,contextLost:lost}),readPixels(){if(disposed||lost)throw Error('Renderer unavailable');const pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels},dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',onLost);canvas.removeEventListener('webglcontextrestored',onRestore);if(!lost){for(const r of resources.values())release(r);gl.deleteTexture(white);gl.deleteProgram(program)}resources.clear()}};
}
