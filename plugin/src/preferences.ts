// SPDX-License-Identifier: GPL-3.0-or-later
import { join, isAbsolute, resolve } from 'node:path';
import { homedir } from 'node:os';
import { lstat, mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { previewPaths } from './archive';
export type Preferences={version:1;source:string;destination:string;consent:boolean};
export const defaults:Preferences={version:1,source:'',destination:'',consent:false};
export function parsePreferences(value:unknown):Preferences {
 if(!value||typeof value!=='object')throw Error('Invalid settings');
 const v=value as Record<string,unknown>;
 if(v.version!==1||typeof v.source!=='string'||typeof v.destination!=='string'||typeof v.consent!=='boolean')throw Error('Invalid settings');
 if(v.source.length>4096||v.destination.length>4096||/[\x00-\x1f]/.test(v.source+v.destination))throw Error('Invalid folder path');
 previewPaths(v.source,v.destination);
 return {version:1,source:v.source.trim(),destination:v.destination.trim(),consent:v.consent};
}
export function preferencesFile(legacy=false){const base=process.platform==='win32'?(process.env.LOCALAPPDATA&&isAbsolute(process.env.LOCALAPPDATA)?process.env.LOCALAPPDATA:join(homedir(),'AppData','Local')):join(homedir(),'.local','share');return join(base,'Knowledge-Capsule-Plugin',legacy?'settings-v7.json':'settings-v10.json');}
async function readPreferences(file:string, legacy=false):Promise<Preferences>{
 const st=await lstat(file);
 if(!st.isFile()||st.isSymbolicLink()||st.size>20000)throw Error('Unsafe settings file');
 const input=JSON.parse(await readFile(file,'utf8'));
 const prefs=parsePreferences(input);
 // The old archive-only mode did not read live chats. Review consent before
 // extending it to the active reader, while keeping the two configured paths.
 return legacy&&input.mode==='off'?{...prefs,consent:false}:prefs;
}
export async function loadPreferences(file=preferencesFile(),legacyFile=file===preferencesFile()?preferencesFile(true):undefined):Promise<Preferences>{
 try{return await readPreferences(file);}
 catch(error){
  if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
  if(legacyFile){
   try{return await readPreferences(legacyFile,true);}
   catch(legacyError){if((legacyError as NodeJS.ErrnoException).code!=='ENOENT')throw legacyError;}
  }
  return {...defaults};
 }
}
export async function savePreferences(p:Preferences,file=preferencesFile()){
 const v=parsePreferences(p);const dir=resolve(file,'..');await mkdir(dir,{recursive:true});const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe settings folder');
 try{const old=await lstat(file);if(!old.isFile()||old.isSymbolicLink())throw Error('Unsafe settings file');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
 const tmp=join(dir,'.settings-'+randomUUID()+'.tmp');try{await writeFile(tmp,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});await rename(tmp,file);}catch(e){await rm(tmp,{force:true});throw e;}
}
