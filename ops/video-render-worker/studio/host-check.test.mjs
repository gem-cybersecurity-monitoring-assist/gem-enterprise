import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,symlink,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hostCheck,parseGpuQuery} from './host-check.mjs';

const fixture=({gpu='NVIDIA RTX 3090, 570.12, 24576, 23500',ram='MemAvailable: 33554432 kB\n',disk=200n,mode=0o40700,
  canonical='/private',uid=1000,gpuStatus=0,missing=[]}={})=>({
    platform:'linux',node:'24.1.0',uid:1000,checkout:'/checkout',
    run:(name)=>missing.includes(name)?{status:1}:name==='nvidia-smi'?{status:gpuStatus,stdout:gpu}:{status:0},
    read:async()=>ram,stat:async()=>({isDirectory:()=>true,isSymbolicLink:()=>false,mode,uid}),
    lreal:async()=>canonical,fsinfo:async()=>({bavail:disk*1024n**3n,bsize:1n})
});
test('24GB candidate is diagnostic only; cannot authorize compute or posting',async()=>{
  const r=await hostCheck('studio-24gb','/private',fixture());
  assert.equal(r.status,'CAPACITY_CANDIDATE_ONLY');
  assert.equal(r.productionReady,false);assert.equal(r.inferenceStarted,false);assert.equal(r.externalPublicationTaken,false);
  assert.ok(r.unverified.includes('provider_credit_only_billing'));
});
test('T4 qualifies for spoken pilot capacity, not 24GB standard',async()=>{
  const d=fixture({gpu:'Tesla T4, 535.104.05, 15360, 14500'});
  assert.equal((await hostCheck('spoken-pilot','/private',d)).checks.singleGpuCapacity,true);
  assert.equal((await hostCheck('studio-24gb','/private',d)).checks.singleGpuCapacity,false);
});
test('does not sum VRAM or combine free memory from different devices',async()=>{
  for(const gpu of ['GPU A, 535.1, 15360, 14000\nGPU B, 535.1, 15360, 14000',
    'GPU A, 535.1, 24576, 1000\nGPU B, 535.1, 21000, 20900']){
    assert.equal((await hostCheck('studio-24gb','/private',fixture({gpu}))).status,'HOLD_CAPACITY_UNVERIFIED');
  }
});
test('malformed or missing driver telemetry fails closed',async()=>{
  for(const raw of ['RTX, 535.1, N/A, 12000','RTX, 535.1, 16000, 16001','RTX, 535.1, -1, 0','', 'RTX, secret token, 16000, 15000']){
    assert.throws(()=>parseGpuQuery(raw),/GPU_QUERY_INVALID/);
    assert.equal((await hostCheck('spoken-pilot','/private',fixture({gpu:raw}))).checks.singleGpuCapacity,false);
  }
  assert.equal((await hostCheck('spoken-pilot','/private',fixture({gpuStatus:1}))).checks.singleGpuCapacity,false);
});
test('low free memory, disk, runtime, or unverified RAM blocks capacity candidate',async()=>{
  for(const options of [{gpu:'RTX, 535.1, 24576, 4000'},{ram:'MemAvailable: 1024 kB'},{ram:'bad'},{disk:1n},{missing:['ffmpeg']}])
    assert.equal((await hostCheck('studio-24gb','/private',fixture(options))).status,'HOLD_CAPACITY_UNVERIFIED');
});
test('strict private path ownership, no aliases or repository directories',async()=>{
  for(const options of [{mode:0o40755},{uid:1001},{canonical:'/private/other'}]){
    assert.equal((await hostCheck('studio-24gb','/private',fixture(options))).checks.ownerPrivateDirectory,false);
  }
  assert.equal((await hostCheck('studio-24gb','/checkout/data',fixture({canonical:'/checkout/data'}))).checks.ownerPrivateDirectory,false);
  assert.equal((await hostCheck('studio-24gb','private',fixture())).checks.ownerPrivateDirectory,false);
});
test('real filesystem privacy check detects directory permissions and symlink',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gem-hostcheck-'));
  try{
    const dir=join(root,'private'),alias=join(root,'alias');
    await mkdir(dir,{mode:0o700});await symlink(dir,alias);
    const d={...fixture(),stat:undefined,lreal:undefined,fsinfo:undefined,uid:process.getuid?.()};
    if(process.platform==='linux'&&process.getuid){
      assert.equal((await hostCheck('spoken-pilot',dir,d)).checks.ownerPrivateDirectory,true);
      assert.equal((await hostCheck('spoken-pilot',alias,d)).checks.ownerPrivateDirectory,false);
      await chmod(dir,0o755);
      assert.equal((await hostCheck('spoken-pilot',dir,d)).checks.ownerPrivateDirectory,false);
    }
  }finally{await rm(root,{recursive:true,force:true});}
});
test('unrecognized profile is rejected without running tools',async()=>{
  await assert.rejects(hostCheck('unsupported','/private',{run:()=>{throw new Error('unexpected run');}}),/HOST_PROFILE_INVALID/);
});
