// SPDX-License-Identifier: GPL-3.0-or-later
const fs=require('node:fs/promises');
const {constants}=require('node:fs');
const path=require('node:path');
const {createHash,createHmac,randomBytes}=require('node:crypto');
const {zipReport}=require('./zip.cjs');

const DATE=/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;
const HEX=/^[a-f0-9]{64}$/;
const FORMAT='kc-history-10.5';
const alias=(salt,value)=>createHmac('sha256',Buffer.from(salt,'hex')).update(value).digest('hex');
function contains(root, target) {
 const rel=path.relative(root,target);
 return !path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep);
}
const fields=['dev','ino','mode','nlink','size','birthtimeMs','mtimeMs','ctimeMs'];
const flags=constants.O_RDONLY | (constants.O_NOFOLLOW??0) | (constants.O_NONBLOCK??0);
const recoveryBudgetMs=5000;

class HistoryChange extends Error {
 constructor(stage,target,fields) {
  super('HISTORY_CHANGED');
  this.stage=stage;this.target=target;this.fields=fields;
 }
 get ctimeOnly() { return this.fields.length===1 && this.fields[0]==='ctimeMs'; }
}
function compare(expected,current,stage,target,{onlyCtime=false}={}) {
 const changes=fields.filter(field=>expected[field]!==current[field]);
 if(changes.length && !(onlyCtime && changes.length===1 && changes[0]==='ctimeMs')) throw new HistoryChange(stage,target,changes);
}
function requireType(stat,directory) {
 if(stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) throw new Error('UNSAFE_HISTORY_PATH');
}
async function checked(target,directory,expected,stage='PATH_CHECK',options) {
 const first=await fs.lstat(target);
 requireType(first,directory);
 if(path.relative(target,await fs.realpath(target))) throw new Error('UNSAFE_HISTORY_PATH');
 const second=await fs.lstat(target);
 requireType(second,directory);
 compare(expected??first,first,stage,target,options);
 compare(expected??first,second,stage,target,options);
 return second;
}

async function readHash(target,before,options) {
 await checked(target,false,before,'PATH_BEFORE_OPEN',options);
 const handle=await fs.open(target,flags);
 try {
  const opened=await handle.stat();
  requireType(opened,false);
  compare(before,opened,'HANDLE_BEFORE_READ',target,options);
  await checked(target,false,before,'PATH_BEFORE_READ',options);
  const digest=createHash('sha256');
  let length=0;
  for await(const data of handle.createReadStream({autoClose:false})) {digest.update(data);length+=data.length;}
  const hash=digest.digest('hex');
  const after=await handle.stat();
  requireType(after,false);
  if(length!==before.size) throw new HistoryChange('STREAM_SIZE',target,['size']);
  try {
   compare(before,after,'HANDLE_AFTER_READ',target,options);
   await checked(target,false,before,'PATH_AFTER_READ',options);
  } catch(error) {
   if(error instanceof HistoryChange && error.ctimeOnly) error.hash=hash;
   throw error;
  }
  return hash;
 } finally {await handle.close();}
}

async function recoverFile(target,before,error,context,knownHash) {
 if(!(error instanceof HistoryChange) || !error.ctimeOnly || context.recoveryMs>=recoveryBudgetMs) throw error;
 const started=performance.now();
 context.recoveryStage=error.stage;
 const onlyCtime={onlyCtime:true};
 function checkBudget() {
  if(performance.now()-started+context.recoveryMs>=recoveryBudgetMs) throw new HistoryChange('RECOVERY_BUDGET',target,['ctimeMs']);
 }
 try {
  const initialHash=knownHash??await readHash(target,before,onlyCtime);
  checkBudget();
  const fresh=await checked(target,false,before,'RECOVERY_PATH',onlyCtime);
  const verifiedHash=await readHash(target,fresh);
  await checked(target,false,fresh,'RECOVERY_FINAL');
  if(verifiedHash!==initialHash) {
   throw new HistoryChange('RECOVERY_BYTES',target,['sha256']);
  }
  checkBudget();
  context.recovered++;
  return {before:fresh,hash:verifiedHash,recovered:true};
 } finally {
  context.recoveryMs+=performance.now()-started;
 }
}

async function hashFile(target,context) {
 const before=await fs.lstat(target);
 requireType(before,false);
 let hash;
 try {
  hash=await readHash(target,before);
  await checked(target,false,before,'PATH_AFTER_CLOSE');
  return {before,hash,recovered:false};
 } catch(error) {
  return recoverFile(target,before,error,context,hash??(error instanceof HistoryChange?error.hash:undefined));
 }
}

async function manifest(root,salt,context) {
 const rootStat=await checked(root,true);
 const entries={};
 const observedFiles=[];
 const observedDirectories=[];
 async function walk(dir,rootOnly=false) {
  const before=await checked(dir,true);
  observedDirectories.push({dir,before});
  for(const entry of await fs.readdir(dir,{withFileTypes:true})) {
   if(rootOnly && !DATE.test(entry.name)) continue;
   const target=path.join(dir,entry.name);
   if(entry.isSymbolicLink() || (!entry.isDirectory() && (!entry.isFile() || rootOnly))) throw new Error('UNSAFE_HISTORY_PATH');
   if(entry.isDirectory()) await walk(target);
   else {
    const relative=path.relative(root,target).split(path.sep).join('/');
    const observed=await hashFile(target,context);
    observedFiles.push({target,...observed});
    entries[alias(salt,relative)]=observed.hash;
    context.filesChecked++;
   }
  }
  await checked(dir,true,before,'DIRECTORY_AFTER_WALK');
 }
 await walk(root,true);
 for(const file of observedFiles) {
  try {await checked(file.target,false,file.before,'INVENTORY_FILE');}
  catch(error){
   if(file.recovered) throw error;
   await recoverFile(file.target,file.before,error,context,file.hash);
  }
 }
 for(const {dir,before} of observedDirectories) await checked(dir,true,before,'INVENTORY_DIRECTORY');
 await checked(root,true,rootStat,'INVENTORY_ROOT');
 return {format:FORMAT,salt,root:alias(salt,rootStat.dev+'/'+rootStat.ino),entries};
}

function validManifest(previous) {
 if(previous?.format!==FORMAT || !HEX.test(previous.salt) || !HEX.test(previous.root) ||
   !previous.entries || typeof previous.entries!=='object' || Array.isArray(previous.entries) ||
   Object.entries(previous.entries).some(([key,hash])=>!HEX.test(key)||!HEX.test(hash))) throw new Error('INVALID_MANIFEST');
 return previous;
}

async function historyReport(args,{project,filename,output}) {
 const checking=args[0]==='--history-check';
 if(args.length!==(checking?3:2)) throw new Error('USAGE');
 const input=path.resolve(args[1]);
 const root=await fs.realpath(input).catch(()=>input);
 if (path.basename(root).toLowerCase()!=='backups' ||
   [input,root].some(source=>contains(source,path.join(project,'WYNIKI')) || contains(source,path.join(project,'LOGI')))) throw new Error('UNSAFE_OUTPUT');
 const outputRoot=await output('WYNIKI'),logs=await output('LOGI');
 const report={format:FORMAT,platform:process.platform,node:process.version,mode:checking?'compare':'baseline',result:'FAIL'};
 const prefix=filename+'-ARCHIWUM';
 const context={filesChecked:0,recovered:0,recoveryMs:0};
 const reportKey=randomBytes(32).toString('hex');
 try {
  console.log('Odczyt archiwum: '+(checking?'porownanie poprzednich plikow':'tworzenie lokalnego manifestu SHA-256'));
  await checked(input,true);
  const previous=checking ? validManifest(JSON.parse(await fs.readFile(path.resolve(args[2]),'utf8'))) : null;
  const current=await manifest(root,previous?.salt??randomBytes(32).toString('hex'),context);
  if(previous && current.root!==previous.root) throw new Error('HISTORY_ROOT_CHANGED');
  const now=Object.keys(current.entries);
  if(previous) {
   const before=Object.keys(previous.entries);
   report.previous=before.length;
   report.missing=before.filter(id=>!Object.hasOwn(current.entries,id)).length;
   report.changed=before.filter(id=>Object.hasOwn(current.entries,id)&&current.entries[id]!==previous.entries[id]).length;
   report.newFiles=now.filter(id=>!Object.hasOwn(previous.entries,id)).length;
   report.result=report.changed||report.missing?'FAIL':'PASS';
  } else {
   report.previous=now.length;
   await fs.writeFile(path.join(outputRoot,prefix+'.manifest.json'),JSON.stringify(current),{flag:'wx',mode:0o600});
   console.log('Manifest lokalny: WYNIKI\\'+prefix+'.manifest.json');
   report.result='PASS';
  }
 } catch(error) {
  report.code=['UNSAFE_HISTORY_PATH','HISTORY_CHANGED','HISTORY_ROOT_CHANGED','INVALID_MANIFEST'].includes(error.message)?error.message:
   ['ENOENT','EACCES','EPERM','EBUSY','EIO'].includes(error.code)?error.code:'HISTORY_READ_FAILED';
  if(error instanceof HistoryChange) report.change={stage:error.stage,fields:error.fields,file:alias(reportKey,path.relative(root,error.target))};
 }
 report.filesChecked=context.filesChecked;
 report.ctimeRecoveries=context.recovered;
 if(context.recoveryStage) report.ctimeStage=context.recoveryStage;
 const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
 await fs.writeFile(path.join(logs,prefix+'.json'),bytes,{flag:'wx',mode:0o600});
 await fs.writeFile(path.join(outputRoot,prefix+'.zip'),zipReport(prefix+'.json',bytes),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
 console.log('WYNIK: '+report.result);
 process.exitCode=report.result==='PASS'?0:1;
}

module.exports={historyReport};
