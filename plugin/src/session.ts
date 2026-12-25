// Copyright (C) 2026 DamianPPD · SPDX-License-Identifier: GPL-3.0-or-later
import { randomBytes } from 'node:crypto';
import { mkdir,lstat,open,realpath,writeFile } from 'node:fs/promises';
import { dirname,join,relative } from 'node:path';
import { preferencesFile } from './preferences';
import { digest } from './identity';

export const cardPort=42682;
export async function cardKey(archive:string,dir=dirname(preferencesFile())){
 await mkdir(dir,{recursive:true,mode:0o700});
 const folder=await lstat(dir);
 if(!folder.isDirectory()||folder.isSymbolicLink()||relative(dir,await realpath(dir)))throw Error('KEY_FOLDER');
 const namespace=digest(process.platform==='win32'?archive.toLowerCase():archive);
 const path=join(dir,'reader-'+namespace+'.key');
 try { await writeFile(path,randomBytes(32),{flag:'wx',mode:0o600}); }
 catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 const s=await lstat(path);
 if(!s.isFile()||s.nlink!==1||s.size!==32||relative(path,await realpath(path)))throw Error('KEY_INVALID');
 const f=await open(path,'r');
 try{
  const c=await f.stat();
  if(!c.isFile()||c.dev!==s.dev||c.ino!==s.ino||c.nlink!==1||c.size!==32)throw Error('KEY_CHANGED');
  const bytes=Buffer.alloc(32);
  if((await f.read(bytes,0,32,0)).bytesRead!==32)throw Error('KEY_READ');
  return {namespace,key:bytes.toString('base64')};
 }finally{await f.close();}
}
