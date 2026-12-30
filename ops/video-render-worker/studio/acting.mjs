#!/usr/bin/env node
// Private reference + voiced dialogue -> existing ComfyUI qualification plan.
// No model install, hosted call, queue, publisher or claim of creative success.
import { constants } from 'node:fs';
import { open,lstat,realpath,link,unlink } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import { resolve,dirname,join,relative,isAbsolute,extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateBrief,validateEpisode,modelName,localOrigin } from './studio.mjs';
import { inspectWav } from './voice.mjs';

const DOC=8*1024*1024,IMAGE=16*1024*1024,WAV=250000;
export const SOULX_ENGINE='soulx-flashhead-lite-q8';
const SOULX_MODEL_SHA='29f186f666a4b1ee8af257a2163d521545d94c600c46d97998c57d6fefc95751';
const sha=b=>createHash('sha256').update(b).digest('hex'),digest=x=>sha(JSON.stringify(x));
const check=(ok,code)=>{if(!ok)throw Error(code);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const assetName=x=>typeof x==='string'&&/^gem-[a-f0-9]{64}\.(png|jpg|wav)$/.test(x);
async function privateDir(path){
  const s=await lstat(path);check(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&await realpath(path)===path,'PRIVATE_DIRECTORY_REQUIRED');
}
async function bytes(path,limit){
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await f.stat();check(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size>0&&s.size<=limit,'INVALID_PRIVATE_FILE');
    const b=Buffer.alloc(s.size);let p=0;
    while(p<b.length){const {bytesRead}=await f.read(b,p,b.length-p,p);check(bytesRead>0,'LOCAL_FILE_CHANGED');p+=bytesRead;}
    const end=await f.stat();check(end.size===s.size&&end.mtimeMs===s.mtimeMs,'LOCAL_FILE_CHANGED');return b;
  }finally{await f.close();}
}
async function immutable(path,b,limit){
  const temp=path+'.'+randomUUID()+'.tmp';
  try{
    const f=await open(temp,'wx',0o600);try{await f.writeFile(b);await f.sync();}finally{await f.close();}
    try{await link(temp,path);}catch(e){if(e.code!=='EEXIST')throw e;check((await bytes(path,limit)).equals(b),'STAGED_ASSET_CONFLICT');}
    const dir=await open(dirname(path),'r');try{await dir.sync();}finally{await dir.close();}
  }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}
async function input(root,path,limit){
  const absolute=resolve(path),r=relative(root,absolute);
  check(r&&!r.startsWith('..')&&!isAbsolute(r),'PRIVATE_INPUT_REQUIRED');await privateDir(dirname(absolute));return bytes(absolute,limit);
}
function boundNode(graph,info,binding,kind,classes=null,inputName=null){
  check(exact(binding,['nodeId','input'])&&key(binding.nodeId)&&key(binding.input)&&Object.hasOwn(graph,binding.nodeId),'INVALID_ACTING_BINDING');
  const n=graph[binding.nodeId],schema=info[n.class_type]?.input;
  check(Object.hasOwn(n.inputs,binding.input)&&typeof n.inputs[binding.input]===kind&&
    (Object.hasOwn(schema?.required??{},binding.input)||Object.hasOwn(schema?.optional??{},binding.input))&&
    (!classes||classes.includes(n.class_type))&&(!inputName||binding.input===inputName),'INVALID_ACTING_BINDING');
}
function links(v,g){
  if(Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&Number.isSafeInteger(v[1])&&v[1]>=0&&Object.hasOwn(g,v[0]))return [v[0]];
  return [];
}
// Traverse only API-format graph links. Require the actual conditioning
// nodes to be on the video output dependency path, not merely dead nodes.
function ancestors(graph,value){
  const seen=new Set(),visiting=new Set();
  function visit(id){
    check(!visiting.has(id),'CYCLIC_ACTING_GRAPH');if(seen.has(id))return;
    visiting.add(id);
    for(const v of Object.values(graph[id].inputs))for(const p of links(v,graph))visit(p);
    visiting.delete(id);seen.add(id);
  }
  for(const id of links(value,graph))visit(id);
  return seen;
}
export function validateActingGraph(p,info,spoken){
  const keys=['workflow','video','image','audio','seed','outputNodeId',...(spoken?['voiceConditionerId','imageConditionerId']:[])];
  check(exact(p,keys)&&obj(p.workflow)&&obj(info),'INVALID_ACTING_GRAPH');
  const g=p.workflow,entries=Object.entries(g);
  check(entries.length>=5&&entries.length<=256,'INVALID_ACTING_GRAPH_SIZE');
  for(const [id,n] of entries){
    check(key(id)&&obj(n)&&typeof n.class_type==='string'&&Object.hasOwn(info,n.class_type)&&obj(n.inputs),'WORKFLOW_NODE_UNAVAILABLE');
    // Prevent unreviewed custom graph execution channels. Installed
    // approved graph review remains necessary even for normal node names.
    check(!/http|request|webhook|remote|api|download|upload|script|exec|shell/i.test(n.class_type),'EXTERNAL_OR_SCRIPT_NODE_NOT_ALLOWED');
    const schema=info[n.class_type]?.input;
    for(const k of Object.keys(n.inputs))check(Object.hasOwn(schema?.required??{},k)||Object.hasOwn(schema?.optional??{},k),'WORKFLOW_INPUT_UNAVAILABLE');
    for(const v of Object.values(n.inputs)){
      if(Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&Number.isInteger(v[1]))check(Object.hasOwn(g,v[0])&&v[1]>=0,'GRAPH_LINK_INVALID');
      if(typeof v==='string')check(!/https?:\/\//i.test(v),'EXTERNAL_URL_IN_GRAPH');
    }
  }
  boundNode(g,info,p.image,'string',['LoadImage'],'image');
  boundNode(g,info,p.audio,'string',['LoadAudio'],'audio');
  boundNode(g,info,p.video,'string');boundNode(g,info,p.seed,'number');
  check(new Set([p.image,p.audio,p.video,p.seed].map(x=>x.nodeId+':'+x.input)).size===4,'DUPLICATE_ACTING_BINDINGS');
  check(key(p.outputNodeId)&&g[p.outputNodeId]?.class_type==='VHS_VideoCombine','EXPECTED_VHS_VIDEO_OUTPUT');
  const output=g[p.outputNodeId].inputs;
  if(Object.hasOwn(output,'filename_prefix'))check(typeof output.filename_prefix==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(output.filename_prefix),'UNSAFE_OUTPUT_PREFIX');
  if(Object.hasOwn(output,'save_output'))check(output.save_output===true,'VIDEO_OUTPUT_REQUIRED');
  const imagePath=ancestors(g,output.images),audioPath=ancestors(g,output.audio);
  check(imagePath.has(p.image.nodeId)&&imagePath.has(p.video.nodeId)&&imagePath.has(p.seed.nodeId)&&audioPath.has(p.audio.nodeId),'ACTING_GRAPH_OUTPUT_NOT_CONNECTED');
  if(spoken){
    const v=g[p.voiceConditionerId],i=g[p.imageConditionerId];
    check(v?.class_type==='MultiTalkWav2VecEmbeds'&&i?.class_type==='WanVideoImageToVideoMultiTalk'&&
      imagePath.has(p.voiceConditionerId)&&imagePath.has(p.imageConditionerId)&&
      ancestors(g,v.inputs.audio_1).has(p.audio.nodeId)&&ancestors(g,i.inputs.start_image).has(p.image.nodeId),'VOICE_IMAGE_CONDITIONING_NOT_CONNECTED');
    check(!v.inputs.audio_2&&!v.inputs.audio_3&&!v.inputs.audio_4,'SINGLE_ACTOR_VOICE_REQUIRED');
    // Ensure the approved graph is explicitly the InfiniteTalk mode.
    const models=[...imagePath].map(id=>g[id]).filter(n=>n.class_type==='MultiTalkModelLoader');
    check(models.length===1&&typeof models[0].inputs.model==='string'&&/infinite/i.test(models[0].inputs.model)&&
      (!Object.hasOwn(i.inputs,'mode')||i.inputs.mode==='infinitetalk'),'INFINITETALK_MODEL_REQUIRED');
    check(v.inputs.fps===25&&v.inputs.num_frames===125&&output.frame_rate===25&&
      Number.isSafeInteger(i.inputs.width)&&Number.isSafeInteger(i.inputs.height)&&i.inputs.width>=144&&
      i.inputs.height>i.inputs.width&&i.inputs.height<=1920&&i.inputs.width%8===0&&i.inputs.height%8===0,
      'FIVE_SECOND_PORTRAIT_PROFILE_REQUIRED');
  }else check(!imagePath.has(p.audio.nodeId),'SILENT_GRAPH_AUDIO_MUST_NOT_CONDITION_ACTOR');
  return p;
}
function soulxRuntime(r){
  check(exact(r,['binary','model'])&&[r.binary,r.model].every(a=>exact(a,['path','sha256'])&&typeof a.path==='string'&&isAbsolute(a.path)&&hex(a.sha256))&&
    r.model.path.endsWith('.gguf')&&r.model.sha256===SOULX_MODEL_SHA,'INVALID_SOULX_RUNTIME');
  return r;
}
function profileFor(brief,p,info,needsSilent){
  const soulx=p.engine===SOULX_ENGINE;
  check(exact(p,['schemaVersion','workspace','series','engine','voiceProfileSha256','licenseEvidenceSha256','references',...(soulx?['runtime']:['spoken','silent'])])&&
    p.schemaVersion===1&&p.workspace===brief.workspace&&p.series===brief.series&&(soulx||p.engine==='wan-infinitetalk')&&
    hex(p.voiceProfileSha256)&&hex(p.licenseEvidenceSha256)&&Array.isArray(p.references)&&p.references.length===brief.cast.length,'INVALID_ACTING_PROFILE');
  const seen=new Set();
  for(const r of p.references){
    check(exact(r,['actor','filename','sha256'])&&!seen.has(r.actor)&&hex(r.sha256)&&
      brief.cast.some(c=>c.id===r.actor&&c.reference===r.filename),'INVALID_REFERENCE_BINDING');seen.add(r.actor);
  }
  if(soulx){
    check(!needsSilent,'SOULX_SILENT_ACTION_UNSUPPORTED');
    soulxRuntime(p.runtime);return p;
  }
  validateActingGraph(p.spoken,info,true);
  if(needsSilent||p.silent!==null)validateActingGraph(p.silent,info,false);
  return p;
}
function silence(){
  // Exactly five seconds of digital silence for the silent action graph's
  // mux input, not a talking actor and not a synthesized dialogue line.
  const b=Buffer.alloc(44+24000*5*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b;
}
function paddedVoice(b){
  inspectWav(b);
  // Preserve all PCM samples, padding only the tail. Wan's frame count can
  // follow audio length, so each qualified shot must receive five seconds.
  const buf=silence();b.copy(buf,44,44);return buf;
}
function imageSuffix(name,b){
  const suffix=extname(name).toLowerCase();
  if(suffix==='.png')check(b.length>=24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&
    b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)>=144&&b.readUInt32BE(20)>=144&&
    b.readUInt32BE(16)<=4096&&b.readUInt32BE(20)<=4096,'INVALID_REFERENCE_IMAGE');
  else check(['.jpg','.jpeg'].includes(suffix)&&b.length>8&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217,'INVALID_REFERENCE_IMAGE');
  return suffix==='.png'?'png':'jpg';
}
async function stage(dir,scope,role,data,suffix){
  const filename='gem-'+digest([scope,role,sha(data)])+'.'+suffix;
  await immutable(join(dir,filename),data,suffix==='wav'?WAV:IMAGE);
  return {role,filename,sha256:sha(data),bytes:data.length};
}
async function objectInfo(origin,fetcher){
  const r=await fetcher(localOrigin(origin)+'/object_info',{redirect:'error',signal:AbortSignal.timeout(30000)});
  check(r.ok&&r.body,'LOCAL_OBJECT_INFO_UNAVAILABLE');const reader=r.body.getReader(),chunks=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;check(n<=DOC,'OBJECT_INFO_TOO_LARGE');chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  return JSON.parse(Buffer.concat(chunks,n));
}
export async function prepareActing({briefPath,draftPath,voiceReceiptPath,profilePath,licenseEvidencePath,referencesDir,comfyInputDir,
  privateRoot,outputPath,approvedProfileSha,origin='http://127.0.0.1:8188',enabled=false,offlineHostAttested=false,fetcher=fetch}){
  check(enabled===true&&offlineHostAttested===true,'ACTING_PREPARATION_DISABLED');check(hex(approvedProfileSha),'INVALID_ACTING_PROFILE_DIGEST');localOrigin(origin);
  const root=resolve(privateRoot),refDir=resolve(referencesDir),inputDir=resolve(comfyInputDir),output=resolve(outputPath);
  await privateDir(root);await privateDir(refDir);await privateDir(inputDir);await privateDir(dirname(output));
  check(relative(root,output)&&!relative(root,output).startsWith('..')&&!isAbsolute(relative(root,output)),'PRIVATE_OUTPUT_REQUIRED');
  const [br,dr,vr,pr,lr]=await Promise.all([briefPath,draftPath,voiceReceiptPath,profilePath,licenseEvidencePath].map(p=>input(root,p,DOC)));
  check(sha(pr)===approvedProfileSha,'UNAPPROVED_ACTING_PROFILE');
  const brief=validateBrief(JSON.parse(br)),draft=JSON.parse(dr),receipt=JSON.parse(vr),p=JSON.parse(pr),soulx=p.engine===SOULX_ENGINE;
  check(draft.schemaVersion===1&&draft.briefHash===digest(brief)&&draft.status==='DRAFT_REVIEW_REQUIRED'&&draft.externalPublicationTaken===false,'DRAFT_BRIEF_MISMATCH');
  modelName(draft.model);const episode=validateEpisode(brief,draft.episode);
  check(sha(lr)===p.licenseEvidenceSha256,'LICENSE_EVIDENCE_DIGEST_MISMATCH');
  check(receipt.schemaVersion===1&&receipt.status==='VOICE_INPUTS_PRIVATE_NOT_QUEUED'&&receipt.externalPublicationTaken===false&&receipt.actingAudioApplied===false&&
    receipt.workspace===brief.workspace&&receipt.series===brief.series&&receipt.episode===brief.episode&&receipt.identity?.briefSha256===sha(br)&&
    receipt.identity.draftSha256===sha(dr)&&receipt.identity.profileSha256===p.voiceProfileSha256&&receipt.identity.castSha256===digest(brief.cast)&&
    Array.isArray(receipt.lines)&&receipt.lines.length===episode.shots.length,'VOICE_RECEIPT_MISMATCH');
  // Preflight every input before creating any staged assets.
  const refs=new Map(),speech=[];
  check(Array.isArray(p.references)&&p.references.length===brief.cast.length,'INVALID_REFERENCE_BINDING');
  for(const r of p.references){
    const c=brief.cast.find(c=>c.id===r.actor);check(c&&r.filename===c.reference&&hex(r.sha256),'INVALID_REFERENCE_BINDING');
    const data=await input(root,join(refDir,c.reference),IMAGE);
    check(sha(data)===r.sha256,'REFERENCE_CHECKSUM_MISMATCH');refs.set(c.id,{data,suffix:imageSuffix(c.reference,data)});
  }
  for(const [i,s] of episode.shots.entries()){
    const r=receipt.lines[i];check(r?.number===i+1&&r.actor===s.actor&&r.dialogueSha256===sha(s.dialogue)&&hex(r.packSha256),'VOICE_RECEIPT_MISMATCH');
    if(s.dialogue.trim()){
      check(r.kind==='VOICE_WAV'&&r.file==='shot-'+(i+1)+'.wav','VOICE_FILE_REQUIRED');
      const b=await input(root,join(dirname(resolve(voiceReceiptPath)),r.file),WAV);
      check(JSON.stringify(inspectWav(b))===JSON.stringify(r.wav),'VOICE_CHECKSUM_MISMATCH');speech.push(soulx?b:paddedVoice(b));
    }else{check(r.kind==='SILENT_SHOT','SILENT_SHOT_REQUIRED');speech.push(silence());}
  }
  const info=soulx?null:await objectInfo(origin,fetcher);profileFor(brief,p,info,episode.shots.some(s=>!s.dialogue.trim()));
  const plan={schemaVersion:1,workspace:brief.workspace,series:brief.series,episode:brief.episode,briefHash:digest(brief),draftHash:digest(draft),
    workflowHash:sha(pr),status:'PREPARED_NOT_QUEUED',externalPublicationTaken:false,
    actingBinding:{schemaVersion:1,engine:p.engine,voiceReceiptSha256:sha(vr),licenseEvidenceSha256:sha(lr),creativeQualification:'NOT_VERIFIED',...(soulx?{runtime:p.runtime}:{})},shots:[]};
  for(const [i,s] of episode.shots.entries()){
    const cast=brief.cast.find(c=>c.id===s.actor),spoken=!!s.dialogue.trim(),profile=spoken?p.spoken:p.silent;
    const scope=[brief.workspace,brief.series,brief.episode,i+1],ref=refs.get(s.actor);
    check(ref,'REFERENCE_MISSING');
    const assets=[await stage(inputDir,scope,'reference',ref.data,ref.suffix),await stage(inputDir,scope,spoken?'dialogue':'silence',speech[i],'wav')];
    if(soulx){
      plan.shots.push({number:i+1,durationSeconds:5,actor:s.actor,idempotencyKey:digest([scope,plan.draftHash,plan.workflowHash,assets]),
        actingInputs:assets,actingMode:'VOICE_CONDITIONED',workerBindingCompatible:false,dispatchPayload:null});
      continue;
    }
    const g=structuredClone(profile.workflow);
    g[profile.image.nodeId].inputs[profile.image.input]=assets[0].filename;g[profile.audio.nodeId].inputs[profile.audio.input]=assets[1].filename;
    const seed=parseInt(digest(scope).slice(0,12),16);
    g[profile.video.nodeId].inputs[profile.video.input]=['Original realistic vertical cinematic drama; preserve the same fictional adult identity, clothing and appearance as the reference.',cast.description,s.visual,
      spoken?'Express the supplied audio naturally.':'Silent action, no speech.',s.sound].join(' ');
    g[profile.seed.nodeId].inputs[profile.seed.input]=seed;
    plan.shots.push({number:i+1,durationSeconds:5,actor:s.actor,idempotencyKey:digest([scope,plan.draftHash,plan.workflowHash,assets]),comfyPrompt:g,
      actingInputs:assets,actingMode:spoken?'VOICE_CONDITIONED':'SILENT_ACTION',workerBindingCompatible:false,dispatchPayload:null});
  }
  await verifyActingInputs(plan,inputDir);
  await immutable(output,encode(plan),DOC);return plan;
}
// Called by the existing private qualification runner before submission and
// completion. The exact approved plan names the immutable staged bytes.
export async function verifyActingInputs(plan,comfyInputDir){
  if(!Object.hasOwn(plan,'actingBinding')){
    check(!plan.shots?.some(s=>Object.hasOwn(s,'actingInputs')),'ACTING_BINDING_REQUIRED');return;
  }
  const soulx=plan.actingBinding.engine===SOULX_ENGINE;
  check(exact(plan.actingBinding,['schemaVersion','engine','voiceReceiptSha256','licenseEvidenceSha256','creativeQualification',...(soulx?['runtime']:[])])&&
    plan.actingBinding.schemaVersion===1&&(soulx||plan.actingBinding.engine==='wan-infinitetalk')&&hex(plan.actingBinding.voiceReceiptSha256)&&
    hex(plan.actingBinding.licenseEvidenceSha256)&&plan.actingBinding.creativeQualification==='NOT_VERIFIED'&&typeof comfyInputDir==='string','ACTING_INPUT_DIRECTORY_REQUIRED');
  if(soulx)soulxRuntime(plan.actingBinding.runtime);
  const dir=resolve(comfyInputDir);await privateDir(dir);
  for(const s of plan.shots){
    check(Array.isArray(s.actingInputs)&&s.actingInputs.length===2&&['VOICE_CONDITIONED','SILENT_ACTION'].includes(s.actingMode)&&
      s.workerBindingCompatible===false&&s.dispatchPayload===null,'ACTING_INPUTS_REQUIRED');
    const [image,audio]=s.actingInputs;
    check(image.role==='reference'&&audio.role===(s.actingMode==='VOICE_CONDITIONED'?'dialogue':'silence'),'ACTING_INPUT_ROLE_MISMATCH');
    for(const [a,kind,limit] of [[image,'LoadImage',IMAGE],[audio,'LoadAudio',WAV]]){
      check(exact(a,['role','filename','sha256','bytes'])&&assetName(a.filename)&&hex(a.sha256)&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=limit,'INVALID_ACTING_ASSET');
      const b=await bytes(join(dir,a.filename),limit);
      check(b.length===a.bytes&&sha(b)===a.sha256,'ACTING_ASSET_CHANGED');
      if(soulx){
        check(s.actingMode==='VOICE_CONDITIONED'&&!Object.hasOwn(s,'comfyPrompt'),'INVALID_SOULX_SHOT');
        if(kind==='LoadAudio'){check(a.filename.endsWith('.wav'),'INVALID_SOULX_AUDIO');inspectWav(b);}
        else imageSuffix(a.filename,b);
        continue;
      }
      if(kind==='LoadAudio')check(b.length===240044&&b.subarray(0,44).equals(silence().subarray(0,44)),'ACTING_WAV_DURATION_MISMATCH');
      const field=kind==='LoadImage'?'image':'audio';
      const found=Object.values(s.comfyPrompt).filter(n=>n.class_type===kind&&n.inputs?.[field]===a.filename);
      check(found.length===1,'ACTING_ASSET_GRAPH_MISMATCH');
    }
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [briefPath,draftPath,voiceReceiptPath,profilePath,licenseEvidencePath,referencesDir,comfyInputDir,privateRoot,outputPath,approvedProfileSha]=process.argv.slice(2);
  Promise.resolve().then(()=>{check(process.argv.length===12,'USAGE_ACTING_BRIEF_DRAFT_VOICES_PROFILE_LICENSE_REFERENCES_COMFY_INPUT_ROOT_OUTPUT_PROFILE_SHA');
    return prepareActing({briefPath,draftPath,voiceReceiptPath,profilePath,licenseEvidencePath,referencesDir,comfyInputDir,privateRoot,outputPath,approvedProfileSha,
      origin:process.env.GEM_STUDIO_COMFY_URL??'http://127.0.0.1:8188',enabled:process.env.GEM_STUDIO_PREP_ENABLED==='true'&&process.env.GEM_STUDIO_ACTING_PREP_ENABLED==='true',
      offlineHostAttested:process.env.GEM_STUDIO_OFFLINE_HOST_ATTESTED==='true'});
  }).then(p=>console.log(JSON.stringify({status:p.status,shots:p.shots.length,actingBinding:p.actingBinding,externalPublicationTaken:false}))).catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'ACTING_PREPARATION_FAILED');process.exitCode=1;});
}
