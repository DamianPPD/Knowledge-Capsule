// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const native = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const build = path.resolve(process.argv[2] || 'dist');
const archive = require(path.join(build,'archive.js'));
const { startReader } = require(path.join(build,'localReader.js'));
const { Catalog } = require(path.join(build,'catalog.js'));

const name = i => (1760000000000+i)+'.conversation.json';
const raw = (i,answer='AAA') => Buffer.from(JSON.stringify({createdAt:1760000000000+i,name:'Fikcyjna'+i,messages:[{role:'user',content:'Pytanie'},{role:'assistant',content:answer}]})+'\n');
const sha = value=>createHash('sha256').update(value).digest('hex');
const date = i=>'2019-06-01_10-00-'+String(i).padStart(2,'0');
async function filesIn(root) {
 const result = {};
 async function walk(dir) {
  for(const entry of await fs.readdir(dir,{withFileTypes:true})) {
   const target=path.join(dir,entry.name);
   if(entry.isDirectory()) await walk(target);
   else result[path.relative(root,target)]=sha(await fs.readFile(target));
  }
 }
 await walk(root);
 return result;
}
async function isolated(run, historyCount=2) {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc104-fiction-')));
 try {
  const source=path.join(temp,'Tajny katalog tylko do testu');
  await fs.mkdir(source);
  const paths=await archive.openArchive(source,path.join(temp,'fixture-archive'));
  for(let i=0;i<historyCount;i++) {
   const root=path.join(paths.backups,date(i),'conversations');
   await fs.mkdir(root,{recursive:true});
   await fs.writeFile(path.join(root,name(0)),raw(0,'Z'+i));
  }
  await fs.writeFile(path.join(source,name(0)),raw(0));
  const earlier=await filesIn(paths.backups);
  const events=[];
  const runBackup=()=>archive.saveManualBackup(paths,event=>events.push(event));
  await run({temp,source,target:path.join(source,name(0)),paths,earlier,runBackup,events});
 } finally { await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:40}); }
}
async function checkHistory(paths,earlier) {
 const now=await filesIn(paths.backups);
 for (const [file,hash] of Object.entries(earlier)) assert.equal(now[file],hash);
 assert(!(await fs.readdir(paths.backups)).some(item=>item.startsWith('.pending-')));
}
async function checkExact(paths,result) {
 assert.equal(result.state,'created');
 assert.deepEqual(await filesIn(path.join(paths.backups,result.snapshot,'conversations')),await filesIn(paths.source));
}
const rejected=code=>error=>archive.archiveErrorCode(error)===code;
const retryCount=events=>events.filter(event=>event.stage==='RETRY').length;
function mockSourceOpen(t,target,wrap) {
 const open=fs.open;
 return t.mock.method(fs,'open',async(file,...args)=>{
  const handle=await open(file,...args);
  if(file===target) wrap(handle);
  return handle;
 });
}

test('stable full backup preserves every historical byte, exact source bytes and identical-run count',async()=>isolated(async({paths,earlier,runBackup,events})=>{
 const created=await runBackup();
 await checkExact(paths,created);
 assert.deepEqual(await runBackup(),{...created,state:'identical'});
 await checkHistory(paths,earlier);
 assert.equal((await archive.listSnapshots(paths)).length,35);
 assert(events.some(event=>event.stage==='SOURCE_BYTES_FINAL' && event.bytesMatch===true));
 assert.equal(retryCount(events),0);
},34));

for (const [field,value] of [['ctimeMs',5.02],['ctimeMs',31],['mtimeMs',29],['size',1],['ino',91],['mode',1]]) {
 test('source handle comparison '+field+' '+value,async t=>isolated(async({target,paths,earlier,runBackup,events})=>{
  let injected=false;
  mockSourceOpen(t,target,handle=>{
   const stat=handle.stat.bind(handle);
   handle.stat=async()=>{
    const data=await stat();
    if(!injected){data[field]+=value;injected=true;}
    return data;
   };
  });
  const hard=field==='ino'||field==='mode';
  if(hard) await assert.rejects(runBackup,rejected('SOURCE_CHANGED_DURING_READ'));
  else await checkExact(paths,await runBackup());
  assert.equal(retryCount(events),hard||field==='ctimeMs'?0:1);
  if(field==='ctimeMs') assert(events.some(event=>event.stage==='SOURCE_CTIME_RECOVERY'&&event.bytesMatch));
  assert(events.some(event=>event.stage==='SOURCE_HANDLE_BEFORE_READ' &&
   event.changes?.includes(field==='ino'?'identity':field) && event.before && event.after));
  await checkHistory(paths,earlier);
 }));
}

test('write during handle read is rejected when the source never stabilizes',async t=>isolated(async({target,paths,earlier,events,runBackup})=>{
 let mutation=0;
 mockSourceOpen(t,target,handle=>{
  const read=handle.readFile.bind(handle);
  handle.readFile=async()=>{
   const bytes=await read();
   mutation++;
   await fs.writeFile(target,raw(0,'BBB'+'!'.repeat(mutation)));
   return bytes;
  };
 });
 await assert.rejects(runBackup,rejected('SOURCE_CHANGED_DURING_READ'));
 assert.equal(retryCount(events),2);
 assert(events.some(event=>event.stage==='SOURCE_HANDLE_AFTER_READ'&&event.changes.includes('size')));
 assert.equal((await archive.listSnapshots(paths)).length,2);
 await checkHistory(paths,earlier);
}));

test('same-length real content mutation even with unchanged reported stamps is detected at final byte read',async t=>isolated(async({target,paths,earlier,events,runBackup})=>{
 const fixed=await fs.lstat(target);
 const lstat=fs.lstat;
 t.mock.method(fs,'lstat',async(file,...args)=>file===target?fixed:await lstat(file,...args));
 let reads=0;
 mockSourceOpen(t,target,handle=>{
  handle.stat=async()=>fixed;
  const read=handle.readFile.bind(handle);
  handle.readFile=async()=>{
   const bytes=await read();
   if(++reads===1) await fs.writeFile(target,raw(0,'BBB'));
   return bytes;
  };
 });
 await checkExact(paths,await runBackup());
 assert(events.some(event=>event.stage==='SOURCE_BYTES_FINAL'&&event.bytesMatch===false));
 assert.equal(retryCount(events),1);
 assert(events.some(event=>event.stage==='STAGED_CLEANUP'&&event.staging==='removed'));
 await checkHistory(paths,earlier);
}));

for(const change of ['added','removed','directory','replacement']) {
 test('final verification identifies '+change,async()=>isolated(async({source,target,paths,earlier,events})=>{
  const old=await fs.readFile(target);
  let injected=false;
  const backup=()=>archive.saveManualBackup(paths,event=>{
   events.push(event);
   if(injected||event.stage!=='STAGED_COPY'||!event.bytesMatch)return;
   injected=true;
   if(change==='added') native.writeFileSync(path.join(source,name(1)),raw(1));
   if(change==='removed') native.unlinkSync(target);
   if(change==='directory') native.writeFileSync(path.join(source,'probe.unrelated'),'fixture');
   if(change==='replacement') {
    native.renameSync(target,target+'.old');
    native.writeFileSync(target,old);
   }
  });
  if(change==='replacement') {
   await assert.rejects(backup,rejected('SOURCE_CHANGED_DURING_READ'));
   assert.equal(retryCount(events),0);
   assert.equal((await archive.listSnapshots(paths)).length,2);
  } else {
   const result=await backup();
   assert.equal(result.state,'created');
   const current=await filesIn(source);
   if(change==='directory') delete current['probe.unrelated'];
   assert.deepEqual(await filesIn(path.join(paths.backups,result.snapshot,'conversations')),current);
   assert.equal(retryCount(events),1);
  }
  assert(events.some(event=>event.changes?.includes(change)));
  await checkHistory(paths,earlier);
 }));
}

test('transient Windows-style sharing failure restarts under the same operation ID and lock',async t=>isolated(async({target,paths,earlier,events,runBackup})=>{
 const open=fs.open;
 let blocked=false;
 t.mock.method(fs,'open',async(file,...args)=>{
  if(file===target && !blocked){blocked=true;throw Object.assign(new Error('private test path'),{code:'EBUSY'});}
  return await open(file,...args);
 });
 await checkExact(paths,await runBackup());
 assert.equal(retryCount(events),1);
 assert.equal(new Set(events.map(event=>event.id)).size,1);
 assert(events.some(event=>event.changes?.includes('busy')));
 assert(!JSON.stringify(events).includes('private test path'));
 await checkHistory(paths,earlier);
}));

test('root/link path mismatch fails before reads, staging and retry',async t=>isolated(async({source,target,paths,earlier,runBackup,events})=>{
 const realpath=fs.realpath;
 t.mock.method(fs,'realpath',async(file,...args)=>file===target?path.join(source,'alternate'):await realpath(file,...args));
 await assert.rejects(runBackup,rejected('UNSAFE_PATH'));
 assert(events.some(event=>event.changes?.includes('path-or-link')));
 assert.equal(retryCount(events),0);
 assert.equal((await archive.listSnapshots(paths)).length,2);
 await checkHistory(paths,earlier);
}));

function request(service,route,body) {
 return fetch(new URL('api/'+route,service.url),{headers:{'X-KC-Request':'1',
  ...(body?{Origin:service.origin,'Content-Type':'application/json'}:{})},
  ...(body?{method:'POST',body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15_000)}).then(response=>response.json());
}
test('two API clicks permit one commit and index failure remains separate from archive success',async t=>isolated(async({paths,earlier})=>{
 const service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{}});
 try {
  t.mock.method(Catalog.prototype,'refresh',async()=>{throw new Error('INDEX_UPDATE_FAILED');});
  const responses=await Promise.all([request(service,'backup',{}),request(service,'backup',{})]);
  assert(responses.some(response=>response.code==='BUSY'));
  const accepted=responses.find(response=>response.result?.state==='created');
  assert.equal(accepted?.indexUpdated,false);
  await checkExact(paths,accepted.result);
  assert.equal((await archive.listSnapshots(paths)).length,3);
  await checkHistory(paths,earlier);
 } finally { await service.close(); }
}));

test('diagnostic CLI uses anonymized reports, synthetic staging and read-only input',async()=>isolated(async({temp,source,paths,earlier})=>{
 const cliRoot=path.join(temp,'diagnostic-run');
 const files=path.join(cliRoot,'diagnostics');
 await fs.mkdir(files,{recursive:true});
 for(const file of ['run.cjs','zip.cjs','history.cjs']) await fs.copyFile(path.join(__dirname,'../diagnostics',file),path.join(files,file));
 for(const file of ['archive.js','archiveTrace.js']) await fs.copyFile(path.join(build,file),path.join(files,file));
 const before=await filesIn(source);
 const child=spawnSync(process.execPath,[path.join(files,'run.cjs'),'--source',source,'--test-write'],{encoding:'utf8',timeout:30000});
 assert.equal(child.status,0,child.stdout+child.stderr);
 assert(!child.stdout.includes(source));
 const output=path.join(cliRoot,'WYNIKI');
 const names=await fs.readdir(output);
 assert.equal(names.length,2);
 const json=await fs.readFile(path.join(output,names.find(file=>file.endsWith('.json'))),'utf8');
 const summary=JSON.parse(json);
 assert.deepEqual([summary.read,summary.write,summary.temp],['PASS','PASS','removed']);
 assert(![source,'Tajny katalog','.conversation.json','Pytanie','Fikcyjna',...Object.values(before)].some(value=>json.includes(value)));
 for(const event of summary.events) assert(!JSON.stringify(event).includes(path.sep+'fixture'));
 assert.deepEqual(await filesIn(source),before);
 await checkHistory(paths,earlier);
 const missing=spawnSync(process.execPath,[path.join(files,'run.cjs'),'--source',path.join(source,'missing')],{encoding:'utf8',timeout:30000});
 assert.equal(missing.status,1);
 assert(missing.stdout.includes('WYNIK: FAIL'));
 assert.equal((await fs.readdir(output)).length,4);
}));

for(const field of ['source','backups']){
 test('replacement of '+field+' between fresh attempts is rejected under the original lock',async t=>isolated(async({source,target,paths,earlier,events})=>{
  let changed=false;
  mockSourceOpen(t,target,handle=>{
   const stat=handle.stat.bind(handle);
   handle.stat=async()=>{
    const value=await stat();
    if(!changed) {changed=true;value.mtimeMs+=8;}
    return value;
   };
  });
  const root=paths[field], moved=root+'-previous';
  await assert.rejects(archive.saveManualBackup(paths,event=>{
   events.push(event);
   if(event.stage==='RETRY'){
    native.renameSync(root,moved);
    native.mkdirSync(root);
    if(field==='source') native.writeFileSync(path.join(source,name(0)),raw(0));
   }
  }),rejected(field==='backups'?'ARCHIVE_CHANGED_DURING_READ':'SOURCE_CHANGED_DURING_READ'));
  assert.equal(retryCount(events),1);
  if(field==='backups') {
   assert.deepEqual(await fs.readdir(root),[]);
   assert.deepEqual(await filesIn(moved),earlier);
  } else {
   await checkHistory(paths,earlier);
   assert.deepEqual(await fs.readFile(path.join(moved,name(0))),raw(0));
  }
 }));
}
