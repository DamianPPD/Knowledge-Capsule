// One complete snapshot, including the original JSON bytes. Never request a chat on demand.
let snapshot,manage=false,sessionEnd,entries=[],manual=[],bytesUsed=0;
const searchCache=new Map(), byId=new Map(), manualRaw=new Map();
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ł/g,'l');
const distinct=(rows,field)=>{const seen=new Set();return rows.filter(r=>!seen.has(r[field])&&seen.add(r[field]))};
const order=(a,b)=>a.snapshot===b.snapshot?b.updated-a.updated:a.snapshot===null?-1:b.snapshot===null?1:b.snapshot.localeCompare(a.snapshot);
const resolveLegacy=id=>partial()?[]:[...new Set(entries.filter(x=>x.legacyId===id).map(x=>x.entityId))];
function partial(){return !snapshot||snapshot.bundle.skipped||snapshot.stats.sourceError||snapshot.stats.archiveError}
function raw(item){return manualRaw.get(item.id)||unpack64(snapshot.bundle.files[item.rawHash])}
function doc(item){return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw(item)))}
function textOf(item){
 if(!searchCache.has(item.rawHash)){
  const strings=[];
  const stack=[doc(item)];
  while(stack.length){const value=stack.pop();if(typeof value==='string')strings.push(value);
   else if(value&&typeof value==='object')for(const v of Object.values(value))stack.push(v)}
  searchCache.set(item.rawHash,norm(strings.join('\n')));
 }
 return searchCache.get(item.rawHash);
}
function rangeRows(b){
 if(b.range==='manual')return manual;
 if(b.range==='combined')return entries;
 if(b.range==='live')return entries.filter(x=>!x.snapshot);
 if(b.range==='archives')return entries.filter(x=>x.snapshot);
 const names=b.range==='snapshot'?[b.snapshot]:snapshot.bundle.names.slice(0,b.range==='latest'?1:b.range==='last10'?10:30);
 return entries.filter(x=>names.includes(x.snapshot));
}
function list(b,allPages=false){
 const range=rangeRows(b), needle=norm(b.q?.trim()), matches=new Map(), sizes=new Map();
 const meta=x=>metadata[x.entityId]||{};
 if(needle)for(const x of range){
  if(matches.has(x.entityId))continue;
  const m=meta(x);
  if(norm([x.title,m.customTitle,m.note,m.category].join('\n')).includes(needle)||textOf(x).includes(needle))matches.set(x.entityId,x);
 }
 const rows=distinct(range,'entityId');
 const visible=rows.filter(x=>!needle||matches.has(x.entityId));
 const byView=(v,arr)=>distinct(arr.filter(x=>v==='hidden'?meta(x).hidden:(!meta(x).hidden||b.includeHidden)&&(v!=='favorites'||meta(x).favorite)),'contentKey');
 const flags=arr=>({favorites:byView('favorites',arr).length,hidden:byView('hidden',arr).length});
 const selected=byView(b.view,visible).sort((a,b)=>b.updated-a.updated||order(a,b));
 const pos=selected.findIndex(x=>x.entityId===b.focus);
 const page=pos<0?b.page||1:Math.floor(pos/50)+1;
 for(const x of (b.range==='manual'?manual:entries))sizes.set(x.entityId,1+(sizes.get(x.entityId)||0));
 const items=(allPages?selected:selected.slice((page-1)*50,page*50)).map(x=>({...x,title:meta(x).customTitle||x.title,
  versionCount:sizes.get(x.entityId),matchVersionId:matches.get(x.entityId)?.id!==x.id?matches.get(x.entityId)?.id:undefined}));
 return {items,page,pageSize:50,total:selected.length,counts:{all:byView('all',visible).length,...flags(visible)},globalFlags:flags(rows)};
}
function detail(q){
 const base=byId.get(q.get('id'));
 if(!base)throw Error('DETAIL_UNAVAILABLE');
 const pool=base.manual?manual:entries;
 const item=q.get('content')&&pool.find(x=>x.entityId===base.entityId&&x.contentKey===q.get('content'))||base;
 const ids=new Set(pool.filter(x=>x.contentKey===base.contentKey).map(x=>x.entityId));
 const all=pool.filter(x=>ids.has(x.entityId));
 const grouped=q.get('grouped')==='1';
 const groups=new Map();
 for(const x of all){
  if(!groups.has(x.contentKey))groups.set(x.contentKey,[]);
  groups.get(x.contentKey).push(x);
 }
 const versions=grouped?[...groups.values()].map(g=>({...g.find(x=>x.id===item.id)||g[0],copies:g.length,
  titles:new Set(g.map(x=>x.title)).size,origins:new Set(g.map(x=>x.entityId)).size})):all;
 const page=Math.min(Number(q.get('page'))||1,Math.ceil(versions.length/40));
 return {detail:{item:{...item,versionCount:versions.length},document:doc(item),versions:versions.slice((page-1)*40,page*40),
  versionCount:versions.length,originalCount:all.length,versionPage:page,versionPageSize:40,grouped}};
}
function download(name,data,type='text/plain;charset=utf-8'){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([data],{type}));link.download=name;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function exportFile(b){
 const md=b.format==='md';
 const selected=b.scope==='active'?[byId.get(b.id)]:list({...(b.scope==='list'?b:{range:'combined',view:b.scope==='favorites'?'favorites':'all'}),includeHidden:b.hidden},true).items;
 const chunks=selected.map(x=>{const m=metadata[x.entityId]||{};return formatConversation(doc(x),m.customTitle||x.title,m.note||'',b.language,md)});
 download('Knowledge-Capsule.'+(md?'md':'txt'),'\uFEFF'+chunks.join('\n\n---\n\n'));
}
async function add(file){
 const answer=result=>({status:200,json:async()=>({ok:true,result,count:manual.length})});
 if(bytesUsed+file.size>128*1024*1024||manual.length>=5000)return answer('limited');
 const bytes=new Uint8Array(await file.arrayBuffer());
 try{
  const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!d||typeof d!=='object'||Array.isArray(d))return answer('invalid');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const id='kc-manual.'+hash;
  if(manualRaw.has(id))return answer('duplicate');
  const found=distinct(entries.filter(x=>x.rawHash===hash),'entityId');
  const x={...(found.length===1?found[0]:{entityId:hash,contentKey:hash,rawHash:hash,legacyId:String(d.createdAt||file.name),
    title:String(d.name||d.title||file.name),updated:Number(d.userLastMessagedAt||d.createdAt)||file.lastModified}),
    id,sourceFile:file.name,snapshot:null,manual:true,versionCount:1,backupStatus:'historical'};
  manual.push(x);manual.sort(order);manualRaw.set(id,bytes);byId.set(id,x);bytesUsed+=bytes.length;
  return answer('added');
 }catch{return answer('invalid')}
}
function original(x){const item=byId.get(x.id);download(item.sourceFile.split(/[\\/]/).pop(),raw(item),'application/json')}
const command=()=>kcText('Otwórz nową kartę z aktualnymi danymi. Wywołaj teraz open_knowledge_capsule bez argumentów.','Open a fresh tab with current data. Call open_knowledge_capsule now without arguments.');
const diskCommand=()=>kcText('Otwórz zarządzanie archiwum. Wywołaj manage_knowledge_capsule bez argumentów.','Open archive management. Call manage_knowledge_capsule without arguments.');
async function copy(value){
 try{await navigator.clipboard.writeText(value);kcToast('success',kcText('Skopiowano polecenie','Command copied'))}
 catch{window.prompt(kcText('Skopiuj i wklej w LM Studio','Copy and paste in LM Studio'),value)}
}
function banner(){
 const bar=$('cardStatus');
 if(!bar||!snapshot)return;
 const pl=uiLang==='pl';
 const label=manage?kcText('Zarządzanie · do ','Manage until ')+new Date(sessionEnd).toLocaleTimeString():kcText('Sesja zakończona · Tryb offline','Session ended · Offline');
 $('cardState').textContent=label+' · '+new Date(snapshot.bundle.at).toLocaleString(pl?'pl-PL':'en-GB');
 $('cardHint').textContent=kcText('Po nowe dane wróć do LM Studio. F5 przerwie podgląd.','Open a new tab from LM Studio for updates. F5 closes this view.');
 $('cardCopy').textContent=kcText('Kopiuj polecenie','Copy command');
 $('cardEnd').hidden=!manage;
 $('cardEnd').textContent=kcText('Zakończ zarządzanie','Finish managing');
 $('cardWarning').textContent=[partial()?kcText('Niepełny odczyt. Wczytane pliki','Partial load. Files loaded')+' · '+entries.length+' · '+kcText('pominięte w transferze','skipped during transfer')+' '+snapshot.bundle.skipped:'',
 !db?kcText('Zapis niedostępny. Pobierz szkice jako TXT.','Saving unavailable. Download drafts as TXT.'):''].filter(Boolean).join(' · ');
 if(partial()){
  $('kcProtection').textContent=kcText('Statystyki indeksu mogą obejmować pominięte pliki.','Index counts may include skipped files.');
 }
 if(!manage){
  $('kcBackup').querySelector('span').textContent=kcText('Kopie i pliki…','Backups & files…');
  $('kcBackup').disabled=false;
  $('kcBackup').title=kcText('Pokaż polecenie dla LM Studio','Show LM Studio command');
 }
}
async function diskGuide(){
 if(await kcDialog({title:kcText('Kopie i pliki','Backups and files'),
 body:kcText('Wklej to polecenie w LM Studio. W nowej karcie wybierz „Utwórz kopię” lub otwórz folder. Zakończ zarządzanie po pracy.','Paste this command in LM Studio. In the new tab choose Create backup or open a folder. Finish managing when done.'),
 detail:diskCommand(),accept:kcText('Kopiuj polecenie','Copy command')}))await copy(diskCommand());
}
function finish(){
 if(!manage)return;
 manage=false;
 void online('finish',{body:{}}).catch(()=>{});
 history.replaceState(null,'','/offline');banner();
}
async function capture(first){
 const data=await online('bundle',{body:{}});
 const {bundle}=data;
 if(!Array.isArray(bundle.items)||bundle.items.some(x=>typeof bundle.files[x.rawHash]!=='string'))throw Error('INCOMPLETE');
 const {secret}=await online('confirm',{body:{count:bundle.items.length}});
 if(first){
  manage=data.manage;
  if(manage){
   sessionEnd=data.until;
   setTimeout(finish,Math.max(0,sessionEnd-Date.now()));
   window.addEventListener('pagehide',finish,{once:true});
  }else history.replaceState(null,'','/offline');
 }
 snapshot=data;entries=bundle.items.sort(order);searchCache.clear();byId.clear();
 for(const x of [...entries,...manual])byId.set(x.id,x);
 if(first){
  try{await unlock(secret,data.legacy)}catch{db?.close();db=null}
  const reader=data.reader; const link=document.querySelector('a[href="./offline"]');
  link.onclick=e=>{e.preventDefault();download('Knowledge-Capsule-2.1.0.html',reader,'text/html;charset=utf-8')};
  $('cardEnd').onclick=finish;
  $('cardCopy').onclick=()=>copy(command());
 }
 data.legacy=null;data.reader=null;
 banner();
}
async function api(route,{body:b,signal}={}){
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const [action,qs]=route.split('?'),q=new URLSearchParams(qs);
 switch(action){
  case 'refresh':case 'progress':return {progress:{state:'ready',total:entries.length,processed:entries.length}};
  case 'status':return {disk:snapshot.disk,stats:snapshot.stats,manualCount:manual.length,metadataReady:!!db};
  case 'disk':return manage?online(route):{disk:snapshot.disk};
  case 'list':return list(b);
  case 'chat':return detail(q);
  case 'snapshots':{
   if(q.has('name'))return {exists:snapshot.bundle.names.includes(q.get('name'))};
   const names=snapshot.bundle.names.filter(x=>x.replace(/\D/g,'').includes((q.get('q')||'').replace(/\D/g,'')));
   const page=Number(q.get('page'))||1;
   return {page,total:names.length,pageSize:40,items:names.slice(40*(page-1),40*page)};
  }
  case 'manual-clear':
   for(const x of manual){byId.delete(x.id);searchCache.delete(x.rawHash)}
   manual=[];manualRaw.clear();bytesUsed=0;return {count:0};
  case 'metadata':
   if(!b)return sync();
   return {metadata:{[b.entityId]:await store.patch(b.entityId,b.patch,b.expected)}};
  case 'preferences':await store.preferences(b.key,b.value);return {};
  case 'import':return store.import(b,resolveLegacy);
  case 'conflicts':{
   if(b){await store.resolveConflict(b.key,b.id,b.choice,resolveLegacy);return {}}
   await sync();const result=store.conflicts(resolveLegacy,Number(q.get('page'))||1);
   for(const entry of result.entries)for(const t of entry.targets)t.title=entries.find(x=>x.entityId===t.id)?.title;
   return result;
  }
  case 'export-metadata':{
   await sync();
   const data=store.exportData(), ids=new Map(),records=[];
   for(const x of entries){if(ids.has(x.legacyId)&&ids.get(x.legacyId)!==x.entityId)ids.set(x.legacyId,null);else ids.set(x.legacyId,x.entityId)}
   if(!partial())for(const x of distinct(entries,'rawHash'))if(ids.get(x.legacyId)&&data.metadata[x.entityId])records.push({entity:x.entityId,legacy:x.legacyId,raw:x.rawHash,content:x.contentKey});
   return {data:{...data,offline:{records:records.slice(0,10000),truncated:records.length>10000||!!partial()}}};
  }
  case 'rebuild':case 'backup':case 'original':case 'folder':{
   if(!manage)throw Error('CONNECTION');
   try{
    const r=await online(route,{body:b});
    if(action==='backup'||action==='rebuild'){
     if(action==='rebuild')await followIndexOnline(r.progress);
     await capture(false);
     r.progress={state:'ready'};
    }
    return r;
   }catch(e){if(['NOT_AUTHORIZED','CONNECTION'].includes(e.message))finish();throw e}
  }
 }
 throw Error('INVALID_REQUEST');
}
async function followIndexOnline(p){
 while(p.state==='indexing'){await wait(300);p=(await online('progress')).progress}
 if(p.state!=='ready')throw Error('INDEX_UNAVAILABLE');
}
return {capture,api,add,original,exportFile,banner,diskGuide,download,get manage(){return manage}};
