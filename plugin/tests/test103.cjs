// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const test=require('node:test');
const {setTimeout:wait}=require('node:timers/promises');
const build=path.resolve(process.argv[2]||'dist');
const {openArchive}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));
const {verifiedConversationPath}=require(path.join(build,'originalFile.js'));

const date='2026-03-04_12-30-10', newer='2026-04-04_12-30-10';
const name='1765301000000.conversation.json', gone='1765301000001.conversation.json';
const raw=(text,extra={})=>Buffer.from('\uFEFF'+JSON.stringify({
  createdAt:1765301000000,name:'Pytanie testowe',messages:[{role:'user',content:text}],...extra,
}));
async function isolated(t) {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc103-fixture-')));
 const source=path.join(temp,'Rozmowy i zażółć');
 await fs.mkdir(source);
 const paths=await openArchive(source,path.join(temp,'Kopia próbna'));
 const services=[];
 t.after(async()=>{
  for(const service of services) await service.close();
  await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:50});
 });
 async function run(options={}) {
  const service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{},...options});
  services.push(service);
  async function send(route,body,options={}) {
   const method=body===undefined?'GET':'POST';
   const headers={'X-KC-Request':'1',...options.headers};
   let payload;
   if(method==='POST'){
    headers.Origin=options.origin||service.origin;
    headers['Content-Type']=Buffer.isBuffer(body)?'application/octet-stream':'application/json';
    payload=Buffer.isBuffer(body)?body:JSON.stringify(body);
   }
   const response=await fetch(new URL('api/'+route,service.url),{method,headers,body:payload});
   return {status:response.status,...await response.json()};
  }
  async function index(){
   let state=(await send('refresh',{})).progress;
   for(let i=0;i<200 && state.state==='indexing';i++){await wait(20);state=(await send('progress')).progress;}
   assert.equal(state.state,'ready');
  }
  async function putFile(file,bytes,origin){
   return send('manual-file?'+new URLSearchParams({name:file,modified:'1780412340000'}),bytes,{origin});
  }
  return {service,send,index,putFile};
 }
 return {temp,source,paths,run};
}
async function archiveFile(paths,at,file,bytes,sub=''){
 const location=path.join(paths.backups,at,'conversations',sub,file);
 await fs.mkdir(path.dirname(location),{recursive:true});
 await fs.writeFile(location,bytes);
 return location;
}
function itemFrom(send,scope,q='',extra={}){
 return send('list',{range:scope,q,...extra}).then(value=>{assert.equal(value.status,200);return value.items[0];});
}

test('manual source keeps its own search and pagination, shares a proven identity, and never writes an archive',async t=>{
 const {source,paths,run}=await isolated(t);
 const saved=raw('Zażółć dla wspólnego tematu');
 await fs.writeFile(path.join(source,name),saved);
 await archiveFile(paths,date,name,saved);
 let {service,send,index,putFile}=await run(); await index();
 const live=await itemFrom(send,'live','Zażółć');
 assert.deepEqual(await putFile(name,saved),{status:200,ok:true,result:'added',count:1});
 assert.deepEqual(await putFile(name,saved),{status:200,ok:true,result:'duplicate',count:1});
 assert.equal((await putFile(name,raw('Inna rozmowa o tej samej nazwie'))).result,'added');
 assert.equal((await putFile('bez-schematu.json',Buffer.from('{"dane":{"ciekawe":"nietypowe"}}'))).result,'added');
 assert.equal((await putFile('błąd.json',Buffer.from('{'))).result,'invalid');
 assert.equal((await putFile('tablica.json',Buffer.from('[]'))).result,'invalid');
 assert.equal((await putFile('..\\obcy.json',saved)).result,'invalid');
 assert.equal((await putFile('duży.json',Buffer.alloc(8*1024*1024+1))).status,413);
 assert.equal((await putFile('obcy.json',saved,'https://different.example')).status,403);
 const original=await itemFrom(send,'manual','Zazolc');
 const other=await itemFrom(send,'manual','Inna rozmowa');
 assert.equal(original.entityId,live.entityId);
 assert.notEqual(other.entityId,original.entityId);
 await send('metadata',{entityId:original.entityId,patch:{customTitle:'Mój tytuł',note:'Notatka ręczna',favorite:true}});
 assert.equal((await itemFrom(send,'archives','Notatka ręczna')).entityId,original.entityId);
 assert.equal((await itemFrom(send,'manual','Notatka ręczna',{view:'favorites'})).title,'Mój tytuł');
 assert.deepEqual((await send('chat?id='+other.id)).detail.document,JSON.parse(raw('Inna rozmowa o tej samej nazwie').toString('utf8').slice(1)));
 for(let item=0;item<76;item++){
  assert.equal((await putFile('folder-'+item+'.json',raw('Wiersz paczki '+item))).result,'added');
 }
 const page=await send('list',{range:'manual',q:'Wiersz paczki',page:2});
 assert.equal(page.items.length,26);assert.equal(page.total,76);
 assert.equal((await send('status')).stats.combinedChats,1);
 assert.equal((await send('status')).manualCount,79);
 const {ticket}=await send('prepare-export',{scope:'favorites',range:'manual',hidden:false,format:'md',language:'pl'});
 const result=await (await fetch(new URL('download?ticket='+ticket,service.url))).text();
 assert.match(result,/Mój tytuł/);assert.match(result,/Notatka ręczna/);assert.doesNotMatch(result,/Inna rozmowa/);
 assert.equal((await send('original',{id:original.id,action:'path'})).status,404);
 assert.deepEqual(await fs.readFile(path.join(source,name)),saved);
 assert.deepEqual(await fs.readdir(paths.backups),[date]);
 await service.close();
 ({service,send,index,putFile}=await run());await index();
 assert.equal((await send('status')).manualCount,0);
 assert.equal((await send('metadata')).metadata[original.entityId].note,'Notatka ręczna');
 await putFile(name,saved);
 assert.equal((await itemFrom(send,'manual','Notatka ręczna')).title,'Mój tytuł');
 await send('manual-clear',{});
 assert.equal((await send('status')).manualCount,0);
 assert.equal((await send('metadata')).metadata[original.entityId].favorite,true);
});

test('native file actions resolve the selected historical version inside its canonical root',async t=>{
 const {temp,source,paths,run}=await isolated(t);
 const entry=raw('Obecna treść');
 const old=raw('Starsza treść');
 const erased=raw('Usunięta rozmowa', {createdAt:1765301000001,name:'Tylko w kopii'});
 await fs.writeFile(path.join(source,name),entry);
 const oldFile=await archiveFile(paths,date,name,old);
 const newerFile=await archiveFile(paths,newer,name,old);
 const erasedFile=await archiveFile(paths,date,gone,erased);
 const requested=[];
 let consent=true;
 const {send,index}=await run({authorize:async()=>consent,revealFile:async target=>{requested.push(target);}});await index();
 const live=await itemFrom(send,'live','Obecna');
 const historical=await itemFrom(send,'snapshot','Starsza',{snapshot:date});
 const other=await itemFrom(send,'snapshot','Starsza',{snapshot:newer});
 const absent=await itemFrom(send,'combined','Usunięta');
 const detail=(await send('chat?id='+live.id)).detail;
 const previous=detail.versions.find(version=>version.snapshot===date);
 for (const [item,location] of [[live,path.join(source,name)],[historyRow(historical),oldFile],[other,newerFile],[absent,erasedFile],[previous,oldFile]]) {
  assert.deepEqual(await send('original',{id:item.id,action:'path'}),{status:200,ok:true,path:location});
  assert.equal((await send('original',{id:item.id,action:'show'})).status,200);
 }
 assert.deepEqual(requested,[path.join(source,name),oldFile,newerFile,erasedFile,oldFile]);
 assert.equal((await send('original',{id:historical.id,action:'show',path:path.join(temp,'outside.json')})).status,400);
 assert.equal((await send('original',{id:historical.id+' /select,',action:'show'})).status,400);
 assert.equal((await send('original',{id:historical.id,action:'show'},{origin:'https://different.example'})).status,403);
 await fs.rm(newerFile);
 assert.equal((await send('original',{id:other.id,action:'show'})).status,404);
 const outside=path.join(temp,name);
 await fs.writeFile(outside,entry);
 await fs.unlink(path.join(source,name));
 await fs.link(outside,path.join(source,name));
 assert.equal((await send('original',{id:live.id,action:'show'})).status,404);
 consent=false;
 assert.equal((await send('original',{id:absent.id,action:'path'})).status,403);
 assert.equal(requested.length,5);
});
function historyRow(row){assert.equal(row.snapshot,date);return row;}

test('the original-file validator rejects traversal, changed files and directory links',async t=>{
 const {temp,source}=await isolated(t);
 const outside=path.join(temp,'Outside');
 await fs.mkdir(outside);
 await fs.writeFile(path.join(outside,name),raw('Poza źródłem'));
 await fs.symlink(outside,path.join(source,'alias'),process.platform==='win32'?'junction':'dir');
 await assert.rejects(verifiedConversationPath(source,'../Outside/'+name,async()=>assert.fail()),/UNSAFE_PATH/);
 await assert.rejects(verifiedConversationPath(source,'alias/'+name,async()=>assert.fail()),/UNSAFE_PATH/);
 const file=path.join(source,name);
 await fs.writeFile(file,raw('Przed'));
 await assert.rejects(verifiedConversationPath(source,name,async()=>{await fs.writeFile(file,raw('Po zmianie'));}),/FILE_CHANGED/);
});
