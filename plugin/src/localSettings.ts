// SPDX-License-Identifier: GPL-3.0-or-later
import { LOG_LABEL } from './version';
import { openArchive } from './archive';
import { openLocal, pickFolder } from './launch';
import { HttpError, html, json, readJson, startLocal } from './localHttp';
import { readerErrorCode, startReader } from './localReader';
import { loadPreferences, savePreferences, parsePreferences, type Preferences } from './preferences';
import { settingsPage } from './settingsPage';

export type Services = {
 load: () => Promise<Preferences>;
 save: (prefs: Preferences) => Promise<void>;
 open: (target: string) => Promise<void>;
 browse: () => Promise<string>;
 prepare: typeof openArchive;
 start: typeof startReader;
};
const services: Services = {load:loadPreferences,save:savePreferences,open:openLocal,browse:pickFolder,prepare:openArchive,start:startReader};
const samePaths = (a: Preferences,b: Preferences) => a.source === b.source && a.destination === b.destination;
type EndReason = 'finished'|'expired'|'aborted';

export class ReaderHost {
 private reader?: {prefs: Preferences;server: Awaited<ReturnType<typeof startReader>>};
 private opening?: Promise<boolean>;
 private configuring = false;
 constructor(private readonly io: Services = services,private readonly cards=false) {}

 lastResult='';
 private async open(prefs: Preferences,signal?:AbortSignal,manage=false) {
  if(this.cards && prefs.consent){
   const paths=await this.io.prepare(prefs.source,prefs.destination);
   if(signal?.aborted)throw new HttpError(409,'CANCELLED');
   const session=await this.io.start(paths,{
    authorize:async()=>{const p=await this.io.load();return !signal?.aborted&&p.consent&&samePaths(p,prefs);},
    openFolder:this.io.open, mode:manage?'manage':'card'
   });
   let timer:ReturnType<typeof setTimeout>|undefined;
   const cancel=()=>{void session.close()};
   signal?.addEventListener('abort',cancel,{once:true});
   try{
    if(signal?.aborted)throw new HttpError(409,'CANCELLED');
    await this.io.open(session.url);
    this.lastResult=await Promise.race([session.done,new Promise<string>(resolve=>{
     timer=setTimeout(()=>resolve('expired'),manage?600000:120000);
    })]);
    return true;
   }finally{
    if(timer)clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
    await session.close();
   }
  }
  if (!prefs.consent) return false;
  if (this.reader && !samePaths(prefs,this.reader.prefs)) await this.closeReader();
  const current = this.reader ?? {prefs,server:await this.io.start(await this.io.prepare(prefs.source,prefs.destination),{
   authorize:async () => { const p = await this.io.load(); return p.consent && samePaths(prefs,p); },
   openFolder:this.io.open,
  })};
  this.reader = current;
  try { await this.io.open(current.server.url); }
  catch (error) { await this.closeReader(); throw error; }
  return true;
 }

 runApproved(signal?:AbortSignal,manage=false): Promise<boolean> {
  if(this.cards&&this.opening)throw new HttpError(409,"BUSY");
  if (this.configuring) throw new HttpError(409,'BUSY');
  this.opening ??= this.io.load().then(prefs=>this.open(prefs,signal,manage)).finally(()=>{this.opening=undefined;});
  return this.opening;
 }

 async closeReader() {
  const reader = this.reader;
  this.reader = undefined;
  await reader?.server.close();
 }

 async configureSession(signal?: AbortSignal, maxMs=10*60*1000): Promise<EndReason> {
  if (this.configuring || this.opening) throw new HttpError(409,'BUSY');
  if (signal?.aborted) return 'aborted';
  this.configuring = true;
  let finishing: EndReason | undefined;
  let locked = false;
  let listener: Awaited<ReturnType<typeof startLocal>> | undefined;
  let resolve!: (reason: EndReason) => void;
  const done = new Promise<EndReason>(finish=>{resolve=finish;});
  const end = (reason: EndReason) => {
   if (finishing) return;
   finishing = reason;
   resolve(reason);
  };
  const abort = () => end('aborted');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
   listener = await startLocal(async ({req,res,route}) => {
    if (finishing) throw new HttpError(410,'NOT_AUTHORIZED');
    if (req.method === 'GET' && route === '') { html(res,settingsPage(await this.io.load())); return; }
    if (req.method !== 'POST' || !['save','browse','revoke'].includes(route)) throw new HttpError(404,'NOT_FOUND');
    if (locked) throw new HttpError(409,'BUSY');
    locked = true;
    try {
     const data = await readJson(req);
     if (finishing || signal?.aborted) throw new HttpError(410,'NOT_AUTHORIZED');
     if (route === 'browse') { json(res,200,{ok:true,path:await this.io.browse()}); return; }
     if (route === 'revoke') {
      await this.io.save({...await this.io.load(),consent:false});
      await this.closeReader();
      res.once('finish',()=>end('finished'));
      json(res,200,{ok:true}); return;
     }
     let prefs: Preferences;
     try { prefs = parsePreferences(data); }
     catch { throw new HttpError(400,'INVALID_REQUEST'); }
     if (!prefs.consent) throw new HttpError(400,'INVALID_REQUEST');
     await this.io.prepare(prefs.source,prefs.destination);
     await this.io.save(prefs);
     let warning = false;
     try { await this.open(prefs,signal); }
     catch (error) { warning=true; console.error(LOG_LABEL, 'setup',readerErrorCode(error)); }
     res.once('finish',()=>end('finished'));
     json(res,200,{ok:true,warning});
    } finally { locked=false; }
   },readerErrorCode);
   signal?.addEventListener('abort',abort,{once:true});
   if (signal?.aborted) return 'aborted';
   timer = setTimeout(()=>end('expired'),maxMs);
   await this.io.open(listener.url);
   return await done;
  } finally {
   if (timer) clearTimeout(timer);
   signal?.removeEventListener('abort',abort);
   await listener?.close();
   this.configuring = false;
  }
 }
}
