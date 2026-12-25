// SPDX-License-Identifier: GPL-3.0-or-later
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {spawn} = require('node:child_process');
const {zipReport} = require('../diagnostics/zip.cjs');

const project = path.resolve(__dirname,'..');
const token = new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8);
const reports = [];
const suites = ['test101.cjs','test102.cjs','test103.cjs','test104.cjs','test105.cjs','history-original-json.cjs','storage.cjs','catalog.cjs','service.cjs','metadata.cjs'];
let logFile, temp, outputDirectory;
const platform = process.platform+' '+process.arch+' · Node.js '+process.version;

async function checkedOutput(name) {
 const directory = path.join(project,name);
 try { await fs.mkdir(directory); } catch (error) { if (error.code !== 'EEXIST') throw error; }
 const stat = await fs.lstat(directory);
 if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('OUTPUT_PATH_'+name);
 return directory;
}
async function log(text) {
 process.stdout.write(text);
 if (logFile) await logFile.write(text);
}
async function stage(label, command, args, cwd, time, shell = false) {
 await log('\n'+label+'\n');
 let result;
 try {
  result = await new Promise(resolve => {
   const child = spawn(command,args,{cwd,shell,stdio:['ignore','pipe','pipe'],windowsHide:true});
   let outcome;
   let writes = Promise.resolve();
   const stream = chunk => {
    process.stdout.write(chunk);
    writes = writes.then(() => logFile.write(chunk));
    // Keep an asynchronous write failure attached through the child process exit.
    void writes.catch(() => undefined);
   };
   child.stdout?.on('data',stream);
   child.stderr?.on('data',stream);
   child.once('error',error=>{ outcome=error.code || 'SPAWN_FAILED'; });
   let grace;
   function finish(result) {
    clearTimeout(timer); clearTimeout(grace);
    void writes.then(()=>resolve(result),()=>resolve('LOG_WRITE_FAILED'));
   }
   const timer = setTimeout(()=>{
    outcome='TIMEOUT';
    if (process.platform==='win32' && child.pid) {
     const tree=spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
     tree.once('error',()=>child.kill());
    } else child.kill();
    grace=setTimeout(()=>{
     child.stdout?.destroy(); child.stderr?.destroy(); child.kill();
     finish('TIMEOUT');
    },5000);
   },time);
   child.once('close',(code,signal)=>finish(outcome || (code===0 ? 'PASS' : signal || 'EXIT_'+code)));
  });
 } catch (error) { result=error.code || 'SPAWN_FAILED'; }
 reports.push(label+'  '+result);
 await log('Wynik: '+result+'\n');
 return result === 'PASS';
}
async function main() {
 if (process.argv.slice(2).some(arg=>arg!=='--offline')) throw new Error('INVALID_ARGUMENT');
 outputDirectory = await checkedOutput('WYNIKI');
 const logs = await checkedOutput('LOGI');
 logFile = await fs.open(path.join(logs,'PLUGIN-1.1.0-'+token+'.log'),'wx',0o600);
 await log('Knowledge Capsule Plugin 1.1.0 · '+platform+'\n');
 if (!await stage('[1/4] Preflight',process.execPath,['preflight.cjs','--launcher'],project,30_000)) return;
 try { require('node:sqlite'); } catch { throw new Error('NODE_SQLITE_UNAVAILABLE: use Node.js 24 LTS'); }

 temp = await fs.mkdtemp(path.join(os.tmpdir(),'kc-plugin-test-'));
 for (const name of ['package.json','package-lock.json','tsconfig.json','src']) {
  await fs.cp(path.join(project,name),path.join(temp,name),{recursive:true});
 }
 const win = process.platform==='win32';
 const offline = process.argv.includes('--offline');
 if (!await stage('[2/4] Zaleznosci',win?'npm.cmd':'npm',['ci','--include=dev','--ignore-scripts','--no-audit',
  '--no-fund',offline?'--offline':'--prefer-offline'],temp,180_000,win)) return;
 if (!await stage('[3/4] Kompilacja',process.execPath,[path.join(temp,'node_modules','typescript','bin','tsc'),'-p','tsconfig.json'],temp,60_000)) return;

 for (const [index,name] of suites.entries()) {
  await stage('[4/4 '+(index+1)+'/'+suites.length+'] '+name,process.execPath,
   [path.join(__dirname,name),path.join(temp,'dist')],temp,240_000);
 }
}
void (async()=>{
 try { await main(); }
 catch (error) { reports.push('Przygotowanie  FAIL '+error.message); }
 finally {
  if (temp) {
   try { await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:100}); }
   catch (error) { reports.push('Sprzatanie  FAIL '+(error.code || 'CLEANUP_FAILED')); }
  }
  const expected=['[1/4] Preflight','[2/4] Zaleznosci','[3/4] Kompilacja',
   ...suites.map((name,index)=>'[4/4 '+(index+1)+'/'+suites.length+'] '+name)];
  for(const stage of expected) if(!reports.some(result=>result.startsWith(stage+'  '))) reports.push(stage+'  SKIP');
  const ok = reports.length===expected.length && reports.every(result=>result.endsWith('  PASS'));
  process.exitCode = ok ? 0 : 1;
  const summary = ['Knowledge Capsule Plugin 1.1.0 · '+platform, ...reports,
   ok?'WYNIK KONCOWY: PASS':'WYNIK KONCOWY: FAIL', ''].join('\n');
  try {
   if (outputDirectory) {
    const reportName='PLUGIN-1.1.0-'+token;
    await fs.writeFile(path.join(outputDirectory,reportName+'.txt'),summary,{flag:'wx',mode:0o600});
    await fs.writeFile(path.join(outputDirectory,reportName+'.zip'),zipReport(reportName+'.txt',Buffer.from(summary)),{flag:'wx',mode:0o600});
   }
   await log('\n'+summary);
  } catch (error) { process.exitCode=1; console.error('OUTPUT_FAILED',error.code); }
  finally { if (logFile) await logFile.close(); }
 }
})();
