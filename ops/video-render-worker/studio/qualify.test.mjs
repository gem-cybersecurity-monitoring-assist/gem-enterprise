import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {qualify} from './qualify.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(fn){
  const root=await mkdtemp(join(tmpdir(),'gem-qualification-'));
  try{
    const plan={schemaVersion:1,status:'PREPARED_NOT_QUEUED',externalPublicationTaken:false,workspace:'gem',series:'pilot',episode:1,
      briefHash:sha('brief'),draftHash:sha('draft'),workflowHash:sha('graph'),
      shots:[1,2].map(number=>({number,durationSeconds:5,idempotencyKey:sha('shot'+number),comfyPrompt:{1:{class_type:'SyntheticTestOnly',inputs:{}}}}))};
    const raw=JSON.stringify(plan), preparedPath=join(root,'plan.json');
    await writeFile(preparedPath,raw);
    await fn({preparedPath,privateRoot:root,approvedSha:sha(raw),origin:'http://127.0.0.1:8188',enabled:true,offlineHostAttested:true},root);
  }finally{await rm(root,{recursive:true,force:true});}
}
test('qualification is off unless deliberately enabled, loopback-only, and bound to exact plan',async()=>{
  await fixture(async p=>{
    let calls=0;const fetcher=()=>{calls++;throw new Error('unexpected');};
    for(const [override,error] of [[{enabled:false},/QUALIFICATION_DISABLED/],[{offlineHostAttested:false},/QUALIFICATION_DISABLED/],[{origin:'https://example.com'},/LOCAL_LOOPBACK_REQUIRED/],[{approvedSha:sha('wrong')},/UNAPPROVED_PLAN_DIGEST/]]){
      await assert.rejects(qualify({...p,...override,fetcher}),error);
    }
    assert.equal(calls,0);
  });
});
test('uncertain POST remains held after restart, including concurrent invocation',async()=>{
  await fixture(async p=>{
    let posts=0;
    const fetcher=async()=>{posts++;throw new Error('connection dropped');};
    const results=await Promise.allSettled([qualify({...p,fetcher}),qualify({...p,fetcher})]);
    assert.ok(results.every(r=>r.status==='rejected'));
    assert.equal(posts,1);
    await assert.rejects(qualify({...p,fetcher}),/SUBMISSION_AMBIGUOUS_HOLD/);
    assert.equal(posts,1);
  });
});
test('rejects an unsafe output path before downloading',async()=>{
  await fixture(async p=>{
    const id=randomUUID();let requests=0;
    const fetcher=async url=>{
      requests++;
      if(url.endsWith('/prompt'))return Response.json({prompt_id:id});
      if(url.endsWith('/history/'+id))return Response.json({[id]:{status:{completed:true,status_str:'success'},outputs:{1:{videos:[{filename:'x.mp4',subfolder:'../private',type:'output'}]}}}});
      throw new Error('unexpected download');
    };
    await assert.rejects(qualify({...p,fetcher}),/UNSAFE_ENGINE_OUTPUT/);
    assert.equal(requests,2);
  });
});
test('accepted prompt resumes without repost and real synthetic clips decode into private 1080p MP4',{timeout:120000},async()=>{
  await fixture(async(p,root)=>{
    const source=join(root,'synthetic.mp4');
    const c=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=blue:s=180x320:r=30:d=5','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=5','-c:v','libx264','-threads','1','-c:a','aac','-shortest',source],{encoding:'utf8'});
    assert.equal(c.status,0,c.stderr);
    const media=await readFile(source);
    let posts=0,views=0,available=false;
    const fetcher=async(url,options)=>{
      assert.equal(options.redirect,'error');
      if(url.endsWith('/prompt')){posts++;return Response.json({prompt_id:randomUUID()});}
      if(url.includes('/history/')){
        if(!available)return Response.json({});
        const id=url.split('/').at(-1);
        return Response.json({[id]:{status:{completed:true,status_str:'success'},outputs:{1:{videos:[{filename:'sample.mp4',subfolder:'output',type:'output'}]}}}});
      }
      if(url.includes('/view?')){views++;return new Response(media);}
      throw new Error('unexpected URL');
    };
    assert.equal((await qualify({...p,fetcher})).status,'WAITING_FOR_LOCAL_RENDER');
    assert.equal(posts,1);
    available=true;
    const answer=await qualify({...p,fetcher});
    assert.equal(answer.status,'PRIVATE_TECHNICAL_SAMPLE_READY');
    assert.equal(answer.creativeQualification,'NOT_VERIFIED');
    assert.equal(answer.report.media.width,1080);
    assert.equal(answer.report.media.height,1920);
    assert.equal(answer.report.media.durationSeconds,10);
    assert.equal(answer.report.trustedWorkerVerified,false);
    assert.equal(answer.externalPublicationTaken,false);
    assert.equal(posts,2);assert.equal(views,2);
    assert.deepEqual(await qualify({...p,fetcher}),answer);
    assert.equal(posts,2);assert.equal(views,2);
  });
});
