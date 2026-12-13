// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');
const build = path.resolve(process.argv[2] || 'dist');
const previews = process.argv[3] && path.resolve(process.argv[3]);
const {openArchive} = require(path.join(build,'archive.js'));
const {startReader} = require(path.join(build,'localReader.js'));

const dates = ['2020-12-10_10-10-10','2020-12-11_10-10-10'];
const paragraph = 'Fikcyjny przykład. Źródła, przypisy i lokalne notatki pozostają przy tej samej rozmowie.';
const key = 'Fikcyjna instrukcja uruchomienia biblioteki offline';
const marked = 'Zapisz zakres prac';
const dateText = 'Pierwsze opracowanie';
const baseId = 1765301000000;
const long = Array.from({length: 18},(_,i)=>'### Krok '+(i+1)+'\n\n'+paragraph).join('\n\n');
function doc(i,title,question,answer) {
 return {createdAt:baseId+i,name:title,messages:[
  {versions:[{type:'singleStep',role:'user',content:[{type:'text',text:question}]}],currentlySelected:0},
  {versions:[{type:'multiStep',role:'assistant',steps:[{type:'contentBlock',content:[{type:'text',text:answer}]}]}],currentlySelected:0},
 ]};
}
const filename = i => (baseId+i)+'.conversation.json';
async function put(root,i,value) {
 await fs.mkdir(root,{recursive:true});
 await fs.writeFile(path.join(root,filename(i)),JSON.stringify(value));
}
function pass(text) { console.log('PASS '+text); }
async function waitReady(page) {
 await page.waitForFunction(()=>document.querySelector('#list').getAttribute('aria-busy')==='false');
}
async function setRange(page,range) {
 await page.locator('#snapshot').selectOption(range);
 await waitReady(page);
}
async function openPanel(page,selector) {
 if (!await page.locator(selector).evaluate(node=>node.open)) await page.locator(selector+' > summary').click();
}
async function chooseChat(page,name) {
 await page.locator('#list .chatselect').filter({hasText:name}).first().click();
 await page.locator('#view .kwdock h2').waitFor();
}
async function main() {
 const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc102-browser-')));
 let service, browser;
 try {
  const branch=path.join(temp,'bardzo-dluga-nazwa-katalogu-testowego-bez-spacji'.repeat(2));
  const source=path.join(branch,'Rozmowy fikcyjne');
  const currentQuestion='Zanim zaczniesz. '+marked+'. Potem sprawdź zgłoszenia.';
  const sourceDoc=doc(1,key,currentQuestion,'## Instrukcja po korekcie\n\n'+long+'\n\n```js\nconsole.log("Polskie znaki: ąęłż");\n```');
  const oldDoc=doc(1,'Pierwszy szkic instrukcji',currentQuestion,dateText+'\n\n'+long);
  await put(source,1,sourceDoc);
  await put(source,2,doc(2,'Pytanie bezpowiązania'.repeat(16),'Wyniki prognozy','Fikcyjne dane meteorologiczne'));
  await put(source,3,doc(3,'Mapa terenowa','Jak narysować szlak?','Użyj mapy offline.'));
  const paths=await openArchive(source,path.join(branch,'Archiwum fikcyjne'));
  await put(path.join(paths.backups,dates[0],'conversations'),1,oldDoc);
  await put(path.join(paths.backups,dates[0],'conversations'),4,doc(4,'Wycieczka z wcześniejszej kopii','Wpis archiwalny','Tylko w archiwum'));
  await put(path.join(paths.backups,dates[1],'conversations'),1,sourceDoc);
  await put(path.join(paths.backups,dates[1],'conversations'),3,doc(3,'Mapa terenowa','Jak narysować szlak?','Użyj mapy offline.'));
  const start = () => startReader(paths,{authorize:async()=>true,openFolder:async()=>{}});
  service=await start();
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM || undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  console.log('Chromium '+browser.version());
  const context=await browser.newContext({locale:'pl-PL',viewport:{width:1366,height:768},acceptDownloads:true});
  const page=await context.newPage();
  const requests=[], errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{ if (/^https?:/.test(req.url()) && new URL(req.url()).origin!==service?.origin) requests.push(req.url()); });
  await page.addInitScript(()=>{window.print=()=>{window.printInvoked=true;};});
  const shot=async(name)=>{if(previews){await fs.mkdir(previews,{recursive:true});await page.screenshot({path:path.join(previews,name),fullPage:true,animations:'disabled'});}};
  await page.goto(service.url); await waitReady(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  assert.equal(await page.locator('#kcAvailableCount').innerText(),'4');
  await chooseChat(page,'Wycieczka');
  await page.locator('#list .chatitem').filter({hasText:'Wycieczka'}).locator('[data-action="favorite"]').click();
  await page.waitForFunction(()=>document.querySelector('#countFav').textContent==='1');

  await setRange(page,'last10');
  await chooseChat(page,key);
  const target=page.locator('#list .chatitem').filter({hasText:key});
  await target.locator('[data-action="rename"]').click();
  await page.locator('.kc-common-dialog input').fill('Moja instrukcja offline');
  await page.locator('.kc-common-dialog .kc-dialog-accept').click();
  await page.getByText('Moja instrukcja offline',{exact:true}).first().waitFor();
  await page.locator('#list .chatitem').filter({hasText:'Moja instrukcja'}).locator('[data-action="favorite"]').click();
  await openPanel(page,'#view .notepanel');
  const note=page.locator('#view .notepanel textarea');
  await note.fill('Bezpieczna notatka w języku polskim.');
  await page.locator('#view .notepanel input[type="text"]').fill('Wiedza offline');
  await page.locator('#view .notepanel').getByRole('button',{name:'Zapisz',exact:true}).click();
  await page.locator('#view .notestatus').getByText('Pomyślnie zapisano notatkę').waitFor();

  await page.evaluate((text)=>{
   const walker=document.createTreeWalker(document.querySelector('#view'),NodeFilter.SHOW_TEXT);
   let item;
   while ((item=walker.nextNode())) {
    const offset=item.textContent.indexOf(text);
    if(offset<0 || !item.parentElement.closest('[data-kwmessage]')) continue;
    const selection=window.getSelection();
    const range=document.createRange(); range.setStart(item,offset); range.setEnd(item,offset+text.length);
    selection.removeAllRanges(); selection.addRange(range);
    document.querySelector('#view .kwmarks button.mint').click();
    return;
   }
   throw new Error('Synthetic text range missing');
  },marked);
  await page.locator('#view mark.kwmark').getByText(marked,{exact:true}).waitFor();
  for (const range of ['combined','archives','latest','last30','live']) {
   await setRange(page,range);
   await page.locator('#view .kwdock h2').getByText('Moja instrukcja offline').waitFor();
   await page.locator('#view mark.kwmark').getByText(marked,{exact:true}).waitFor();
   assert.equal(await note.inputValue(),'Bezpieczna notatka w języku polskim.');
  }
  await page.locator('#favFilter').click(); await waitReady(page);
  assert.match(await page.locator('#kcFilterHint').innerText(),/Ulubione: 1 z 2/);
  await page.locator('#kcFilterHint button').click();
  await waitReady(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  await page.locator('#search').fill('Moja instrukcja');
  await page.locator('#kcResults').getByText(/1/).waitFor();
  await page.locator('#snapshot').selectOption('snapshot');
  await page.locator('#kcSnapshotList button').first().click();
  await waitReady(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'snapshot');

  await openPanel(page,'#kcHistory');
  await page.locator('#kcHistory .kc-version').filter({hasText:'Pierwszy szkic'}).click();
  await page.locator('#view').getByText(dateText,{exact:true}).waitFor();
  assert.equal(await page.locator('#view mark.kwmark').count(),0);
  await openPanel(page,'#kcExport');
  await page.locator('#view').evaluate(el=>{el.scrollTop=500;});
  await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('kc-card-workspace-v1')).top>100);
  await page.reload(); await waitReady(page);
  await page.locator('#view').getByText(dateText,{exact:true}).waitFor();
  assert.equal(await page.locator('#snapshot').inputValue(),'snapshot');
  assert.equal(await page.locator('#search').inputValue(),'Moja instrukcja');
  assert.equal(await page.locator('#favFilter').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#kcExport').evaluate(el=>el.open),true);
  assert.equal(await page.locator('#kcHistory').evaluate(el=>el.open),true);
  assert.equal(await page.locator('#view .notepanel').evaluate(el=>el.open),true);
  assert.equal(await page.locator('#view').evaluate(el=>el.scrollTop),500);
  pass('Zakreślenie ograniczone do treści; wspólne tytuł, notatka i kategoria; F5 odtwarza kopię, ulubione, frazę, wersję, panele i przewinięcie');

  const previous=service.origin;
  await service.close(); service=await start(); assert.notEqual(service.origin,previous);
  await page.goto(service.url); await waitReady(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  await chooseChat(page,'Moja instrukcja');
  await page.locator('#view mark.kwmark').getByText(marked,{exact:true}).waitFor();
  await openPanel(page,'#view .notepanel');
  assert.equal(await note.inputValue(),'Bezpieczna notatka w języku polskim.');
  await openPanel(page,'#kcArchiveDetails');
  await page.locator('#kcRebuild').click();
  await page.locator('.kc-common-dialog .kc-dialog-accept').click();
  await page.locator('.kc-toasts').getByText(/odbudowany/).waitFor();
  await page.locator('#view mark.kwmark').getByText(marked,{exact:true}).waitFor();
  await page.locator('#kcBackup').click();
  await page.locator('.kc-toasts').getByText(/została utworzona/).waitFor();
  await waitReady(page);
  assert.equal(await note.inputValue(),'Bezpieczna notatka w języku polskim.');
  pass('Dane użytkownika utrzymane po restarcie i zmianie portu, odbudowie SQLite i wykonaniu kopii');

  await openPanel(page,'#kcExport');
  await page.locator('#kcExportScope').selectOption('favorites');
  await page.locator('.kc-format').filter({hasText:'MD'}).click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);
  const text=await fs.readFile(await file.path(),'utf8');
  assert.match(text,/Moja instrukcja offline/); assert.match(text,/Bezpieczna notatka/);
  assert.match(text,/Wycieczka z wcześniejszej kopii/); assert.match(text,/Polskie znaki: ąęłż/);
  assert.doesNotMatch(text,/Wyniki prognozy/);
  await page.locator('#printSize').selectOption('12');
  await page.locator('#print').click();
  assert(await page.evaluate(()=>window.printInvoked));
  if (previews) {
   await fs.mkdir(previews,{recursive:true});
   const pdf=await page.pdf({path:path.join(previews,'07-wydruk-PDF.pdf'),format:'A4',printBackground:true});
   assert(pdf.subarray(0,5).equals(Buffer.from('%PDF-')));
  }
  pass('Eksport ulubionych Markdown z notatką, polskimi znakami i kodem oraz wydruk PDF aktywnej rozmowy');

  let combinations=0;
  for (const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,800],[440,850]]) {
   await page.setViewportSize({width,height});
   for (const lang of ['PL','EN']) {
    await page.locator('#lang'+lang).evaluate(button=>button.click());
    for (const theme of ['', 'light', 'navy', 'amoled']) {
     await page.locator('[data-theme="'+theme+'"]').evaluate(button=>button.click());
     for (const scale of ['80','90','100','110','125','150']) {
      const probe = await page.locator('#uiScale').evaluate((select,value)=>{
       select.value=value;select.dispatchEvent(new Event('change'));
       const aside=document.querySelector('aside');
       const parent=document.querySelector('#kcExport').getBoundingClientRect();
       const children=[...document.querySelectorAll('#kcExport button, #kcExport select')].map(e=>e.getBoundingClientRect());
       return {horizontal:document.documentElement.scrollWidth>innerWidth+2,
        sidebar:aside.scrollWidth>aside.clientWidth+2,
        buttons:children.some(box=>box.left<parent.left-2||box.right>parent.right+2)};
      },scale);
      assert.deepEqual(probe,{horizontal:false,sidebar:false,buttons:false},[width,lang,theme,scale].join('/'));
      combinations++;
     }
    }
   }
  }
  assert.equal(combinations,240);
  await page.locator('#uiScale').selectOption('100');
  await page.locator('#langPL').click();
  const labels=[['','01-grafit.png'],['light','02-jasny.png'],['navy','03-granat.png'],['amoled','04-amoled.png']];
  await page.setViewportSize({width:1366,height:768});
  await page.locator('#view').evaluate(el=>{el.scrollTop=0;});
  await page.evaluate(()=>{
   for (const selector of ['#kcArchiveDetails','#kcExport','#view .notepanel']) document.querySelector(selector).open=false;
   document.querySelector('#kcListScroll').scrollTop=0;
  });
  for (const [theme,name] of labels) {
   await page.locator('[data-theme="'+theme+'"]').evaluate(button=>button.click());
   await page.locator('#kcListScroll').evaluate(el=>{el.scrollTop=0;});
   await shot(name);
  }
  await page.locator('[data-theme=""]').evaluate(button=>button.click());
  await openPanel(page,'#kcExport');
  if(previews) await page.locator('#kcExport').screenshot({path:path.join(previews,'05-panel-eksportu.png'),animations:'disabled'});
  await page.setViewportSize({width:440,height:850});
  await page.locator('#view').evaluate(el=>{el.scrollTop=0;});
  await shot('06-szerokosc-440.png');
  pass('240 kombinacji viewportu, skali, języka i motywu bez poziomego przewijania i wystawania przycisków');

  await page.locator('#snapshot').selectOption('snapshot');
  await page.locator('#kcSnapshotList button').filter({hasText:'10.12.2020'}).first().click();
  await waitReady(page);
  await fs.rename(path.join(paths.backups,dates[0]),path.join(temp,'izolowana-kopia-przeniesiona'));
  await page.reload(); await waitReady(page);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  assert.match(await page.locator('#notice').innerText(),/kopia jest niedostępna/);
  await page.locator('#search').fill('Niezgodna absurdalna fraza');
  await page.locator('#view').getByText(/Brak wyników/).first().waitFor();
  await page.locator('#search').press('Escape');
  await waitReady(page);
  pass('Niedostępna kopia ma widok zastępczy, a pusty wynik można wyczyścić klawiszem Esc');
  assert.deepEqual(requests,[]); assert.deepEqual(errors,[]);
  pass('Zero zewnętrznych żądań i wyjątków strony');
 } finally {
  await browser?.close();
  await service?.close();
  await fs.rm(temp,{force:true,recursive:true,maxRetries:3,retryDelay:50});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
