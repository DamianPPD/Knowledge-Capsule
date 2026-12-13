// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {setTimeout: delay} = require('node:timers/promises');
const build = path.resolve(process.argv[2] || 'dist');
const {openArchive,listSnapshots} = require(path.join(build,'archive.js'));
const {startReader} = require(path.join(build,'localReader.js'));

const dates = ['2020-12-10_10-10-10','2020-12-11_10-10-10'];
const start = 1765301000000;
const file = id => (start+id)+'.conversation.json';
function chat(id,name,text,answer='Odpowiedź: żywność, łódź, różne znaki.\n\n```js\nconsole.log("Płomień");\n```') {
 return {conversationId:'fikcyjny-id-'+id,createdAt:start+id,...(name===null?{}:{name}),messages:[
  {versions:[{type:'singleStep',role:'user',content:[{type:'text',text}]}],currentlySelected:0},
  {versions:[{type:'multiStep',role:'assistant',steps:[{type:'contentBlock',content:[{type:'text',text:answer}]}]}],currentlySelected:0},
 ]};
}
async function fixture(t) {
 const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc102-fixture-')));
 const services = new Set();
 t.after(async()=>{
  for (const service of services) await service.close();
  await fs.rm(temp,{force:true,recursive:true,maxRetries:3,retryDelay:50});
 });
 const source = path.join(temp,'source'); await fs.mkdir(source);
 const paths = await openArchive(source,path.join(temp,'archive'));
 async function put(date,id,document) {
  const root = date ? path.join(paths.backups,date,'conversations') : paths.source;
  await fs.mkdir(root,{recursive:true});
  await fs.writeFile(path.join(root,file(id)),JSON.stringify(document,null,2)+'\n');
 }
 async function startService() {
  const service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{}});
  services.add(service);
  const api=async(route,body)=>{
   const headers={'X-KC-Request':'1',...(body===undefined?{}:{'Content-Type':'application/json',Origin:service.origin})};
   const response=await fetch(new URL('api/'+route,service.url),{headers,...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
   const data=await response.json();
   if (!data.ok) throw new Error(data.code);
   return data;
  };
  return {api,service};
 }
 return {paths,put,startService};
}
async function index(api,route='refresh') {
 let {progress}=await api(route,{});
 for(let i=0;i<200 && progress.state==='indexing';i++) {
  await delay(25);
  ({progress}=await api('progress'));
 }
 assert.equal(progress.state,'ready');
 return (await api('status')).stats;
}
const current = (api,range,q='',view='all',snapshot) => api('list',{range,q,view,...(snapshot?{snapshot}:{})});
const detail = async (api,item,grouped='1') => (await api('chat?'+new URLSearchParams({id:item.id,grouped}))).detail;
const decoyNote = 'Fikcyjna notatka niezależnej rozmowy';
test('one entity retains title, notes, flags and a content-bound mark across ranges, restart, rebuild and backup',async t=>{
 const {paths,put,startService}=await fixture(t);
 const older=chat(1,'Tytuł sprzed rozszerzenia','Dawny fragment');
 const first=chat(1,'Tytuł historyczny','Początek wspólny fragment koniec');
 const renamed={...first,name:'Tytuł LM po zmianie'};
 await put(dates[0],1,older);
 await put(dates[1],1,first);
 await put(null,1,renamed);
 await put(null,2,chat(2,null,'Przyjazny tytuł z pytania o źródło'));
 await put(dates[0],3,chat(3,'Tylko w archiwum','Wiedza z kopii'));
 await put(null,5,chat(5,first.name,'Odległy temat bez związku'));
 const oldBytes=await fs.readFile(path.join(paths.backups,dates[1],'conversations',file(1)));
 let {api,service}=await startService();
 const stats=await index(api);
 assert.deepEqual([stats.liveCount,stats.archiveChats,stats.combinedChats,stats.snapshotCount],[3,2,4,2]);
 assert.equal((await current(api,'live','Przyjazny')).items[0].title,'Przyjazny tytuł z pytania o źródło');
 const original=(await current(api,'last10','wspólny fragment')).items[0];
 const fields={
  customTitle:'Moja wiedza',note:'Notatka ze znakiem ż',favorite:true,hidden:false,category:'Projekty',
  marks:[{mi:0,start:9,text:'wspólny fragment',before:'Początek ',after:' koniec',color:'mint',version:original.contentKey}],
 };
 await api('metadata',{entityId:original.entityId,patch:fields});
 for (const range of ['combined','archives','last10','last30','latest','live','snapshot']) {
  const list=await current(api,range,'Moja wiedza','favorites',range==='snapshot'?dates[1]:undefined);
  assert.equal(list.items.length,1,range);
  assert.equal(list.items[0].entityId,original.entityId);
  assert.equal(list.items[0].title,fields.customTitle);
  const {metadata}=await api('metadata');
  assert.deepEqual(metadata[original.entityId],fields);
 }
 const history=await detail(api,(await current(api,'combined','Moja wiedza')).items[0]);
 assert.equal(history.versionCount,2);
 const same=history.versions.find(version=>version.contentKey===original.contentKey);
 assert.equal(same.copies,2); assert.equal(same.titles,2);
 assert.equal((await detail(api,original,'0')).versionCount,3);
 const port=service.origin;
 await service.close();
 ({api,service}=await startService());
 assert.notEqual(service.origin,port);
 await index(api);
 await index(api,'rebuild');
 assert.deepEqual((await api('metadata')).metadata[original.entityId],fields);
 const backup=await api('backup',{});
 assert.equal(backup.result.state,'created'); assert.equal(backup.result.files,3);
 assert.deepEqual(await fs.readFile(path.join(paths.backups,dates[1],'conversations',file(1))),oldBytes);
 assert.deepEqual((await api('metadata')).metadata[original.entityId],fields);
 assert.equal((await api('backup',{})).result.state,'identical');
 const unmarked=(await current(api,'combined','Tylko w archiwum')).items[0];
 await api('metadata',{entityId:unmarked.entityId,patch:{favorite:true,hidden:true}});
 assert.equal((await current(api,'combined','','hidden')).items[0].entityId,unmarked.entityId);
 assert.equal((await current(api,'live','','hidden')).globalFlags.hidden,1);
});

test('grouped identical content exposes original identities; edits and import conflicts keep independent notes',async t=>{
 const {put,startService}=await fixture(t);
 await put(dates[0],1,chat(1,'Id A','Wspólna treść'));
 await put(dates[0],2,chat(2,'Id B','Wspólna treść'));
 await put(null,1,chat(1,'Id A','Wspólna treść'));
 await put(null,2,chat(2,'Id B','Wspólna treść'));
 const {api}=await startService(); await index(api);
 const list=await current(api,'combined');
 assert.equal(list.items.length,1);
 const originals=await detail(api,list.items[0],'0');
 assert.equal(new Set(originals.versions.map(row=>row.entityId)).size,2);
 const a=originals.versions.find(row=>row.title==='Id A');
 const b=originals.versions.find(row=>row.title==='Id B');
 await api('metadata',{entityId:a.entityId,patch:{note:'Pierwszy tekst'}});
 await api('metadata',{entityId:b.entityId,patch:{note:decoyNote,favorite:true}});
 assert.equal((await current(api,'combined',decoyNote,'favorites')).items[0].entityId,b.entityId);
 const imported=await api('import',{format:'kapsula-wiedzy-10',metadata:{[a.entityId]:{note:'Tekst importowany'}}});
 assert.equal(imported.unresolved,1);
 const entry=(await api('conflicts')).entries[0];
 assert.equal(entry.targets[0].current.note,'Pierwszy tekst');
 await api('conflicts',{key:entry.key,id:a.entityId,choice:'merge'});
 const {metadata,legacyCount}=await api('metadata');
 assert.equal(legacyCount,0);
 assert.equal(metadata[a.entityId].note,'Pierwszy tekst\n\nTekst importowany');
 assert.equal(metadata[b.entityId].note,decoyNote);
 await put(null,2,chat(2,'Id B','Odrębne rozwinięcie rozmowy B'));
 await index(api);
 const entryA=(await current(api,'combined','Pierwszy tekst')).items[0];
 assert((await detail(api,entryA,'0')).versions.every(version=>version.entityId===a.entityId));
});

test('scoped TXT and Markdown stream notes, Unicode and code; hidden and local download authorization work',async t=>{
 const {paths,put,startService}=await fixture(t);
 await put(null,1,chat(1,'Znaki','Żółć przy Wiśle'));
 await put(null,2,chat(2,'Treść ukryta','Tajny test fikcyjny'));
 await put(dates[0],3,chat(3,'Archiwalna','Zachowana wyłącznie w kopii'));
 const {api,service}=await startService(); await index(api);
 const row=(await current(api,'live','Żółć')).items[0];
 const hidden=(await current(api,'live','Tajny')).items[0];
 await api('metadata',{entityId:row.entityId,patch:{favorite:true,customTitle:'Mój tytuł',note:'Czytelna notatka'}});
 await api('metadata',{entityId:hidden.entityId,patch:{favorite:true,hidden:true}});
 async function ticket(scope, hiddenSetting=false, more={}) {
  const {ticket}=await api('prepare-export',{scope,hidden:hiddenSetting,language:'pl',format:'md',range:'live',...more});
  return new URL('download?ticket='+ticket,service.url);
 }
 const primary=await ticket('library');
 const denied=await fetch(primary,{headers:{'Sec-Fetch-Site':'cross-site'}});
 assert.equal(denied.status,403);
 const response=await fetch(primary);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-disposition'),/\.md/);
 const plain=await response.text();
 assert.match(plain,/# Mój tytuł/);
 assert.match(plain,/Czytelna notatka/);
 assert.match(plain,/Płomień/);
 assert.match(plain,/Żółć przy Wiśle/);
 assert.match(plain,/Zachowana wyłącznie w kopii/);
 assert.doesNotMatch(plain,/Tajny test/);
 assert.equal((await fetch(primary)).status,404);
 assert.match(await (await fetch(await ticket('favorites',true))).text(),/Tajny test/);
 const results=await (await fetch(await ticket('list',false,{view:'favorites',q:'Żółć',format:'txt'}))).text();
 assert.match(results,/Użytkownik/); assert.doesNotMatch(results,/wyłącznie w kopii/);
 const active=await (await fetch(await ticket('active',false,{id:row.id}))).text();
 assert.match(active,/Czytelna notatka/); assert.doesNotMatch(active,/Tajny test/);
 assert.equal((await listSnapshots(paths)).length,1);
});

test('stale tab edits do not replace newer notes or highlights from another tab',async t=>{
 const {put,startService}=await fixture(t);
 await put(null,1,chat(1,'Odczyt w dwóch kartach','Stabilny fragment'));
 const {api}=await startService();
 await index(api);
 const row=(await current(api,'combined')).items[0];
 const owned={mi:0,start:0,text:'Stabilny',before:'',after:' fragment',color:'pink',version:row.contentKey};
 const legacy={mi:0,start:2,text:'Fikcja',before:'',after:' po',color:'yellow'};
 await api('metadata',{entityId:row.entityId,patch:{note:'Wcześniejsza',marks:[legacy]}});
 await api('metadata',{entityId:row.entityId,patch:{marks:[legacy,owned],note:'Nowsza'},expected:{marks:[legacy],note:'Wcześniejsza'}});
 await assert.rejects(api('metadata',{entityId:row.entityId,patch:{marks:[],note:'Stara niezapisana'},
   expected:{marks:[legacy],note:'Wcześniejsza'}}),/METADATA_CHANGED/);
 assert.deepEqual((await api('metadata')).metadata[row.entityId],{marks:[legacy,owned],note:'Nowsza'});
});
