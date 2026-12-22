import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {prepareVoices,validateVoiceProfile,inspectWav} from './voice.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const initial={workspace:'gem',series:'original',episode:1,premise:'Two fictional adults discover an empty office.',continuity:'',shots:3,cast:[
  {id:'Mira',description:'Fictional adult in a blue coat.',voice:'Fixed voice one',reference:'mira.png'},
  {id:'Eli',description:'Fictional adult in a grey shirt.',voice:'Fixed voice two',reference:'eli.png'}
]};
function draft(brief){
  return {schemaVersion:1,briefHash:digest(brief),model:'qwen3:8b',status:'DRAFT_REVIEW_REQUIRED',externalPublicationTaken:false,
    episode:{title:'Original story',caption:'An original story',hashtags:['#Original'],carryOut:'They hear a noise.',
      shots:[{actor:'Mira',visual:'Close shot',dialogue:'Something is wrong.',sound:'Quiet'},{actor:'Eli',visual:'Wide shot',dialogue:'I know.',sound:'Quiet'},{actor:'Mira',visual:'Silent reaction',dialogue:'',sound:'Room tone'}]}};
}
function wav(seconds=1,amplitude=5000){
  const n=Math.round(seconds*24000),b=Buffer.alloc(44+n*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
  b.write('data',36);b.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++)b.writeInt16LE(Math.round(amplitude*Math.sin(i/12)),44+2*i);
  return b;
}
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'gem-voice-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const write=async(name,value)=>{const path=join(root,name);const data=typeof value==='string'?value:JSON.stringify(value);await writeFile(path,data,{mode:0o600});return {path,sha256:sha(data)};};
  const model=await write('fixture-only.pth','not actual weights'),config=await write('config.json','{}'),
    a=await write('mira.pt','voice fixture a'),b=await write('eli.pt','voice fixture b');
  const profile={schemaVersion:1,workspace:initial.workspace,series:initial.series,engine:'kokoro-82m-v1',model,config,voices:[
    {actor:'Mira',voiceLabel:initial.cast[0].voice,langCode:'a',pack:a},
    {actor:'Eli',voiceLabel:initial.cast[1].voice,langCode:'b',pack:b}]};
  const approved=await write('voice-profile.json',profile),brief=await write('brief.json',initial),plan=await write('draft.json',draft(initial));
  return {root,profile,write,args:{briefPath:brief.path,draftPath:plan.path,profilePath:approved.path,approvedProfileSha:approved.sha256,
    privateRoot:root,enabled:true,offlineHostAttested:true}};
}
function fake(){
  const calls=[];return {calls,synthesize:async ({job,work})=>{
    calls.push(job);for(const s of job.shots)await writeFile(join(work,'shot-'+s.number+'.wav'),wav(),{mode:0o600});
  }};
}
test('fixed character voices are exact, complete and distinct',async t=>{
  const {profile}=await fixture(t);assert.deepEqual(validateVoiceProfile(initial,profile),profile);
  for(const change of [p=>p.voices[0].voiceLabel='different',p=>p.voices[1].pack=p.voices[0].pack,p=>p.voices.pop(),p=>p.voices[0].langCode='unknown']){
    const p=structuredClone(profile);change(p);assert.throws(()=>validateVoiceProfile(initial,p));
  }
});
test('validates real PCM format, duration and non-silent samples',()=>{
  const b=wav();assert.equal(inspectWav(b).durationSeconds,1);assert.equal(inspectWav(b).sampleRate,24000);
  assert.throws(()=>inspectWav(wav(1,0)),/SILENT_VOICE_LINE/);
  assert.throws(()=>inspectWav(wav(0.01)),/VOICE_DOES_NOT_FIT_SHOT/);
  assert.throws(()=>inspectWav(wav(5.1)));
  const bad=wav();bad.writeUInt16LE(2,22);assert.throws(()=>inspectWav(bad),/INVALID_VOICE_WAV/);
});
test('prepares private, hash-bound WAVs, skips silent shots and reuses fixed voices across episodes',async t=>{
  const {root,profile,write,args}=await fixture(t),f=fake();
  const one=await prepareVoices({...args,synthesize:f.synthesize});
  assert.equal(one.status,'VOICE_INPUTS_PRIVATE_NOT_QUEUED');assert.equal(one.actingAudioApplied,false);assert.equal(one.externalPublicationTaken,false);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].shots.length,2);
  assert.equal(f.calls[0].shots[0].packPath,profile.voices[0].pack.path);assert.equal(f.calls[0].shots[1].packPath,profile.voices[1].pack.path);
  assert.equal(one.lines[2].kind,'SILENT_SHOT');
  const dest=join(root,'gem','original','episode-00001','voice-lines','shot-1.wav');
  assert.equal((await stat(dest)).mode&0o777,0o600);assert.equal(sha(await readFile(dest)),one.lines[0].wav.sha256);
  assert.deepEqual(await prepareVoices({...args,synthesize:f.synthesize}),one);assert.equal(f.calls.length,1);
  const next={...initial,episode:2,continuity:'They hear a noise.'};
  const b=await write('brief2.json',next),d=await write('draft2.json',draft(next));
  const two=await prepareVoices({...args,briefPath:b.path,draftPath:d.path,synthesize:f.synthesize});
  assert.equal(two.episode,2);assert.equal(f.calls.length,2);assert.equal(two.lines[0].packSha256,one.lines[0].packSha256);
  const changed=structuredClone(profile);changed.voices[0].langCode='b';
  const p=await write('changed-profile.json',changed);
  await assert.rejects(prepareVoices({...args,briefPath:b.path,draftPath:d.path,profilePath:p.path,approvedProfileSha:p.sha256,synthesize:f.synthesize}),/VOICE_PROFILE_CONFLICT/);
  assert.equal(f.calls.length,2);
  await writeFile(dest,wav(0.5),{mode:0o600});
  await assert.rejects(prepareVoices({...args,synthesize:f.synthesize}),/VOICE_RECEIPT_CONFLICT/);
});
test('disabled, unapproved, or altered model weights cannot invoke synthesis',async t=>{
  const {args,profile}=await fixture(t),f=fake();
  await assert.rejects(prepareVoices({...args,enabled:false,synthesize:f.synthesize}),/VOICE_PREPARATION_DISABLED/);
  await assert.rejects(prepareVoices({...args,approvedProfileSha:sha('other'),synthesize:f.synthesize}),/UNAPPROVED_VOICE_PROFILE/);
  await writeFile(profile.model.path,'altered',{mode:0o600});
  await assert.rejects(prepareVoices({...args,synthesize:f.synthesize}),/VOICE_ASSET_CHECKSUM_MISMATCH/);
  assert.equal(f.calls.length,0);
});
test('an interrupted synthesis leaves a safe incomplete hold',async t=>{
  const {args}=await fixture(t);let calls=0;
  await assert.rejects(prepareVoices({...args,synthesize:async()=>{calls++;throw Error('interrupted');}}),/interrupted/);
  await assert.rejects(prepareVoices({...args,synthesize:async()=>{calls++;}}),/VOICE_INCOMPLETE_HOLD/);
  assert.equal(calls,1);
});

test('ONNX profile retains distinct fixed voice IDs and immutable bundle binding',async t=>{
  const {profile,write,args}=await fixture(t),f=fake();
  const onnx={schemaVersion:2,workspace:profile.workspace,series:profile.series,engine:'kokoro-82m-onnx-v1',
    model:await write('model.onnx','ONNX fixture only'),voiceBundle:await write('voices.bin','bundle fixture only'),
    voices:[{actor:'Mira',voiceLabel:profile.voices[0].voiceLabel,langCode:'a',voiceId:'af_heart'},
      {actor:'Eli',voiceLabel:profile.voices[1].voiceLabel,langCode:'b',voiceId:'bm_george'}]};
  assert.deepEqual(validateVoiceProfile(initial,onnx),onnx);
  for(const alter of [p=>p.voices[0].voiceId='../secret',p=>p.voices[0].voiceId='bm_george',
    p=>{p.voices[1].voiceId=p.voices[0].voiceId;p.voices[1].langCode='a';},
    p=>p.voiceBundle.path='/wrong.pt',p=>p.engine='different']){
    const bad=structuredClone(onnx);alter(bad);assert.throws(()=>validateVoiceProfile(initial,bad));
  }
  const saved=await write('onnx-profile.json',onnx),request={...args,profilePath:saved.path,approvedProfileSha:saved.sha256,synthesize:f.synthesize};
  const report=await prepareVoices(request);
  assert.equal(f.calls[0].engine,onnx.engine);assert.equal(f.calls[0].voiceBundle,onnx.voiceBundle.path);
  assert.deepEqual(f.calls[0].shots.map(s=>s.voiceId),['af_heart','bm_george']);
  assert.notEqual(report.lines[0].packSha256,report.lines[1].packSha256);
  assert.equal(report.lines[0].packSha256,digest({bundleSha256:onnx.voiceBundle.sha256,voiceId:'af_heart'}));
  assert.equal(report.lines[2].kind,'SILENT_SHOT');
  assert.deepEqual(await prepareVoices(request),report);assert.equal(f.calls.length,1);
  const next={...initial,episode:2,continuity:'A noise.'};
  const b=await write('onnx-brief2.json',next),d=await write('onnx-draft2.json',draft(next));
  await writeFile(onnx.voiceBundle.path,'altered bundle',{mode:0o600});
  await assert.rejects(prepareVoices({...request,briefPath:b.path,draftPath:d.path}),/VOICE_ASSET_CHECKSUM_MISMATCH/);
  assert.equal(f.calls.length,1);
});
