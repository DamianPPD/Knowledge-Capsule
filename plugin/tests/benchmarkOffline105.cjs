// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM||undefined,args:['--no-sandbox','--enable-precise-memory-info']});
 try{
  for(const copies of [32,300,1000,5000]){
   const page=await browser.newPage({viewport:{width:1366,height:768},offline:true});
   try{
    await page.goto(pathToFileURL(path.resolve(__dirname,'../reader.html')).href);
    const result=await page.evaluate(async copies=>{
     const files=[];
     const payloads=Array.from({length:16},(_,i)=>JSON.stringify({createdAt:1760000000000+i,name:'Synthetic '+i,
      messages:[{role:'user',content:'Fikcyjny pomiar '+i+' kontrola '+('test archiwum '.repeat(100))}]}));
     for(let c=0;c<copies;c++){
      const date=new Date(Date.UTC(2005,0,1)+86400000*c).toISOString().slice(0,10)+'_11-10-00';
      for(const [i,payload] of payloads.entries()){
       const name=(1760000000000+i)+'.conversation.json',file=new File([payload],name,{type:'application/json'});
       Object.defineProperty(file,'webkitRelativePath',{value:'backups/'+date+'/conversations/'+name});
       files.push(file);
      }
     }
     const makeFilesMs=performance.now();
     await document.getElementById('archiveDir').onchange({target:{files,value:''}});
     const openedMs=performance.now()-makeFilesMs;
     const search=document.getElementById('search'),start=performance.now();
     search.value='kontrola';search.dispatchEvent(new Event('input'));
     return {copies,files:files.length,rows:document.querySelectorAll('#list .chatitem').length,openedMs,searchMs:performance.now()-start,
      heapBytes:performance.memory?.usedJSHeapSize??null};
    },copies);
    assert.equal(result.rows,16);
    console.log(JSON.stringify(result));
   }finally{await page.close();}
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
