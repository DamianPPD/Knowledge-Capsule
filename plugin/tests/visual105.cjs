// SPDX-License-Identifier: GPL-3.0-or-later
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const build=path.resolve(process.argv[2]||'dist');
const target=path.resolve(process.argv[3]||'../views105');
const {openArchive,saveManualBackup}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));

const date='2026-02-11_17-20-19',base=1750000000000,title='Plan odtworzenia biblioteki wiedzy';
const panels=['#kcManual','#kcExport','#kcArchiveDetails','#kcMetaPanel'];
const offlinePanels=['#kcOfflineLoad','#kcOfflineExport','#kcOfflineArchive','#kcOfflineMeta'];
const messages=[
 {role:'user',content:'Jak sprawdzić, czy archiwum i notatki da się przywrócić?'},
 {role:'assistant',model:'GPT-OSS-20B',content:'## Kontrola archiwum\n\nOtwórz zachowany folder, sprawdź listę rozmów i przejrzyj jedną poprzednią wersję. Następnie zaimportuj notatki z przygotowanego pliku.\n\n1. Porównaj kontrolne pliki.\n2. Otwórz historię.\n3. Sprawdź czytnik offline.\n\n> Do prób używaj danych fikcyjnych.'},
];
const raw=i=>Buffer.from(JSON.stringify({createdAt:base+i,name:i===0?title:
 ['Przegląd dokumentacji','Kalendarium projektu','Notatki z wersji roboczej','Wyniki ćwiczenia','Długi wieloczęściowy tytuł, który musi zawijać się w czytniku przy minimalnej szerokości listy'][i%5]+' · '+i,
 ...(i===0?{assistantLastMessagedAt:base+1000}:{}),messages:i===0?messages:[{role:'user',content:'Rozmowa fikcyjna nr '+i},messages[1]]}));
async function main(){
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc105-visual-')));
 let service,browser;
 try {
  const source=path.join(temp,'source');
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(temp,'archive'));
  const historical=path.join(paths.backups,date,'conversations');
  await fs.mkdir(historical,{recursive:true});
  for(let i=0;i<64;i++){
   const name=(base+i)+'.conversation.json';
   await fs.writeFile(path.join(source,name),raw(i));
   if(i<60) await fs.writeFile(path.join(historical,name),raw(i));
  }
  let failBackup=false;
  const opened=[];
  service=await startReader(paths,{authorize:async()=>true,openFolder:async folder=>{opened.push(folder);},
   backup:async(paths,report)=>{
    if(failBackup)throw new Error('SOURCE_CHANGED_DURING_READ');
    return saveManualBackup(paths,report);
   }});
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM||undefined,args:[
   '--no-sandbox','--disable-dev-shm-usage','--enable-experimental-web-platform-features','--enable-blink-features=CustomizableSelect']});
  await fs.mkdir(target,{recursive:true});
  const config={locale:'pl-PL',viewport:{width:1920,height:1080},acceptDownloads:true};
  const errors=[],network=[];
  const plugin=await browser.newPage(config),offline=await browser.newPage(config);
  for(const page of [plugin,offline])page.on('pageerror',error=>errors.push(error.stack||error.message));
  offline.on('request',request=>{if(/^https?:/i.test(request.url()))network.push(request.url());});
  const offlineFile=path.join(temp,'Knowledge-Capsule-Offline.html');
  await fs.writeFile(offlineFile,await (await fetch(new URL('offline',service.url))).text());
  await plugin.goto(service.url);
  await plugin.waitForFunction(()=>document.getElementById('list').getAttribute('aria-busy')==='false');
  await offline.goto(pathToFileURL(offlineFile).href);
  await offline.locator('#langPL').click();
  await offline.locator('#archiveDir').setInputFiles(paths.backups);
  for(const page of [plugin,offline]) {
   await page.locator('#list .chatselect').filter({hasText:title}).click();
   await page.locator('#view .role').first().waitFor();
  }
  assert.match(await plugin.title(),/Wtyczka LM Studio/);
  assert.match(await offline.title(),/Czytnik HTML Offline/);
  assert.equal(await offline.locator('#kcBackup,#kcSourceFolder,#kcBackupsFolder').count(),0);
  const take=async(page,name,selector)=>{
   const options={path:path.join(target,name+'.png'),animations:'disabled'};
   if(selector)await page.locator(selector).screenshot(options);else await page.screenshot(options);
  };
  const closeToasts=async page=>page.locator('.kc-toast-close').evaluateAll(buttons=>buttons.forEach(button=>button.click()));
  const notes=page=>page.locator('#view .notepanel');
  const openNotes=async page=>{
   if(!await notes(page).evaluate(el=>el.open))await notes(page).locator('summary').click();
  };
  const closeNotes=async page=>{
   if(await notes(page).evaluate(el=>el.open))await notes(page).locator('summary').click();
  };
  await closeToasts(offline);
  await take(plugin,'01-wtyczka');
  await take(offline,'02-czytnik-offline');
  await take(plugin,'04-identyfikacja-wtyczki','.brand .kc-identity');
  await take(offline,'04-identyfikacja-html','.brand .kc-identity');
  await take(plugin,'05-naglowek','body>header');
  await plugin.locator('#snapshot').click();
  await plugin.locator('#snapshot:open').waitFor();
  await take(plugin,'06-wybor-zrodla');
  await plugin.keyboard.press('Escape');
  await take(plugin,'07-druk-pdf','.kc-print-tools');
  for(const id of ['#kcSourceFolder','#kcBackupsFolder']){
   const [response]=await Promise.all([
    plugin.waitForResponse(response=>response.url().endsWith('/api/folder')),plugin.locator(id).click(),
   ]);
   assert(response.ok(),await response.text());
  }
  assert.deepEqual(opened,[paths.source,paths.backups]);
  await take(plugin,'08-skroty-folderow','.kc-stats');
  await take(plugin,'09-filtry','.chatnav');
  await take(plugin,'10-kolory-paneli','#kcSidebarTools');
  await plugin.setViewportSize({width:2560,height:1440});
  for(const [index,id] of panels.entries()){
   await plugin.locator(id+' > summary').click();
   await take(plugin,'11-panel-'+(index+1),id);
   await plugin.locator(id+' > summary').click();
  }
  await plugin.setViewportSize(config.viewport);
  await openNotes(plugin);
  const edit=notes(plugin);
  let save=edit.locator('.kc-save-note'),field=edit.locator('textarea'),status=edit.locator('.notestatus');
  assert(await save.isDisabled());
  assert.equal(await status.getAttribute('data-state'),'empty');
  await field.fill('Sprawdzić kopie na drugim nośniku i zachować plik metadanych.');
  await take(plugin,'15-notatka-niezapisana','#view .notepanel');
  await field.focus();
  await plugin.route('**/api/metadata',async route=>{
   if(route.request().method()==='POST')return route.fulfill({status:503,json:{ok:false,code:'METADATA_UNAVAILABLE'}});
   await route.continue();
  });
  await save.click();await status.locator(':scope[data-state=error]').waitFor();
  assert.match(await field.inputValue(),/drugim nośniku/);
  await plugin.unroute('**/api/metadata');
  await closeToasts(plugin);
  await save.click();await status.locator(':scope[data-state=success]').waitFor();
  await take(plugin,'14-notatka-potwierdzenie','#view .notepanel');
  await status.locator(':scope[data-state=stored]').waitFor({timeout:4500});
  await take(plugin,'13-notatka-zapisana','#view .notepanel');
  await edit.locator('input').fill('Kopie i odtwarzanie');
  assert(await save.isEnabled());
  await take(plugin,'12-panel-notatek','#view .notepanel');
  await plugin.locator('#list .chatselect').nth(1).click();
  await plugin.locator('#list .chatselect').filter({hasText:title}).click();
  await openNotes(plugin);
  assert.equal(await notes(plugin).locator('input').inputValue(),'Kopie i odtwarzanie');
  await notes(plugin).locator('.kc-save-note').click();
  await notes(plugin).locator('.notestatus[data-state=success]').waitFor();
  await notes(plugin).locator('.kc-clear-note').click();
  await plugin.locator('dialog.kc-common-dialog[open]').waitFor();
  await take(plugin,'18-potwierdzenie-czyszczenia');
  await plugin.keyboard.press('Escape');
  assert.match(await notes(plugin).locator('textarea').inputValue(),/drugim nośniku/);
  await closeNotes(plugin);
  const row=plugin.locator('#list .chatitem').filter({hasText:title}).first();
  await row.locator('[data-action=hide]').click();
  await plugin.locator('#hiddenFilter').click();
  const hidden=plugin.locator('#list .chatitem.is-hidden').filter({hasText:title});
  await hidden.locator('.kc-is-hidden').waitFor();
  assert.match(await hidden.locator('.kc-is-hidden').getAttribute('title'),/Przywróć widoczność/);
  await take(plugin,'16-ukryta-rozmowa');
  await hidden.locator('.kc-is-hidden').click();
  await plugin.locator('#allFilter').click();
  await closeToasts(plugin);
  const payload={format:'kapsula-wiedzy-1',metadata:{[base]:{favorite:true}}};
  await plugin.locator('#metaFile').setInputFiles({name:'notatki.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await plugin.locator('dialog.kc-common-dialog[open]').waitFor();
  assert.match(await plugin.locator('dialog.kc-common-dialog').innerText(),/Import notatek i ustawień/);
  await take(plugin,'17-import-metadanych');
  await plugin.locator('dialog.kc-common-dialog .kc-dialog-accept').click();
  await plugin.locator('.kc-toast-card').filter({hasText:/Zaimportowane wpisy/}).waitFor();
  await closeToasts(plugin);

  await plugin.locator('#kcBackup').click();
  await plugin.locator('.kc-toast-card[data-kind=success]').waitFor();
  await take(plugin,'19a-toast-sukces','.kc-toasts');
  await closeToasts(plugin);
  await plugin.locator('#kcBackup').click();
  await plugin.locator('.kc-toast-card[data-kind=info]').waitFor();
  await take(plugin,'19b-toast-informacja','.kc-toasts');
  await closeToasts(plugin);
  await plugin.locator('#kcManualFileInput').setInputFiles([
   {name:base+'.conversation.json',mimeType:'application/json',buffer:raw(0)},
   {name:base+'.conversation.json',mimeType:'application/json',buffer:raw(0)},
  ]);
  await plugin.locator('.kc-toast-card[data-kind=warning]').waitFor();
  await take(plugin,'19c-toast-ostrzezenie','.kc-toasts');
  await closeToasts(plugin);
  await plugin.evaluate(()=>{
   const files=new DataTransfer();
   for(let i=0;i<2;i++)files.items.add(new File([JSON.stringify({name:'Przeciągnięta rozmowa '+i,messages:[
    {role:'user',content:'Oddzielny plik wielokrotnego przeciągania '+i} ]})],'drop-'+i+'.json',{type:'application/json'}));
   document.getElementById('kcDropZone').dispatchEvent(new DragEvent('drop',{dataTransfer:files,bubbles:true,cancelable:true}));
  });
  await plugin.waitForFunction(()=>/Dodano: 2/.test(document.getElementById('kcManualStatus').textContent));
  await closeToasts(plugin);
  failBackup=true;
  const top=await plugin.locator('body>header').boundingBox();
  await plugin.locator('#kcBackup').click();
  const error=plugin.locator('.kc-toast-card[data-kind=error]');
  await error.waitFor();
  assert.equal((await plugin.locator('body>header').boundingBox()).height,top.height);
  await error.locator('summary').click();
  assert.match(await error.innerText(),/SOURCE_CHANGED_DURING_READ/);
  await take(plugin,'19d-toast-blad','.kc-toasts');
  await plugin.waitForTimeout(5300);
  assert(await error.isVisible());
  await closeToasts(plugin);
  await plugin.locator('#snapshot').selectOption('combined');
  await plugin.locator('#list .chatselect').filter({hasText:title}).click();
  for(const [theme,name] of [['','grafit'],['light','jasny'],['navy','granat'],['amoled','amoled']]){
   for(const [page,mode] of [[plugin,'plugin'],[offline,'html']]){
    await page.locator('[data-theme="'+theme+'"]').click();
    await take(page,'20-'+name+'-'+mode);
   }
  }

  for(const [page,mode] of [[plugin,'plugin'],[offline,'html']]){
   await page.locator('[data-theme=""]').click();
   await page.setViewportSize({width:440,height:850});
   await take(page,'21-440-'+mode);
   await page.setViewportSize({width:1366,height:768});
   await page.locator('#help').click();
   await page.locator('#kwhelp[open]').waitFor();
   await take(page,'22-pomoc-'+mode);
   await page.locator('#kwclose').click();
   await page.locator('#printSize').selectOption('12');
   await page.pdf({path:path.join(target,'23-wydruk-'+mode+'.pdf'),format:'A4',printBackground:true});
  }
  await plugin.locator('#kcMetaPanel > summary').click();
  const [transfer]=await Promise.all([plugin.waitForEvent('download'),plugin.locator('#metaExport').click()]);
  const portable=JSON.parse((await fs.readFile(await transfer.path(),'utf8')).replace(/^\uFEFF/,''));
  assert(portable.offline.records.some(entry=>entry.legacy===String(base)));
  await offline.locator('#metaFile').setInputFiles({name:'transfer.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(portable))});
  await offline.locator('.kc-common-dialog .kc-dialog-accept').click();
  await offline.locator('.kc-toast-card').filter({hasText:/Import metadanych zakończony/}).waitFor();
  await offline.locator('#list .chatselect').filter({hasText:title}).click();
  await openNotes(offline);
  assert.match(await notes(offline).locator('textarea').inputValue(),/drugim nośniku/);
  await closeNotes(offline);
  await closeToasts(offline);
  const controls=await browser.newPage({viewport:config.viewport});
  await controls.goto(pathToFileURL(offlineFile).href);
  await controls.clock.install();
  await controls.evaluate(()=>{
   kcToast('success','Timed success');
   kcToast('info','Timed information');
   kcToast('warning','Timed warning');
   kcToast('error','Persistent error');
   kcToast('warning','Timed warning');
  });
  assert.equal(await controls.locator('.kc-toast-card').count(),3);
  assert.equal(await controls.locator('.kc-toast-count').filter({hasText:'×2'}).count(),1);
  const success=controls.locator('.kc-toast-card[data-kind=success]');
  await success.hover();await controls.clock.fastForward(5500);assert(await success.isVisible());
  await controls.mouse.move(10,10);await controls.clock.fastForward(5200);
  assert.equal(await success.count(),0);
  assert.equal(await controls.locator('.kc-toast-card[data-kind=error]').count(),1);
  const persistent=controls.locator('.kc-toast-card[data-kind=error]');
  await controls.clock.fastForward(12000);assert(await persistent.isVisible());
  await controls.close();
  await offline.setViewportSize({width:440,height:650});
  await offline.locator('#langPL').click();
  await offline.locator('#uiScale').selectOption('150');
  const topClear=await offline.evaluate(()=>{
   const bounds=sel=>document.querySelector(sel).getBoundingClientRect();
   return bounds('label[for=snapshot]').bottom<=bounds('body>header').bottom+1 &&
    bounds('.brand .version').right<=bounds('.kc-header-access').left+1;
  });
  assert(topClear);
  await take(offline,'21-niski-html');
  await offline.locator('#uiScale').selectOption('100');
  const matrix=[];
  for(const [page,mode,sections] of [[plugin,'plugin',panels],[offline,'html',offlinePanels]]){
   await page.evaluate(selectors=>selectors.forEach(id=>document.querySelector(id).open=true),sections);
   for(const [width,height] of [[2560,1440],[1920,1080],[1366,768],[1024,768],[768,800],[440,850]]){
    await page.setViewportSize({width,height});
    for(const lang of ['PL','EN']){
     await page.locator('#lang'+lang).evaluate(e=>e.click());
     for(const theme of ['','light','navy','amoled']){
      await page.locator('[data-theme="'+theme+'"]').evaluate(e=>e.click());
      for(const scale of ['80','90','100','110','125','150']){
       const result=await page.evaluate(scale=>{
        const control=document.getElementById('uiScale');control.value=scale;control.dispatchEvent(new Event('change'));
        const header=document.querySelector('body>header').getBoundingClientRect();
        const chatList=document.getElementById('kcListScroll').getBoundingClientRect();
        const sidebar=document.getElementById('kcSidebar').getBoundingClientRect();
        const visible=Math.min(chatList.bottom,sidebar.bottom,innerHeight)-chatList.top;
        const tiles=[...document.querySelectorAll('.chatnav button')].map(button=>button.getBoundingClientRect());
        const equal=Math.max(...tiles.map(b=>b.width))-Math.min(...tiles.map(b=>b.width))<1 &&
         Math.max(...tiles.map(b=>b.height))-Math.min(...tiles.map(b=>b.height))<1;
        const invalid=[...document.querySelectorAll('body>header :is(button,select)')].filter(el=>{
         const rect=el.getBoundingClientRect();
         return rect.width>0&&(rect.left<-1||rect.right>innerWidth+1);
        }).map(el=>el.id||el.className);
        return {scroll:document.documentElement.scrollWidth-innerWidth,visible:Math.floor(visible),equal,invalid,header:Math.floor(header.height)};
       },scale);
       matrix.push({mode,width,height,lang,theme,scale,...result});
      }
     }
    }
   }
  }
  await fs.writeFile(path.join(target,'macierz.json'),JSON.stringify(matrix,null,2)+'\n');
  const problems=matrix.filter(r=>r.scroll>1||r.visible<38||!r.equal||r.invalid.length);
  assert.deepEqual(problems.slice(0,12),[],problems.length+' viewport combinations failed');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log('PASS Chromium '+browser.version()+' | '+matrix.length+' układów | oba tryby, zrzuty, dialogi, statusy i powiadomienia');
 } finally {await browser?.close();await service?.close();await fs.rm(temp,{recursive:true,force:true,maxRetries:3});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
