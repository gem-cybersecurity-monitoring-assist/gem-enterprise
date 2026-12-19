import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {assemble,validateAssembly} from './assemble.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const fixture=()=>({schemaVersion:1,status:'PREPARED_NOT_QUEUED',externalPublicationTaken:false,workspace:'gem',series:'mira',episode:1,
  briefHash:sha('brief'),draftHash:sha('draft'),workflowHash:sha('workflow'),shots:[1,2].map(number=>({number,durationSeconds:5,idempotencyKey:sha('shot'+number)}))});
const manifestFor=(plan,raw)=>({schemaVersion:1,preparedSha256:sha(raw),shots:plan.shots.map(s=>({number:s.number,idempotencyKey:s.idempotencyKey,file:'shot-'+s.number+'.mp4',sha256:sha('placeholder')}))});
const ffmpegAvailable=spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status===0 && spawnSync('ffprobe',['-version'],{stdio:'ignore'}).status===0;
test('binds ordered render manifest to exact prepared plan',()=>{
 const p=fixture(),raw=JSON.stringify(p),m=manifestFor(p,raw);
 assert.equal(validateAssembly(p,m,sha(raw)).length,2);
 for(const mutate of [m=>m.preparedSha256=sha('wrong'),m=>m.shots.reverse(),m=>m.shots[0].file='../outside.mp4',m=>m.shots[1].file=m.shots[0].file,m=>m.shots[0].idempotencyKey=sha('wrong')]){
   const copy=structuredClone(m);mutate(copy);assert.throws(()=>validateAssembly(p,copy,sha(raw)));
 }
});
test('disabled by default, before touching disk',async()=>{await assert.rejects(assemble('missing','missing','missing'),/STUDIO_PREP_DISABLED/);});
test('rejects a mismatching input checksum before invoking ffmpeg',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gem-assembly-'));
 try{
   const plan=fixture(),raw=JSON.stringify(plan),m=manifestFor(plan,raw);
   const p=join(dir,'prepared.json'),mf=join(dir,'manifest.json'),dest=join(dir,'episode.mp4');
   await writeFile(p,raw);await writeFile(mf,JSON.stringify(m));await writeFile(join(dir,'shot-1.mp4'),'different bytes');
   await assert.rejects(assemble(p,mf,dest,true),/SHOT_CHECKSUM_MISMATCH/);
   await assert.rejects(stat(dest),{code:'ENOENT'});
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('validates and assembles real synthetic portrait video and audio', {skip:!ffmpegAvailable,timeout:120000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gem-assembly-'));
 try{
   const plan=fixture(),raw=JSON.stringify(plan),m=manifestFor(plan,raw);
   const p=join(dir,'prepared.json'),mf=join(dir,'manifest.json'),dest=join(dir,'episode.mp4');
   await writeFile(p,raw);
   for(const s of m.shots){
     const path=join(dir,s.file);
     const r=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-f','lavfi','-i',`color=${s.number===1?'red':'blue'}:s=180x320:r=30:d=5`,
       '-f','lavfi','-i',`sine=frequency=${s.number===1?440:660}:sample_rate=48000:duration=5`,'-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-c:a','aac','-shortest',path],{encoding:'utf8'});
     assert.equal(r.status,0,r.stderr);
     s.sha256=sha(await readFile(path));
   }
   await writeFile(mf,JSON.stringify(m));
   const report=await assemble(p,mf,dest,true);
   assert.equal(report.status,'ASSEMBLED_PRIVATE_NOT_APPROVED');
   assert.equal(report.trustedWorkerVerified,false);
   assert.equal(report.externalPublicationTaken,false);
   assert.equal(report.media.sha256,sha(await readFile(dest)));
   assert.equal(report.media.width,720);assert.equal(report.media.height,1280);
   assert.ok(Math.abs(report.media.durationSeconds-10)<0.15);
   assert.deepEqual(JSON.parse(await readFile(dest+'.json','utf8')),report);
   assert.equal((await stat(dest)).mode&0o777,0o600);
   await assert.rejects(assemble(p,mf,dest,true),/OUTPUT_ALREADY_EXISTS/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
