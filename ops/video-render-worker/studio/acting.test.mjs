import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile,readFile,readdir,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {prepareActing,validateActingGraph,verifyActingInputs} from './acting.mjs';
import {inspectWav} from './voice.mjs';
import {qualify} from './qualify.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'),digest=x=>sha(JSON.stringify(x));
const brief={workspace:'gem',series:'original',episode:1,premise:'Two fictional adults find a door.',continuity:'',shots:3,
  cast:[{id:'Mira',description:'Adult in blue coat',voice:'Fixed voice A',reference:'mira.png'},{id:'Eli',description:'Adult in grey coat',voice:'Fixed voice B',reference:'eli.png'}]};
const draft={schemaVersion:1,briefHash:digest(brief),model:'qwen3:8b',status:'DRAFT_REVIEW_REQUIRED',externalPublicationTaken:false,
  episode:{title:'The Door',caption:'An original story',hashtags:['#Original'],carryOut:'A sound comes from the room.',shots:[
    {actor:'Mira',visual:'Close-up acting',dialogue:'The lock is broken.',sound:'Room tone'},
    {actor:'Eli',visual:'Close-up response',dialogue:'Let us go.',sound:'Room tone'},
    {actor:'Mira',visual:'Silent reaction',dialogue:'',sound:'Quiet'}]}};
function graphs(){
  // API graph fixtures use actual relevant node names but are not an
  // importable production workflow or evidence of installed model inference.
  const n=(class_type,inputs)=>({class_type,inputs});
  const g={
    '1':n('LoadImage',{image:'placeholder.png'}),'2':n('LoadAudio',{audio:'placeholder.wav'}),
    '3':n('WanVideoTextEncode',{positive_prompt:'reviewed placeholder'}),
    '4':n('MultiTalkWav2VecEmbeds',{audio_1:['2',0],fps:25,num_frames:125,wav2vec_model:['10',0]}),
    '5':n('WanVideoImageToVideoMultiTalk',{start_image:['1',0],width:480,height:864,mode:'infinitetalk',vae:['11',0]}),
    '6':n('MultiTalkModelLoader',{model:'InfiniteTalk-single.safetensors'}),
    '7':n('WanVideoSampler',{seed:1,text_embeds:['3',0],multitalk_embeds:['4',0],image_embeds:['5',0],multitalk_model:['6',0]}),
    '8':n('WanVideoDecode',{samples:['7',0]}),
    '9':n('VHS_VideoCombine',{images:['8',0],audio:['2',0],frame_rate:25}),
    '10':n('Wav2VecModelLoader',{model:'local-wav2vec.safetensors'}),
    '11':n('WanVideoVAELoader',{model_name:'local-vae.safetensors'})
  };
  const spoken={workflow:g,video:{nodeId:'3',input:'positive_prompt'},image:{nodeId:'1',input:'image'},audio:{nodeId:'2',input:'audio'},seed:{nodeId:'7',input:'seed'},outputNodeId:'9',voiceConditionerId:'4',imageConditionerId:'5'};
  const silent={workflow:{'1':g['1'],'2':g['2'],'3':g['3'],'12':n('WanImageToVideo',{image:['1',0]}),
    '7':n('WanVideoSampler',{seed:1,text_embeds:['3',0],image_embeds:['12',0]}),'8':g['8'],'9':g['9']},
    video:spoken.video,image:spoken.image,audio:spoken.audio,seed:spoken.seed,outputNodeId:'9'};
  const info={};
  for(const graph of [spoken.workflow,silent.workflow])for(const n of Object.values(graph)){
    if(!info[n.class_type])info[n.class_type]={input:{required:{}}};
    for(const k of Object.keys(n.inputs))info[n.class_type].input.required[k]=[];
  }
  return {spoken,silent,info};
}
function wav(amplitude){
  const b=Buffer.alloc(44+24000*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);
  for(let i=44;i<b.length;i+=2)b.writeInt16LE(Math.round(amplitude*Math.sin(i/20)),i);return b;
}
async function fixture(t,{soulx=false,allowSilent=false}={}){
  const episodeDraft=structuredClone(draft);
  if(soulx&&!allowSilent)episodeDraft.episode.shots[2].dialogue='Wait. Look at me.';
  const root=await mkdtemp(join(tmpdir(),'gem-acting-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const refs=join(root,'references'),voice=join(root,'voices'),inputDir=join(root,'comfy-input');
  for(const d of [refs,voice,inputDir])await mkdir(d,{mode:0o700});
  const write=async(path,data)=>{const b=Buffer.isBuffer(data)?data:Buffer.from(typeof data==='string'?data:JSON.stringify(data));await writeFile(path,b,{mode:0o600});return sha(b);};
  const bp=join(root,'brief.json'),dp=join(root,'draft.json'),bpSha=await write(bp,brief),dpSha=await write(dp,episodeDraft),
    license=join(root,'license-review.fixture'),ls=await write(license,'synthetic test only; no license approval claim');
  const refItems=[];
  for(const [i,c] of brief.cast.entries()){
    const path=join(refs,c.reference),r=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color='+['blue','gray'][i]+':s=180x320','-frames:v','1','-threads','1','-c:v','png','-f','image2',path],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);const b=await readFile(path);await write(path,b); // mode fixed below
    const fd=await import('node:fs/promises').then(fs=>fs.open(path,'r'));try{await fd.chmod(0o600);}finally{await fd.close();}
    refItems.push({actor:c.id,filename:c.reference,sha256:sha(b)});
  }
  const lines=[];
  for(const [i,s] of episodeDraft.episode.shots.entries()){
    const base={number:i+1,actor:s.actor,dialogueSha256:sha(s.dialogue),packSha256:sha(s.actor)};
    if(!s.dialogue){lines.push({...base,kind:'SILENT_SHOT'});continue;}
    const data=wav(4000+i*1000),file='shot-'+(i+1)+'.wav';
    await write(join(voice,file),data);lines.push({...base,kind:'VOICE_WAV',file,wav:inspectWav(data)});
  }
  const vProfile=sha('voice-profile'),receipt={schemaVersion:1,status:'VOICE_INPUTS_PRIVATE_NOT_QUEUED',workspace:brief.workspace,series:brief.series,episode:brief.episode,
    identity:{schemaVersion:1,profileSha256:vProfile,castSha256:digest(brief.cast),briefSha256:bpSha,draftSha256:dpSha},lines,actingAudioApplied:false,externalPublicationTaken:false};
  const vr=join(voice,'voice-receipt.json');await write(vr,receipt);
  const g=graphs(),profile={schemaVersion:1,workspace:brief.workspace,series:brief.series,engine:'wan-infinitetalk',voiceProfileSha256:vProfile,
    licenseEvidenceSha256:ls,references:refItems,spoken:g.spoken,silent:g.silent};
  if(soulx){
    profile.engine='soulx-flashhead-lite-q8';
    delete profile.spoken;delete profile.silent;
    profile.runtime={binary:{path:join(root,'test-binary'),sha256:sha('fixture')},
      model:{path:join(root,'test.gguf'),sha256:'29f186f666a4b1ee8af257a2163d521545d94c600c46d97998c57d6fefc95751'}};
  }
  const pp=join(root,'acting-profile.json'),ps=await write(pp,profile),op=join(root,'prepared.json');let calls=0;
  const fetcher=async (url,opts)=>{assert.equal(url,'http://127.0.0.1:8188/object_info');assert.equal(opts.redirect,'error');calls++;return Response.json(g.info);};
  return {root,write,voice,inputDir,profile,info:g.info,receipt,args:{briefPath:bp,draftPath:dp,voiceReceiptPath:vr,profilePath:pp,licenseEvidencePath:license,
    referencesDir:refs,comfyInputDir:inputDir,privateRoot:root,outputPath:op,approvedProfileSha:ps,enabled:true,offlineHostAttested:true,fetcher},get calls(){return calls;}};
}
test('the audio and reference must feed the actual video conditioning path, not just a mux or dead node',()=>{
  const {spoken,silent,info}=graphs();assert.equal(validateActingGraph(spoken,info,true),spoken);assert.equal(validateActingGraph(silent,info,false),silent);
  for(const mutate of [p=>delete p.workflow['7'].inputs.multitalk_embeds,p=>p.workflow['4'].inputs.audio_1=['1',0],p=>p.workflow['5'].inputs.start_image=['2',0],
    p=>p.workflow['4'].inputs.num_frames=81,p=>p.workflow['6'].inputs.model='generic.safetensors',p=>p.workflow['5'].inputs.height=320,p=>p.workflow['8'].inputs.samples=['8',0]]){
    const p=structuredClone(spoken);mutate(p);assert.throws(()=>validateActingGraph(p,info,true));
  }
  const bad=structuredClone(silent);bad.workflow['12'].inputs.image=['2',0];assert.throws(()=>validateActingGraph(bad,info,false));
});
test('binds exact private character and voice assets, pads speech without changing samples, compiles separate silent action and replays safely',async t=>{
  const f=await fixture(t),p=await prepareActing(f.args);
  assert.equal(p.status,'PREPARED_NOT_QUEUED');assert.equal(p.actingBinding.creativeQualification,'NOT_VERIFIED');assert.equal(p.externalPublicationTaken,false);
  assert.deepEqual(p.shots.map(s=>s.actingMode),['VOICE_CONDITIONED','VOICE_CONDITIONED','SILENT_ACTION']);
  assert.equal(new Set(p.shots.map(s=>s.idempotencyKey)).size,3);
  for(const s of p.shots){
    assert.equal(s.dispatchPayload,null);assert.equal(s.workerBindingCompatible,false);
    for(const a of s.actingInputs){const data=await readFile(join(f.inputDir,a.filename));assert.equal(sha(data),a.sha256);assert.equal((await stat(join(f.inputDir,a.filename))).mode&0o777,0o600);}
    const a=await readFile(join(f.inputDir,s.actingInputs[1].filename));assert.equal(a.readUInt32LE(40),240000);
    if(s.actingMode==='VOICE_CONDITIONED'){
      const original=await readFile(join(f.voice,'shot-'+s.number+'.wav'));
      assert.ok(a.subarray(44,original.length).equals(original.subarray(44)));assert.ok(a.subarray(original.length).every(x=>x===0));
      assert.equal(s.comfyPrompt['4'].inputs.audio_1[0],'2');
    }else assert.ok(a.subarray(44).every(x=>x===0));
  }
  assert.deepEqual(await prepareActing(f.args),p);assert.equal((await readdir(f.inputDir)).length,6);
  await verifyActingInputs(p,f.inputDir);
  await assert.rejects(verifyActingInputs(p),/ACTING_INPUT_DIRECTORY_REQUIRED/);
  const raw=await readFile(f.args.outputPath);
  const first=p.shots[0].actingInputs[1];await writeFile(join(f.inputDir,first.filename),'tampered',{mode:0o600});
  let posts=0;
  await assert.rejects(qualify({preparedPath:f.args.outputPath,privateRoot:f.root,comfyInputDir:f.inputDir,approvedSha:sha(raw),origin:'http://127.0.0.1:8188',
    enabled:true,offlineHostAttested:true,fetcher:async()=>{posts++;throw Error('unexpected');}}),/ACTING_ASSET_CHANGED/);
  assert.equal(posts,0);
});
test('approval, license evidence and original voice/reference bytes fail before image or audio staging',async t=>{
  const f=await fixture(t);
  await assert.rejects(prepareActing({...f.args,enabled:false}),/ACTING_PREPARATION_DISABLED/);
  await assert.rejects(prepareActing({...f.args,approvedProfileSha:sha('other')}),/UNAPPROVED_ACTING_PROFILE/);
  await writeFile(f.args.licenseEvidencePath,'altered',{mode:0o600});
  await assert.rejects(prepareActing(f.args),/LICENSE_EVIDENCE_DIGEST_MISMATCH/);
  assert.equal(f.calls,0);assert.deepEqual(await readdir(f.inputDir),[]);
});
test('reference or voice tampering is detected before the local engine is called',async t=>{
  const f=await fixture(t);await writeFile(join(f.voice,'shot-1.wav'),wav(1000),{mode:0o600});
  await assert.rejects(prepareActing(f.args),/VOICE_CHECKSUM_MISMATCH/);assert.equal(f.calls,0);
});

test('SoulX prepares bounded spoken inputs without ComfyUI or silent-shot substitution',async t=>{
  const f=await fixture(t,{soulx:true}),p=await prepareActing(f.args);
  assert.equal(f.calls,0);assert.equal(p.actingBinding.engine,'soulx-flashhead-lite-q8');
  for(const [i,s] of p.shots.entries()){
    assert.equal(s.actingMode,'VOICE_CONDITIONED');assert.equal(s.comfyPrompt,undefined);assert.equal(s.dispatchPayload,null);
    const audio=await readFile(join(f.inputDir,s.actingInputs[1].filename));
    assert.ok(audio.equals(await readFile(join(f.voice,'shot-'+(i+1)+'.wav'))));
  }
  assert.equal(p.shots[0].actingInputs[0].sha256,p.shots[2].actingInputs[0].sha256);
  assert.notEqual(p.shots[0].actingInputs[0].sha256,p.shots[1].actingInputs[0].sha256);
  await verifyActingInputs(p,f.inputDir);
  const silent=await fixture(t,{soulx:true,allowSilent:true});
  await assert.rejects(prepareActing(silent.args),/SOULX_SILENT_ACTION_UNSUPPORTED/);
  assert.deepEqual(await readdir(silent.inputDir),[]);
});
test('SoulX follows canonical private assembly, replays completed clip receipts and never publishes',{timeout:120000},async t=>{
  const f=await fixture(t,{soulx:true}),plan=await prepareActing(f.args),raw=await readFile(f.args.outputPath);
  const src=join(f.root,'fixture.mp4');
  const r=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=180x320:r=25:d=5','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=5','-c:v','libx264','-threads','1','-c:a','aac','-shortest',src],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const data=await readFile(src);let renders=0;
  const args={preparedPath:f.args.outputPath,privateRoot:f.root,approvedSha:sha(raw),comfyInputDir:f.inputDir,origin:'http://127.0.0.1:8188',enabled:true,offlineHostAttested:true,
    fetcher:()=>{throw Error('unexpected ComfyUI request');},soulxRenderer:async ({shot})=>{renders++;assert.equal(shot.number,renders);return {data,proof:{frames:144,nativeWidth:512,nativeHeight:512,fps:25}};}};
  const result=await qualify(args);assert.equal(result.status,'PRIVATE_TECHNICAL_SAMPLE_READY');
  assert.equal(result.report.media.durationSeconds,15);assert.equal(result.report.media.width,1080);
  assert.equal(result.externalPublicationTaken,false);assert.equal(result.report.trustedWorkerVerified,false);
  assert.deepEqual(await qualify(args),result);assert.equal(renders,plan.shots.length);
});
test('SoulX rejects unknown model checksums, and interrupted submission holds instead of re-rendering',async t=>{
  const f=await fixture(t,{soulx:true});
  const invalid=structuredClone(f.profile);invalid.runtime.model.sha256=sha('wrong');
  const old=await readFile(f.args.profilePath);const other=await f.write(f.args.profilePath,invalid);
  await assert.rejects(prepareActing({...f.args,approvedProfileSha:other}),/INVALID_SOULX_RUNTIME/);
  assert.deepEqual(await readdir(f.inputDir),[]);
  await writeFile(f.args.profilePath,old,{mode:0o600});await prepareActing(f.args);
  const raw=await readFile(f.args.outputPath);let renders=0;
  const args={preparedPath:f.args.outputPath,privateRoot:f.root,approvedSha:sha(raw),comfyInputDir:f.inputDir,origin:'http://127.0.0.1:8188',enabled:true,offlineHostAttested:true,
    soulxRenderer:async()=>{renders++;throw Error('interrupted');}};
  await assert.rejects(qualify(args),/interrupted/);await assert.rejects(qualify(args),/SUBMISSION_AMBIGUOUS_HOLD/);assert.equal(renders,1);
});
