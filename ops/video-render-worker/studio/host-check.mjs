#!/usr/bin/env node
// Read-only native Linux capacity screen; never provisions, downloads or renders.
import {lstat,realpath,statfs,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,isAbsolute,relative,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const GiB=1024n**3n;
const repoRoot=fileURLToPath(new URL('../../../',import.meta.url));
export const PROFILES=Object.freeze({
  'spoken-pilot':Object.freeze({vramTotalMiB:14336,vramFreeMiB:12288,ramAvailableMiB:8192,diskAvailableGiB:50}),
  'studio-24gb':Object.freeze({vramTotalMiB:22528,vramFreeMiB:20480,ramAvailableMiB:24576,diskAvailableGiB:150})
});
const int=(v)=>/^\d{1,9}$/.test(v)?Number(v):null;
const fail=(code)=>{throw new Error(code);};
export function parseGpuQuery(raw){
  if(typeof raw!=='string'||raw.length>16384)fail('GPU_QUERY_INVALID');
  const rows=raw.trim().split(/\r?\n/);
  if(rows.length>32||!rows[0])fail('GPU_QUERY_INVALID');
  return rows.map(line=>{
    const fields=line.split(',').map(x=>x.trim());
    if(fields.length!==4)fail('GPU_QUERY_INVALID');
    const [name,driver,total,free]=fields;
    const totalMiB=int(total),freeMiB=int(free);
    if(!/^[a-zA-Z0-9 ._()+/-]{1,100}$/.test(name)||!/^\d+(\.\d+){1,3}$/.test(driver)||
       totalMiB===null||freeMiB===null||totalMiB<=0||totalMiB>2097152||freeMiB>totalMiB)fail('GPU_QUERY_INVALID');
    return {name,driver,totalMiB,freeMiB};
  });
}
const defaultRun=(program,args)=>spawnSync(program,args,{encoding:'utf8',timeout:8000,maxBuffer:65536,windowsHide:true});
function available(run,program,args){
  try{return run(program,args)?.status===0;}catch{return false;}
}
async function memAvailable(read,fsPath='/proc/meminfo'){
  try{
    const raw=await read(fsPath,'utf8');
    const m=raw.match(/^MemAvailable:\s+(\d{1,15})\s+kB\s*$/m);
    if(!m)return null;
    return Number(BigInt(m[1])/1024n);
  }catch{return null;}
}
async function privateVolume(path,{stat,lreal,fsinfo,uid,checkout}){
  if(typeof path!=='string'||!isAbsolute(path)||resolve(path)!==path||uid===undefined)return {verified:false,availableGiB:null};
  try{
    const canonical=await lreal(path);
    // Exclude repository and descendants; never follow aliases or symlinks.
    const rel=relative(checkout,canonical);
    if(canonical!==path||rel===''||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))return {verified:false,availableGiB:null};
    const s=await stat(path);
    if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==uid||(s.mode&0o077)!==0||(s.mode&0o700)!==0o700)return {verified:false,availableGiB:null};
    const fs=await fsinfo(path,{bigint:true});
    if(typeof fs.bavail!=='bigint'||typeof fs.bsize!=='bigint'||fs.bavail<0n||fs.bsize<=0n)return {verified:true,availableGiB:null};
    return {verified:true,availableGiB:Number((fs.bavail*fs.bsize)/GiB)};
  }catch{return {verified:false,availableGiB:null};}
}
export async function hostCheck(profile,path,{run=defaultRun,platform=process.platform,node=process.versions.node,
  read=readFile,stat=lstat,lreal=realpath,fsinfo=statfs,uid=process.getuid?.(),checkout=repoRoot}={}){
  if(!Object.hasOwn(PROFILES,profile))fail('HOST_PROFILE_INVALID');
  const limits=PROFILES[profile];
  const linux=platform==='linux',version=/^24\.\d+\.\d+$/.test(node);
  let gpus=[];
  if(linux){
    try{
      const result=run('nvidia-smi',['--query-gpu=name,driver_version,memory.total,memory.free','--format=csv,noheader,nounits']);
      if(result?.status===0)gpus=parseGpuQuery(result.stdout);
    }catch{/* malformed or unavailable telemetry is not positive evidence */}
  }
  const ramAvailableMiB=linux?await memAvailable(read):null;
  const volume=linux?await privateVolume(path,{stat,lreal,fsinfo,uid,checkout}):{verified:false,availableGiB:null};
  const matches=gpus.filter(g=>g.totalMiB>=limits.vramTotalMiB&&g.freeMiB>=limits.vramFreeMiB);
  const checks={
    linux, node24:version, singleGpuCapacity:matches.length>0,
    hostVisibleRam:ramAvailableMiB!==null&&ramAvailableMiB>=limits.ramAvailableMiB,
    ownerPrivateDirectory:volume.verified,diskSpace:volume.availableGiB!==null&&volume.availableGiB>=limits.diskAvailableGiB,
    ffmpeg:available(run,'ffmpeg',['-version']),ffprobe:available(run,'ffprobe',['-version']),
    python3:available(run,'python3',['--version'])
  };
  return {schemaVersion:1,profile,limits,checks,observed:{gpus,ramAvailableMiB,diskAvailableGiB:volume.availableGiB},
    status:Object.values(checks).every(Boolean)?'CAPACITY_CANDIDATE_ONLY':'HOLD_CAPACITY_UNVERIFIED',
    unverified:['provider_credit_only_billing','host_ownership_and_persistence','container_or_cgroup_resource_limits','cuda_model_runtime','model_license','actual_inference','creative_quality','canonical_worker','TikTok_delivery'],
    productionReady:false,inferenceStarted:false,externalPublicationTaken:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [profile,path,...extra]=process.argv.slice(2);
  if(extra.length||!path||!Object.hasOwn(PROFILES,profile)){
    console.error('USAGE: node host-check.mjs spoken-pilot|studio-24gb /absolute/owner-private-directory');process.exitCode=1;
  }else{
    hostCheck(profile,path).then(report=>{
      console.log(JSON.stringify(report,null,2));
      if(report.status!=='CAPACITY_CANDIDATE_ONLY')process.exitCode=2;
    }).catch(()=>{console.error('HOST_CHECK_FAILED');process.exitCode=1;});
  }
}
