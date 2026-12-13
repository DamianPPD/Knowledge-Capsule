// SPDX-License-Identifier: GPL-3.0-or-later
// Optional verification harness. Set KC_CHROMIUM to a Chromium executable.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const build=path.resolve(process.argv[2]||'dist');
const previews=process.argv[3] && path.resolve(process.argv[3]);
const {openArchive}=require(path.join(build,'archive.js'));
const {startReader}=require(path.join(build,'localReader.js'));

const ids=[1765301000000,1765301000001,1765301000002,1765301000003];
function doc(id,title,answer){
 return {createdAt:id,name:title,messages:[
  {versions:[{type:'singleStep',role:'user',content:[{type:'text',text:'Jak uporządkować notatki z tego projektu?'}]}],currentlySelected:0},
  {versions:[{type:'multiStep',role:'assistant',steps:[{type:'contentBlock',content:[{type:'text',text:answer}]}]}],currentlySelected:0},
 ]};
}
const save=(folder,value)=>fs.writeFile(path.join(folder,value.createdAt+'.conversation.json'),JSON.stringify(value,null,2)+'\n');
const live=[
 doc(ids[0],'Katalog wiedzy offline','## Plan biblioteki\n\n1. Zapisuj źródła i datę ustaleń.\n2. Łącz odpowiedzi w krótkie notatki.\n\n**Przykład:** książki, mapy i instrukcje.\n\n| Materiał | Status |\n|---|---|\n| Mapy | Zapisane |\n| Instrukcje | Do przeglądu |'),
 doc(ids[1],'Oznaczenia na mapie','### Legenda mapy\n\nZaznacz drogę, utrudnienia i miejsca postoju. Przechowuj też numer wydania mapy.'),
 doc(ids[2],'Porządek w notatkach','### krótka instrukcja\n\nWybierz wspólną nazwę tematu. Litera < oraz znak & są częścią tekstu.'),
];
const history=[
 doc(ids[0],'Biblioteka offline — pierwszy szkic','## Pierwszy zapis\n\nSpisz książki i mapy. Późniejszy stan będzie bardziej szczegółowy.'),
 live[1],
 doc(ids[3],'Starszy plan wyjazdu','## Szlak\n\nWariant historyczny · syntetyczny przykład zachowany wyłącznie w kopii.'),
];
function pass(name){console.log('PASS '+name);}
async function main(){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'kc10-browser-'));
 const source=path.join(temp,'lm-source');
 await fs.mkdir(source);
 const folder=path.join(temp,'archiwum-testowe');
 let browser,service;
 try {
  const paths=await openArchive(source,folder);
  for(const value of live)await save(source,value);
  for(const name of ['2026-12-01_09-30-10','2026-12-05_18-15-00']){
   const snapshot=path.join(paths.backups,name,'conversations');
   await fs.mkdir(snapshot,{recursive:true});
   for(const value of history)await save(snapshot,value);
  }
  service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{}});
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM || undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  console.log('Chromium '+browser.version());
  const context=await browser.newContext({locale:'pl-PL',viewport:{width:1440,height:1000},acceptDownloads:true});
  const page=await context.newPage();
  const outside=[];const errors=[];
  context.on('request',req=>{if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==service?.origin)outside.push(req.url());});
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{window.print=()=>{window.printInvoked=true;};});
  await page.goto(service.url);
  if(await page.locator('#langPL').isVisible())await page.locator('#langPL').click();
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===4);
  assert.equal(await page.locator('#snapshot').inputValue(),'combined');
  await page.locator('#snapshot').selectOption('live');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===3);
  assert((await page.locator('#kcProtection').innerText()).includes('zabezpieczenia'));
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===3);
  assert.equal((await fs.readdir(paths.backups)).filter(n=>/^\d{4}-/.test(n)).length,2);
  pass('Aktualne rozmowy, komunikat o braku kopii treści i ponowne wczytanie bez zapisu');
  await page.getByRole('button',{name:/Katalog wiedzy offline/}).first().click();
  await page.locator('#view').getByText('Plan biblioteki',{exact:true}).waitFor();
  const shot=async name=>{if(previews){await fs.mkdir(previews,{recursive:true});await page.screenshot({path:path.join(previews,name),animations:'disabled'});}};
  await shot('01-aktualne-PL.png');
  await page.locator('#snapshot').selectOption('combined');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===4);
  await page.getByRole('button',{name:/Starszy plan wyjazdu/}).first().click();
  await page.locator('#view').getByText('Szlak',{exact:true}).waitFor();
  await page.locator('#view').locator('#kcHistory summary').click();
  assert.equal(await page.locator('#kcHistory button.kc-version').count(),1);
  await page.locator('#kcHistory').getByRole('button',{name:/Oryginalne zapisy/}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#kcHistory button.kc-version').length===2);
  pass('Widok łączony przywraca widoczność usuniętej rozmowy i zachowuje pochodzenie w kilku kopiach');
  await page.locator('#search').fill('Pierwszy zapis');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===1);
  await page.getByRole('button',{name:/Katalog wiedzy offline/}).first().click();
  await page.getByRole('button',{name:'Otwórz pasującą wersję',exact:true}).click();
  await page.locator('#view').getByText('Pierwszy zapis',{exact:true}).waitFor();
  await page.locator('#search').fill('');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===4);
  pass('Wynik wyszukiwania prowadzi bezpośrednio do pasującej starszej wersji');
  await page.locator('#snapshot').selectOption('snapshot');
  const dialog=page.locator('#kcSnapshotPicker');
  await dialog.getByRole('button',{name:/01\.12\.2026|1\.12\.2026|2026-12-01/}).first().click();
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===3);
  assert.match(await page.locator('#kcScope').innerText(),/Przeglądasz kopię/);
  await page.getByRole('button',{name:/Biblioteka offline.*pierwszy szkic/}).first().click();
  await page.locator('#view').getByText('Pierwszy zapis',{exact:true}).waitFor();
  await page.locator('#kcBackup').click({clickCount:2});
  await page.waitForFunction(()=>/Kopia zapasowa została utworzona/.test(document.querySelector('.kc-toasts')?.textContent||''));
  await page.waitForFunction(()=>!document.querySelector('#kcBackup').disabled);
  assert.equal((await fs.readdir(paths.backups)).filter(n=>/^\d{4}-/.test(n)).length,3);
  await page.locator('#kcBackup').click();
  await page.waitForFunction(()=>/Nie utworzono dodatkowej kopii/.test(document.querySelector('.kc-toasts')?.textContent||''));
  assert.equal((await fs.readdir(paths.backups)).filter(n=>/^\d{4}-/.test(n)).length,3);
  pass('Wybór konkretnej daty, ręczny zapis bieżącego źródła z widoku historycznego i pominięcie duplikatu');
  await page.locator('#langEN').click();
  await page.locator('button[data-theme="light"]').click();
  await page.locator('#snapshot').selectOption('archives');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===4);
  await page.getByRole('button',{name:/Katalog wiedzy offline/}).first().click();
  await page.locator('#view').getByText('Plan biblioteki',{exact:true}).waitFor();
  if (!await page.locator('#kcHistory').evaluate(panel=>panel.open)) await page.locator('#kcHistory summary').click();
  await page.locator('#kcArchiveDetails > summary').click();
  assert.match(await page.locator('#kcDisk').innerText(),/Free space/);
  await shot('02-archiwum-EN.png');
  assert.match(await page.locator('#kcBackup').innerText(),/Create backup/);
  pass('Języki PL/EN, motyw jasny, historia i dane dysku');
  await page.locator('#kcExport summary').click();
  await page.locator('.kc-format').filter({hasText:'TXT'}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);
  assert.match(download.suggestedFilename(),/\.txt$/);
  assert.match(await fs.readFile(await download.path(),'utf8'),/Plan biblioteki/);
  await page.locator('#print').click();
  assert(await page.evaluate(()=>window.printInvoked));
  const pdf=await page.pdf({printBackground:true});
  assert(pdf.subarray(0,5).equals(Buffer.from('%PDF-')));
  pass('Rzeczywisty eksport TXT oraz generowanie PDF przez mechanizm wydruku Chromium');
  for(const width of [1024,440]){
   await page.setViewportSize({width,height:900});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const scroll=await page.evaluate(()=>document.documentElement.scrollWidth);
   assert(scroll<=width+3,`${width}: unexpected horizontal overflow ${scroll}`);
  }
  await page.locator('#kcArchiveDetails > summary').click();
  await page.locator('#kcExport summary').click();
  await page.locator('#snapshot').selectOption('live');
  await page.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===3);
  await shot('03-wezszy-ekran.png');
  pass('Układ w szerokościach 1440, 1024 i 440 px');
  const legacy=await context.newPage();
  legacy.on('pageerror',error=>errors.push(error.message));
  await legacy.addInitScript(()=>{window.print=()=>{window.printInvoked=true;};});
  await legacy.goto(pathToFileURL(path.resolve(__dirname,'..','reader.html')).href);
  await legacy.locator('#archiveDir').setInputFiles(paths.backups);
  await legacy.waitForFunction(()=>document.querySelector('#snapshot option[value="latest"]'));
  await legacy.locator('#snapshot').selectOption('latest');
  await legacy.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===3);
  await legacy.locator('#snapshot').selectOption('2026-12-01_09-30-10');
  await legacy.locator('#search').fill('Pierwszy');
  await legacy.getByRole('button',{name:/Biblioteka offline.*pierwszy szkic/}).first().click();
  await legacy.waitForFunction(()=>document.querySelectorAll('#list .chatitem').length===1);
  assert.match(await legacy.locator('#view').innerText(),/Pierwszy zapis/);
  await legacy.locator('#view .notepanel summary').click();
  await legacy.locator('#view .notepanel textarea').fill('Fikcyjna adnotacja offline');
  await legacy.locator('#view .kc-save-note').click();
  await legacy.locator('#kcOfflineMeta summary').click();
  const [metadataOffline]=await Promise.all([legacy.waitForEvent('download'),legacy.locator('#metaExport').click()]);
  assert.match(await fs.readFile(await metadataOffline.path(),'utf8'),/Fikcyjna adnotacja offline/);
  await legacy.locator('#kcOfflineExport summary').click();
  await legacy.locator('#formatChat').selectOption('md');
  const [chatOffline]=await Promise.all([legacy.waitForEvent('download'),legacy.locator('#export').click()]);
  assert.match(await fs.readFile(await chatOffline.path(),'utf8'),/Pierwszy zapis/);
  await legacy.locator('#print').click();
  assert(await legacy.evaluate(()=>window.printInvoked));
  pass('Czytnik offline otwiera kopie, wyszukuje, zapisuje adnotacje i eksportuje oraz drukuje bez serwera');
  assert.deepEqual(outside,[]);
  assert.deepEqual(errors,[]);
  pass('Zero zewnętrznych żądań podczas normalnej pracy i zero wyjątków przeglądarki');
  const origin=service.origin;
  await service.close();
  await page.locator('#search').fill('biblioteka');
  await page.waitForFunction(()=>/disconnected|server|offline|connection|local reader/i.test(document.body.textContent));
  assert.equal(new URL(page.url()).origin,origin);
  pass('Odłączenie czytnika lokalnego obsłużone w przeglądarce');
 } finally {
  await browser?.close();
  await service?.close();
  await fs.rm(temp,{recursive:true,force:true});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
