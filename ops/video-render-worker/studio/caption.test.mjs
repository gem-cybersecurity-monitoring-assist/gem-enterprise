import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,stat,readdir,mkdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {assemble} from './assemble.mjs';
import {captionEpisode,captionAss,timedWords} from './caption.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const transcript=()=>({language:'en',segments:[{words:[
  {word:' Mira',start:1,end:1.65},{word:' listen.',start:2,end:3}
]}]});
const testWords=()=>timedWords(transcript(),10);
const ffmpeg=(args,opts={})=>{
  const r=spawnSync('ffmpeg',['-nostdin','-v','error',...args],{maxBuffer:8*1024*1024,...opts});
  assert.equal(r.status,0,r.stderr?.toString());return r.stdout;
};
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'gem-caption-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const plan={schemaVersion:1,status:'PREPARED_NOT_QUEUED',externalPublicationTaken:false,workspace:'gem',series:'mira',episode:1,
    briefHash:sha('brief'),draftHash:sha('draft'),workflowHash:sha('workflow'),shots:[1,2].map(number=>({number,durationSeconds:5,idempotencyKey:sha('shot'+number)}))};
  const raw=JSON.stringify(plan),p=join(dir,'prepared.json'),mf=join(dir,'manifest.json'),sourcePath=join(dir,'episode.mp4');
  const shots=[];
  for(const s of plan.shots){
    const file='shot-'+s.number+'.mp4',path=join(dir,file);
    ffmpeg(['-f','lavfi','-i','color=black:s=180x320:r=30:d=5','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=5',
      '-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-c:a','aac','-shortest',path]);
    shots.push({number:s.number,idempotencyKey:s.idempotencyKey,file,sha256:sha(await readFile(path))});
  }
  await writeFile(p,raw,{mode:0o600});await writeFile(mf,JSON.stringify({schemaVersion:1,preparedSha256:sha(raw),shots}),{mode:0o600});
  const report=await assemble(p,mf,sourcePath,true,'1080p');
  const modelPath=join(dir,'fixture-not-real-whisper.pt'),weight='fixture-only';
  await writeFile(modelPath,weight,{mode:0o600});
  return {args:{sourcePath,privateRoot:dir,modelPath,approvedModelSha:sha(weight),enabled:true,offlineHostAttested:true},dir,report};
}
test('Whisper words become exact ordered centisecond captions without script-generated timing',()=>{
  const w=testWords();assert.deepEqual(w,[{word:'Mira',start:100,end:165},{word:'listen.',start:200,end:300}]);
  const ass=captionAss(w);
  assert.match(ass,/0:00:01\.00,0:00:01\.65,Default/);
  assert.match(ass,/0:00:02\.00,0:00:03\.00,Default/);
  assert.match(ass,/MarginV/);assert.match(ass,/DejaVu Sans/);
});
test('rejects missing, overlapping, zero-duration, out-of-bounds, or injected word timestamps',()=>{
  for(const bad of [{word:'{\\pos(0,0)}',start:1,end:2},{word:'hello\\N',start:1,end:2},{word:'two words',start:1,end:2},
    {word:'bad',start:-1,end:2},{word:'bad',start:2,end:2},{word:'bad',start:9.5,end:10.1},
    {word:'bad',start:1.2,end:1.5},{word:'\u202Ehidden',start:2,end:3}]){
    const tr=transcript();tr.segments[0].words[1]=bad;assert.throws(()=>timedWords(tr,10));
  }
  assert.throws(()=>timedWords({language:'en',segments:[{text:'No words'}]},10),/WORD_TIMESTAMPS_REQUIRED/);
  assert.throws(()=>timedWords({language:'fr',segments:transcript().segments},10),/INVALID_WHISPER_TRANSCRIPT/);
});
test('caption step is disabled by default and requires a local owner-private directory',async t=>{
  await assert.rejects(captionEpisode({sourcePath:'missing',privateRoot:'missing'}),/CAPTIONING_DISABLED/);
  const root=await mkdtemp(join(tmpdir(),'gem-caption-private-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const d=join(root,'public');await mkdir(d,{mode:0o755});
  await assert.rejects(captionEpisode({sourcePath:join(d,'episode.mp4'),privateRoot:d,approvedModelSha:sha('x'),enabled:true,offlineHostAttested:true}),/PRIVATE_DIRECTORY_REQUIRED/);
  const symlinkPath=join(root,'link');await symlink(d,symlinkPath,'dir');
  await assert.rejects(captionEpisode({sourcePath:join(symlinkPath,'episode.mp4'),privateRoot:symlinkPath,approvedModelSha:sha('x'),enabled:true,offlineHostAttested:true}),/PRIVATE_DIRECTORY_REQUIRED/);
});
test('real FFmpeg captioned sample preserves audio, proves visible overlay, and reuses exact receipt',{timeout:180000},async t=>{
  const {args,dir,report}=await fixture(t);let calls=0;
  const transcribe=async ({audioPath,modelPath,language})=>{
    calls++;assert.equal(language,'en');assert.equal(modelPath,args.modelPath);
    const audio=await readFile(audioPath);assert.equal(audio.subarray(0,4).toString(),'RIFF');
    return transcript(); // fixture; no ASR claim
  };
  await assert.rejects(captionEpisode({...args,approvedModelSha:sha('wrong'),transcribe}),/WHISPER_MODEL_CHECKSUM_MISMATCH/);
  assert.equal((await readdir(dir)).filter(x=>x.startsWith('caption-')).length,0);assert.equal(calls,0);
  const a=await captionEpisode({...args,transcribe});
  assert.equal(a.status,'CAPTIONED_PRIVATE_NOT_APPROVED');assert.equal(a.wordCount,2);assert.equal(a.timingQuality,'NEEDS_CREATIVE_REVIEW');
  assert.equal(a.externalPublicationTaken,false);assert.equal(a.trustedWorkerVerified,false);
  assert.equal(a.binding.sourceSha256,report.media.sha256);
  const outputDir=join(dir,'caption-'+report.media.sha256),output=join(outputDir,'captioned.mp4');
  assert.equal(sha(await readFile(output)),a.media.sha256);
  assert.equal((await stat(output)).mode&0o777,0o600);assert.equal(a.media.height,1920);assert.equal(a.media.width,1080);
  const audioHash=path=>ffmpeg(['-i',path,'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-']).toString();
  assert.equal(audioHash(output),audioHash(args.sourcePath));
  // Black source makes the visible timed overlay distinguishable in pixels:
  // the active word frame is bright, and a gap frame remains black.
  const frame=time=>ffmpeg(['-ss',String(time),'-i',output,'-map','0:v:0','-frames:v','1','-vf','scale=270:480,format=gray','-f','rawvideo','-']);
  assert.ok([...frame(1.2)].filter(x=>x>40).length>5);assert.equal([...frame(4)].filter(x=>x>40).length,0);
  assert.deepEqual(await captionEpisode({...args,transcribe}),a);assert.equal(calls,1);
  await assert.rejects(captionEpisode({...args,language:'fr',transcribe}),/CAPTION_RECEIPT_CONFLICT/);
  await writeFile(join(outputDir,'words.json'),'[]',{mode:0o600});
  await assert.rejects(captionEpisode({...args,transcribe}),/CAPTION_RECEIPT_CONFLICT/);
  assert.equal(calls,1);
});
test('source receipt modification fails before invoking transcription',{timeout:180000},async t=>{
  const {args,report}=await fixture(t);let calls=0;
  await writeFile(args.sourcePath+'.json',JSON.stringify({...report,trustedWorkerVerified:true}),{mode:0o600});
  await assert.rejects(captionEpisode({...args,transcribe:async()=>{calls++;return transcript();}}),/SOURCE_ASSEMBLY_RECEIPT_CONFLICT/);
  assert.equal(calls,0);
});
