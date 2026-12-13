// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {test}=require('node:test');
const {createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const build=path.resolve(process.argv[2]||'dist');
const {openArchive}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));
const {historyReport}=require('../diagnostics/history.cjs');
const hash=data=>createHash('sha256').update(data).digest('hex');
const date='2025-11-17_20-00-00';

async function fixture(action) {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc106-fiction-')));
 try {await action(temp);}
 finally {await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:40});}
}

async function auditFixture(t,mode,action) {
 await fixture(async temp=>{
  const project=path.join(temp,'project'),backups=path.join(temp,'backups');
  const root=path.join(backups,date,'conversations');
  await fs.mkdir(project);await fs.mkdir(root,{recursive:true});
  const file=path.join(root,'Porównanie fikcyjne.conversation.json');
  const raw=Buffer.from('{"title": "synthetic A"}');
  await fs.writeFile(file,raw);
  let opens=0, edited=false;
  const oldLstat=fs.lstat,oldOpen=fs.open;
  const oldStat=await oldLstat(file);
  const shift=138298000;
  const changedStat=t.mock.method(fs,'lstat',async(target,...args)=>{
   const stat=await oldLstat(target,...args);
   if(target===file && opens && mode!=='persistent' && (mode!=='edit' || edited))stat.ctimeMs+=shift;
   if(target===file && mode==='edit')stat.mtimeMs=oldStat.mtimeMs;
   return stat;
  });
  const changedOpen=t.mock.method(fs,'open',async(target,...args)=>{
   const handle=await oldOpen(target,...args);
   if(target!==file)return handle;
   const opening=++opens;
   const stat=handle.stat.bind(handle);
   let calls=0;
   handle.stat=async()=>{
    if(++calls===2 && opening===1 && mode==='edit'){
     await fs.writeFile(target,Buffer.from('{"title": "synthetic B"}'));
     edited=true;
    }
    const value=await stat();
    if(mode!=='edit'||calls>1||opening>1)value.ctimeMs+=shift;
    if(mode==='identity')value.ino+=100;
    if(mode==='edit')value.mtimeMs=oldStat.mtimeMs;
    return value;
   };
   return handle;
  });
  const output=async name=>{
   const dir=path.join(project,name);
   await fs.mkdir(dir,{recursive:true});return dir;
  };
  let counter=0;
  const run=async(args)=>{
   const filename='audit-'+(++counter);
   const exit=process.exitCode;
   try {await historyReport(args,{project,filename,output});}
   finally {process.exitCode=exit;}
   return JSON.parse(await fs.readFile(path.join(project,'LOGI',filename+'-ARCHIWUM.json'),'utf8'));
  };
  const restore=()=>{changedOpen.mock.restore();changedStat.mock.restore();};
  await action({file,raw,backups,project,opens:()=>opens,run,restore,root});
 });
}

test('historical ctime-only drift recovers on two checked SHA reads, legacy manifest interoperates',async t=>{
 await auditFixture(t,'ctime',async({file,raw,backups,project,opens,run,restore,root})=>{
  const report=await run(['--history-start',backups]);
  assert.equal(report.result,'PASS');assert.equal(report.ctimeRecoveries,1);assert.equal(report.previous,1);
  assert.equal(opens(),3);
  const baseline=path.join(project,'WYNIKI','audit-1-ARCHIWUM.manifest.json');
  const manifest=JSON.parse(await fs.readFile(baseline,'utf8'));
  assert.deepEqual(Object.values(manifest.entries),[hash(raw)]);
  assert.equal(manifest.format,'kc-history-10.5');
  restore();
  assert.deepEqual(await fs.readFile(file),raw);
  const added=path.join(root,'status.txt');await fs.writeFile(added,'fixture');
  const gained=await run(['--history-check',backups,baseline]);
  assert.equal(gained.result,'PASS');assert.equal(gained.newFiles,1);
  await fs.writeFile(file,Buffer.from('{"title": "synthetic B"}'));
  const edited=await run(['--history-check',backups,baseline]);
  assert.equal(edited.result,'FAIL');assert.equal(edited.changed,1);
  await fs.unlink(file);
  const missing=await run(['--history-check',backups,baseline]);
  assert.equal(missing.result,'FAIL');assert.equal(missing.missing,1);
 });
});

for(const [mode,expectedStage,expectedChange] of [
 ['persistent','HANDLE_BEFORE_READ','ctimeMs'],
 ['identity','HANDLE_BEFORE_READ','ino'],
 ['edit','RECOVERY_BYTES','sha256'],
]){
 test('historical inspection refuses '+mode+' with an anonymized stage and no published manifest',async t=>{
  await auditFixture(t,mode,async({file,backups,project,opens,run})=>{
   const report=await run(['--history-start',backups]);
   assert.equal(report.result,'FAIL');assert.equal(report.code,'HISTORY_CHANGED');
   assert.equal(report.change.stage,expectedStage);
   assert(report.change.fields.includes(expectedChange));
   assert(opens()<=3);
   const out=await fs.readdir(path.join(project,'WYNIKI'));
   assert.deepEqual(out,['audit-1-ARCHIWUM.zip']);
   const bytes=await fs.readFile(path.join(project,'WYNIKI',out[0]));
   assert(!bytes.includes(file));assert(!bytes.includes('Porównanie'));assert(!bytes.includes('synthetic'));
  });
 });
}

function post(service,route,body,extra={}) {
 return fetch(new URL('api/'+route,service.url),{method:'POST',headers:{Origin:service.origin,
  'Content-Type':'application/json','X-KC-Request':'1',...extra},body:JSON.stringify(body)});
}
async function api(service,route,body) {
 const response=await post(service,route,body);
 assert(response.ok,route+' '+response.status);
 return response.json();
}

test('original endpoint returns exact BOM, CRLF, model fields, original Unicode name and an earlier version',async()=>{
 await fixture(async temp=>{
  const source=path.join(temp,'source');
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(temp,'data'));
  const history=path.join(paths.backups,date,'conversations');
  await fs.mkdir(history,{recursive:true});
  const name='Zażółć 1761000000000.conversation.json';
  const content=value=>Buffer.from('\uFEFF{\r\n "conversationId":"kc-fixture-demo",\r\n "createdAt":1761000000000,\r\n'+
   ' "name":"Oryginał", "unknown":{"nested":true}, "messages":[{"role":"assistant","model":"LM-Fixture",'+
   '"reasoning":"pełna treść","text":"'+value+'"}]\r\n}\r\n');
  const live=content('nowa treść'),old=content('historyczna treść');
  await fs.writeFile(path.join(source,name),live);
  await fs.writeFile(path.join(history,name),old);
  let authorized=true;
  const service=await startReader(paths,{authorize:async()=>authorized,openFolder:async()=>{}});
  try {
   await api(service,'refresh',{});
   for(let n=0;n<150;n++){
    const state=await (await fetch(new URL('api/progress',service.url),{headers:{'X-KC-Request':'1'}})).json();
    if(state.progress.state==='ready')break;
    await delay(20);
   }
   const list=await api(service,'list',{range:'combined'});
   const first=list.items[0];
   const details=await (await fetch(new URL('api/chat?id='+encodeURIComponent(first.id),service.url),{
    headers:{'X-KC-Request':'1'}
   })).json();
   assert.equal(details.detail.versions.length,2);
   for(const version of details.detail.versions){
    const res=await post(service,'original-json',{id:version.id});
    assert.equal(res.status,200);
    const encoded=res.headers.get('Content-Disposition').split("filename*=UTF-8''")[1];
    assert.equal(decodeURIComponent(encoded),name);
    const bytes=Buffer.from(await res.arrayBuffer());
    assert.equal(hash(bytes),hash(version.snapshot?old:live));
   }
   assert.equal((await post(service,'original-json',{id:first.id,path:temp})).status,400);
   assert.equal((await post(service,'original-json',{id:first.id},{Origin:'http://localhost'})).status,403);
   authorized=false;
   assert.equal((await post(service,'original-json',{id:first.id})).status,403);
   authorized=true;
   const manualName='Wybrany ręcznie.json';
   const add=await fetch(new URL('api/manual-file?name='+encodeURIComponent(manualName),service.url),{method:'POST',
    headers:{Origin:service.origin,'Content-Type':'application/octet-stream','X-KC-Request':'1'},body:live});
   assert.equal(add.status,200);
   const manual=(await api(service,'list',{range:'manual'})).items[0];
   const manualResponse=await post(service,'original-json',{id:manual.id});
   assert.equal(decodeURIComponent(manualResponse.headers.get('Content-Disposition').split("filename*=UTF-8''")[1]),manualName);
   assert.deepEqual(Buffer.from(await manualResponse.arrayBuffer()),live);
   await fs.unlink(path.join(source,name));
   assert.equal((await post(service,'original-json',{id:first.id})).status,404);
   await fs.link(path.join(history,name),path.join(source,name)).catch(()=>undefined);
   assert.equal((await post(service,'original-json',{id:first.id})).status,404);
   assert.deepEqual(await fs.readdir(paths.backups),[date]);
   assert.deepEqual(await fs.readFile(path.join(history,name)),old);
  } finally {await service.close();}
 });
});
