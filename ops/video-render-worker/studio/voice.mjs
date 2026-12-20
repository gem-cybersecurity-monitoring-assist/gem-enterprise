#!/usr/bin/env node
// Original character voices, prepared as private WAV inputs only.
// Never replaces acting audio, submits a render, or uploads to a provider.
import { constants } from 'node:fs';
import { access,open,lstat,realpath,mkdir,mkdtemp,rm,link,unlink } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import { isAbsolute,resolve,dirname,join,relative } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateBrief,validateEpisode,modelName } from './studio.mjs';

const DOC=1024*1024,WAV=250000,MAX_MODEL=2*1024*1024*1024;
const sha=b=>createHash('sha256').update(b).digest('hex'),digest=x=>sha(JSON.stringify(x));
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Error(code);};
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
async function privateDir(path,create=false){
  if(create)await mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  const s=await lstat(path);check(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&await realpath(path)===path,'PRIVATE_DIRECTORY_REQUIRED');
}
async function file(path,limit,asset=false){
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await f.stat();check(s.isFile()&&s.size>0&&s.size<=limit&&(asset?(s.mode&0o022)===0:s.uid===process.getuid()&&(s.mode&0o077)===0),'INVALID_LOCAL_FILE');
    const acc=asset?createHash('sha256'):null,b=Buffer.alloc(asset?Math.min(s.size,1024*1024):s.size);let pos=0;
    while(pos<s.size){
      const {bytesRead}=await f.read(b,asset?0:pos,Math.min(asset?b.length:b.length-pos,s.size-pos),pos);
      check(bytesRead>0,'LOCAL_FILE_CHANGED');if(asset)acc.update(b.subarray(0,bytesRead));pos+=bytesRead;
    }
    const after=await f.stat();check(after.size===s.size&&after.mtimeMs===s.mtimeMs,'LOCAL_FILE_CHANGED');
    return asset?acc.digest('hex'):b;
  }finally{await f.close();}
}
async function write(path,b){
  const f=await open(path,'wx',0o600);try{await f.writeFile(b);await f.sync();}finally{await f.close();}
}
async function same(path,b){
  const temp=path+'.'+randomUUID()+'.tmp';
  try{await write(temp,b);try{await link(temp,path);}catch(e){if(e.code!=='EEXIST')throw e;check((await file(path,DOC)).equals(b),'VOICE_PROFILE_CONFLICT');}}
  finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  const d=await open(dirname(path),'r');try{await d.sync();}finally{await d.close();}
}
function asset(a,suffix){
  check(exact(a,['path','sha256'])&&typeof a.path==='string'&&isAbsolute(a.path)&&a.path.endsWith(suffix)&&hex(a.sha256),'INVALID_VOICE_ASSET');
}
export function validateVoiceProfile(brief,p){
  const onnx=p?.schemaVersion===2&&p.engine==='kokoro-82m-onnx-v1';
  const native=p?.schemaVersion===1&&p.engine==='kokoro-82m-v1';
  check((onnx||native)&&exact(p,['schemaVersion','workspace','series','engine','model',onnx?'voiceBundle':'config','voices'])&&
    p.workspace===brief.workspace&&p.series===brief.series&&Array.isArray(p.voices)&&p.voices.length===brief.cast.length,'INVALID_VOICE_PROFILE');
  asset(p.model,onnx?'.onnx':'.pth');asset(onnx?p.voiceBundle:p.config,onnx?'.bin':'.json');
  const ids=new Set(),digests=new Set();
  for(const v of p.voices){
    check(exact(v,['actor','voiceLabel','langCode',onnx?'voiceId':'pack'])&&!ids.has(v.actor)&&['a','b'].includes(v.langCode)&&
      brief.cast.some(c=>c.id===v.actor&&c.voice===v.voiceLabel),'INVALID_CHARACTER_VOICE');
    if(onnx)check(typeof v.voiceId==='string'&&/^[ab][fm]_[a-z0-9]{1,32}$/.test(v.voiceId)&&v.voiceId[0]===v.langCode,'INVALID_ONNX_VOICE_ID');
    else asset(v.pack,'.pt');
    const identity=onnx?v.voiceId:v.pack.sha256;
    check(!digests.has(identity),'DUPLICATE_CHARACTER_VOICE');
    ids.add(v.actor);digests.add(identity);
  }
  return p;
}
async function checkAssets(profile){
  const assets=profile.schemaVersion===2?[[profile.model,MAX_MODEL],[profile.voiceBundle,64*1024*1024]]:
    [[profile.config,DOC],[profile.model,MAX_MODEL],...profile.voices.map(v=>[v.pack,32*1024*1024])];
  for(const [a,limit] of assets)check(await realpath(a.path)===a.path&&await file(a.path,limit,true)===a.sha256,'VOICE_ASSET_CHECKSUM_MISMATCH');
}
export function inspectWav(b){
  check(Buffer.isBuffer(b)&&b.length>=44&&b.length<=WAV&&b.toString('ascii',0,4)==='RIFF'&&
    b.readUInt32LE(4)===b.length-8&&b.toString('ascii',8,16)==='WAVEfmt '&&b.readUInt32LE(16)===16&&
    b.readUInt16LE(20)===1&&b.readUInt16LE(22)===1&&b.readUInt32LE(24)===24000&&
    b.readUInt32LE(28)===48000&&b.readUInt16LE(32)===2&&b.readUInt16LE(34)===16&&
    b.toString('ascii',36,40)==='data'&&b.readUInt32LE(40)===b.length-44&&(b.length-44)%2===0,'INVALID_VOICE_WAV');
  const samples=(b.length-44)/2;check(samples>=2400&&samples<=120000,'VOICE_DOES_NOT_FIT_SHOT');
  let peak=0;for(let p=44;p<b.length;p+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(p)));
  check(peak>=33,'SILENT_VOICE_LINE');return {sampleRate:24000,channels:1,durationSeconds:samples/24000,bytes:b.length,sha256:sha(b)};
}
async function runKokoro({pythonPath,job,work}){
  check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_KOKORO_PYTHON_REQUIRED');
  await access(pythonPath,constants.X_OK);
  const jobPath=join(work,'job.json');await write(jobPath,encode(job));
  const result=spawnSync(pythonPath,['-I',fileURLToPath(new URL('./kokoro-local.py',import.meta.url)),jobPath],{
    cwd:work,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:work,LANG:'C.UTF-8',HF_HUB_OFFLINE:'1',
      TRANSFORMERS_OFFLINE:'1',HF_DATASETS_OFFLINE:'1',OMP_NUM_THREADS:'2',MKL_NUM_THREADS:'2',PYTHONNOUSERSITE:'1'},
    stdio:['ignore','pipe','pipe'],timeout:15*60*1000,maxBuffer:1024*1024});
  check(result.status===0,'KOKORO_LOCAL_SYNTHESIS_FAILED');
}
export async function prepareVoices({briefPath,draftPath,profilePath,approvedProfileSha,privateRoot,pythonPath,
  enabled=false,offlineHostAttested=false,synthesize=runKokoro}){
  check(enabled===true&&offlineHostAttested===true,'VOICE_PREPARATION_DISABLED');
  check(hex(approvedProfileSha),'INVALID_VOICE_PROFILE_DIGEST');
  const root=resolve(privateRoot);await privateDir(root);
  const inputs=[briefPath,draftPath,profilePath].map(p=>resolve(p));
  for(const p of inputs){const rel=relative(root,p);check(rel&&!rel.startsWith('..')&&!isAbsolute(rel),'PRIVATE_INPUT_REQUIRED');await privateDir(dirname(p));}
  const [bRaw,dRaw,pRaw]=await Promise.all(inputs.map(p=>file(p,DOC)));
  const brief=validateBrief(JSON.parse(bRaw)),draft=JSON.parse(dRaw);
  check(draft.schemaVersion===1&&draft.briefHash===digest(brief)&&draft.status==='DRAFT_REVIEW_REQUIRED'&&draft.externalPublicationTaken===false,'DRAFT_BRIEF_MISMATCH');
  modelName(draft.model);const episode=validateEpisode(brief,draft.episode);
  check(sha(pRaw)===approvedProfileSha,'UNAPPROVED_VOICE_PROFILE');
  const profile=validateVoiceProfile(brief,JSON.parse(pRaw)),workspace=join(root,brief.workspace),series=join(workspace,brief.series);
  await privateDir(workspace,true);await privateDir(series,true);
  // Pin exact profile for the series; subsequent episodes cannot silently
  // switch model or voice packs even if given a different valid profile.
  const binding={schemaVersion:1,profileSha256:approvedProfileSha,castSha256:digest(brief.cast)};
  await checkAssets(profile);
  if(synthesize===runKokoro){check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_KOKORO_PYTHON_REQUIRED');await access(pythonPath,constants.X_OK);}
  await same(join(series,'voice-profile-binding.json'),encode(binding));
  const ep=join(series,'episode-'+String(brief.episode).padStart(5,'0'));await privateDir(ep,true);
  const dir=join(ep,'voice-lines'),receiptPath=join(dir,'voice-receipt.json');
  const draftSha256=sha(dRaw),identity={...binding,briefSha256:sha(bRaw),draftSha256};
  let acquired=false;try{await mkdir(dir,{mode:0o700});acquired=true;}catch(e){if(e.code!=='EEXIST')throw e;}
  await privateDir(dir);
  const lines=episode.shots.map((s,i)=>{
    const v=profile.voices.find(x=>x.actor===s.actor);
    return {number:i+1,actor:s.actor,dialogue:s.dialogue,langCode:v.langCode,...(profile.schemaVersion===2?
      {voiceId:v.voiceId,packSha256:digest({bundleSha256:profile.voiceBundle.sha256,voiceId:v.voiceId})}:
      {packPath:v.pack.path,packSha256:v.pack.sha256})};
  });
  if(!acquired){
    let old;try{old=JSON.parse(await file(receiptPath,DOC));}catch(e){if(e.code==='ENOENT')throw Error('VOICE_INCOMPLETE_HOLD');throw e;}
    check(old.status==='VOICE_INPUTS_PRIVATE_NOT_QUEUED'&&JSON.stringify(old.identity)===JSON.stringify(identity)&&
      old.workspace===brief.workspace&&old.series===brief.series&&old.episode===brief.episode&&old.externalPublicationTaken===false&&old.actingAudioApplied===false&&Array.isArray(old.lines)&&old.lines.length===lines.length,'VOICE_RECEIPT_CONFLICT');
    for(let i=0;i<lines.length;i++){
      const s=lines[i],r=old.lines[i];
      check(r.number===s.number&&r.actor===s.actor&&r.dialogueSha256===sha(s.dialogue)&&r.packSha256===s.packSha256,'VOICE_RECEIPT_CONFLICT');
      if(s.dialogue.trim()){
        const wav=inspectWav(await file(join(dir,'shot-'+s.number+'.wav'),WAV));
        check(r.kind==='VOICE_WAV'&&r.file==='shot-'+s.number+'.wav'&&JSON.stringify(r.wav)===JSON.stringify(wav),'VOICE_RECEIPT_CONFLICT');
      }else check(r.kind==='SILENT_SHOT','VOICE_RECEIPT_CONFLICT');
    }
    return old;
  }
  const work=await mkdtemp(join(dir,'.work-'));
  try{
    await write(join(dir,'voice-intent.json'),encode(identity));
    const job=profile.schemaVersion===2?
      {engine:profile.engine,model:profile.model.path,voiceBundle:profile.voiceBundle.path,
        shots:lines.filter(s=>s.dialogue.trim()).map(({number,dialogue,langCode,voiceId})=>({number,dialogue,langCode,voiceId}))}:
      {model:profile.model.path,config:profile.config.path,
        shots:lines.filter(s=>s.dialogue.trim()).map(({number,dialogue,langCode,packPath})=>({number,dialogue,langCode,packPath}))};
    await synthesize({pythonPath,work,job});
    await checkAssets(profile);
    const results=[];
    for(const s of lines){
      const base={number:s.number,actor:s.actor,dialogueSha256:sha(s.dialogue),packSha256:s.packSha256};
      if(!s.dialogue.trim()){results.push({...base,kind:'SILENT_SHOT'});continue;}
      const data=await file(join(work,'shot-'+s.number+'.wav'),WAV),wav=inspectWav(data);
      await write(join(work,'private-'+s.number+'.wav'),data);
      results.push({...base,kind:'VOICE_WAV',file:'shot-'+s.number+'.wav',wav});
    }
    const report={schemaVersion:1,status:'VOICE_INPUTS_PRIVATE_NOT_QUEUED',workspace:brief.workspace,series:brief.series,episode:brief.episode,
      identity,lines:results,actingAudioApplied:false,externalPublicationTaken:false};
    const tempReceipt=join(work,'receipt.json');await write(tempReceipt,encode(report));
    for(const r of results)if(r.kind==='VOICE_WAV')await link(join(work,'private-'+r.number+'.wav'),join(dir,r.file));
    await link(tempReceipt,receiptPath);
    const d=await open(dir,'r');try{await d.sync();}finally{await d.close();}
    return report;
  }finally{await rm(work,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [briefPath,draftPath,profilePath,approvedProfileSha,privateRoot,pythonPath]=process.argv.slice(2);
  Promise.resolve().then(()=>{check(process.argv.length===8,'USAGE_VOICE_BRIEF_DRAFT_PROFILE_SHA_PRIVATE_ROOT_PYTHON');return prepareVoices({
    briefPath,draftPath,profilePath,approvedProfileSha,privateRoot,pythonPath,
    enabled:process.env.GEM_STUDIO_PREP_ENABLED==='true'&&process.env.GEM_STUDIO_VOICE_ENABLED==='true',
    offlineHostAttested:process.env.GEM_STUDIO_OFFLINE_HOST_ATTESTED==='true'});})
    .then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'VOICE_PREPARATION_FAILED');process.exitCode=1;});
}
