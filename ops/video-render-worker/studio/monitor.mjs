#!/usr/bin/env node
// Local readiness heartbeat only; the canonical trusted worker owns dispatch.
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {readiness} from './studio.mjs';

const check=(v,code)=>{if(!v)throw new Error(code);};
export function pollInterval(raw='60'){
  check(/^\d+$/.test(raw) && Number(raw)>=30 && Number(raw)<=3600,'MONITOR_INTERVAL_INVALID');
  return Number(raw)*1000;
}
export async function heartbeat(path,{config={},run=readiness,now=()=>new Date()}={}){
  let report;
  try {
    const result=await run(config);
    // Never report host hardware as visible through a container. Only known
    // readiness statuses are allowed; no raw URLs, headers or error strings.
    const keys=['ollama_model','comfyui','kandinsky_graph_bindings','ffmpeg','ffprobe'];
    const checks=Object.fromEntries(keys.map(k=>[k,['AVAILABLE','NOT_CONFIGURED','NOT_VERIFIED'].includes(result.checks?.[k])?result.checks[k]:'NOT_VERIFIED']));
    report={schemaVersion:1,observedAt:now().toISOString(),status:'MONITOR_ACTIVE',checks,
      hostDocker:'NOT_VERIFIED',hostGPU:'NOT_VERIFIED',productionReady:false,externalPublicationTaken:false};
  }catch{
    report={schemaVersion:1,observedAt:now().toISOString(),status:'MONITOR_CHECK_FAILED',checks:{},
      hostDocker:'NOT_VERIFIED',hostGPU:'NOT_VERIFIED',productionReady:false,externalPublicationTaken:false};
  }
  await mkdir(dirname(path),{recursive:true,mode:0o700});
  const temp=path+'.'+randomUUID()+'.tmp';
  await writeFile(temp,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
  try{await rename(temp,path);}finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  return report;
}
export async function heartbeatFresh(path,interval,now=Date.now()){
  try{
    const r=JSON.parse(await readFile(path,'utf8')), observed=Date.parse(r.observedAt), age=now-observed;
    return r.schemaVersion===1 && ['MONITOR_ACTIVE','MONITOR_CHECK_FAILED'].includes(r.status) &&
      r.productionReady===false && r.externalPublicationTaken===false && Number.isFinite(age) &&
      age>=0 && age<=2*interval+90000;
  }catch{return false;}
}
export async function monitor(path,interval,{signal,config={},run=readiness,onReport=()=>{}}={}){
  while(!signal?.aborted){
    onReport(await heartbeat(path,{config,run}));
    if(signal?.aborted)break;
    try{await delay(interval,undefined,{signal});}
    catch(e){if(e.name!=='AbortError')throw e;}
  }
}
async function main(){
  const interval=pollInterval(process.env.GEM_STUDIO_MONITOR_SECONDS??'60');
  const path=resolve(process.env.GEM_STUDIO_HEARTBEAT_PATH??'/state/heartbeat.json');
  const mode=process.argv[2]??'run';
  if(mode==='health'){process.exitCode=await heartbeatFresh(path,interval)?0:1;return;}
  if(mode==='status'){console.log(JSON.stringify(JSON.parse(await readFile(path,'utf8')),null,2));return;}
  check(mode==='run','MONITOR_MODE_INVALID');
  const controller=new AbortController();
  for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>controller.abort());
  await monitor(path,interval,{signal:controller.signal,config:{
    ollama:process.env.GEM_STUDIO_OLLAMA_URL??'http://127.0.0.1:11434',
    comfy:process.env.GEM_STUDIO_COMFY_URL??'http://127.0.0.1:8188',
    model:process.env.GEM_STUDIO_QWEN_MODEL??'qwen3:8b'
  },onReport:r=>console.log(JSON.stringify(r))});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  main().catch(()=>{console.error('STUDIO_MONITOR_FAILED');process.exitCode=1;});
