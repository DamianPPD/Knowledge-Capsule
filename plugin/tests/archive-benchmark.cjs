// SPDX-License-Identifier: GPL-3.0-or-later
const {performance} = require('node:perf_hooks');
const {setTimeout:delay} = require('node:timers/promises');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {openArchive,saveManualBackup} = require(path.resolve(process.argv[2]||'dist','archive.js'));
const ms = start=>Math.round((performance.now()-start)*10)/10;
async function measure(label,count,large,retry=false,coldCount=0) {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc104-measure-')));
 try {
  const source=path.join(temp,'source');
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(temp,'destination'));
  let total=0;
  const payload='Kontrola zapisu, fikcyjne dane. ';
  for(let i=0;i<count;i++){
   const data=JSON.stringify({name:'Conversation '+i,messages:[{role:'user',content:'Synthetic'},{role:'assistant',
    content:payload.repeat(i===0&&large?Math.ceil(large/payload.length):95)}]});
   await fs.writeFile(path.join(source,i+'.conversation.json'),data);
   total+=Buffer.byteLength(data);
  }
  let fired=false;
  let attempts=0;
  let recovered=0;
  const report=retry||coldCount?event=>{
   attempts=Math.max(attempts,event.attempt);
   if(event.stage==='SOURCE_CTIME_RECOVERY'&&event.bytesMatch) recovered++;
   if(retry&&!fired&&event.stage==='STAGED_COPY'&&event.bytesMatch){
    fired=true;
    require('node:fs').writeFileSync(path.join(source,'unused.fixture'),'change the directory stamp');
   }
  }:undefined;
  const nativeOpen=fs.open,nativeLstat=fs.lstat;
  if(coldCount){
   const cold=new Set(Array.from({length:coldCount},(_,i)=>path.join(source,i+'.conversation.json')));
   const warm=new Set();
   const change=stat=>{stat.ctimeMs+=138_298_000;return stat;};
   fs.open=async(target,...args)=>{
    const handle=await nativeOpen(target,...args);
    if(cold.has(target)){
     warm.add(target);
     const stat=handle.stat.bind(handle);
     handle.stat=async()=>change(await stat());
    }
    return handle;
   };
   fs.lstat=async(target,...args)=>{
    const stat=await nativeLstat(target,...args);
    return warm.has(target)?change(stat):stat;
   };
  }
  let result,createdMs;
  try{
   const start=performance.now();
   result=await saveManualBackup(paths,report);
   createdMs=ms(start);
  } finally {fs.open=nativeOpen;fs.lstat=nativeLstat;}
  await delay(30);
  const again=performance.now();
  const duplicate=await saveManualBackup(paths);
  const identicalMs=ms(again);
  if(result.state!=='created'||duplicate.state!=='identical'||(retry&&attempts!==2)||(coldCount&&recovered!==coldCount)) throw new Error('INVALID_BENCHMARK');
  console.log(JSON.stringify({label,count,total,createdMs,identicalMs,retry,coldCount,recovered,attempts:attempts||1,peakRssKiB:process.resourceUsage().maxRSS}));
 } finally { await fs.rm(temp,{recursive:true,force:true,maxRetries:3}); }
}
(async()=>{
 for(let i=0;i<3;i++){
  await measure('64 conversations',64,0);
  await measure('64 conversations, one 24 MiB',64,24*1024*1024);
 }
 if(process.argv.includes('--ctime')){
  for(let i=0;i<3;i++) await measure('64 conversations, five cold ctime reads',64,0,false,5);
 }
 if(process.argv.includes('--retry')) await measure('64 conversations, one source retry',64,0,true);
})().catch(error=>{console.error(error);process.exitCode=1;});
