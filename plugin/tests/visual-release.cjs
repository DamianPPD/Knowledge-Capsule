// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const build = path.resolve(process.argv[2] || 'dist');
const shots = path.resolve(process.argv[3] || '../views106');
const {openArchive} = require(path.join(build,'archive.js'));
const {startReader} = require(path.join(build,'localReader.js'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const chatName = 'Zażółć 1761000000000.conversation.json';
const manualName = 'Wybór ręczny.json';
const date = '2026-02-11_17-20-19';
const fixture = (name,text,createdAt=1761000000000) => Buffer.from('\uFEFF'+JSON.stringify({name,createdAt,conversationId:'kc-fixture-'+createdAt,extra:{keep:true},
 messages:[{role:'user',content:'Jak sprawdzić fikcyjną kopię?'},{role:'assistant',model:'Model demonstracyjny',
 content:text,reasoning:'Przykładowe dane źródłowe'}]},null,2).replace(/\n/g,'\r\n')+'\r\n');
const toolbar = ['.theme-switch','.screen-control','.scale-control','.kc-print-tools','.language-switch','#help'];
async function download(page,expectedName,expectedBytes) {
 const details = page.locator('#view .kc-original-json');
 const wasOpen = await details.evaluate(node=>node.open);
 const [file] = await Promise.all([page.waitForEvent('download'),details.locator('button').click()]);
 assert.equal(file.suggestedFilename(),expectedName);
 assert.equal(hash(await fs.readFile(await file.path())),hash(expectedBytes));
 assert.equal(await details.evaluate(node=>node.open),wasOpen);
 await page.getByText(/Pobieranie pliku JSON uruchomione|JSON file download started/).first().waitFor();
}

async function main() {
 const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'kc106-browser-')));
 let browser,service;
 try {
  const source=path.join(temp,'source');
  await fs.mkdir(source);
  const paths=await openArchive(source,path.join(temp,'data'));
  const historical=path.join(paths.backups,date,'conversations');
  await fs.mkdir(historical,{recursive:true});
  const topic='Kontrola fikcyjnej kopii';
  const live=fixture(topic,'Aktualny wynik kontroli plików demonstracyjnych.');
  const earlier=fixture(topic,'Wcześniejszy wynik kontroli.');
  const manual=fixture('Rozmowa wczytana ręcznie','Ręcznie wybrany plik.',1761000000100);
  await fs.writeFile(path.join(source,chatName),live);
  await fs.writeFile(path.join(historical,chatName),earlier);
  for (let i=1;i<33;i++) {
   const filename=(1761000000000-i)+'.conversation.json';
   const bytes=fixture('Fikcyjna rozmowa '+i,'Notatka demonstracyjna '+i+'.',1761000000000-i);
   await fs.writeFile(path.join(source,filename),bytes);
   await fs.writeFile(path.join(historical,filename),bytes);
  }
  const manualFile=path.join(temp,manualName);
  await fs.writeFile(manualFile,manual);
  service=await startReader(paths,{authorize:async()=>true,openFolder:async()=>{}});
  const offlineFile=path.join(temp,'reader.html');
  const served=Buffer.from(await (await fetch(new URL('offline',service.url))).arrayBuffer());
  const local=await fs.readFile(path.join(__dirname,'..','reader.html'));
  assert.deepEqual(served,local);
  await fs.writeFile(offlineFile,local);
  await fs.mkdir(shots,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.KC_CHROMIUM||undefined,args:[
   '--no-sandbox','--disable-dev-shm-usage','--enable-experimental-web-platform-features','--enable-blink-features=CustomizableSelect']});
  const config={locale:'pl-PL',viewport:{width:1440,height:900},acceptDownloads:true};
  const plugin=await browser.newPage(config),offline=await browser.newPage(config);
  const errors=[],external=[];
  for (const page of [plugin,offline]) {
   page.on('pageerror',error=>errors.push(error.message));
   page.on('request',request=>{
    const url=request.url();
    if(/^https?:/.test(url) && (page===offline || !url.startsWith(service.origin+'/')))external.push(url);
   });
  }
  await plugin.goto(service.url);
  await offline.goto(pathToFileURL(offlineFile).href);
  await offline.locator('#archiveDir').setInputFiles(paths.backups);
  const openChat=async page=>{
   await page.locator('#list .chatselect').filter({hasText:topic}).first().click();
   await page.locator('#view .kc-original-json').waitFor();
  };
  await openChat(plugin);await openChat(offline);
  assert.match(await plugin.title(), /· 1\.0\.0$/);
  assert.match(await offline.title(), /· 2\.0\.0$/);
  assert.equal(await plugin.locator('.brand .version').innerText(),'1.0.0');
  assert.equal(await offline.locator('.brand .version').innerText(),'2.0.0');
  const checks=[];
  for (const [page,mode] of [[plugin,'wtyczka'],[offline,'html']]) {
   await page.locator('.kc-toast-close').evaluateAll(buttons=>buttons.forEach(button=>button.click()));
   for (const [dataTheme,theme] of [['','grafit'],['light','jasny'],['navy','granat'],['amoled','amoled']]) {
    await page.locator('[data-theme="'+dataTheme+'"]').evaluate(button=>button.click());
    for (const lang of ['PL','EN']) {
     await page.locator('#lang'+lang).click();
     for (const viewport of [{width:1440,height:900},{width:440,height:850}]) {
      await page.setViewportSize(viewport);
      const result=await page.evaluate(selectors=>{
       const rect=selector=>document.querySelector(selector).getBoundingClientRect();
       const height=selectors.map(s=>rect(s).height);
       const bands=Array.from(document.querySelectorAll('#kcSidebarTools .kc-tone > summary'),el=>({
        background:getComputedStyle(el).backgroundColor,wedge:getComputedStyle(el.querySelector('.kc-panel-icon'),'::before').clipPath
       }));
       const brand=document.querySelector('.brand'),label=document.querySelector('.kc-source>label');
       const print=document.querySelector('.kc-print-tools');
       const bottom=rect('.kc-source>label').bottom;
       return {height,bands,separator:getComputedStyle(brand).borderBottomWidth,spacing:rect('#snapshot').top-bottom,
        sourceGap:rect('.kc-source>label').top-rect('.brand').bottom,
        labelColor:getComputedStyle(label).color,iconColor:getComputedStyle(label.querySelector('svg')).color,
        arrow:[getComputedStyle(document.getElementById('snapshot')).backgroundPosition,
         getComputedStyle(document.getElementById('snapshot'),'::after').content],
        printFill:getComputedStyle(print).backgroundColor,printDivider:getComputedStyle(print.querySelector('label')).borderInlineStartWidth,
        listBefore:getComputedStyle(document.getElementById('kcListTop'),'::before').clipPath};
      },toolbar);
      assert(result.height.every(value=>value>0),JSON.stringify({mode,lang,theme,viewport,result}));
      assert(Math.max(...result.height)-Math.min(...result.height)<=1,JSON.stringify({mode,lang,theme,viewport,result}));
      assert.equal(new Set(result.bands.map(panel=>panel.background)).size,4);
      assert(result.bands.every(panel=>panel.wedge.startsWith('polygon')));
      assert.equal(result.separator,'1px');
      assert(result.spacing>=0 && result.spacing<=3 && result.sourceGap>result.spacing,JSON.stringify({mode,lang,theme,viewport,result}));
      assert.equal(result.labelColor,result.iconColor);
      assert(['right 7px 50%','calc(100% - 7px) 50%'].includes(result.arrow[0]));
      assert.equal(result.arrow[1],'none');
      assert.equal(result.printDivider,'1px');
      assert.notEqual(result.printFill,'rgba(0, 0, 0, 0)');
      assert.match(result.listBefore,/^polygon/);
      assert.equal(await page.locator('#kcListTop svg').count(),1);
      checks.push({mode,lang,theme,width:viewport.width,controlHeights:result.height});
      if(lang==='PL' && viewport.width===1440)await page.screenshot({path:path.join(shots,mode+'-'+theme+'.png')});
     }
    }
   }
   await page.setViewportSize(config.viewport);
   await page.locator('#langPL').click();
   await page.locator('[data-theme=""]').evaluate(button=>button.click());
   assert.match(await page.locator('#kcResults').innerText(),/33/);
   const stable=await page.evaluate(()=>{
    const heading=document.getElementById('kcListTop'), scroll=document.getElementById('kcListScroll');
    const before=heading.getBoundingClientRect().top;
    scroll.scrollTop=900;
    return {before,after:heading.getBoundingClientRect().top,moved:scroll.scrollTop};
   });
   assert(stable.moved>0);assert.equal(stable.before,stable.after);
   await page.locator('#search').fill('Fikcyjna rozmowa 28');
   await page.waitForFunction(()=>/1\s*$/.test(document.getElementById('kcResults').textContent));
   await page.locator('#search').fill('');
   await page.waitForFunction(()=>/33\s*$/.test(document.getElementById('kcResults').textContent));
   await openChat(page);
  }

  await download(plugin,chatName,live);
  const history=plugin.locator('#kcHistory');
  await history.locator('summary').click();
  await history.locator('.kc-version:not([aria-current="true"])').first().click();
  await plugin.getByText('Wcześniejszy wynik kontroli.',{exact:true}).waitFor();
  await download(plugin,chatName,earlier);
  await plugin.locator('#view .kc-original-json summary').click();
  await download(plugin,chatName,earlier);
  await download(offline,chatName,earlier);
  await offline.locator('#files').setInputFiles(manualFile);
  await offline.locator('#list .chatselect').filter({hasText:'Rozmowa wczytana ręcznie'}).click();
  await download(offline,manualName,manual);
  await plugin.locator('#kcManual input[type=file]').first().setInputFiles(manualFile);
  await plugin.locator('#list .chatselect').filter({hasText:'Rozmowa wczytana ręcznie'}).click();
  await download(plugin,manualName,manual);
  await plugin.locator('#snapshot').selectOption('live');
  await openChat(plugin);
  await plugin.locator('.kc-toast-close').evaluateAll(buttons=>buttons.forEach(button=>button.click()));
  await fs.unlink(path.join(source,chatName));
  await plugin.locator('#view .kc-original-download').click();
  await plugin.getByText('Nie można pobrać oryginalnego pliku JSON',{exact:true}).waitFor();
  assert.deepEqual(await fs.readdir(paths.backups),[date]);
  assert.deepEqual(await fs.readFile(path.join(historical,chatName)),earlier);
  const legacyFile=path.join(temp,'legacy-preview.html');
  const embedded={snapshots:[{name:date,files:[{name:chatName,key:'a',modified:1761000000000}]}],
   documents:{a:JSON.parse(earlier.toString('utf8').slice(1))},errors:[]};
  const legacy=local.toString('utf8').replace('{"snapshots":[],"documents":{},"errors":[]}',JSON.stringify(embedded));
  await fs.writeFile(legacyFile,legacy);
  await offline.goto(pathToFileURL(legacyFile).href);
  await openChat(offline);
  const preview=offline.locator('#view .kc-original-json');
  const unexpectedDownloads=[];
  offline.on('download',file=>unexpectedDownloads.push(file.suggestedFilename()));
  await preview.locator('button').click();
  await offline.getByText('Oryginalny plik nie jest dostępny',{exact:true}).waitFor();
  assert.equal(await preview.evaluate(node=>node.open),false);
  await preview.locator('summary').click();
  await preview.getByText('Podgląd odtworzonych danych. Oryginalny plik nie jest dostępny.',{exact:true}).waitFor();
  assert.deepEqual(unexpectedDownloads,[]);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(shots,'geometria-2.0.0.json'),JSON.stringify(checks,null,2)+'\n');
  console.log('PASS Chromium '+browser.version()+' | '+checks.length+' układy | 6 pobrań o zgodnym SHA-256 | oba interfejsy | /offline = '+hash(served));
 } finally {
  await browser?.close();await service?.close();await fs.rm(temp,{recursive:true,force:true,maxRetries:3});
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
