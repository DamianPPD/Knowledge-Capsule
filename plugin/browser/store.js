// Browser store. Only annotations and settings enter IndexedDB.
// WebCrypto runs outside IDB transactions. Compare the encrypted revision
// inside the write transaction, then recheck the expected fields on retry.
const enc=s=>new TextEncoder().encode(s);
const unpack64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
let db,key,namespace,seed,tail=Promise.resolve(),version=0;
const store=new Store();
store.state={data:empty()};
function request(write,prior,next){
 return new Promise((ok,fail)=>{
  const t=db.transaction('private',write?'readwrite':'readonly',{durability:'strict'});
  const os=t.objectStore('private'), q=os.get(namespace);
  let result;
  q.onsuccess=()=>{
   if(!write){result=q.result;return}
   result=q.result?.rev===prior;
   if(result)os.put(next,namespace);
  };
  t.oncomplete=()=>ok(result);
  t.onabort=()=>fail(Error('METADATA_UNAVAILABLE'));
 });
}
async function readStore(){
 if(!db)throw Error('METADATA_UNAVAILABLE');
 const row=await request(false);
 if(!row){
  if(version)throw Error('METADATA_CHANGED');
  return {data:structuredClone(seed),rev:undefined};
 }
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:enc(namespace)},key,row.data);
 const data=parseData(JSON.parse(new TextDecoder().decode(plain)),true);
 version=row.rev;
 return {data,rev:row.rev};
}
function ordered(fn){
 const promise=tail.then(fn);
 tail=promise.catch(()=>{});
 return promise;
}
store.update=fn=>ordered(async()=>{
 for(let attempt=0;attempt<5;attempt++){
  const {data,rev}=await readStore();
  const result=fn(data),raw=enc(JSON.stringify(data));
  if(raw.length>MAX_FILE_BYTES)throw Error('METADATA_TOO_LARGE');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc(namespace)},key,raw);
  const next={rev:crypto.randomUUID(),data:body,iv};
  if(await request(true,rev,next)){
   version=next.rev;store.state.data=data;return result;
  }
 }
 throw Error('METADATA_BUSY');
});
async function sync(){
 return ordered(async()=>{store.state.data=(await readStore()).data;return store.snapshot()});
}
async function unlock(secret,legacy){
 if(!secret||!legacy)throw Error('METADATA_UNAVAILABLE');
 namespace=secret.namespace;
 const bytes=unpack64(secret.key);
 try{key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])}finally{bytes.fill(0)}
 seed=parseData(legacy,true);
 db=await new Promise((ok,fail)=>{
  const q=indexedDB.open('Knowledge-Capsule-1',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('private');
  q.onsuccess=()=>ok(q.result);
  q.onerror=q.onblocked=()=>fail(Error('METADATA_UNAVAILABLE'));
 });
 db.onclose=db.onversionchange=()=>{db?.close();db=null;banner()};
 await sync();
 if(!version)await store.update(()=>{});
 if(!partial())await store.reconcile(resolveLegacy);
}
