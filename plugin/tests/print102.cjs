// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');
const { startReader } = require(path.resolve(process.argv[2] || './build','localReader.js'));

async function run(){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kc-print-review-')); let browser,server;
 try{
  const source=path.join(root,'source'),archive=path.join(root,'archive'),backups=path.join(archive,'backups');
  await Promise.all([fs.mkdir(backups,{recursive:true}),fs.mkdir(source)]);
  const long=Array.from({length:200},(_,i)=>'marker_'+i+' '+ 'ABCDEFGHIJ'.repeat(35)+' koniec_'+i).join('\n');
  await fs.writeFile(path.join(source,'1765301000000.conversation.json'),JSON.stringify({
   createdAt:1765301000000,name:'Próba wydruku czcionek',messages:[
    {role:'user',content:'Zażółć gęślą jaźń'},
    {role:'assistant',content:'```txt\n'+long+'\n```'},
   ],
  }));
  server=await startReader({source,archive,backups},{authorize:async()=>true,openFolder:async()=>{}});
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM || undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({locale:'pl-PL'}), errors=[];
  page.on('pageerror',error=>errors.push(error.message)); await page.goto(server.url);
  await page.waitForSelector('#view h2');
  await page.evaluate(async () => {
    const current=(await api('list',{body:{range:'combined'}})).items[0];
    await api('metadata',{body:{entityId:current.entityId,patch:{customTitle:'Mój tytuł – ręczny',note:'Notatka kontrolna: łąka i źdźbło.'}}});
  });
  await page.reload(); await page.waitForSelector('#view pre');
  const results=[];
  for(const size of ['6','8','10','12','14']){
   await page.evaluate(size=>{
    document.getElementById('kcExport').open=true; document.getElementById('printSize').value=size;
    document.getElementById('printSize').dispatchEvent(new Event('change'));
   },size);
   const css=await page.evaluate(()=>{
    const pre=document.querySelector('#view pre');
    return {textLength:pre.textContent.length,scrollWidth:pre.scrollWidth,clientWidth:pre.clientWidth};
   });
   const pdf=await page.pdf({printBackground:true});
   const extracted=spawnSync('pdftotext',['-layout','-','-'],{input:pdf,encoding:'utf8'});
   if(extracted.status!==0) throw Error(extracted.stderr||String(extracted.status));
   const text=extracted.stdout;
   if (process.env.KC_REVIEW_PRINT_TEXT) await fs.writeFile(path.join(process.env.KC_REVIEW_PRINT_TEXT,'review-print-'+size+'.txt'),text);
   const compact=text.replace(/\s+/gu,'');
   const missing=Array.from({length:200},(_,i)=>i).filter(i=>!new RegExp('marker_'+i+'(?!\\d)').test(compact)||!new RegExp('koniec_'+i+'(?!\\d)').test(compact));
   results.push({size,pages:(text.match(/\f/g)||[]).length,unicode:/Zażółć gęślą jaźń/.test(text),title:/Mój tytuł – ręczny/.test(text),
    note:/łąka i źdźbło/.test(text),missing,
    codeComplete:compact.includes(long.replace(/\s+/gu,'')),
    unwanted:/Utwórz kopię|Zapis i drukowanie|Drukuj \/ PDF|Wszystkie dostępne rozmowy/.test(text), css,
   });
  }
  console.log(JSON.stringify({results,errors},null,2));
  assert.deepEqual(errors,[]);
  for (const result of results) {
   assert(result.pages>1);
   assert(result.unicode && result.title && result.note && !result.unwanted);
   assert.deepEqual(result.missing,[], 'code line markers missing at size '+result.size);
   assert(result.codeComplete, 'code text missing at size '+result.size);
  }
 }finally{
  await browser?.close();
  await server?.close();
  await fs.rm(root,{recursive:true,force:true});
 }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
