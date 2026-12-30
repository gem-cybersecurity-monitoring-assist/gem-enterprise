#!/usr/bin/env node
// Private, bounded engine qualification. Never a production worker or publisher.
import { open, mkdir, lstat, link, unlink, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join, isAbsolute } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { localOrigin } from './studio.mjs';
import { verifyActingInputs, SOULX_ENGINE } from './acting.mjs';
import { assemble, probeMedia, validateAssembly } from './assemble.mjs';

const DOC=8*1024*1024, VIDEO=64*1024*1024;
const sha=b=>createHash('sha256').update(b).digest('hex');
const check=(ok,code)=>{if(!ok)throw new Error(code);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const missing=e=>e.code==='ENOENT';

async function bytes(path,limit=DOC){
  const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const st=await fd.stat();
    check(st.isFile()&&st.size>0&&st.size<=limit,'INVALID_LOCAL_FILE');
    const b=Buffer.alloc(st.size);
    let p=0;
    while(p<b.length){const {bytesRead:n}=await fd.read(b,p,b.length-p,p);check(n>0,'LOCAL_FILE_CHANGED');p+=n;}
    const after=await fd.stat();
    check(after.size===st.size&&after.mtimeMs===st.mtimeMs,'LOCAL_FILE_CHANGED');
    return b;
  }finally{await fd.close();}
}
async function maybe(path,limit=DOC){
  try{return await bytes(path,limit);}catch(e){if(missing(e))return null;throw e;}
}
async function privateDir(path){
  const st=await lstat(path);
  check(st.isDirectory()&&(st.mode&0o077)===0&&st.uid===process.getuid()&&await realpath(path)===path,'PRIVATE_DIRECTORY_REQUIRED');
}
// Write and sync before linking. Exclusive final filename protects concurrent
// invocations and is the persistent submission lease, not a disposable lock.
async function save(path,data){
  const scratch=path+'.'+randomUUID()+'.tmp';
  const fd=await open(scratch,'wx',0o600);
  try{await fd.writeFile(data);await fd.sync();}finally{await fd.close();}
  try{
    await link(scratch,path);
    const dir=await open(resolve(path,'..'),'r');
    try{await dir.sync();}finally{await dir.close();}
  }finally{await unlink(scratch);}
}
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
async function saveSame(path,data,limit=DOC){
  try{await save(path,data);}catch(e){
    if(e.code!=='EEXIST')throw e;
    check(sha(await bytes(path,limit))===sha(data),'JOURNAL_CONFLICT');
  }
}
async function request(origin,path,limit,fetcher,options={}){
  const r=await fetcher(origin+path,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
  check(r.ok&&r.body,'LOCAL_ENGINE_REQUEST_FAILED');
  const reader=r.body.getReader(), chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;check(size<=limit,'LOCAL_ENGINE_RESPONSE_TOO_LARGE');chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  check(size>0,'EMPTY_ENGINE_RESPONSE');
  return Buffer.concat(chunks,size);
}
const json=async(...args)=>JSON.parse(await request(...args));
function outputOf(record){
  check(record.status?.completed===true&&record.status?.status_str==='success','ENGINE_RENDER_NOT_SUCCESSFUL');
  check(obj(record.outputs),'ENGINE_OUTPUT_MISSING');
  const candidates=[];
  for(const node of Object.values(record.outputs))if(obj(node))
    for(const list of Object.values(node))if(Array.isArray(list))
      for(const item of list)if(obj(item)&&typeof item.filename==='string'&&/\.mp4$/i.test(item.filename))candidates.push(item);
  check(candidates.length===1,'EXPECTED_SINGLE_MP4');
  const {filename,subfolder='',type}=candidates[0];
  check(type==='output'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\.mp4$/i.test(filename)&&
    typeof subfolder==='string'&&subfolder.length<=256&&
    (subfolder===''||subfolder.split('/').every(x=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(x))),'UNSAFE_ENGINE_OUTPUT');
  return '/view?'+new URLSearchParams({filename,subfolder,type});
}
function decode(path){
  const r=spawnSync('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-threads','2','-i',path,'-map','0:v:0','-map','0:a:0','-f','null','-'],{timeout:120000,stdio:'ignore'});
  check(r.status===0,'MEDIA_FULL_DECODE_FAILED');
}
async function runSoulx({prepared,shot,dir,comfyInputDir,pythonPath}){
  check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_SOULX_PYTHON_REQUIRED');
  const work=join(dir,'actor-'+shot.number);await mkdir(work,{mode:0o700});await privateDir(work);
  const [reference,audio]=shot.actingInputs.map(a=>({path:resolve(comfyInputDir,a.filename),sha256:a.sha256}));
  const job={runtime:prepared.actingBinding.runtime,reference,audio,seed:parseInt(shot.idempotencyKey.slice(0,7),16)};
  const jobPath=join(work,'job.json');await save(jobPath,encode(job));
  const r=spawnSync(pythonPath,['-I',fileURLToPath(new URL('./soulx-local.py',import.meta.url)),jobPath],{
    cwd:work,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:work,LANG:'C.UTF-8',HF_HUB_OFFLINE:'1',
      PYTHONNOUSERSITE:'1',OMP_NUM_THREADS:'2'},stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:12*60*1000,maxBuffer:1024*1024});
  check(r.status===0,'SOULX_LOCAL_INFERENCE_FAILED');
  const proof=JSON.parse(r.stdout);
  check(Number.isInteger(proof.frames)&&proof.frames>=125&&proof.frames<=168&&proof.nativeWidth===512&&proof.nativeHeight===512&&proof.fps===25,'INVALID_ACTOR_PROOF');
  return {data:await bytes(join(work,'actor.mp4'),VIDEO),proof};
}
export async function qualify({preparedPath,privateRoot,approvedSha,origin,comfyInputDir,enabled=false,offlineHostAttested=false,fetcher=fetch,pythonPath,soulxRenderer=runSoulx}){
  check(enabled===true&&offlineHostAttested===true,'QUALIFICATION_DISABLED');
  origin=localOrigin(origin);
  const raw=await bytes(preparedPath), prepared=JSON.parse(raw), hash=sha(raw);
  check(approvedSha===hash,'UNAPPROVED_PLAN_DIGEST');
  check(Array.isArray(prepared?.shots),'INVALID_PREPARED_PLAN');
  const manifest={schemaVersion:1,preparedSha256:hash,shots:prepared.shots.map(s=>({number:s.number,idempotencyKey:s.idempotencyKey,file:'shot-'+s.number+'.mp4',sha256:sha('placeholder')}))};
  validateAssembly(prepared,manifest,hash);
  const soulx=prepared.actingBinding?.engine===SOULX_ENGINE;
  if(soulx&&soulxRenderer===runSoulx)check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_SOULX_PYTHON_REQUIRED');
  for(const shot of prepared.shots){
    if(soulx)continue;
    check(obj(shot.comfyPrompt)&&Object.keys(shot.comfyPrompt).length>0&&Object.keys(shot.comfyPrompt).length<=256&&
      Object.values(shot.comfyPrompt).every(n=>obj(n)&&typeof n.class_type==='string'&&obj(n.inputs)),'INVALID_WORKFLOW_GRAPH');
  }
  await verifyActingInputs(prepared,comfyInputDir);
  const root=resolve(privateRoot);await privateDir(root);
  const dir=join(root,'qualification-'+hash);await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await privateDir(dir);
  await saveSame(join(dir,'prepared.json'),raw);
  const output=join(dir,'episode.mp4'), finalReceipt=await maybe(output+'.json');
  if(finalReceipt){
    const report=JSON.parse(finalReceipt);
    check(report.preparedSha256===hash&&report.media?.sha256===sha(await bytes(output,VIDEO*prepared.shots.length))&&
      report.media.width===1080&&report.media.height===1920&&report.externalPublicationTaken===false,'FINAL_RECEIPT_CONFLICT');
    probeMedia(output,prepared.shots.length*5,true,'1080p');decode(output);
    return {status:'PRIVATE_TECHNICAL_SAMPLE_READY',report,creativeQualification:'NOT_VERIFIED',externalPublicationTaken:false};
  }
  check(!(await maybe(output,VIDEO*prepared.shots.length)),'INCOMPLETE_ASSEMBLY_HOLD');
  for(const [i,shot] of prepared.shots.entries()){
    const stem=join(dir,'shot-'+shot.number), clip=stem+'.mp4';
    const intent=stem+'.intent.json', accepted=stem+'.accepted.json', ready=stem+'.ready.json';
    const done=await maybe(ready);
    if(done){
      const r=JSON.parse(done);
      check(r.idempotencyKey===shot.idempotencyKey&&r.sha256===sha(await bytes(clip,VIDEO)),'SHOT_RECEIPT_CONFLICT');
      manifest.shots[i].sha256=r.sha256;continue;
    }
    if(soulx){
      // The local renderer has no resumable provider job ID. A crash after
      // exclusive intent is an ambiguous hold, never an automatic rerender.
      await verifyActingInputs(prepared,comfyInputDir);
      try{await save(intent,encode({preparedSha256:hash,idempotencyKey:shot.idempotencyKey,engine:SOULX_ENGINE}));}
      catch(e){if(e.code==='EEXIST')throw Error('SUBMISSION_AMBIGUOUS_HOLD');throw e;}
      const {data,proof}=await soulxRenderer({prepared,shot,dir,comfyInputDir,pythonPath});
      check(Buffer.isBuffer(data)&&data.length>0&&data.length<=VIDEO&&Number.isInteger(proof?.frames)&&proof.frames>=125&&proof.frames<=168&&proof.nativeWidth===512&&proof.nativeHeight===512&&proof.fps===25,'INVALID_ACTOR_PROOF');
      await verifyActingInputs(prepared,comfyInputDir);
      await saveSame(clip,data,VIDEO);
      const media=probeMedia(clip,5);decode(clip);
      const r={idempotencyKey:shot.idempotencyKey,sha256:sha(data),sourceMedia:media,engine:SOULX_ENGINE,technicalFrameProof:proof};
      await saveSame(ready,encode(r));manifest.shots[i].sha256=r.sha256;continue;
    }
    let ack=await maybe(accepted);
    if(!ack){
      await verifyActingInputs(prepared,comfyInputDir);
      const client_id=randomUUID();
      // Any uncertainty after this exclusive durable intent is a hold. A
      // restart must never issue a second POST for the same shot.
      try{await save(intent,encode({client_id,preparedSha256:hash,idempotencyKey:shot.idempotencyKey}));}
      catch(e){if(e.code==='EEXIST')throw new Error('SUBMISSION_AMBIGUOUS_HOLD');throw e;}
      const result=await json(origin,'/prompt',DOC,fetcher,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({client_id,prompt:shot.comfyPrompt})});
      check(uuid(result.prompt_id)&&(!result.node_errors||Object.keys(result.node_errors).length===0),'ENGINE_SUBMISSION_UNCONFIRMED');
      ack=encode({prompt_id:result.prompt_id,client_id,idempotencyKey:shot.idempotencyKey});
      await save(accepted,ack);
    }
    const a=JSON.parse(ack), lease=JSON.parse(await bytes(intent));
    check(uuid(a.prompt_id)&&uuid(a.client_id)&&a.client_id===lease.client_id&&a.idempotencyKey===shot.idempotencyKey&&lease.idempotencyKey===shot.idempotencyKey&&lease.preparedSha256===hash,'SUBMISSION_JOURNAL_CONFLICT');
    const history=await json(origin,'/history/'+a.prompt_id,DOC,fetcher);
    if(!Object.hasOwn(history,a.prompt_id))return {status:'WAITING_FOR_LOCAL_RENDER',shot:shot.number,externalPublicationTaken:false};
    const record=history[a.prompt_id];
    if(record.status?.completed!==true&&record.status?.status_str!=='error')return {status:'WAITING_FOR_LOCAL_RENDER',shot:shot.number,externalPublicationTaken:false};
    const data=await request(origin,outputOf(record),VIDEO,fetcher);
    await saveSame(clip,data,VIDEO);
    const media=probeMedia(clip,5);decode(clip);
    const r={idempotencyKey:shot.idempotencyKey,sha256:sha(data),sourceMedia:media};
    await saveSame(ready,encode(r));manifest.shots[i].sha256=r.sha256;
  }
  await verifyActingInputs(prepared,comfyInputDir);
  await saveSame(join(dir,'manifest.json'),encode(manifest));
  // Separate exclusive assembly lease; an interrupted assembly is reviewed,
  // not silently overwritten. Keep the private sample separate from TokMetric.
  try{await save(join(dir,'assembly.intent.json'),encode({preparedSha256:hash}));}
  catch(e){if(e.code==='EEXIST')throw new Error('ASSEMBLY_AMBIGUOUS_HOLD');throw e;}
  const report=await assemble(join(dir,'prepared.json'),join(dir,'manifest.json'),output,true,'1080p');
  decode(output);
  return {status:'PRIVATE_TECHNICAL_SAMPLE_READY',report,creativeQualification:'NOT_VERIFIED',externalPublicationTaken:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [preparedPath,privateRoot,approvedSha]=process.argv.slice(2);
  Promise.resolve().then(()=>{check(process.argv.length===5,'USAGE_QUALIFY_PLAN_PRIVATE_ROOT_SHA256');return qualify({preparedPath,privateRoot,approvedSha,comfyInputDir:process.env.GEM_STUDIO_COMFY_INPUT_DIR,origin:process.env.GEM_STUDIO_COMFY_URL||'http://127.0.0.1:8188',pythonPath:process.env.GEM_STUDIO_SOULX_PYTHON,enabled:process.env.GEM_STUDIO_QUALIFICATION_ENABLED==='true',offlineHostAttested:process.env.GEM_STUDIO_OFFLINE_HOST_ATTESTED==='true'});})
    .then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'QUALIFICATION_FAILED');process.exitCode=1;});
}
