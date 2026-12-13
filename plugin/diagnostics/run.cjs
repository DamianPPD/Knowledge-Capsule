// SPDX-License-Identifier: GPL-3.0-or-later
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const {zipReport} = require('./zip.cjs');
const {historyReport} = require('./history.cjs');
const { crc32 } = require('node:zlib');
const { inspectArchiveSource, openArchive, saveManualBackup, archiveErrorCode } = require('./archive.js');

const project = path.resolve(__dirname,'..');
const token = new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8);
const filename = 'DIAGNOSTYKA-1.0.0-'+token;

function contains(parent, child) {
 const rel = path.relative(parent,child);
 return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+path.sep));
}

async function output(name) {
 const dir = path.join(project,name);
 await fs.mkdir(dir).catch(error=>{ if (error.code !== 'EEXIST') throw error; });
 const info = await fs.lstat(dir);
 if (info.isSymbolicLink() || !info.isDirectory() || path.relative(dir,await fs.realpath(dir))) throw new Error('UNSAFE_OUTPUT');
 return dir;
}


async function main() {
 const args = process.argv.slice(2);
 if (args[0] === '--history-start' || args[0] === '--history-check') {
  return historyReport(args,{project,filename,output});
 }
 let source = path.join(os.homedir(),'.lmstudio','conversations');
 let explicitSource = false;
 let testWrite = false;
 while (args.length) {
  const arg = args.shift();
  if (arg === '--source' && !explicitSource && args.length && !args[0].startsWith('--')) {
   source = path.resolve(args.shift()); explicitSource = true;
  } else if (arg === '--test-write' && !testWrite) testWrite = true;
  else throw new Error('USAGE');
 }
 if (typeof crc32 !== 'function') throw new Error('NODE_VERSION');
 const actualProject = await fs.realpath(project);
 if (path.relative(actualProject,project)) throw new Error('UNSAFE_OUTPUT');
 const actualSource = await fs.realpath(source).catch(()=>source);
 for (const root of [source,actualSource]) {
  if (contains(root,path.join(project,'LOGI')) || contains(root,path.join(project,'WYNIKI'))) throw new Error('OUTPUT_IN_SOURCE');
 }

 const [logs,results] = await Promise.all([output('LOGI'),output('WYNIKI')]);
 const journal = await fs.open(path.join(logs,filename+'.jsonl'),'wx',0o600);
 const events = [];
 let omitted = 0;
 let writeState = 'SKIP';
 let readState = 'FAIL';
 let failure;
 let temp;
 let lastAttempt = 0;
 const report = event=>{
  if (events.length < 15000 || event.stage === 'RESULT' || event.stage === 'OBSERVATION') events.push(event);
  else omitted++;
  if (event.operation === 'diagnostic' && event.attempt !== lastAttempt && event.attempt) {
   lastAttempt = event.attempt;
   console.log('Odczyt: proba '+lastAttempt+'/3');
  }
  if (['OBSERVATION','RESULT'].includes(event.stage)) console.log(event.stage+' '+event.result);
 };
 try {
  console.log('Knowledge Capsule Plugin 1.0.0 | '+process.platform+' '+process.arch+' | '+process.version);
  console.log('Tryb odczytu: rzeczywiste rozmowy, dwie kontrole bajtow w kazdej probie.');
  readState = await inspectArchiveSource(source,report) ? 'PASS' : 'FAIL';
  if (testWrite) {
   writeState = 'FAIL';
   console.log('Tryb zapisu: tylko fikcyjne pliki, archiwum testowe w TEMP.');
   const tempRoot = await fs.realpath(os.tmpdir());
   if (contains(source,tempRoot) || contains(actualSource,tempRoot)) throw new Error('TEMP_IN_SOURCE');
   temp = await fs.mkdtemp(path.join(tempRoot,'kc-plugin-diag-'));
   const fake = path.join(temp,'fixture');
   await fs.mkdir(fake);
   for (let i=1;i<=3;i++) await fs.writeFile(path.join(fake,i+'.conversation.json'),JSON.stringify({name:'Fixture '+i,messages:[]}));
   const paths = await openArchive(fake,path.join(temp,'output'));
   const first = await saveManualBackup(paths,report);
   const second = await saveManualBackup(paths,report);
   if (first.state==='created' && second.state==='identical' && first.files===3 && second.snapshot===first.snapshot) writeState='PASS';
  }
 } catch(error) { failure=error.message === 'TEMP_IN_SOURCE' ? 'TEMP_IN_SOURCE' : archiveErrorCode(error); }
 finally {
  let tempState = temp ? 'removed' : 'unused';
  if (temp) {
   try { await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:100}); }
   catch { tempState = 'unconfirmed'; }
  }
  const summary={format:'kc-diagnostics-10.6',platform:process.platform,arch:process.arch,node:process.version,
   read:readState,write:writeState,temp:tempState,omitted,...(failure ? {failure} : {}),
   result:readState==='PASS' && (!testWrite || writeState==='PASS') && tempState!=='unconfirmed' && !failure ? 'PASS' : 'FAIL'};
  try {
   await journal.writeFile([...events,summary].map(event=>JSON.stringify(event)).join('\n')+'\n');
   const reportBytes = Buffer.from(JSON.stringify({...summary,events},null,2)+'\n');
   await fs.writeFile(path.join(results,filename+'.json'),reportBytes,{flag:'wx',mode:0o600});
   await fs.writeFile(path.join(results,filename+'.zip'),zipReport(filename+'.json',reportBytes),{flag:'wx',mode:0o600});
   console.log('WYNIK: '+summary.result+' | odczyt '+readState+' | zapis izolowany '+writeState);
   console.log('Raport: WYNIKI\\'+filename+'.zip');
   process.exitCode = summary.result === 'PASS' ? 0 : 1;
  } finally { await journal.close(); }
 }
}
main().catch(error=>{
 const safe = ['USAGE','UNSAFE_OUTPUT','OUTPUT_IN_SOURCE','NODE_VERSION'];
 console.error('FAIL '+(safe.includes(error.message) ? error.message : archiveErrorCode(error)));
 console.error('Uzycie: DIAGNOSTYKA-WINDOWS.cmd [--source "katalog rozmow"] [--test-write]');
 process.exitCode=1;
});
