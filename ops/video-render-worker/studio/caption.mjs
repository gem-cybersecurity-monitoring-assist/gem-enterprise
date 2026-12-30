#!/usr/bin/env node
// Owner-private offline post-production of an existing verified assembly.
// No external publishing, hosted speech API, or model downloads.
import { constants } from 'node:fs';
import { access, open, lstat, realpath, mkdtemp, mkdir, rm, writeFile, link } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { probeMedia } from './assemble.mjs';

const DOC=8*1024*1024, MEDIA=128*1024*1024, WEIGHTS=4*1024*1024*1024;
const check=(ok,code)=>{if(!ok)throw new Error(code);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
async function privateDir(path) {
  const st=await lstat(path);
  check(st.isDirectory()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&await realpath(path)===path,'PRIVATE_DIRECTORY_REQUIRED');
}
async function readPrivate(path,limit) {
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const s=await f.stat();
    check(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size>0&&s.size<=limit,'INVALID_PRIVATE_FILE');
    const b=Buffer.alloc(s.size);let at=0;
    while(at<b.length){const {bytesRead}=await f.read(b,at,b.length-at,at);check(bytesRead>0,'INPUT_CHANGED');at+=bytesRead;}
    const end=await f.stat();check(end.size===s.size&&end.mtimeMs===s.mtimeMs,'INPUT_CHANGED');return b;
  }finally{await f.close();}
}
async function modelDigest(path) {
  check(typeof path==='string'&&isAbsolute(path)&&path.endsWith('.pt')&&await realpath(path)===path,'EXPLICIT_LOCAL_WHISPER_CHECKPOINT_REQUIRED');
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await f.stat();
    check(s.isFile()&&(s.mode&0o022)===0&&s.size>0&&s.size<=WEIGHTS,'INVALID_WHISPER_CHECKPOINT');
    const hash=createHash('sha256'),b=Buffer.alloc(1024*1024);let p=0;
    while(p<s.size){const {bytesRead}=await f.read(b,0,Math.min(b.length,s.size-p),p);check(bytesRead>0,'MODEL_FILE_CHANGED');hash.update(b.subarray(0,bytesRead));p+=bytesRead;}
    const end=await f.stat();check(end.size===s.size&&end.mtimeMs===s.mtimeMs,'MODEL_FILE_CHANGED');return hash.digest('hex');
  }finally{await f.close();}
}
function invoke(name,args,{cwd,env,timeout=120000}={}){
  const r=spawnSync(name,args,{cwd,env,timeout,maxBuffer:1024*1024,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']});
  check(r.status===0,'LOCAL_MEDIA_TOOL_FAILED');
  return r.stdout;
}
function decode(path){
  invoke('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-threads','2',
    '-i',path,'-map','0:v:0','-map','0:a:0','-f','null','-'],{timeout:120000});
}
// The CLI uses a local checkpoint path, not a model alias that could download
// weights. The Python interpreter is an explicit trusted host executable.
async function localWhisper({audioPath,pythonPath,modelPath,work,language}){
  check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_WHISPER_PYTHON_REQUIRED');
  await access(pythonPath,constants.X_OK);
  const env={PATH:process.env.PATH??'/usr/bin:/bin',HOME:work,LANG:'C.UTF-8',HF_HUB_OFFLINE:'1',
    TRANSFORMERS_OFFLINE:'1',HF_DATASETS_OFFLINE:'1',OMP_NUM_THREADS:'2',MKL_NUM_THREADS:'2',PYTHONNOUSERSITE:'1'};
  invoke(pythonPath,['-I','-m','whisper',audioPath,'--model',modelPath,'--device','cpu','--language',language,
    '--task','transcribe','--word_timestamps','True','--output_format','json','--output_dir',work,
    '--verbose','False','--fp16','False','--threads','2'],{cwd:work,env,timeout:15*60*1000});
  // Whisper may write with a permissive umask; the enclosing 0700 working
  // directory protects it. Normalize permissions before reading the JSON.
  const output=join(work,'dialogue.json');
  const fd=await open(output,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const s=await fd.stat();check(s.isFile()&&s.uid===process.getuid()&&s.size>0&&s.size<=DOC,'INVALID_WHISPER_OUTPUT');await fd.chmod(0o600);}
  finally{await fd.close();}
  return JSON.parse(await readPrivate(output,DOC));
}
const timing=x=>Number.isFinite(x)&&x>=0?Math.round(x*100):NaN;
export function timedWords(transcript,duration,language='en'){
  check(obj(transcript)&&transcript.language===language&&Array.isArray(transcript.segments)&&
    transcript.segments.length>0&&transcript.segments.length<=200&&Number.isFinite(duration)&&duration>=10&&duration<=60.15,'INVALID_WHISPER_TRANSCRIPT');
  const words=[];let prevEnd=0;
  for(const s of transcript.segments){
    check(obj(s)&&Array.isArray(s.words)&&s.words.length>0&&s.words.length<=200,'WORD_TIMESTAMPS_REQUIRED');
    for(const w of s.words){
      const word=typeof w?.word==='string'?w.word.trim().normalize('NFC'):'';
      const start=timing(w?.start),end=timing(w?.end);
      // ASS overrides, hard breaks, bidi controls, and invisible format
      // characters are never accepted as speech text.
      check(word.length>0&&[...word].length<=24&&!/[\\{}\p{C}\s]/u.test(word),'INVALID_CAPTION_WORD');
      check(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=prevEnd&&end>start&&
        end<=Math.floor(duration*100)&&end-start<=600,'INVALID_OR_OVERLAPPING_WORD_TIMESTAMPS');
      words.push({word,start,end});prevEnd=end;check(words.length<=600,'TOO_MANY_CAPTION_WORDS');
    }
  }
  check(words.length>0,'NO_TIMED_DIALOGUE');return words;
}
function assTime(cs){
  const h=Math.floor(cs/360000),m=Math.floor(cs/6000)%60,s=Math.floor(cs/100)%60;
  return h+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');
}
export function captionAss(words){
  // Single highlighted word; fixed bottom safe area, scaled down for long
  // words, high contrast. All dynamic text already validated by timedWords.
  const lines=words.map(w=>{
    const size=Math.min(70,Math.floor(820/Math.max(1,[...w.word].length)));
    return 'Dialogue: 0,'+assTime(w.start)+','+assTime(w.end)+',Default,,0,0,0,,{\\fs'+size+'}'+w.word;
  });
  return '[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\n'+
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'+
    'Style: Default,DejaVu Sans,70,&H0000FFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,5,2,2,120,120,360,1\n\n[Events]\n'+
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'+lines.join('\n')+'\n';
}
function validateSource(r,raw,sourcePath){
  check(r?.schemaVersion===1&&r.status==='ASSEMBLED_PRIVATE_NOT_APPROVED'&&r.trustedWorkerVerified===false&&
    r.externalPublicationTaken===false&&key(r.workspace)&&key(r.series)&&Number.isSafeInteger(r.episode)&&r.episode>0&&
    hex(r.preparedSha256)&&hex(r.renderManifestSha256)&&Array.isArray(r.shots)&&r.shots.length>=2&&r.shots.length<=12&&
    r.shots.every((s,i)=>s.number===i+1&&hex(s.sha256)&&hex(s.idempotencyKey))&&
    r.media?.filename===basename(sourcePath)&&r.media.sha256===sha(raw)&&r.media.bytes===raw.length&&
    r.media.width===1080&&r.media.height===1920&&r.media.videoCodec==='h264'&&r.media.audioCodec==='aac'&&
    Math.abs(r.media.durationSeconds-r.shots.length*5)<=0.15,'SOURCE_ASSEMBLY_RECEIPT_CONFLICT');
  return r.shots.length*5;
}
async function writePrivate(path,contents){
  const fd=await open(path,'wx',0o600);
  try{await fd.writeFile(contents);await fd.sync();}finally{await fd.close();}
}
async function maybe(path,limit){try{return await readPrivate(path,limit);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
// The source hash pins the exact video, and the binding pins the model and
// language. A source gets at most one immutable finalized caption version.
// An interrupted process leaves a private review hold; never overwrite it.
export async function captionEpisode({sourcePath,privateRoot,pythonPath,modelPath,approvedModelSha,language='en',
  enabled=false,offlineHostAttested=false,transcribe=localWhisper}){
  check(enabled===true&&offlineHostAttested===true,'CAPTIONING_DISABLED');
  check(hex(approvedModelSha)&&/^[a-z]{2,3}$/.test(language),'INVALID_CAPTION_CONFIGURATION');
  const root=resolve(privateRoot),source=resolve(sourcePath);
  await privateDir(root);await privateDir(dirname(source));
  const rel=relative(root,source);
  check(rel&&!rel.startsWith('..')&&!isAbsolute(rel)&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}\.mp4$/.test(basename(source)),'SOURCE_MUST_BE_INSIDE_PRIVATE_ROOT');
  const raw=await readPrivate(source,MEDIA),receiptRaw=await readPrivate(source+'.json',DOC),receipt=JSON.parse(receiptRaw),
    duration=validateSource(receipt,raw,source);
  const fingerprint=sha(raw),sourceReceiptSha256=sha(receiptRaw),dir=join(root,'caption-'+fingerprint);
  const binding={schemaVersion:1,sourceSha256:fingerprint,sourceReceiptSha256,modelSha256:approvedModelSha,language};
  let acquired=false,exists=false;
  try{await lstat(dir);exists=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  if(!exists){
    // Check prerequisites before reserving an output. A missing or wrong
    // checkpoint can be corrected without leaving an incomplete draft hold.
    check(await modelDigest(modelPath)===approvedModelSha,'WHISPER_MODEL_CHECKSUM_MISMATCH');
    if(transcribe===localWhisper){
      check(typeof pythonPath==='string'&&isAbsolute(pythonPath),'ABSOLUTE_WHISPER_PYTHON_REQUIRED');
      await access(pythonPath,constants.X_OK);
    }
    try{await mkdir(dir,{mode:0o700});acquired=true;}catch(e){if(e.code!=='EEXIST')throw e;}
  }
  await privateDir(dir);
  const finalPath=join(dir,'captioned.mp4'),finalReceipt=join(dir,'caption-receipt.json');
  if(!acquired){
    const old=await maybe(finalReceipt,DOC);
    check(old,'CAPTION_INCOMPLETE_HOLD');
    const r=JSON.parse(old),b=await readPrivate(finalPath,MEDIA),words=await readPrivate(join(dir,'words.json'),DOC);
    check(r.status==='CAPTIONED_PRIVATE_NOT_APPROVED'&&JSON.stringify(r.binding)===JSON.stringify(binding)&&
      r.media?.sha256===sha(b)&&r.media.bytes===b.length&&r.wordsSha256===sha(words)&&
      r.workspace===receipt.workspace&&r.series===receipt.series&&r.episode===receipt.episode&&r.media.filename==='captioned.mp4'&&r.timingQuality==='NEEDS_CREATIVE_REVIEW'&&
      r.trustedWorkerVerified===false&&r.externalPublicationTaken===false,'CAPTION_RECEIPT_CONFLICT');
    probeMedia(finalPath,duration,true,'1080p');decode(finalPath);return r;
  }
  // Separate temp directory, fixed filenames, no user-supplied filter syntax.
  const work=await mkdtemp(join(dir,'.work-'));
  try{
    await writePrivate(join(dir,'caption-intent.json'),json(binding));
    check(await modelDigest(modelPath)===approvedModelSha,'WHISPER_MODEL_CHECKSUM_MISMATCH');
    const input=join(work,'input.mp4'),audio=join(work,'dialogue.wav'),subs=join(work,'captions.ass'),out=join(work,'output.mp4');
    await writePrivate(input,raw);probeMedia(input,duration,true,'1080p');decode(input);
    invoke('ffmpeg',['-nostdin','-v','error','-n','-protocol_whitelist','file,pipe','-i',input,'-map','0:a:0',
      '-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-f','wav',audio],{cwd:work});
    const transcript=await transcribe({audioPath:audio,pythonPath,modelPath,work,language});
    check(await modelDigest(modelPath)===approvedModelSha,'WHISPER_MODEL_CHECKSUM_MISMATCH');
    const words=timedWords(transcript,duration,language),wordsRaw=json(words);
    await writePrivate(subs,captionAss(words));
    invoke('ffmpeg',['-nostdin','-v','error','-n','-filter_threads','1','-protocol_whitelist','file,pipe','-threads','2','-i',input,
      '-map','0:v:0','-map','0:a:0','-vf','ass=captions.ass','-c:v','libx264','-preset','veryfast','-crf','20',
      '-threads','2','-pix_fmt','yuv420p','-c:a','copy','-map_metadata','-1','-map_chapters','-1','-movflags','+faststart','-f','mp4',out],
      {cwd:work,timeout:240000});
    const fd=await open(out,constants.O_RDONLY|constants.O_NOFOLLOW);try{await fd.chmod(0o600);}finally{await fd.close();}
    const media=await readPrivate(out,MEDIA),inspection=probeMedia(out,duration,true,'1080p');decode(out);
    const report={schemaVersion:1,status:'CAPTIONED_PRIVATE_NOT_APPROVED',binding,workspace:receipt.workspace,
      series:receipt.series,episode:receipt.episode,wordCount:words.length,wordsSha256:sha(wordsRaw),
      media:{filename:'captioned.mp4',sha256:sha(media),bytes:media.length,...inspection},
      timingQuality:'NEEDS_CREATIVE_REVIEW',trustedWorkerVerified:false,externalPublicationTaken:false};
    const privateOut=join(work,'private.mp4'),privateWords=join(work,'words.json'),privateReceipt=join(work,'receipt.json');
    await writePrivate(privateOut,media);await writePrivate(privateWords,wordsRaw);await writePrivate(privateReceipt,json(report));
    await link(privateOut,finalPath);await link(privateWords,join(dir,'words.json'));await link(privateReceipt,finalReceipt);
    const handle=await open(dir,'r');try{await handle.sync();}finally{await handle.close();}
    return report;
  }finally{await rm(work,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [sourcePath,privateRoot,pythonPath,modelPath,approvedModelSha,language='en']=process.argv.slice(2);
  Promise.resolve().then(()=>{
    check(process.argv.length===7||process.argv.length===8,'USAGE_CAPTION_EPISODE_PRIVATE_ROOT_PYTHON_CHECKPOINT_SHA_LANGUAGE');
    return captionEpisode({sourcePath,privateRoot,pythonPath,modelPath,approvedModelSha,language,
      enabled:process.env.GEM_STUDIO_PREP_ENABLED==='true'&&process.env.GEM_STUDIO_CAPTION_ENABLED==='true',
      offlineHostAttested:process.env.GEM_STUDIO_OFFLINE_HOST_ATTESTED==='true'});
  }).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'CAPTION_FAILED');process.exitCode=1;});
}
