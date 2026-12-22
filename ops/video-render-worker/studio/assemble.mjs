#!/usr/bin/env node
// Private, local assembly only. This is not a trusted worker receipt or publisher.
import { open, mkdir, mkdtemp, rm, writeFile, link, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const LIMIT = 64 * 1024 * 1024;
const DOCUMENT_LIMIT = 8 * 1024 * 1024;
const digest = v => createHash('sha256').update(v).digest('hex');
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const key = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const check = (v, code) => { if (!v) throw new Error(code); };
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const exact = (v, names) => obj(v) && Object.keys(v).length === names.length && names.every(n => Object.hasOwn(v,n));

async function readBounded(path, limit) {
  // Reject symlinks where supported, and bound reads even if a file grows.
  const fd = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const st = await fd.stat();
    check(st.isFile() && st.size > 0 && st.size <= limit, 'INVALID_INPUT_FILE_SIZE');
    const data = Buffer.allocUnsafe(st.size);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await fd.read(data, offset, data.length-offset, offset);
      check(bytesRead > 0, 'INPUT_FILE_CHANGED');
      offset += bytesRead;
    }
    const after = await fd.stat();
    check(after.size === st.size && after.mtimeMs === st.mtimeMs, 'INPUT_FILE_CHANGED');
    return data;
  } finally { await fd.close(); }
}

export function validateAssembly(prepared, manifest, preparedHash) {
  check(prepared?.schemaVersion === 1 && prepared.status === 'PREPARED_NOT_QUEUED' &&
    prepared.externalPublicationTaken === false && key(prepared.workspace) && key(prepared.series) &&
    Number.isSafeInteger(prepared.episode) && prepared.episode > 0 &&
    ['briefHash','draftHash','workflowHash'].every(k => hex(prepared[k])) &&
    Array.isArray(prepared.shots) && prepared.shots.length >= 2 && prepared.shots.length <= 12, 'INVALID_PREPARED_PLAN');
  check(hex(preparedHash) && exact(manifest,['schemaVersion','preparedSha256','shots']) &&
    manifest.schemaVersion === 1 && manifest.preparedSha256 === preparedHash &&
    Array.isArray(manifest.shots) && manifest.shots.length === prepared.shots.length, 'MANIFEST_PLAN_MISMATCH');
  const seenKeys = new Set(), seenFiles = new Set();
  for (let i=0; i<prepared.shots.length; i++) {
    const plan = prepared.shots[i], shot = manifest.shots[i];
    check(plan?.number === i+1 && plan.durationSeconds === 5 && hex(plan.idempotencyKey) &&
      !seenKeys.has(plan.idempotencyKey), 'INVALID_PREPARED_SHOT');
    check(exact(shot,['number','idempotencyKey','file','sha256']) && shot.number === i+1 &&
      shot.idempotencyKey === plan.idempotencyKey && hex(shot.sha256) &&
      typeof shot.file === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}\.mp4$/.test(shot.file) &&
      !seenFiles.has(shot.file.toLowerCase()), 'INVALID_RENDER_MANIFEST_SHOT');
    seenKeys.add(plan.idempotencyKey); seenFiles.add(shot.file.toLowerCase());
  }
  return manifest.shots;
}

function call(name,args,timeout=30000) {
  const out=spawnSync(name,args,{encoding:'utf8',timeout,maxBuffer:1024*1024,windowsHide:true,stdio:['ignore','pipe','pipe']});
  check(out.status===0, name.toUpperCase()+'_FAILED');
  return out.stdout;
}
export function probeMedia(path,expected,final=false,outputResolution='720p') {
  const [width,height]=resolution(outputResolution);
  const info=JSON.parse(call('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',path]));
  const v=info.streams?.filter(s=>s.codec_type==='video')??[], a=info.streams?.filter(s=>s.codec_type==='audio')??[];
  check(v.length===1 && a.length===1 && info.streams.length===2 && v[0].disposition?.attached_pic!==1,
    'MEDIA_REQUIRES_VIDEO_AND_AUDIO');
  check(Number.isInteger(v[0].width) && Number.isInteger(v[0].height) && v[0].width>=144 && v[0].height>=256 &&
    v[0].width<=2160 && v[0].height<=3840 && v[0].height>v[0].width,'MEDIA_NOT_BOUNDED_PORTRAIT');
  const duration=Number(info.format?.duration), tolerance=final?0.15:0.5;
  check(Number.isFinite(duration) && Math.abs(duration-expected)<=tolerance, 'MEDIA_DURATION_MISMATCH');
  // A long audio stream must not disguise an unexpectedly short video track.
  for(const stream of [v[0],a[0]]) {
    const d=Number(stream.duration);
    check(Number.isFinite(d) && Math.abs(d-expected)<=tolerance, 'MEDIA_TRACK_DURATION_MISMATCH');
  }
  if(final) check(v[0].codec_name==='h264' && v[0].width===width && v[0].height===height &&
    v[0].pix_fmt==='yuv420p' && a[0].codec_name==='aac', 'INVALID_FINAL_ENCODING');
  return {durationSeconds:duration,width:v[0].width,height:v[0].height,videoCodec:v[0].codec_name,audioCodec:a[0].codec_name};
}
function resolution(value) {
  check(value==='720p'||value==='1080p','INVALID_OUTPUT_RESOLUTION');
  return value==='1080p'?[1080,1920]:[720,1280];
}
function ffmpegAssembly(inputs, output, outputResolution) {
  const [width,height]=resolution(outputResolution);
  const args=['-nostdin','-hide_banner','-loglevel','error','-n','-filter_complex_threads','1'];
  inputs.forEach(path=>args.push('-protocol_whitelist','file,pipe','-threads','2','-i',path));
  const filters=inputs.flatMap((_,i)=>[
    `[${i}:v]fps=30,scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=5,trim=duration=5,setpts=PTS-STARTPTS[v${i}]`,
    `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=pad_dur=5,atrim=duration=5,asetpts=PTS-STARTPTS[a${i}]`
  ]);
  filters.push(inputs.map((_,i)=>`[v${i}][a${i}]`).join('')+`concat=n=${inputs.length}:v=1:a=1[v][a]`);
  args.push('-filter_complex',filters.join(';'),'-map','[v]','-map','[a]','-map_metadata','-1','-map_chapters','-1',
    '-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','aac','-b:a','128k','-movflags','+faststart',
    '-f','mp4',output);
  call('ffmpeg',args,240000);
}

export async function assemble(preparedPath, manifestPath, destination, enabled=false, outputResolution='720p') {
  check(enabled===true,'STUDIO_PREP_DISABLED');
  resolution(outputResolution);
  const raw=await readBounded(preparedPath,DOCUMENT_LIMIT), manifestRaw=await readBounded(manifestPath,DOCUMENT_LIMIT);
  const prepared=JSON.parse(raw), manifest=JSON.parse(manifestRaw), planHash=digest(raw);
  const shots=validateAssembly(prepared,manifest,planHash);
  const output=resolve(destination);
  check(/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}\.mp4$/.test(basename(output)),'INVALID_OUTPUT_NAME');
  const receipt=output+'.json';
  await mkdir(dirname(output),{recursive:true,mode:0o700});
  // Never overwrite an existing episode or receipt, including after a failed run.
  for (const path of [output,receipt]) {
    try { await stat(path); throw new Error('OUTPUT_ALREADY_EXISTS'); }
    catch(e) { if(e.code!=='ENOENT') throw e; }
  }
  const temp=await mkdtemp(join(dirname(output),'.studio-assembly-'));
  try {
    const inputs=[];
    for (const shot of shots) {
      const data=await readBounded(resolve(dirname(manifestPath),shot.file),LIMIT);
      check(digest(data)===shot.sha256,'SHOT_CHECKSUM_MISMATCH');
      const privatePath=join(temp,`shot-${shot.number}.mp4`);
      await writeFile(privatePath,data,{mode:0o600,flag:'wx'});
      probeMedia(privatePath,5);
      inputs.push(privatePath);
    }
    const tempMp4=join(temp,'episode.mp4');
    ffmpegAssembly(inputs,tempMp4,outputResolution);
    const inspection=probeMedia(tempMp4,shots.length*5,true,outputResolution);
    const bytes=await readBounded(tempMp4,shots.length*LIMIT);
    // Copy into a fresh private file (ffmpeg may not use mode 0600 itself).
    const privateMp4=join(temp,'private.mp4');
    await writeFile(privateMp4,bytes,{mode:0o600,flag:'wx'});
    const report={schemaVersion:1,status:'ASSEMBLED_PRIVATE_NOT_APPROVED',workspace:prepared.workspace,series:prepared.series,
      episode:prepared.episode,preparedSha256:planHash,renderManifestSha256:digest(manifestRaw),
      shots:shots.map(({number,idempotencyKey,sha256})=>({number,idempotencyKey,sha256})),
      media:{filename:basename(output),sha256:digest(bytes),bytes:bytes.length,...inspection},
      trustedWorkerVerified:false,externalPublicationTaken:false};
    const tempReceipt=join(temp,'receipt.json');
    await writeFile(tempReceipt,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
    // Same-filesystem hard links prevent overwrites. Receipt is last; an
    // interrupted operation without a receipt is an incomplete private draft.
    await link(privateMp4,output);
    await link(tempReceipt,receipt);
    return report;
  } finally { await rm(temp,{recursive:true,force:true}); }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2);
  Promise.resolve().then(()=>{check(args.length===3,'USAGE_ASSEMBLE_PREPARED_MANIFEST_OUTPUT');return assemble(...args,process.env.GEM_STUDIO_PREP_ENABLED==='true');})
    .then(report=>console.log(JSON.stringify(report,null,2)))
    .catch(e=>{console.error(typeof e.message==='string'&&/^[A-Z0-9_]+$/.test(e.message)?e.message:'STUDIO_ASSEMBLY_FAILED');process.exitCode=1;});
}
