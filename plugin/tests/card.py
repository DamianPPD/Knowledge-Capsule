"""Integration with isolated synthetic files. Run after tsc. Requires Python Playwright."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import tempfile,subprocess,os,shutil,json
root=Path(__file__).resolve().parents[1]
errors=[]
def openpage(ctx,mode="card"):
 code="""const {startReader}=require('./dist/localReader');
 const {openArchive}=require('./dist/archive');
 const [base,mode]=process.argv.slice(1);
 (async()=>{
 const paths=await openArchive(base+'/fake',base+'/archive');
 const live=await startReader(paths,{mode,keyDir:base+'/keys',authorize:async()=>true,openFolder:async()=>{}});
 console.log(live.url);const timer=setTimeout(()=>live.close(),45000);
 const result=await live.done;await live.close();clearTimeout(timer);console.log(result);
 })().catch(e=>{console.error(e);process.exit(1)})"""
 proc=subprocess.Popen(['node','-e',code,tmp,mode],cwd=root,text=True,stdout=subprocess.PIPE)
 url=proc.stdout.readline().strip()
 assert url.startswith('http://127.0.0.1:')
 p=ctx.new_page()
 p.set_default_timeout(6000)
 p.on('pageerror',lambda e:(print('ERROR',e.stack[:440]),errors.append(e)))
 p.on('console',lambda msg:print('console',msg.text[:100]) if msg.type=='error' else None)
 p.goto(url)
 try:
  p.locator('#list .chatselect').first.wait_for()
  p.locator('#view .msg').first.wait_for()
 except:
  print(p.inner_text('body')[:650]);proc.terminate();raise
 print(p.inner_text('#cardStatus'),p.inner_text('#kcResults'))
 if mode=='card':
  print(proc.communicate(timeout=6)[0]);assert proc.returncode==0
 return p,proc
def shoot(p,name):
 if 'OUT' in os.environ:p.screenshot(path=os.environ['OUT']+'/'+name+'.png')
def find(p):
 p.fill('#search','')
 p.locator('#list .chatselect').first.click()
 if not p.locator('.notepanel textarea').is_visible():p.locator('.notepanel summary').click()
 return p.locator('.notepanel textarea')
with tempfile.TemporaryDirectory(prefix='KC qa ') as tmp,sync_playwright() as pw:
 path=Path(tmp)/'fake';shutil.copytree(root.parent/'demo/conversations',path)
 def start():
  return pw.chromium.launch_persistent_context(tmp+'/test',executable_path=os.environ.get('CHROMIUM'),locale='pl-PL',viewport={'width':1500,'height':865})
 # Simulate the metadata file from a 1.0 installation.
 archive=Path(tmp)/'archive'/'LM-Studio-Plugin'
 archive.mkdir(parents=True)
 legacy=archive/'kc-reader-metadata-v1.json'
 old=json.dumps(dict(format='kapsula-wiedzy-10',metadata={},unresolved=[],preferences={'kw-reading-size':'18'}))
 legacy.write_text(old)
 ctx=start()
 a,_=openpage(ctx)
 expect(a.locator('#readingSize')).to_have_value('18')
 a.select_option('#readingSize','16')
 a.fill('#search','Planowanie nauki')
 expect(a.locator('.chatselect')).to_have_count(1)
 a.fill('#search','')
 expect(a.locator('.chatselect')).to_have_count(10)
 a.wait_for_timeout(300)
 shoot(a,'pl')
 a.locator('[data-theme="light"]').first.click()
 a.locator('#langEN').click()
 a.wait_for_timeout(350)
 shoot(a,'light')
 a.locator('#langPL').click()
 a.locator('[data-theme=""]').first.click()
 a.locator('.chatselect').first.click()
 print(a.locator('.chatselect').first.inner_text())
 ctx.set_offline(True)
 field=find(a);field.fill('Żółta 123')
 a.locator('.notepanel').get_by_text('Zapisz',exact=True).click()
 a.wait_for_timeout(500);print(a.locator('.notepanel').inner_text())
 shoot(a,'edit')
 a.locator('.chatitem button[aria-pressed]').first.click()
 expect(a.locator('#countFav')).to_have_text('1')
 ctx.set_offline(False)
 b,_=openpage(ctx)
 assert find(b).input_value()=='Żółta 123'
 expect(b.locator('#countFav')).to_have_text('1')
 def save(page,value):
  area=page.locator('.notepanel textarea')
  area.fill(value)
  page.locator('.notepanel').get_by_text('Zapisz',exact=True).click()
  expect(area).to_be_enabled()
 save(b,'Nowa 222')
 save(a,'Stara 111')
 expect(a.locator('.notepanel')).to_contain_text('Nowa 222')
 assert a.locator('.notepanel textarea').input_value()=='Stara 111'
 shoot(a,'stale')
 print('OK · note, favorite, stale edit')
 ctx.close()
 ctx=start()
 c,_=openpage(ctx)
 assert find(c).input_value()=='Nowa 222'
 ctx.set_offline(True)
 with c.expect_download() as ev:c.locator('.kc-original-download').click()
 assert ev.value.path().read_bytes()==(path/ev.value.suggested_filename).read_bytes()
 c.locator('#kcMetaPanel summary').click()
 with c.expect_download() as ev:c.locator('#metaExport').click()
 data=json.loads(ev.value.path().read_text('utf-8-sig'))
 assert 'Nowa 222' in str(data)
 c.locator('#kcMetaPanel summary').click()
 c.locator('#kcExport summary').click()
 with c.expect_download() as ev:c.locator('#export').click()
 assert 'Nowa 222' in ev.value.path().read_text('utf-8-sig')
 c.locator('#kcExport summary').click()
 c.fill('#search','fotograf')
 c.fill('#search','digital photographs')
 expect(c.locator('.chatselect')).to_have_count(1)
 c.fill('#search','')
 expect(c.locator('.chatselect')).to_have_count(10)
 c.locator('#langEN').click()
 expect(c.locator('#cardState')).to_contain_text('Offline')
 shoot(c,'en')
 print('OK · restart, JSON metadata, text export, search, English')
 ctx.set_offline(False)
 d,proc=openpage(ctx,'manage')
 d.locator('#kcBackup').click()
 expect(d.locator('#kcCopyCount')).to_have_text('1',timeout=14000)
 d.locator('#cardEnd').click()
 print(proc.communicate(timeout=6)[0])
 expect(d.locator('#cardState')).to_contain_text('Offline')
 d.select_option('#snapshot','archives')
 expect(d.locator('.chatselect')).to_have_count(10)
 e,_=openpage(ctx)
 expect(e.locator('#kcCopyCount')).to_have_text('1')
 expect(e.locator('.chatselect')).to_have_count(10)
 e.locator('#langPL').click()
 e.select_option('#snapshot','latest')
 e.wait_for_timeout(300)
 shoot(e,'archive')
 assert legacy.read_text()==old
 assert not list(path.glob('*.key'))
 print('OK · manual archive, offline last copy, no duplicate rows')
 e.locator('#kcMetaPanel summary').click()
 e.locator('#metaFile').set_input_files(str(root.parent/'demo/Demo-notes.json'))
 e.get_by_role('button',name='Importuj',exact=True).last.click()
 e.wait_for_timeout(500)
 print('Import:',e.locator('#notice').inner_text())
 with e.expect_download() as ev:e.locator('#metaExport').click()
 meta=json.loads(ev.value.path().read_text('utf-8-sig'))
 assert 'Example note' in str(meta['metadata']) and 'Nowa 222' in str(meta['metadata'])
 assert len(meta['unresolved'])==1
 e.locator('#kcMetaPanel summary').click()
 e.locator('#kcManualFileInput').set_input_files(str(next(path.glob('*.json'))))
 expect(e.locator('#snapshot')).to_have_value('manual')
 expect(e.locator('.chatselect')).to_have_count(1)
 e.set_viewport_size({'width':390,'height':844})
 assert e.evaluate('document.documentElement.scrollWidth')<=390
 ctx.close()
 ctx=start()
 for i in range(491):
  t=1770000000000+i
  (path/(str(t)+'.conversation.json')).write_text(json.dumps({'createdAt':t,'name':f'Page {i}','messages':[{'role':'user','content':'Bursztyn' if not i else str(i)+' Zażółć gęślą jaźń. '*128}]}))
 f,_=openpage(ctx)
 expect(f.locator('#kcLiveCount')).to_have_text('501')
 expect(f.locator('#countAll')).to_have_text('501')
 f.fill('#search','bursztyn')
 expect(f.locator('.chatselect')).to_have_count(1,timeout=10000)
 expect(f.locator('#view .msg').first).to_contain_text('Bursztyn')
 print('OK · 501 live chats + older snapshot')
 ctx.close()
 assert not errors,errors
