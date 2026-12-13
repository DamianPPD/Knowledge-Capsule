// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');
const build=path.resolve(process.argv[2] || 'dist');
const shots=path.resolve(process.argv[3] || path.join('docs','podglady'));
const {openArchive,saveManualBackup}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));

async function main() {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc104-shots-')));
 let browser,service;
 try {
  const source=path.join(temp,'Rozmowy-fikcyjne'), base=1777000000000;
  const date='2026-04-22_18-43-12';
  const title='Plan odtworzenia biblioteki offline';
  const mask=Buffer.from(JSON.stringify({createdAt:base,assistantLastMessagedAt:base+100000,name:title,messages:[
   {role:'user',content:'Jak zachować najważniejsze rozmowy i sprawdzić możliwość ich odtworzenia?'},
   {role:'assistant',model:'GPT-OSS-20B',content:
    '## Co warto zachować\n\nKopia powinna zawierać pełne pliki rozmów i osobny eksport notatek. Dzięki temu możesz odtworzyć źródła, zachowane wersje oraz własne oznaczenia.\n\n'+
    '1. Zapisz aktualną bibliotekę w archiwum.\n2. Wyeksportuj notatki i ustawienia w formacie JSON.\n3. Otwórz kopię w czytniku offline i sprawdź kilka rozmów.\n\n'+
    '> Wykonuj próbę na fikcyjnych danych przed przeniesieniem właściwej biblioteki.'},
   {role:'user',content:'Które pliki trzeba przenieść na zapasowy dysk?'},
   {role:'assistant',model:'GPT-OSS-20B',content:'Zachowaj katalog **backups** oraz plik metadanych czytnika. Indeks można odtworzyć z plików biblioteki.'}
  ]}));
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(temp,'Kapsula-fixture'));
  const older=path.join(paths.backups,date,'conversations');
  await fs.mkdir(older,{recursive:true});
  for(let i=0;i<61;i++){
   const name=(base+i)+'.conversation.json';
   const label=['Porównanie kopii na dwóch dyskach','Lista dokumentów do przeglądu','Próba importu plików JSON','Notatki z katalogowania','Dokumentacja uruchomienia lokalnego'][i%5];
   const raw=Buffer.from(JSON.stringify({createdAt:base+i,name:label+' · '+String(i).padStart(2,'0'),messages:[
     {role:'user',content:'Fikcyjne pytanie nr '+i},{role:'assistant',model:'GPT-OSS-20B',content:'Wynik kontroli na fikcyjnych danych.'}]}));
   if(i!==59) await fs.writeFile(path.join(source,name),i===0?mask:raw);
   if(i<59) await fs.writeFile(path.join(older,name),i===0?mask:raw);
  }
  let fail=false;
  service=await startReader(paths,{
   authorize:async()=>true,openFolder:async()=>{},backup:async(paths,report)=>{
    if(fail) throw new Error('SOURCE_CHANGED_DURING_READ');
    return await saveManualBackup(paths,report);
   },
  });
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM||undefined,args:[
   '--no-sandbox','--disable-dev-shm-usage','--enable-experimental-web-platform-features','--enable-blink-features=CustomizableSelect',
  ]});
  const page=await browser.newPage({locale:'pl-PL',viewport:{width:1920,height:1080},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(service.url);
  const wait=()=>page.waitForFunction(()=>document.querySelector('#list').getAttribute('aria-busy')==='false');
  await wait();
  await page.locator('#search').fill(title);
  await page.locator('#list .chatselect').filter({hasText:title}).click();
  await page.locator('#view .role').filter({hasText:'GPT-OSS-20B'}).first().waitFor();
  await page.locator('#search').press('Escape');
  await wait();
  await page.evaluate(async()=>{
   const result=await api('list',{body:{range:'combined'}});
   await api('metadata',{body:{entityId:result.items[0].entityId,patch:{favorite:true,note:'Fikcyjna notatka do ilustracji.'}}});
  });
  await page.reload();await wait();
  await page.locator('#view .role').first().waitFor();
  const shot=async(name,selector)=>{
   const config={path:path.join(shots,name+'.png'),animations:'disabled'};
   if(selector) await page.locator(selector).screenshot(config);
   else await page.screenshot(config);
  };
  await fs.mkdir(shots,{recursive:true});
  const dashboard='[data-theme=""]';
  for(const [theme,name] of [['','01-grafit'],['light','02-jasny'],['navy','03-granat'],['amoled','04-amoled']]){
   await page.locator('[data-theme="'+theme+'"]').click();
   await shot(name);
  }
  await page.locator(dashboard).click();
  await shot('05-gorny-pasek','body>header');
  await shot('06-druk-pdf','.kc-print-tools');
  await shot('07-archiwizacja','.kc-backup');
  const label=page.locator('label[for=snapshot]');
  assert.equal(await label.innerText(),'Źródło rozmów i kopii zapasowych');
  assert(await page.evaluate(()=>CSS.supports('appearance:base-select')&&CSS.supports('selector(::picker(select))')));
  await page.locator('#snapshot').click();
  await page.locator('#snapshot:open').waitFor();
  await shot('08-zrodla-rozmow');
  await page.keyboard.press('Escape');
  await shot('09-filtry','#kcSidebar .chatnav');
  const counts=await page.evaluate(()=>{
   const result=[];
   for(const n of [0,36,628,9283]){
    for(const id of ['countAll','countFav','countHidden']) document.getElementById(id).textContent=String(n);
    const buttons=[...document.querySelectorAll('#kcSidebar .chatnav button')];
    result.push(buttons.map(el=>{
     const b=el.getBoundingClientRect(), number=el.querySelector('b').getBoundingClientRect();
     return {width:b.width,height:b.height,numberY:number.top-b.top,fits:number.left>=b.left&&number.right<=b.right};
    }));
   }
   updateFilters();
   return result;
  });
  for(const sizes of counts){
   assert(sizes.every(size=>size.fits));
   for(const key of ['width','height','numberY']) assert(Math.max(...sizes.map(x=>x[key]))-Math.min(...sizes.map(x=>x[key]))<1);
  }
  await page.setViewportSize({width:2560,height:1440});
  const panels=['#kcManual','#kcExport','#kcArchiveDetails','#kcMetaPanel'];
  const headings=await page.locator('#kcSidebarTools>.kc-detail>summary').evaluateAll(nodes=>nodes.filter(node=>node.getBoundingClientRect().height).map(node=>node.getBoundingClientRect().height));
  assert(headings.length===4&&Math.max(...headings)-Math.min(...headings)<1);
  for(const [id,name] of panels.map((id,i)=>[id,['10-wczytaj-rozmowy','11-zapis-rozmow','12-dane-i-archiwum','13-kopia-notatek'][i]])) {
   await page.locator(id+' > summary').click();
   if(id==='#kcManual') assert((await page.locator('#kcDropZone').boundingBox()).height>=100);
   if(id==='#kcArchiveDetails') {
    await page.waitForFunction(()=>document.querySelector('#kcDisk').querySelectorAll('dd').length===6);
    const order=await page.evaluate(()=>[document.querySelector('#kcArchiveDetails a'),document.getElementById('kcRebuild'),document.getElementById('kcDisk')].map(el=>el.getBoundingClientRect().top));
    assert(order[0]<order[1] && order[1]<order[2]);
   }
   if(id==='#kcExport') {
    await page.locator('.kc-format').filter({hasText:'MD'}).click();
    assert(await page.locator('input[name=kcFormat][value=md]').isChecked());
    assert(!(await page.locator('#kcExport').innerText()).includes('wydruk'));
   }
   await shot(name,id);
   await page.locator(id+' > summary').click();
  }
  const roles=page.locator('#view .msg');
  assert.equal(await roles.first().locator('.kc-role-icon').count(),1);
  assert.match(await roles.nth(1).locator('.role').innerText(),/GPT-OSS-20B/i);
  await shot('14-ikony-rol','#view');
  await page.setViewportSize({width:1366,height:768});
  fail=true;
  const headerBefore=await page.locator('body>header').boundingBox();
  await page.locator('#kcBackup').click();
  await page.locator('.kc-toast-card[data-kind=error]').waitFor();
  assert.equal((await page.locator('body>header').boundingBox()).height,headerBefore.height);
  await page.locator('.kc-toast-card[data-kind=error] details > summary').click();
  assert.match(await page.locator('.kc-toast-card[data-kind=error] details code').innerText(),/SOURCE_CHANGED_DURING_READ/);
  await shot('15-blad-archiwizacji');
  await page.locator('.kc-toast-card[data-kind=error] .kc-toast-close').click();
  const tempSourceFiles=await fs.readdir(paths.backups);
  assert.deepEqual(tempSourceFiles,[date]);
  await page.setViewportSize({width:440,height:850});
  await shot('16-440px');
  await page.locator('#uiScale').selectOption('150');
  await page.locator('#search').fill('kontroli');await wait();
  const narrow=await page.evaluate(()=>{
   const list=document.getElementById('kcListScroll').getBoundingClientRect(), side=document.getElementById('kcSidebar').getBoundingClientRect();
   const header=document.querySelector('body>header'),reader=document.getElementById('view'),main=document.querySelector('main');
   return {width:document.documentElement.scrollWidth,list:Math.min(list.bottom,side.bottom)-list.top,reader:reader.clientHeight,
    header:header.getBoundingClientRect().height,main:main.getBoundingClientRect().height,rows:getComputedStyle(main).gridTemplateRows,
    children:[...header.children].map(el=>[el.className,Math.round(el.getBoundingClientRect().height)])};
  });
  if (process.env.KC_VISUAL_DEBUG) await shot('debug-440');
  assert(narrow.width<=441 && narrow.list>=50 && narrow.reader>60,JSON.stringify(narrow));
  await page.setViewportSize({width:440,height:580});
  const short=await page.evaluate(()=>{
   const box=id=>document.getElementById(id).getBoundingClientRect();
   const list=box('kcListScroll'), sidebar=box('kcSidebar');
   return {visibleList:Math.min(list.bottom,sidebar.bottom,innerHeight)-list.top,view:box('view').height};
  });
  assert(short.visibleList>=42 && short.view>=55,JSON.stringify(short));
  const accessMoves=await page.evaluate(()=>{
   const header=document.querySelector('body>header'),access=document.querySelector('.kc-header-access');
   const top=access.getBoundingClientRect().top;
   header.scrollTop=header.scrollHeight;
   const moved=access.getBoundingClientRect().top<top-10;
   header.scrollTop=0;
   return moved;
  });
  assert(accessMoves,'Language and help must scroll with the identity row on a short display');
  await page.locator('#search').press('Escape');await wait();
  await page.locator('#uiScale').selectOption('100');
  await page.setViewportSize({width:1366,height:768});
  await page.locator('#help').click();
  await page.locator('#kwhelp[open]').waitFor();
  await shot('17-pomoc');
  await page.locator('#kwclose').click();
  await page.locator('#printSize').selectOption('12');
  await page.pdf({path:path.join(shots,'18-wydruk.pdf'),format:'A4',printBackground:true});
  assert.deepEqual(errors,[]);
  console.log('PASS Chromium '+browser.version()+' | 17 zrzutow interfejsu i 1 PDF, proporcje, liczniki 0–9283, rozwijane zrodla, warstwa statusu, ikony, 440 px/150%');
 } finally {
  await browser?.close();await service?.close();
  await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:60});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
