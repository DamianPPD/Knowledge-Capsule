// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const build = path.resolve(process.argv[2] || 'dist');
const { openArchive, saveManualBackup } = require(path.join(build, 'archive.js'));
const { startReader } = require(path.join(build, 'localReader.js'));
const { ReaderHost } = require(path.join(build, 'localSettings.js'));
const { loadPreferences, savePreferences } = require(path.join(build, 'preferences.js'));
const { READER_HTML } = require(path.join(build, 'reader.js'));

const ID = 1765301000000;
const OTHER = 1765301000001;
const file = id => id+'.conversation.json';
const raw = (id=ID,text='FIKCJA: otwarta biblioteka',name='Rozmowa testowa') => Buffer.from(JSON.stringify({createdAt:id,name,messages:[
 {versions:[{type:'singleStep',role:'user',content:[{type:'text',text:'FIKCJA: pytanie'}]}],currentlySelected:0},
 {versions:[{type:'multiStep',role:'assistant',steps:[{type:'contentBlock',content:[{type:'text',text}]}]}],currentlySelected:0},
 ]},null,2)+'\n');

async function isolated(run) {
 const root = await fs.mkdtemp(path.join(os.tmpdir(),'kc10-service-'));
 const source = path.join(root,'lm-source');
 const dest = path.join(root,'archive-base');
 await fs.mkdir(source);
 const paths = await openArchive(source,dest);
 try { await run({root,source,dest,paths}); }
 finally { await fs.rm(root,{recursive:true,force:true}); }
}
function client(server) {
 const url = new URL(server.url);
 return async (route='',data,opts={}) => {
  const method = opts.method || (data===undefined ? 'GET' : 'POST');
  const headers = {...(route.startsWith('api/') || method==='POST' ? {'X-KC-Request':'1'} : {}),
   ...(method==='POST'?{'Origin':url.origin,'Content-Type':'application/json'}:{}),...opts.headers};
  const response = await fetch(new URL(route,url),{method,headers,signal:opts.signal,body:method==='POST' ? JSON.stringify(data ?? {}) : undefined});
  return {status:response.status,headers:response.headers,data:response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text()};
 };
}
async function indexed(api) {
 await api('api/refresh',{});
 for(let i=0;i<200;i++){
  const p=await api('api/progress');
  if(p.data.progress.state==='ready') return p.data.progress;
  if(p.data.progress.state==='error') throw Error(JSON.stringify(p.data));
  await delay(15);
 }
 throw Error('Index did not finish in time');
}
const active = async (paths,opts={}) => startReader(paths,{authorize:async()=>true,openFolder:async()=>{},...opts});
async function snapshotFolders(paths) { return (await fs.readdir(paths.backups)).filter(name=>/^\d{4}-/.test(name)); }

function rawRequest(url, headers) {
 return new Promise((resolve,reject) => {
  const request = http.get(url,{headers},response=>{response.resume();response.once('end',()=>resolve(response.statusCode));});
  request.on('error',reject);
 });
}

test('odczyt/odświeżenie wielokrotne, aktualna treść i brak kopii; stan pusty przy pierwszym uruchomieniu',async()=>isolated(async({source,paths})=>{
 const service=await active(paths);
 try {
  const api=client(service);
  assert.equal((await api()).status,200);
  assert.equal((await api()).status,200);
  await indexed(api);
  let status=(await api('api/status')).data.stats;
  assert.equal(status.liveCount,0);
  assert.equal(status.snapshotCount,0);
  await fs.writeFile(path.join(source,file(ID)),raw());
  await indexed(api);
  status=(await api('api/status')).data.stats;
  assert.equal(status.liveCount,1);
  assert.equal(status.newCount,1);
  assert.deepEqual(await snapshotFolders(paths),[]);
  assert.equal((await api('api/list',{range:'live'})).data.items.length,1);
  assert.equal((await api('api/backup')).status,404);
  assert.deepEqual(await snapshotFolders(paths),[]);
 } finally { await service.close(); }
}));

test('ręczny zapis patrząc na starszą kopię; identyczny stan; treść i tytuł używają różnych kryteriów',async()=>isolated(async({source,paths})=>{
 const service=await active(paths);
 try {
  const api=client(service);
  await fs.writeFile(path.join(source,file(ID)),raw());
  await indexed(api);
  const first=(await api('api/backup',{})).data;
  assert.equal(first.result.state,'created');
  assert.equal(first.indexUpdated,true);
  const firstPath=path.join(paths.backups,first.result.snapshot,'conversations',file(ID));
  assert.deepEqual(await fs.readFile(firstPath),raw());
  assert.equal((await api('api/backup',{})).data.result.state,'identical');
  await fs.writeFile(path.join(source,file(ID)),raw(ID,'FIKCJA: otwarta biblioteka','Nowy tytuł'));
  await indexed(api);
  let state=(await api('api/status')).data.stats;
  assert.equal(state.changedCount,0);
  assert.equal(state.newCount,0);
  const historic=(await api('api/list',{range:'snapshot',snapshot:first.result.snapshot})).data;
  assert.equal(historic.items[0].title,'Rozmowa testowa');
  const rewrite=(await api('api/backup',{})).data.result;
  assert.equal(rewrite.state,'created');
  await fs.writeFile(path.join(source,file(ID)),raw(ID,'FIKCJA: edycja bez zwiększania liczby wiadomości','Nowy tytuł'));
  await indexed(api);
  state=(await api('api/status')).data.stats;
  assert.equal(state.changedCount,1);
  assert.equal((await api('api/backup',{})).data.result.state,'created');
  const full=(await api('api/list',{range:'combined'})).data;
  assert.equal(full.items.length,1);
  const chat=(await api('api/chat?id='+encodeURIComponent(full.items[0].id))).data.detail;
  assert(chat.versions.length>=2);
  assert.equal(chat.document.messages.length,2);
  assert.deepEqual(await fs.readFile(firstPath),raw());
 } finally { await service.close(); }
}));

test('usunięcie rozmów, puste źródło, brak dostępności i możliwość odczytu archiwum',async()=>isolated(async({root,source,paths})=>{
 const service=await active(paths);
 try {
  const api=client(service);
  await fs.writeFile(path.join(source,file(ID)),raw());
  await fs.writeFile(path.join(source,file(OTHER)),raw(OTHER,'FIKCJA: inna wiedza'));
  await indexed(api);
  const saved=(await api('api/backup',{})).data.result.snapshot;
  await fs.unlink(path.join(source,file(ID)));
  await indexed(api);
  assert.equal((await api('api/list',{range:'live'})).data.items.length,1);
  assert.equal((await api('api/list',{range:'combined'})).data.items.length,2);
  await fs.unlink(path.join(source,file(OTHER)));
  await indexed(api);
  assert.equal((await api('api/status')).data.stats.liveCount,0);
  const empty=(await api('api/backup',{})).data.result;
  assert.equal(empty.state,'created');
  assert.equal(empty.files,0);
  await fs.rename(source,path.join(root,'unavailable'));
  await indexed(api);
  const state=(await api('api/status')).data.stats;
  assert.equal(state.liveCount,null);
  assert(state.sourceError);
  assert.equal((await api('api/list',{range:'snapshot',snapshot:saved})).data.items.length,2);
  const failed=await api('api/backup',{});
  assert.equal(failed.data.ok,false);
  assert.equal((await snapshotFolders(paths)).length,2);
 } finally { await service.close(); }
}));

test('podwójne i równoległe żądanie zapisu, potwierdzone zerowe miejsce i błąd zapisu',async()=>isolated(async({source,paths})=>{
 await fs.writeFile(path.join(source,file(ID)),raw());
 let begin;
 let unblock;
 const started=new Promise(resolve=>{begin=resolve;});
 const gate=new Promise(resolve=>{unblock=resolve;});
 let attempt=0;
 const service=await active(paths,{backup:async p=>{
  attempt++;
  if(attempt===1){begin();await gate;return saveManualBackup(p);}
  if(attempt===2)throw Object.assign(Error('test ENOSPC'),{code:'ENOSPC'});
  throw Object.assign(Error('test EIO'),{code:'EIO'});
 }});
 try {
  const api=client(service);
  const first=api('api/backup',{});
  await started;
  assert.equal((await api('api/backup',{})).status,409);
  unblock();
  assert.equal((await first).data.result.state,'created');
  assert.equal((await api('api/backup',{})).data.code,'NO_SPACE');
  assert.equal((await api('api/backup',{})).data.code,'EIO');
  assert.equal((await snapshotFolders(paths)).length,1);
 } finally { unblock(); await service.close(); }
}));

test('ochrona sesji pętli zwrotnej, Host, Origin i CSRF; odwołanie zgody blokuje odczyt',async()=>isolated(async({paths})=>{
 let consent=true;
 const service=await active(paths,{authorize:async()=>consent});
 try {
  const api=client(service);
  assert.equal(new URL(service.url).hostname,'127.0.0.1');
  assert.equal(await rawRequest(service.url,{Host:'example.invalid'}),404);
  assert.equal(await rawRequest(new URL('incorrect/',service.origin),{}),404);
  assert.equal(await rawRequest(new URL('api/status',service.url),{}),403);
  assert.equal((await api('api/backup',{}, {headers:{Origin:'https://example.invalid'}})).status,403);
  assert.equal((await api('api/backup',{}, {headers:{'X-KC-Request':'0'}})).status,403);
  assert.equal((await api('api/backup',{}, {headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  assert.equal((await api('api/backup',{}, {headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await api('api/backup',{}, {method:'PUT'})).status,405);
  const page=await api();
  assert.equal(page.headers.get('referrer-policy'),'no-referrer');
  assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal((await snapshotFolders(paths)).length,0);
  consent=false;
  assert.equal((await api('api/status')).status,403);
 } finally { await service.close(); }
}));

test('własne tytuły, notatki i preferencje przetrwają zmianę portu; odczyt offline pozostaje dostępny',async()=>isolated(async({source,paths})=>{
 await fs.writeFile(path.join(source,file(ID)),raw());
 let service=await active(paths);
 try {
  let api=client(service);
  await indexed(api);
  const entityId=(await api('api/list',{range:'live'})).data.items[0].entityId;
  assert.equal((await api('api/import',{format:'kapsula-wiedzy-1',metadata:{[ID]:{note:'Stara fikcyjna notatka',customTitle:'Mój tytuł',favorite:true}}})).status,200);
  assert.equal((await api('api/metadata')).data.metadata[entityId].note,'Stara fikcyjna notatka');
  assert.equal((await api('api/preferences',{key:'kw-theme',value:'light'})).status,200);
  assert.equal((await api('api/metadata',{entityId,patch:{hidden:true}})).status,200);
  assert.equal((await api('api/list',{range:'live',view:'hidden'})).data.items.length,1);
  assert.equal((await api('api/export-metadata')).data.data.format,'kapsula-wiedzy-10');
  const offline=await api('offline');
  assert.equal(offline.data,READER_HTML);
  assert.match(offline.headers.get('content-disposition'),/attachment/);
  const oldURL=service.url;
  await service.close();
  await assert.rejects(fetch(oldURL));
  service=await active(paths);
  api=client(service);
  await indexed(api);
  const newState=(await api('api/metadata')).data;
  assert.equal(newState.metadata[entityId].customTitle,'Mój tytuł');
  assert.equal(newState.metadata[entityId].hidden,true);
  assert.equal(newState.preferences['kw-theme'],'light');
  assert.deepEqual(await snapshotFolders(paths),[]);
 } finally { await service.close(); }
}));

test('aktualizacja ustawień i wycofanie zgody nie tworzą kopii ani nie zmieniają ustawień v7',async()=>isolated(async({root,source,dest,paths})=>{
 const oldFile=path.join(root,'settings-v7.json');
 const newFile=path.join(root,'settings-v10.json');
 const old=JSON.stringify({version:1,source,destination:dest,mode:'always',consent:true});
 await fs.writeFile(oldFile,old);
 const opened=[];
 const prefs={version:1,source,destination:dest,consent:true};
 const host=new ReaderHost({
  load:()=>loadPreferences(newFile,oldFile),save:p=>savePreferences(p,newFile),
  open:async url=>{opened.push(url);}, browse:async()=>source, prepare:openArchive,start:startReader,
 });
 try {
  assert.equal(await host.runApproved(),true);
  assert.equal(await host.runApproved(),true);
  assert.equal(opened[0],opened[1]);
  const session=host.configureSession(undefined,5000);
  while(opened.length<3) await delay(5);
  const setup=client({url:opened[2]});
  assert.equal((await setup()).status,200);
  assert.equal((await setup('save',prefs)).data.ok,true);
  assert.equal(await session,'finished');
  assert.equal((await loadPreferences(newFile,oldFile)).consent,true);
  assert.equal((await fs.readFile(oldFile,'utf8')),old);
  const revokeSession=host.configureSession(undefined,5000);
  while(opened.length<5) await delay(5);
  const revoke=client({url:opened[4]});
  assert.equal((await revoke('revoke',{})).data.ok,true);
  assert.equal(await revokeSession,'finished');
  assert.equal((await loadPreferences(newFile,oldFile)).consent,false);
  assert.equal(await host.runApproved(),false);
  assert.deepEqual(await snapshotFolders(paths),[]);
 } finally { await host.closeReader(); }
}));


test('starszy tryb tylko archiwum wymaga ponownej zgody na bieżący odczyt',async()=>isolated(async({root,source,dest,paths})=>{
 const oldFile=path.join(root,'settings-v7.json');
 const newFile=path.join(root,'settings-v10.json');
 const legacy={version:1,source,destination:dest,mode:'off',consent:true};
 await fs.writeFile(oldFile,JSON.stringify(legacy));
 assert.deepEqual(await loadPreferences(newFile,oldFile),{version:1,source,destination:dest,consent:false});
 let opened=false;
 const host=new ReaderHost({load:()=>loadPreferences(newFile,oldFile),save:p=>savePreferences(p,newFile),
  open:async()=>{opened=true;},browse:async()=>source,prepare:openArchive,start:startReader});
 assert.equal(await host.runApproved(),false);
 assert.equal(opened,false);
 assert.deepEqual(await snapshotFolders(paths),[]);
 assert.equal(JSON.parse(await fs.readFile(oldFile,'utf8')).consent,true);
}));


test('zamknięcie serwera czeka na już autoryzowany zapis mimo rozłączenia karty',async()=>isolated(async({source,paths})=>{
 await fs.writeFile(path.join(source,file(ID)),raw());
 let begin;
 let unblock;
 const started=new Promise(resolve=>{begin=resolve;});
 const gate=new Promise(resolve=>{unblock=resolve;});
 const service=await active(paths,{backup:async p=>{begin();await gate;return saveManualBackup(p);}});
 try {
  const abort=new AbortController();
  const pending=client(service)('api/backup',{}, {signal:abort.signal});
  const interrupted=assert.rejects(pending);
  await started;
  abort.abort();
  await interrupted;
  let closed=false;
  const closing=service.close().then(()=>{closed=true;});
  await delay(50);
  assert.equal(closed,false);
  unblock();
  await closing;
  assert.equal((await snapshotFolders(paths)).length,1);
 } finally { unblock(); await service.close(); }
}));

test('stary rekord indeksu nie potwierdza ochrony po uszkodzeniu jedynej kopii na miejscu',async()=>isolated(async({source,paths})=>{
 const service=await active(paths);
 try {
  const api=client(service);
  await fs.writeFile(path.join(source,file(ID)),raw());
  await indexed(api);
  const result=(await api('api/backup',{})).data.result;
  assert.equal((await api('api/list',{range:'live'})).data.items[0].backupStatus,'saved');
  const old=path.join(paths.backups,result.snapshot,'conversations',file(ID));
  await fs.writeFile(old,'Niepoprawny syntetyczny JSON');
  await indexed(api);
  assert.notEqual((await api('api/list',{range:'live'})).data.items[0].backupStatus,'saved');
  assert((await api('api/status')).data.stats.archiveError);
  assert.equal((await api('api/status')).data.stats.changedCount,1);
 } finally { await service.close(); }
}));


test('pełny pomiar uwzględnia pliki pomocnicze i pozostałości nieukończonego zapisu',async()=>isolated(async({source,paths})=>{
 const service=await active(paths);
 try {
  const api=client(service);
  await fs.writeFile(path.join(source,file(ID)),raw());
  await indexed(api);
  const snapshot=(await api('api/backup',{})).data.result.snapshot;
  const marker=Buffer.from('OK\n');
  await fs.writeFile(path.join(paths.backups,snapshot,'STATUS.txt'),marker);
  const pendingDir=await fs.mkdtemp(path.join(paths.backups,'.pending-'));
  const pending=Buffer.alloc(50000,65);
  await fs.writeFile(path.join(pendingDir,'fixture.tmp'),pending);
  const usage=(await api('api/disk')).data.disk;
  assert.equal(usage.snapshotBytes,raw().length);
  assert.equal(usage.latestBytes,raw().length+marker.length);
  assert(usage.otherBytes>=pending.length+marker.length);
  assert.equal(usage.totalBytes,usage.snapshotBytes+usage.indexBytes+usage.readerBytes+usage.otherBytes);
  assert.deepEqual(await fs.readFile(path.join(pendingDir,'fixture.tmp')),pending);
 } finally { await service.close(); }
}));

test('SDK otwiera czytnik, panel zarządzania i ustawienia bez bezpośredniego narzędzia kopii',async()=>{
 const {toolsProvider}=require(path.join(build,'toolsProvider.js'));
 const tools=await toolsProvider({});
 assert.deepEqual(tools.map(tool=>tool.name),['open_knowledge_capsule','manage_knowledge_capsule','configure_knowledge_capsule']);
 if(process.platform!=='win32')for(const tool of tools)assert.match(await tool.implementation({},{}),/targets Windows/);
});
