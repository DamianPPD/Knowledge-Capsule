// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const build=path.resolve(process.argv[2]||'dist');
const {archiveErrorCode,inspectArchiveSource,listSnapshots,openArchive,saveManualBackup}=require(path.join(build,'archive.js'));

const oldDate='2019-02-07_11-00-01';
const shift=(38*60+25)*60_000;
const name=i=>String(1739000000000+i)+'.conversation.json';
const raw=(i,letter='A')=>Buffer.from(JSON.stringify({createdAt:1739000000000+i,name:'Fikcyjna '+i,messages:[{role:'user',content:letter.repeat(4096+i*883)}]}));
const sha=data=>createHash('sha256').update(data).digest('hex');
async function fixture(action){
 const tmp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc105-cold-')));
 try {
  const source=path.join(tmp,'read-only-input');
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(tmp,'destination'));
  const historic=path.join(paths.backups,oldDate,'conversations');
  await fs.mkdir(historic,{recursive:true});
  const files=Array.from({length:8},(_,i)=>path.join(source,name(i)));
  for (let i=0;i<files.length;i++) {
   await fs.writeFile(files[i],raw(i));
   await fs.writeFile(path.join(historic,name(i)),raw(i,'X'));
  }
  await action({source,paths,historic,files,tmp});
  for(let i=0;i<files.length;i++) assert.equal(sha(await fs.readFile(path.join(historic,name(i)))),sha(raw(i,'X')));
 } finally { await fs.rm(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:50}); }
}

function metadataShift(t,files,mode='open',afterRead) {
 const selected=new Set(files), warm=new Set(), reads=new Map();
 const originalOpen=fs.open, originalLstat=fs.lstat;
 t.mock.method(fs,'lstat',async(target,...args)=>{
  const st=await originalLstat(target,...args);
  if(selected.has(target)&&warm.has(target)&&mode!=='persistent') st.ctimeMs+=shift;
  return st;
 });
 t.mock.method(fs,'open',async(target,...args)=>{
  const handle=await originalOpen(target,...args);
  if(!selected.has(target)) return handle;
  if(mode==='open') warm.add(target);
  const stat=handle.stat.bind(handle), read=handle.readFile.bind(handle);
  handle.stat=async()=>{
   const st=await stat();
   if(mode==='persistent'||warm.has(target)||(mode==='read'&&!reads.has(target))) st.ctimeMs+=shift;
   if(reads.has(target)) st.atimeMs+=4321;
   return st;
  };
  handle.readFile=async()=>{
   const bytes=await read();
   const count=(reads.get(target)||0)+1;
   reads.set(target,count);
   if(mode==='read') warm.add(target);
   await afterRead?.(target,count);
   return bytes;
  };
  return handle;
 });
 return reads;
}

test('cold archive, five successive path/handle differences of 38 h with full bytes and an identical repeat',async t=>fixture(async({paths,files})=>{
 const reads=metadataShift(t,files.slice(0,5),'open');
 const events=[];
 // No file read or diagnostic is performed after the cold state is injected.
 const copy=await saveManualBackup(paths,e=>events.push(e));
 assert.equal(copy.state,'created');
 assert.equal(copy.files,8);
 assert.equal(events.filter(e=>e.stage==='SOURCE_CTIME_RECOVERY'&&e.bytesMatch).length,5);
 assert.equal(events.filter(e=>e.stage==='RETRY').length,0);
 assert.equal(events.filter(e=>e.stage==='SOURCE_HANDLE_BEFORE_READ'&&e.changes?.includes('ctimeMs')).length,5);
 assert(events.some(e=>e.changes?.includes('atimeMs')));
 assert([...reads.values()].every(n=>n>=3));
 for(let i=0;i<8;i++) assert.equal(sha(await fs.readFile(path.join(paths.backups,copy.snapshot,'conversations',name(i)))),sha(raw(i)));
 assert.deepEqual(await saveManualBackup(paths),{...copy,state:'identical'});
 assert.equal((await listSnapshots(paths)).length,2);
}));

test('source stabilizes after data read instead of the first open',async t=>fixture(async({paths,files})=>{
 const events=[];
 metadataShift(t,files.slice(0,4),'read');
 assert.equal((await saveManualBackup(paths,e=>events.push(e))).state,'created');
 assert.equal(events.filter(e=>e.stage==='SOURCE_CTIME_RECOVERY'&&e.bytesMatch).length,4);
}));

test('read-only diagnostic reports a separately verified new baseline and access metadata',async t=>fixture(async({source,files,paths})=>{
 const events=[];
 metadataShift(t,files.slice(0,6));
 assert.equal(await inspectArchiveSource(source,e=>events.push(e),1),true);
 assert.equal(events.filter(e=>e.stage==='OBSERVATION'&&e.result==='PASS').length,3);
 assert.equal(events.filter(e=>e.stage==='SOURCE_CTIME_RECOVERY'&&e.bytesMatch).length,6);
 assert(events.some(e=>e.changes?.includes('atimeMs')));
 assert.equal((await listSnapshots(paths)).length,1);
 assert(!JSON.stringify(events).includes(source));
}));

test('persistent stat/handle ctime disagreement fails closed after bounded attempts',async t=>fixture(async({paths,files})=>{
 const events=[];
 metadataShift(t,files,'persistent');
 await assert.rejects(saveManualBackup(paths,e=>events.push(e)),e=>archiveErrorCode(e)==='SOURCE_CHANGED_DURING_READ');
 assert.equal(events.filter(e=>e.stage==='RETRY').length,2);
 assert(events.some(e=>e.stage==='SOURCE_VERIFICATION_HANDLE_BEFORE_READ'));
 assert.deepEqual(await fs.readdir(paths.backups),[oldDate]);
}));

test('an equal-size edit between preparatory and independent reads is not accepted as pure ctime',async t=>fixture(async({paths,files})=>{
 const events=[];
 const target=files[0];
 const before=await fs.lstat(target);
 metadataShift(t,[target],'open',async(file,count)=>{
  if(count!==1) return;
  await fs.writeFile(file,raw(0,'B'));
 });
 const lstat=fs.lstat, open=fs.open;
 // Keep size, inode and time-of-write identical in the samples. Bytes must still catch the edit.
 t.mock.method(fs,'lstat',async(file,...args)=>{
  const value=await lstat(file,...args);
  if(file===target) value.mtimeMs=before.mtimeMs;
  return value;
 });
 t.mock.method(fs,'open',async(file,...args)=>{
  const handle=await open(file,...args);
  if(file===target){
   const stat=handle.stat.bind(handle);
   handle.stat=async()=>{const value=await stat();value.mtimeMs=before.mtimeMs;return value;};
  }
  return handle;
 });
 const result=await saveManualBackup(paths,event=>events.push(event));
 assert.equal(events.filter(e=>e.stage==='RETRY').length,1);
 assert(events.some(e=>e.stage==='SOURCE_CTIME_RECOVERY'&&e.bytesMatch===false));
 assert.equal(sha(await fs.readFile(path.join(paths.backups,result.snapshot,'conversations',name(0)))),sha(raw(0,'B')));
}));

test('replacement during the preparatory read refuses publication and does not retry identity changes',async t=>fixture(async({paths,files})=>{
 const events=[];
 metadataShift(t,[files[0]],'open',async(file,count)=>{
  if(count!==1)return;
  await fs.rename(file,file+'.old');
  await fs.writeFile(file,raw(0));
 });
 await assert.rejects(saveManualBackup(paths,e=>events.push(e)),e=>archiveErrorCode(e)==='SOURCE_CHANGED_DURING_READ');
 assert(events.some(e=>e.changes?.includes('identity')));
 assert(!events.some(e=>e.stage==='RETRY'));
 assert.deepEqual(await fs.readdir(paths.backups),[oldDate]);
}));

test('historical ctime disagreements stay strict and never use the new fallback',async t=>fixture(async({paths,historic,files})=>{
 for(let i=0;i<files.length;i++) await fs.writeFile(files[i],raw(i,'X'));
 const events=[];
 metadataShift(t,[path.join(historic,name(0))],'open');
 await assert.rejects(saveManualBackup(paths,e=>events.push(e)),e=>archiveErrorCode(e)==='ARCHIVE_CHANGED_DURING_READ');
 assert(!events.some(e=>e.stage==='SOURCE_CTIME_RECOVERY'));
 assert.deepEqual(await fs.readdir(paths.backups),[oldDate]);
}));

test('private history manifest separates new files, reports missing or altered history and contains no private material in the ZIP',async()=>fixture(async({historic,paths,tmp})=>{
 const {spawnSync}=require('node:child_process');
 const runner=path.join(tmp,'diagnostic','diagnostics');await fs.mkdir(runner,{recursive:true});
 for(const file of ['run.cjs','history.cjs','zip.cjs']) await fs.copyFile(path.join(__dirname,'../diagnostics',file),path.join(runner,file));
 for(const file of ['archive.js','archiveTrace.js']) await fs.copyFile(path.join(build,file),path.join(runner,file));
 const run=(...args)=>spawnSync(process.execPath,[path.join(runner,'run.cjs'),...args],{encoding:'utf8',timeout:30_000});
 const output=path.join(runner,'..','WYNIKI');
 const start=run('--history-start',paths.backups);
 assert.equal(start.status,0,start.stderr+start.stdout);
 const baseline=path.join(output,(await fs.readdir(output)).find(name=>name.endsWith('.manifest.json')));
 const before=JSON.parse(await fs.readFile(baseline,'utf8'));
 assert.equal(Object.keys(before.entries).length,8);
 const saved=await saveManualBackup(paths);
 assert.equal(saved.state,'created');
 const verify=run('--history-check',paths.backups,baseline);
 assert.equal(verify.status,0,verify.stderr+verify.stdout);
 assert.match(verify.stdout,/"previous":8,"missing":0,"changed":0,"newFiles":8/);
 await fs.writeFile(path.join(historic,name(0)),raw(0,'Y'));
 await fs.unlink(path.join(historic,name(1)));
 const mismatch=run('--history-check',paths.backups,baseline);
 assert.equal(mismatch.status,1);
 assert.match(mismatch.stdout,/"previous":8,"missing":1,"changed":1,"newFiles":8/);
 for (const filename of (await fs.readdir(output)).filter(file=>file.endsWith('.zip'))) {
  const report=await fs.readFile(path.join(output,filename));
  assert(![paths.backups,'Fikcyjna',name(0),Object.values(before.entries)[0],before.salt].some(value=>report.includes(value)));
 }
 await fs.writeFile(path.join(historic,name(0)),raw(0,'X'));
 await fs.writeFile(path.join(historic,name(1)),raw(1,'X'));
}));

test('folder shortcuts verify only authorized configured roots',async()=>fixture(async({paths,source})=>{
 const {startReader}=require(path.join(build,'localReader.js'));
 let allowed=true;
 const opened=[];
 const service=await startReader(paths,{authorize:async()=>allowed,openFolder:async target=>{opened.push(target);}});
 try {
  const request=body=>fetch(new URL('api/folder',service.url),{method:'POST',
   headers:{Origin:service.origin,'X-KC-Request':'1','Content-Type':'application/json'},body:JSON.stringify(body)})
   .then(response=>response.json());
  assert((await request({kind:'source'})).ok);
  assert((await request({kind:'backups'})).ok);
  assert((await request({})).ok);
  assert.equal((await request({kind:'source',path:source})).code,'INVALID_REQUEST');
  assert.equal((await request({kind:source})).code,'INVALID_REQUEST');
  allowed=false;
  assert.equal((await request({kind:'backups'})).code,'NOT_AUTHORIZED');
  allowed=true;
  await fs.rename(source,source+'-moved');
  assert.equal((await request({kind:'source'})).code,'FOLDER_UNAVAILABLE');
  assert.deepEqual(opened,[paths.source,paths.backups,paths.archive]);
 } finally {await service.close();}
}));
