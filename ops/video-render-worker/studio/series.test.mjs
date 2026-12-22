import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {runSeries} from './series.mjs';
import {validateBrief,prepareShots} from './studio.mjs';

const initial={workspace:'test-workspace',series:'original-key',episode:1,premise:'Two fictional adults find an unopened room.',continuity:'',shots:6,cast:[
  {id:'Mira',description:'Fictional adult in a green jacket.',voice:'Measured contralto',reference:'mira.png'},
  {id:'Eli',description:'Fictional adult in a grey coat.',voice:'Restrained tenor',reference:'eli.png'}
]};
const fixture=n=>({title:'Episode '+n,caption:'An original story continues',hashtags:['#OriginalStory'],carryOut:'Episode '+n+' ends with the locked door.',shots:Array.from({length:6},(_,i)=>({actor:i%2?'Eli':'Mira',visual:'Original close shot '+i,dialogue:'The key is still missing.',sound:'Quiet room tone'}))});
function fake({failAt,wait}={}){
  const briefs=[];let calls=0;
  const fetcher=async(url,opts)=>{
    assert.equal(new URL(url).hostname,'127.0.0.1');assert.equal(opts.redirect,'error');
    if(url.endsWith('/api/tags'))return Response.json({models:[{name:'qwen3:8b',digest:'fixture',size:10}]});
    assert(url.endsWith('/api/chat'));const b=JSON.parse(JSON.parse(opts.body).messages[1].content);briefs.push(b);calls++;
    if(wait)await wait(b);
    if(failAt===b.episode)return new Response('unavailable',{status:503});
    return Response.json({done:true,done_reason:'stop',message:{content:JSON.stringify(fixture(b.episode))}});
  };
  return {fetcher,briefs,get calls(){return calls;}};
}
async function root(t){
  const p=await mkdtemp(join(tmpdir(),'gem-series-'));t.after(()=>rm(p,{recursive:true,force:true}));return p;
}
const run=(p,f,overrides={})=>runSeries({initialBrief:initial,privateRoot:p,targetEpisodes:3,enabled:true,offlineHostAttested:true,fetcher:f.fetcher,...overrides});
const seriesPath=p=>join(p,initial.workspace,initial.series);
const episodePath=(p,n)=>join(seriesPath(p),'episode-'+String(n).padStart(5,'0'));
const readJSON=async p=>JSON.parse(await readFile(p,'utf8'));
test('three consecutive drafts preserve exact cast and carryOut with restart-safe idempotent target',async t=>{
  const p=await root(t),f=fake();const first=await run(p,f);
  assert.equal(first.status,'SERIES_DRAFT_TARGET_REACHED');assert.equal(first.completedDrafts,3);assert.equal(first.newDrafts,3);
  assert.equal(first.externalPublicationTaken,false);assert.equal(first.productionReady,false);assert.equal(f.calls,3);
  assert.equal(f.briefs[0].continuity,'');assert.equal(f.briefs[1].continuity,fixture(1).carryOut);assert.equal(f.briefs[2].continuity,fixture(2).carryOut);
  for(const b of f.briefs){assert.deepEqual(b.cast,initial.cast);assert.equal(b.workspace,initial.workspace);assert.equal(b.series,initial.series);}
  const a=await readJSON(join(episodePath(p,1),'series-receipt.json')),b=await readJSON(join(episodePath(p,2),'series-receipt.json'));
  assert.equal(a.previousRecordSha256,null);assert.equal(b.previousRecordSha256,a.recordSha256);
  const next=fake();const repeat=await run(p,next);
  assert.equal(repeat.newDrafts,0);assert.equal(next.calls,0);assert.equal(repeat.latestRecordSha256,first.latestRecordSha256);
  const e=await readJSON(join(episodePath(p,3),'draft.json'));assert.equal(e.status,'DRAFT_REVIEW_REQUIRED');
  assert.equal(e.externalPublicationTaken,false);assert.equal(b.continuityStatus,'DRAFT_MEMORY_NOT_APPROVED_CANON');
});
test('a bounded batch continues to explicit target without skipping or regenerating previous episodes',async t=>{
  const p=await root(t),f=fake();let a=await run(p,f,{targetEpisodes:4});
  assert.equal(a.status,'MORE_DRAFTS_PENDING');assert.equal(a.completedDrafts,3);
  const g=fake();a=await run(p,g,{targetEpisodes:4});assert.equal(a.completedDrafts,4);assert.equal(g.calls,1);assert.equal(g.briefs[0].episode,4);assert.equal(g.briefs[0].continuity,fixture(3).carryOut);
});
test('failure rolls back the unfinished local inference and already committed drafts survive',async t=>{
  const p=await root(t),f=fake({failAt:2});await assert.rejects(run(p,f),/LOCAL_SERVICE_HTTP_503/);
  assert.equal((await readJSON(join(episodePath(p,1),'draft.json'))).episode.title,'Episode 1');
  const g=fake();const a=await run(p,g);assert.equal(a.completedDrafts,3);assert.equal(g.calls,2);assert.equal(g.briefs[0].episode,2);
});
test('changed series premise, cast, model or initial requirement fails closed',async t=>{
  const p=await root(t),f=fake();await run(p,f,{targetEpisodes:1});
  for(const change of [{premise:'Replace the story.'},{cast:initial.cast.map(x=>({...x,voice:'changed'}))}]){
    await assert.rejects(run(p,f,{initialBrief:{...initial,...change}}),/SERIES_ANCHOR_CONFLICT/);
  }
  await assert.rejects(run(p,f,{model:'qwen3:4b'}),/SERIES_ANCHOR_CONFLICT/);
  await assert.rejects(run(p,f,{initialBrief:{...initial,episode:2,continuity:'Previous'}}),/SERIES_REQUIRES_INITIAL/);
  assert.equal(f.calls,1);
});
test('simultaneous planners do not issue duplicate local model requests',async t=>{
  const p=await root(t);let enteredResolve,releaseResolve;
  const entered=new Promise(r=>enteredResolve=r),release=new Promise(r=>releaseResolve=r);
  const f=fake({wait:async()=>{enteredResolve();await release;}});
  const active=run(p,f,{targetEpisodes:1});await entered;
  try{
    const other=fake();await assert.rejects(run(p,other,{targetEpisodes:1}),/SERIES_BUSY_RETRY_LATER/);
    assert.equal(other.calls,0);
  }finally{releaseResolve();}
  assert.equal((await active).completedDrafts,1);assert.equal(f.calls,1);
});
test('tampered memory or exported files stop without overwriting existing contents',async t=>{
  const p=await root(t),f=fake();await run(p,f,{targetEpisodes:1});
  const path=join(episodePath(p,1),'draft.json');await writeFile(path,'{"foreign":true}',{mode:0o600});
  await assert.rejects(run(p,f,{targetEpisodes:2}),/EXPORTED_DRAFT_CONFLICT/);
  assert.equal(await readFile(path,'utf8'),'{"foreign":true}');
  const db=new DatabaseSync(join(seriesPath(p),'series.sqlite'));db.prepare("UPDATE episodes SET record_json='{}' WHERE episode=1").run();db.close();
  await assert.rejects(run(p,f,{targetEpisodes:1}),/SERIES_CHAIN_CORRUPT/);
  assert.equal(f.calls,1);
});
test('tenant-specific memory is separate and non-loopback or disabled execution is rejected',async t=>{
  const p=await root(t),f=fake();
  await assert.rejects(run(p,f,{enabled:false}),/SERIES_PLANNING_DISABLED/);
  await assert.rejects(run(p,f,{offlineHostAttested:false}),/SERIES_PLANNING_DISABLED/);
  await assert.rejects(run(p,f,{origin:'https://example.com'}),/LOCAL_LOOPBACK_REQUIRED/);
  await run(p,f,{targetEpisodes:1});
  const second=await run(p,f,{initialBrief:{...initial,workspace:'other-workspace'},targetEpisodes:1});
  assert.equal(second.completedDrafts,1);assert.equal(second.workspace,'other-workspace');assert.equal(f.calls,2);
});
test('symlinked or group-readable workspace and non-private roots are rejected',async t=>{
  const p=await root(t),q=await root(t),f=fake();await symlink(q,join(p,initial.workspace),'dir');
  await assert.rejects(run(p,f),/PRIVATE_DIRECTORY_REQUIRED/);
  const bad=join(q,'bad');await mkdir(bad,{mode:0o755});await assert.rejects(run(bad,f),/PRIVATE_DIRECTORY_REQUIRED/);
  assert.equal(f.calls,0);
});
test('exported draft and brief feed the existing prepareShots contract unchanged',async t=>{
  const p=await root(t),f=fake();await run(p,f,{targetEpisodes:1});const dir=episodePath(p,1);
  const b=validateBrief(await readJSON(join(dir,'brief.json'))),d=await readJSON(join(dir,'draft.json'));
  const profile={engine:'kandinsky6-lite',workflow:{v:{class_type:'V',inputs:{text:''}},a:{class_type:'A',inputs:{audio:''}},i:{class_type:'I',inputs:{image:''}},s:{class_type:'S',inputs:{seed:1}}},video:{nodeId:'v',input:'text'},audio:{nodeId:'a',input:'audio'},image:{nodeId:'i',input:'image'},seed:{nodeId:'s',input:'seed'}};
  const info=Object.fromEntries(Object.values(profile.workflow).map(n=>[n.class_type,{input:{required:Object.fromEntries(Object.keys(n.inputs).map(k=>[k,[]]))}}]));
  const shots=prepareShots(b,d,profile,info);
  assert.equal(shots.status,'PREPARED_NOT_QUEUED');assert.equal(shots.shots.length,6);assert.equal(shots.externalPublicationTaken,false);
});

test('missing committed exports are restored without another model call',async t=>{
  const p=await root(t),f=fake();await run(p,f,{targetEpisodes:1});
  const path=join(episodePath(p,1),'draft.json'),before=await readFile(path);
  await rm(path);const g=fake();await run(p,g,{targetEpisodes:1});
  assert.deepEqual(await readFile(path),before);assert.equal(g.calls,0);
});
test('actual process termination releases the transaction and permits exact recovery', {timeout:10000},async t=>{
  const p=await root(t),f=fake();await run(p,f,{targetEpisodes:1});
  const child=spawn(process.execPath,['--input-type=module','-e',`
    import {runSeries} from ${JSON.stringify(new URL('./series.mjs',import.meta.url).href)};
    const initialBrief=JSON.parse(process.env.TEST_BRIEF);
    await runSeries({initialBrief,privateRoot:process.env.TEST_ROOT,targetEpisodes:2,enabled:true,offlineHostAttested:true,
      fetcher:async url=>{
        if(url.endsWith('/api/tags'))return Response.json({models:[{name:'qwen3:8b',digest:'fixture',size:10}]});
        process.stdout.write('INFERENCE_STARTED');
        await new Promise(()=>setInterval(()=>{},1000));
      }});
  `],{env:{...process.env,TEST_BRIEF:JSON.stringify(initial),TEST_ROOT:p},stdio:['ignore','pipe','pipe']});
  const exited=once(child,'exit');
  const started=new Promise((resolve,reject)=>{
    let stdout='',stderr='';
    child.stderr.on('data',b=>stderr+=b);
    child.stdout.on('data',b=>{stdout+=b;if(stdout.includes('INFERENCE_STARTED'))resolve();});
    child.once('error',reject);child.once('exit',()=>reject(Error('child stopped before inference: '+stderr)));
  });
  t.after(async()=>{child.kill('SIGKILL');await exited;});
  await started;child.kill('SIGKILL');const [,signal]=await exited;assert.equal(signal,'SIGKILL');
  const g=fake();const recovered=await run(p,g,{targetEpisodes:2});
  assert.equal(recovered.completedDrafts,2);assert.equal(recovered.newDrafts,1);
  assert.equal(g.calls,1);assert.equal(g.briefs[0].episode,2);
  assert.equal(g.briefs[0].continuity,fixture(1).carryOut);
});
