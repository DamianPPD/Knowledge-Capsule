// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const build=path.resolve(process.argv[2]||'dist');
const previews=process.argv[3] && path.resolve(process.argv[3]);
const {openArchive}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));

const base=1765301000000, date='2026-03-04_12-30-10', newer='2026-04-04_12-30-10';
const name=i=>(base+i)+'.conversation.json';
const topic='Procedura odtworzenia biblioteki offline';
const content=Array.from({length:16},(_,i)=>'### Krok '+(i+1)+'\n\nSprawdź źródło, dobrą kopię i notatki. Zapisz obserwację z lokalnego testu.').join('\n\n');
function raw(i,title,question,answer){
 return Buffer.from(JSON.stringify({createdAt:base+i,...(i===0?{assistantLastMessagedAt:base+100000}:{}),name:title,messages:[{role:'user',text:question,content:question},
  {role:'assistant',content:answer||'Fikcyjna odpowiedź do próby czytnika.'}]}));
}
async function put(root,i,bytes){
 await fs.mkdir(root,{recursive:true});
 await fs.writeFile(path.join(root,name(i)),bytes);
}
const pass=text=>console.log('PASS '+text);
const waitList=page=>page.waitForFunction(()=>document.querySelector('#list').getAttribute('aria-busy')==='false');
async function open(page,id) {
 if(!await page.locator(id).evaluate(node=>node.open)) await page.locator(id+' > summary').click();
}
async function close(page,id) {
 if(await page.locator(id).evaluate(node=>node.open)) await page.locator(id+' > summary').click();
}

async function main(){
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc103-browser-')));
 let service,browser;
 try{
  const source=path.join(temp,'Rozmowy fikcyjne');
  const current=raw(0,topic,'Jak zweryfikować kopie i własne notatki?',content+'\n\n```js\nconsole.log("Zażółć gęślą jaźń");\n```');
  await put(source,0,current);
  await put(source,1,raw(1,'Notatki z przeglądu dokumentacji','Skąd pochodzą dane użyte do testu?'));
  for(let i=2;i<78;i++) await put(source,i,raw(i,i===2?'Długi tytuł do próby zawijania w wąskiej kolumnie i przy wysokim powiększeniu':
   'Karta kontrolna '+String(i).padStart(2,'0'),'Pytanie unikalne dla rekordu '+i));
  const destination=path.join(temp,'Archiwum lokalne z długą nazwą katalogu kontrolnego');
  const paths=await openArchive(source,destination);
  await put(path.join(paths.backups,date,'conversations'),0,raw(0,'Procedura, szkic wcześniejszy','Pierwsza wersja źródeł',content));
  await put(path.join(paths.backups,date,'conversations'),80,raw(80,'Rozmowa zachowana wyłącznie w kopii','Usunięte źródło testowe'));
  await put(path.join(paths.backups,newer,'conversations'),0,current);
  const reveals=[];
  service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{},revealFile:async target=>{reveals.push(target);}});
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  console.log('Chromium '+browser.version());
  const context=await browser.newContext({locale:'pl-PL',viewport:{width:1366,height:768},acceptDownloads:true});
  const page=await context.newPage(), errors=[], external=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{
   if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==service.origin)external.push(req.url());
  });
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.kcCopied=value;}}});
   window.print=()=>{window.kcPrint=true;};
  });
  await page.goto(service.url);await waitList(page);
  assert.match(await page.title(),/· 1\.0\.0$/);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  assert.equal(await page.locator('#kcAvailableCount').innerText(),'79');
  assert.equal(await page.locator('#list .chatitem').count(),50);
  await page.locator('#list .chatselect').filter({hasText:topic}).click();
  await page.locator('#view .kwdock h2').getByText(topic).waitFor();
  const shot=async(name,selector)=>{
   if(!previews)return;
   await fs.mkdir(previews,{recursive:true});
   const options={path:path.join(previews,name),animations:'disabled'};
   if(selector) await page.locator(selector).screenshot(options);
   else await page.screenshot({...options,fullPage:true});
  };
  if(previews){
   const normal=await page.locator('header').evaluate(el=>Math.round(el.getBoundingClientRect().height));
   const alternative=await page.addStyleTag({content:'header .brand{display:grid!important;grid-template-columns:37px minmax(0,1fr)!important} header .header-right{grid-column:1/-1!important;justify-content:start!important} header .header-controls{justify-content:start!important}'});
   const rows=await page.locator('header').evaluate(el=>Math.round(el.getBoundingClientRect().height));
   if(process.env.KC_VARIANTS){
    await fs.mkdir(process.env.KC_VARIANTS,{recursive:true});
    await page.screenshot({path:path.join(process.env.KC_VARIANTS,'uklad-B.png')});
   }
   await alternative.evaluate(node=>node.remove());
   if(process.env.KC_VARIANTS)await page.screenshot({path:path.join(process.env.KC_VARIANTS,'uklad-A.png')});
   console.log('Warianty nagłówka przy 1366 px: A '+normal+' px, B '+rows+' px');
   assert(normal<rows);
  }

  for(const id of ['#kcManual','#kcExport','#kcArchiveDetails','#kcMetaPanel']) await open(page,id);
  const geometry=()=>page.evaluate(()=>{
   const box=id=>Math.round(document.querySelector(id).getBoundingClientRect().top);
   const list=document.querySelector('#kcListScroll');
   return {header:box('body>header'),tools:box('#kcSidebarTools'),filters:box('#kcSidebar .chatnav'),left:list.scrollTop,
    content:document.querySelector('#view').scrollTop,listHeight:list.clientHeight};
  });
  const start=await geometry();
  await page.locator('#kcListScroll').evaluate(el=>{el.scrollTop=500;});
  let moved=await geometry();
  assert(moved.left>200 && moved.listHeight>=58);
  assert.deepEqual([moved.header,moved.tools,moved.filters,moved.content],[start.header,start.tools,start.filters,start.content]);
  await shot('13-przewijana-lista-staly-panel.png');
  await page.locator('#view').evaluate(el=>{el.scrollTop=450;});
  const read=await geometry();
  assert(read.content>200);assert.equal(read.left,moved.left);
  const grip=page.locator('#sidebarGrip');
  const width=Number(await grip.getAttribute('aria-valuenow'));
  await grip.focus();await page.keyboard.press('ArrowRight');
  assert(Number(await grip.getAttribute('aria-valuenow'))>width);
  await page.reload();await waitList(page);
  await page.locator('#view .kwdock h2').getByText(topic).waitFor();
  assert((await geometry()).left>100);
  await page.locator('#view').evaluate(el=>{el.scrollTop=0;});
  pass('Nagłówek i filtry pozostają nieruchome, lista i treść przewijają się oddzielnie oraz pamiętają stan po F5');

  const pick=page.locator('#kcManualFileInput');
  await pick.setInputFiles({name:name(0),mimeType:'application/json',buffer:current});
  await page.waitForFunction(()=>document.querySelector('#snapshot').value==='manual');await waitList(page);
  await page.locator('#view .kwdock h2').getByText(topic).waitFor();
  assert.match(await page.locator('.kc-active-origin').innerText(),/Przeglądarka/);
  assert.equal(await page.locator('.kc-active-origin [data-file-action]').count(),0);
  await pick.setInputFiles([
   {name:name(0),mimeType:'application/json',buffer:current},
   {name:name(0),mimeType:'application/json',buffer:raw(0,'Inna rozmowa o tej samej nazwie','Niezależna treść')},
   {name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')},
  ]);
  await page.waitForFunction(()=>/Powtórzone: 1.*Błędne: 1/.test(document.querySelector('#kcManualStatus').textContent));
  const picked=path.join(temp,'folder-do-wczytania');
  for(let i=100;i<160;i++) await put(path.join(picked,'backups',date,'conversations'),i,raw(i,'Paczka '+i,'Wiadomość '+i));
  await fs.writeFile(path.join(picked,'kc-reader-metadata-v1.json'),'{"notes":"sztuczne dane poza rozmowami"}');
  await page.locator('#kcManualFolderInput').setInputFiles(picked);
  await page.waitForFunction(()=>/Dodano: 60/.test(document.querySelector('#kcManualStatus').textContent));
  await page.evaluate(()=>{
   const data=new DataTransfer();
   data.items.add(new File([JSON.stringify({name:'Przeciągnięty plik',messages:[{role:'user',content:'Sprawdzenie przeciągania <img src=x onerror=window.kcUnsafe=1>'}]})],
    'drop.json',{type:'application/json'}));
   document.querySelector('#kcManual').dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}));
  });
  await page.waitForFunction(()=>/Dodano: 1/.test(document.querySelector('#kcManualStatus').textContent));await waitList(page);
  await page.locator('#search').fill('Sprawdzenie przeciągania');
  await page.locator('#list .chatselect').filter({hasText:'Przeciągnięty plik'}).waitFor();
  await page.locator('#view').getByText(/<img src=x onerror/).first().waitFor();
  assert.equal(await page.evaluate(()=>window.kcUnsafe),undefined);
  await page.reload();await waitList(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'manual');
  assert.equal(await page.locator('#search').inputValue(),'Sprawdzenie przeciągania');
  await page.locator('#list .chatselect').filter({hasText:'Przeciągnięty plik'}).waitFor();
  await page.locator('#search').press('Escape');await waitList(page);
  await page.locator('#kcExportScope').selectOption('list');
  const [exported]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);
  assert.match(await fs.readFile(await exported.path(),'utf8'),/Przeciągnięty plik/);
  await close(page,'#kcExport');await close(page,'#kcArchiveDetails');await close(page,'#kcMetaPanel');
  await shot('06-panel-wczytywania.png');
  assert.deepEqual((await fs.readdir(paths.backups)).sort(),[date,newer]);
  assert.deepEqual(await fs.readFile(path.join(source,name(0))),current);
  pass('Pojedynczy plik, zestaw, folder kopii, przeciąganie, błędne JSON, duplikaty, wyszukiwanie i eksport w odrębnym źródle bez kopii');

  await page.locator('#snapshot').selectOption('snapshot');
  await page.locator('#kcSnapshotList button').first().waitFor();
  await shot('08-wybor-kopii.png');
  await page.locator('#kcSnapshotList button').filter({hasText:'04.03.2026'}).first().click();await waitList(page);
  await page.locator('#list .chatselect').filter({hasText:'szkic wcześniejszy'}).click();
  await page.locator('#view .kwdock h2').getByText('szkic wcześniejszy',{exact:false}).waitFor();
  const origin=page.locator('.kc-active-origin').first();
  await origin.getByRole('button',{name:'Pokaż plik w folderze'}).click();
  await page.locator('.kc-toasts').getByText('Wybrano plik w Eksploratorze.').waitFor();
  assert.deepEqual(reveals,[path.join(paths.backups,date,'conversations',name(0))]);
  await origin.getByRole('button',{name:'Kopiuj ścieżkę pliku'}).click();
  await page.waitForFunction(()=>typeof window.kcCopied==='string');
  assert.equal(await page.evaluate(()=>window.kcCopied),reveals[0]);
  await shot('09-lokalizacja-pliku.png');
  pass('Ikony otwartej starszej kopii wskazują właściwy fikcyjny plik. Eksplorator i schowek symulowane.');

  await page.locator('#snapshot').selectOption('combined');await waitList(page);
  const first=page.locator('#list .chatselect').filter({hasText:topic}).first();
  await first.click();await page.locator('#view .kwdock h2').getByText(topic).waitFor();
  await close(page,'#kcManual');
  await page.locator('#help').click();
  await page.locator('#kwhelp[open]').waitFor();
  await shot('10-pomoc.png');
  assert.match(await page.locator('#kwhelp').innerText(),/Wczytaj rozmowy/);
  await page.locator('#kwhelp [data-help=credits]').click();
  assert.match(await page.locator('#help-credits').innerText(),/DamianPPD/);
  assert.match(await page.locator('#help-credits').innerText(),/GPL|GNU/);
  await page.locator('#kwhelp [data-help=start]').click();
  await page.locator('#kwclose').click();
  await page.locator('#langEN').click();assert.match(await page.title(),/Knowledge Capsule/);
  await page.locator('#help').click();assert.match(await page.locator('#kwhelp').innerText(),/Load conversations/);
  await page.locator('#kwclose').click();await page.locator('#langPL').click();
  await page.locator('#printSize').selectOption('12');
  await page.locator('#print').click();assert(await page.evaluate(()=>window.kcPrint));
  if(previews) await page.pdf({path:path.join(previews,'14-wydruk.pdf'),format:'A4',printBackground:true});
  pass('Pomoc na górnym pasku działa w PL/EN, druk działa przy zwiniętym panelu zapisu');

  await open(page,'#kcExport');
  await shot('07-panel-zapisu.png','#kcExport');
  for(const id of ['#kcManual','#kcArchiveDetails','#kcMetaPanel']) await open(page,id);
  let count=0;
  for(const [width,height] of [[2560,1440],[1920,1080],[1366,768],[1024,768],[768,800],[440,850]]){
   await page.setViewportSize({width,height});
   for(const lang of ['PL','EN']){
    await page.locator('#lang'+lang).evaluate(e=>e.click());
    for(const theme of ['', 'light', 'navy', 'amoled']){
     await page.locator('[data-theme="'+theme+'"]').evaluate(e=>e.click());
     for(const scale of ['80','90','100','110','125','150']){
      const probe=await page.evaluate(scale=>{
       const input=document.querySelector('#uiScale');
       input.value=scale;input.dispatchEvent(new Event('change'));
       const header=document.querySelector('body>header');
       const list=document.querySelector('#kcListScroll');
       const invalid=[...header.querySelectorAll('button,select')].filter(e=>{
        const b=e.getBoundingClientRect();
        return b.width && (b.right>innerWidth+2 || b.left<-2);
       }).map(e=>e.id||e.dataset.theme||e.className);
       const bounds=header.getBoundingClientRect(), main=document.querySelector('main').getBoundingClientRect();
       const listRect=list.getBoundingClientRect(), sidebar=document.querySelector('#kcSidebar').getBoundingClientRect();
       const listVisible=Math.min(listRect.bottom,sidebar.bottom)-Math.max(listRect.top,sidebar.top);
       return {horizontal:document.documentElement.scrollWidth>innerWidth+2,invalid,
        overlap:bounds.bottom>main.top+2 ||
         document.querySelector('#kcSidebar .chatnav').getBoundingClientRect().bottom>
         document.querySelector('#kcSidebarTools').getBoundingClientRect().top+2,shortList:listVisible<50,
        openControls:['#help','#print','#printSize','#kcBackup','#snapshot'].every(id=>Boolean(document.querySelector(id).getBoundingClientRect().width))};
      },scale);
      assert.deepEqual(probe,{horizontal:false,invalid:[],overlap:false,shortList:false,openControls:true},[width,lang,theme,scale].join('/'));
      count++;
     }
    }
   }
  }
  assert.equal(count,288);
  await page.locator('#search').fill('Procedura');
  const queryGeometry=await page.evaluate(()=>{
   const row=document.querySelector('.searchinputrow').getBoundingClientRect();
   const clear=document.querySelector('#searchClear').getBoundingClientRect();
   return {visible:clear.height>0,contained:clear.top>=row.top-1&&clear.bottom<=row.bottom+1};
  });
  assert.deepEqual(queryGeometry,{visible:true,contained:true});
  await page.locator('#search').press('Escape');await waitList(page);
  await page.locator('#uiScale').selectOption('100');await page.locator('#langPL').click();
  for(const id of ['#kcManual','#kcExport','#kcArchiveDetails','#kcMetaPanel'])await close(page,id);
  await page.locator('#readingSize').selectOption('20');
  await page.evaluate(()=>{state.notice=null;renderStatus();});
  await page.setViewportSize({width:1920,height:1080});
  await page.evaluate(()=>{document.querySelector('#view').scrollTop=0;document.querySelector('#kcListScroll').scrollTop=0;});
  for(const [theme,label] of [['','01-grafit.png'],['light','02-jasny.png'],['navy','03-granat.png'],['amoled','04-amoled.png']]){
   await page.locator('[data-theme="'+theme+'"]').evaluate(e=>e.click());await shot(label);
  }
  await page.locator('[data-theme=""]').click();await shot('05-gorny-pasek.png','body>header');
  await page.setViewportSize({width:1366,height:768});await shot('11-1366x768.png');
  await page.setViewportSize({width:440,height:850});await shot('12-mala-szerokosc.png');
  pass('288 kombinacji ekranu, języka, motywu i skali, plus aktywne wyszukiwanie przy 150% i rozmiar czytania 20 px');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 }finally{
  await browser?.close();
  await service?.close();
  await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:50});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
