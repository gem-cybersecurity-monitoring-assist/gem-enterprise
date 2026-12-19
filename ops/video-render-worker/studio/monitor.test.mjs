import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {heartbeat,heartbeatFresh,pollInterval,monitor} from './monitor.mjs';

test('monitor interval bounded and no expensive rapid polls',()=>{
  assert.equal(pollInterval(),60000);
  for(const v of ['1','3601','nan','1.5','-30'])assert.throws(()=>pollInterval(v));
});
test('monitors local dependencies and preserves fail-closed status',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gem-monitor-')),p=join(dir,'heartbeat.json');
  try{
    const report=await heartbeat(p,{run:async()=>({checks:{ollama_model:'AVAILABLE',comfyui:'NOT_VERIFIED',ffmpeg:'AVAILABLE',docker:'AVAILABLE',nvidia:'AVAILABLE',secret:'DO_NOT_COPY'},productionReady:true})});
    assert.equal(report.checks.ollama_model,'AVAILABLE');assert.equal(report.hostGPU,'NOT_VERIFIED');
    assert.equal(report.productionReady,false);assert.equal(report.externalPublicationTaken,false);
    assert.equal((await stat(p)).mode&0o777,0o600);assert.deepEqual(JSON.parse(await readFile(p,'utf8')),report);
    assert.ok(!JSON.stringify(report).includes('DO_NOT_COPY'));
    assert.equal(await heartbeatFresh(p,60000),true);
    assert.equal(await heartbeatFresh(p,60000,Date.parse(report.observedAt)+211000),false);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('dependency failure keeps heartbeat honest and redacts raw error',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gem-monitor-')),p=join(dir,'heartbeat.json');
  try{
    const r=await heartbeat(p,{run:async()=>{throw Error('secret detail')}});
    assert.equal(r.status,'MONITOR_CHECK_FAILED');assert.equal(r.productionReady,false);
    assert.ok(!JSON.stringify(r).includes('secret detail'));assert.equal(await heartbeatFresh(p,60000),true);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('shutdown stops poll loop without duplicate cycle',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gem-monitor-')),p=join(dir,'heartbeat.json');
  const controller=new AbortController();let checks=0;
  try{
    await monitor(p,60000,{signal:controller.signal,run:async()=>{checks++;return {checks:{}};},
      onReport:()=>controller.abort()});
    assert.equal(checks,1);assert.equal(await heartbeatFresh(p,60000),true);
  }finally{await rm(dir,{recursive:true,force:true});}
});
