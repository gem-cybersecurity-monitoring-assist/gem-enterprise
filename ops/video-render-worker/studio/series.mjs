#!/usr/bin/env node
// Private series draft memory. This never renders, creates a publishing job,
// opens a provider account, or promotes draft continuity to approved canon.
import { DatabaseSync } from 'node:sqlite';
import { constants } from 'node:fs';
import { open, mkdir, lstat, realpath, link, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateBrief, validateEpisode, generatePlan, localOrigin, modelName } from './studio.mjs';

const MAX_EPISODES=10000, MAX_NEW=3, DOC=256*1024;
const check=(ok,code)=>{if(!ok)throw new Error(code);};
const hash=x=>createHash('sha256').update(x).digest('hex');
const json=x=>JSON.stringify(x);
const digest=x=>hash(json(x));
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>isObject(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const busy=e=>e?.errcode===5||e?.errcode===6||/database is (locked|busy)/i.test(e?.message??'');
async function privateDir(path,create=false){
  if(create)await mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  const s=await lstat(path);
  check(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&await realpath(path)===path,'PRIVATE_DIRECTORY_REQUIRED');
}
async function bytes(path){
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await f.stat();check(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size>0&&s.size<=DOC,'INVALID_PRIVATE_FILE');
    const b=Buffer.alloc(s.size);let offset=0;
    while(offset<b.length){const {bytesRead}=await f.read(b,offset,b.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
    const after=await f.stat();
    check(offset===s.size&&after.size===s.size&&after.mtimeMs===s.mtimeMs,'PRIVATE_FILE_CHANGED');return b;
  }finally{await f.close();}
}
async function immutable(path,content){
  try{check((await bytes(path)).equals(content),'EXPORTED_DRAFT_CONFLICT');return;}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const temp=path+'.'+randomUUID()+'.tmp';const fd=await open(temp,'wx',0o600);
  try{await fd.writeFile(content);await fd.sync();}finally{await fd.close();}
  try{
    try{await link(temp,path);}catch(e){
      if(e.code!=='EEXIST')throw e;
      check((await bytes(path)).equals(content),'EXPORTED_DRAFT_CONFLICT');
    }
    const dir=await open(resolve(path,'..'),'r');
    try{await dir.sync();}finally{await dir.close();}
  }finally{await unlink(temp);}
}
function episodeBrief(initial,number,previous){
  return validateBrief({...initial,episode:number,continuity:previous?previous.draft.episode.carryOut:initial.continuity});
}
function validateDraft(brief,draft,model){
  check(exact(draft,['schemaVersion','briefHash','model','episode','status','externalPublicationTaken'])&&
    draft.schemaVersion===1&&draft.briefHash===digest(brief)&&draft.model===model&&
    draft.status==='DRAFT_REVIEW_REQUIRED'&&draft.externalPublicationTaken===false,'SERIES_DRAFT_CONFLICT');
  validateEpisode(brief,draft.episode);
}
function chain(db,initial,anchor,model){
  const rows=db.prepare('SELECT episode, record_json, record_sha FROM episodes ORDER BY episode LIMIT ?').all(MAX_EPISODES+1);
  check(rows.length<=MAX_EPISODES,'SERIES_LIMIT');
  let previous=null,previousSha=null;
  return rows.map((row,index)=>{
    check(row.episode===index+1&&typeof row.record_json==='string'&&Buffer.byteLength(row.record_json)<=DOC&&hash(row.record_json)===row.record_sha,'SERIES_CHAIN_CORRUPT');
    const r=JSON.parse(row.record_json),brief=episodeBrief(initial,index+1,previous);
    check(exact(r,['schemaVersion','anchorSha256','previousRecordSha256','episode','brief','draft','continuityStatus','externalPublicationTaken'])&&
      r.schemaVersion===1&&r.anchorSha256===anchor&&r.previousRecordSha256===previousSha&&r.episode===index+1&&
      digest(r.brief)===digest(brief)&&r.continuityStatus==='DRAFT_MEMORY_NOT_APPROVED_CANON'&&r.externalPublicationTaken===false,'SERIES_CHAIN_CORRUPT');
    validateDraft(brief,r.draft,model);previous=r;previousSha=row.record_sha;return {record:r,sha256:row.record_sha};
  });
}
async function exportRecord(dir,item){
  const {record:r,sha256}=item,p=join(dir,'episode-'+String(r.episode).padStart(5,'0'));
  await privateDir(p,true);
  await immutable(join(p,'brief.json'),encode(r.brief));
  await immutable(join(p,'draft.json'),encode(r.draft));
  await immutable(join(p,'series-receipt.json'),encode({schemaVersion:1,recordSha256:sha256,anchorSha256:r.anchorSha256,previousRecordSha256:r.previousRecordSha256,episode:r.episode,continuityStatus:r.continuityStatus,externalPublicationTaken:false}));
}
async function openMemory(dir){
  const path=join(dir,'series.sqlite');
  try{const f=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);await f.close();}
  catch(e){if(e.code!=='EEXIST')throw e;}
  const st=await lstat(path);
  check(st.isFile()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&await realpath(path)===path,'INVALID_SERIES_MEMORY');
  const db=new DatabaseSync(path,{timeout:0});
  try{
    db.exec('PRAGMA busy_timeout=0; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;');
    db.exec('CREATE TABLE IF NOT EXISTS anchor (id INTEGER PRIMARY KEY CHECK(id=1), binding_json TEXT NOT NULL, binding_sha TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS episodes (episode INTEGER PRIMARY KEY CHECK(episode BETWEEN 1 AND 10000), record_json TEXT NOT NULL, record_sha TEXT NOT NULL) STRICT;');
    return db;
  }catch(e){db.close();throw e;}
}
// BEGIN IMMEDIATE is deliberately held during the bounded, local-only model
// request. A competing planner cannot claim this series. OS-level SQLite
// locking releases on process death, and incomplete transactions roll back.
// A crashed pure inference may be rerun, but only one durable draft is accepted;
// the separate render journal retains its stricter no-duplicate-POST rules.
export async function runSeries({initialBrief,privateRoot,targetEpisodes,origin='http://127.0.0.1:11434',model='qwen3:8b',enabled=false,offlineHostAttested=false,fetcher=fetch}){
  check(enabled===true&&offlineHostAttested===true,'SERIES_PLANNING_DISABLED');
  check(Number.isInteger(targetEpisodes)&&targetEpisodes>=1&&targetEpisodes<=MAX_EPISODES,'INVALID_SERIES_TARGET');
  const initial=validateBrief(initialBrief);
  check(initial.episode===1&&initial.shots>=6,'SERIES_REQUIRES_INITIAL_30_TO_60_SECOND_BRIEF');
  localOrigin(origin);modelName(model);
  const root=resolve(privateRoot);await privateDir(root);
  const workspace=join(root,initial.workspace);await privateDir(workspace,true);
  const dir=join(workspace,initial.series);await privateDir(dir,true);
  const binding=json({schemaVersion:1,initialBrief:initial,model}),anchor=hash(binding);
  let db,newDrafts=0,items=[];
  try{
    db=await openMemory(dir);
    do{
      db.exec('BEGIN IMMEDIATE');let committed=false;
      try{
        const found=db.prepare('SELECT binding_json,binding_sha FROM anchor WHERE id=1').get();
        if(found)check(found.binding_json===binding&&found.binding_sha===anchor,'SERIES_ANCHOR_CONFLICT');
        else{
          check(db.prepare('SELECT count(*) AS n FROM episodes').get().n===0,'SERIES_ANCHOR_MISSING');
          db.prepare('INSERT INTO anchor (id,binding_json,binding_sha) VALUES (1,?,?)').run(binding,anchor);
        }
        items=chain(db,initial,anchor,model);
        // Repair missing committed exports and reject conflicts before more work.
        for(const item of items)await exportRecord(dir,item);
        if(items.length<targetEpisodes&&newDrafts<MAX_NEW){
          const prev=items.at(-1),episode=items.length+1,brief=episodeBrief(initial,episode,prev?.record);
          // Uses the existing local Ollama inventory/schema validation. No
          // hosted AI fallback and no render/publishing or external job calls.
          const draft=await generatePlan(brief,{origin,model,fetcher});validateDraft(brief,draft,model);
          const record={schemaVersion:1,anchorSha256:anchor,previousRecordSha256:prev?.sha256??null,episode,brief,draft,continuityStatus:'DRAFT_MEMORY_NOT_APPROVED_CANON',externalPublicationTaken:false};
          const raw=json(record),sha256=hash(raw);check(Buffer.byteLength(raw)<=DOC,'SERIES_RECORD_TOO_LARGE');
          db.prepare('INSERT INTO episodes (episode,record_json,record_sha) VALUES (?,?,?)').run(episode,raw,sha256);
          items.push({record,sha256});newDrafts++;
        }
        db.exec('COMMIT');committed=true;
      }finally{if(!committed)db.exec('ROLLBACK');}
      // Export only committed data. An interruption after commit, before export,
      // is repaired idempotently from authoritative private memory on next run.
      // Existing exports must match byte for byte; never overwrite user files.
      for(const item of items)await exportRecord(dir,item);
    }while(items.length<targetEpisodes&&newDrafts<MAX_NEW);
    return {status:items.length>=targetEpisodes?'SERIES_DRAFT_TARGET_REACHED':'MORE_DRAFTS_PENDING',
      workspace:initial.workspace,series:initial.series,completedDrafts:items.length,newDrafts,targetEpisodes,
      latestRecordSha256:items.at(-1)?.sha256??null,continuityStatus:'DRAFT_MEMORY_NOT_APPROVED_CANON',productionReady:false,externalPublicationTaken:false};
  }catch(e){if(busy(e))throw new Error('SERIES_BUSY_RETRY_LATER');throw e;}
  finally{if(db)db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [briefPath,privateRoot,target]=process.argv.slice(2);
  Promise.resolve().then(async()=>{
    check(process.argv.length===5&&/^\d{1,5}$/.test(target),'USAGE_SERIES_BRIEF_PRIVATE_ROOT_TARGET');
    check(process.env.GEM_STUDIO_PREP_ENABLED==='true'&&process.env.GEM_STUDIO_SERIES_ENABLED==='true'&&process.env.GEM_STUDIO_OFFLINE_HOST_ATTESTED==='true','SERIES_PLANNING_DISABLED');
    return runSeries({initialBrief:JSON.parse(await bytes(resolve(briefPath))),privateRoot,targetEpisodes:Number(target),
      enabled:true,offlineHostAttested:true,origin:process.env.GEM_STUDIO_OLLAMA_URL??'http://127.0.0.1:11434',model:process.env.GEM_STUDIO_QWEN_MODEL??'qwen3:8b'});
  }).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'SERIES_PLANNING_FAILED');process.exitCode=1;});
}
