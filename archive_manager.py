# Copyright (C) 2026 DamianPPD
# SPDX-License-Identifier: GPL-3.0-or-later
# See LICENSE for the GNU GPL v3 text and BRANDING.md for the GPLv3 section 7(e) notice.

"""Knowledge Capsule — local archive manager, standard library only."""
from pathlib import Path
import datetime as dt
import hashlib, json, os, re, shutil, stat, sys, tempfile, webbrowser

APP = Path(__file__).resolve().parent
CONFIG = Path(os.environ.get('LOCALAPPDATA') or Path.home()/'.config')/'Knowledge-Capsule'/'settings.json'
DEFAULT_SOURCE = Path.home()/'.lmstudio'/'conversations'
DEFAULT_DATA = Path.home()/'Knowledge-Capsule-Data'
STAMP = re.compile(r'\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}')
OPENING = '<script id="backup-data" type="application/json">'

def atomic_write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix='.kc-', suffix='.tmp', dir=path.parent)
    try:
        with os.fdopen(fd,'w',encoding='utf-8',newline='\n') as f: f.write(text)
        os.replace(name,path)
    finally:
        if os.path.exists(name): os.unlink(name)

def inside(p,q):
    return p == q or q in p.parents

def validate(source,data):
    source,data=Path(source).expanduser().resolve(),Path(data).expanduser().resolve()
    if not source.is_dir(): raise ValueError('Source folder does not exist / Folder źródłowy nie istnieje')
    if source == Path(source.anchor) or source == Path.home().resolve(): raise ValueError('Select the conversations folder, not an entire drive or home folder / Wybierz folder rozmów')
    if inside(source,data) or inside(data,source): raise ValueError('Source and destination must be separate / Foldery nie mogą się zawierać')
    if inside(data,APP) or inside(APP,data): raise ValueError('Choose a data folder outside the program directory / Wybierz osobny folder danych poza programem')
    # Reject Git working trees, including ancestor repositories.
    if any((p/'.git').exists() for p in (data,*data.parents)): raise ValueError('Destination cannot be inside a Git repository / Folder danych nie może być w repozytorium Git')
    return source,data

def linked(path):
    info=path.lstat()
    return path.is_symlink() or bool(getattr(info,'st_file_attributes',0)&getattr(stat,'FILE_ATTRIBUTE_REPARSE_POINT',1024))

def safe_files(base):
    for folder,dirs,files in os.walk(base,followlinks=False,onerror=lambda e: (_ for _ in ()).throw(e)):
        here=Path(folder)
        dirs[:]=sorted(d for d in dirs if not linked(here/d))
        for name in sorted(files):
            p=here/name
            if not linked(p) and p.is_file(): yield p

def read_json(path):
    obj=json.loads(path.read_text(encoding='utf-8-sig'))
    if not isinstance(obj,dict): raise ValueError('Expected JSON object')
    canonical=json.dumps(obj,ensure_ascii=True,sort_keys=True,separators=(',',':'),allow_nan=False)
    return obj,hashlib.sha256(canonical.encode('ascii')).hexdigest()

def build_payload(backups):
    payload={'snapshots':[],'documents':{},'errors':[]}
    for folder in sorted(backups.iterdir(),reverse=True):
        if not STAMP.fullmatch(folder.name) or not folder.is_dir() or linked(folder): continue
        conv=folder/'conversations'; status=folder/'STATUS.txt'
        if not conv.is_dir() or linked(conv) or (status.exists() and (linked(status) or not status.read_text(encoding='utf-8',errors='replace').startswith('OK'))):
            payload['errors'].append(folder.name+': incomplete snapshot'); continue
        items=[]
        for f in safe_files(conv):
            if not f.name.lower().endswith('.conversation.json'): continue
            try:
                obj,key=read_json(f)
                payload['documents'].setdefault(key,obj)
                items.append({'name':f.relative_to(conv).as_posix(),'key':key,'modified':int(f.stat().st_mtime*1000)})
            except (OSError,ValueError) as e: payload['errors'].append(folder.name+'/'+f.relative_to(conv).as_posix()+': '+str(e))
        if items: payload['snapshots'].append({'name':folder.name,'files':items})
    return payload

def render_html(template,payload):
    a,sep,b=template.partition(OPENING)
    old,end,c=b.partition('</script>')
    if not sep or not end: raise ValueError('Invalid HTML template')
    if json.loads(old)!={'snapshots':[],'documents':{},'errors':[]}: raise ValueError('Template must be the clean public HTML')
    raw=json.dumps(payload,ensure_ascii=True,allow_nan=False,separators=(',',':')).replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026')
    return a+sep+raw+end+c

def rebuild(data):
    data=Path(data).resolve(); backups=data/'backups'
    if not backups.is_dir(): raise ValueError('No backups folder / Brak folderu kopii')
    if inside(data,APP) or inside(APP,data) or any((p/'.git').exists() for p in (data,*data.parents)): raise ValueError('Unsafe destination / Nieprawidłowy folder danych')
    payload=build_payload(backups)
    viewer=data/'Knowledge-Capsule-Archive.html'
    atomic_write(viewer,render_html((APP/'Knowledge-Capsule.html').read_text(encoding='utf-8'),payload))
    atomic_write(data/'archive-report.txt',f"Snapshots / Kopie: {len(payload['snapshots'])}\nUnique JSON / Unikalne JSON: {len(payload['documents'])}\nSkipped / Pominiete: {len(payload['errors'])}\n"+'\n'.join(payload['errors']))
    return viewer,payload

def backup(source,data):
    source,data=validate(source,data)
    files=list(safe_files(source))
    if not any(f.name.lower().endswith('.conversation.json') for f in files): raise ValueError('No .conversation.json files / Brak plików rozmów')
    backups=data/'backups'; backups.mkdir(parents=True,exist_ok=True)
    stamp=dt.datetime.now().strftime('%Y-%m-%d_%H-%M-%S'); final=backups/stamp
    if final.exists(): raise ValueError('Snapshot already exists; retry after a second / Kopia już istnieje')
    stage=Path(tempfile.mkdtemp(prefix='.incomplete-',dir=backups))
    try:
        conv=stage/'conversations'; conv.mkdir()
        for i,p in enumerate(files,1):
            before=p.stat(); target=conv/p.relative_to(source); target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(p,target); after=p.stat()
            if (before.st_size,before.st_mtime_ns)!=(after.st_size,after.st_mtime_ns): raise RuntimeError('Source changed during backup / Źródło zmieniło się podczas kopiowania')
            print(f'[{i}/{len(files)}] {p.relative_to(source)}',flush=True)
        # A second listing catches files added/removed during copying.
        if set(safe_files(source))!=set(files): raise RuntimeError('Source folder changed / Zmieniono folder źródłowy')
        (stage/'STATUS.txt').write_text('OK\n',encoding='utf-8')
        stage.rename(final)
    except BaseException:
        # Only remove the temporary folder created by this invocation.
        shutil.rmtree(stage,ignore_errors=True); raise
    print('Snapshot saved / Kopia zapisana:',final)
    return rebuild(data)

def settings():
    defaults={'language':'en','source':str(DEFAULT_SOURCE),'data':str(DEFAULT_DATA)}
    try:
        obj=json.loads(CONFIG.read_text(encoding='utf-8'))
        for k in defaults:
            if isinstance(obj.get(k),str) and obj[k]: defaults[k]=obj[k]
    except (OSError,ValueError,AttributeError): pass
    return defaults

def choose_folder(current, prompt):
    print(prompt); print('Enter = folder dialog / okno wyboru; or type path / lub wpisz ścieżkę')
    raw=input('> ').strip().strip('"')
    if raw: return str(Path(os.path.expandvars(raw)).expanduser().resolve())
    root=None
    try:
        import tkinter as tk
        from tkinter import filedialog
        root=tk.Tk(); root.withdraw(); root.attributes('-topmost',True)
        value=filedialog.askdirectory(initialdir=current if Path(current).is_dir() else str(Path.home()),title=prompt)
        return value or current
    except Exception:
        print('Folder dialog unavailable; type a path next time / Wpisz ścieżkę ręcznie'); return current
    finally:
        if root is not None: root.destroy()

def menu():
    s=settings()
    while True:
        pl=s['language']=='pl'
        def t(en,pol): return pol if pl else en
        print('\n'+'='*60+'\nKNOWLEDGE CAPSULE 2.0 BETA 9 — ARCHIVE MANAGER')
        print(t('Source: ','Źródło: ')+s['source']); print(t('Private data: ','Dane prywatne: ')+s['data'])
        for key,en,pol in [('1','Create backup','Utwórz kopię'),('2','Open private archive','Otwórz prywatne archiwum'),('3','Choose LM Studio source','Wybierz folder rozmów LM Studio'),('4','Choose private data folder','Wybierz folder danych prywatnych'),('5','Rebuild reader from existing backups','Odbuduj czytnik z istniejących kopii'),('6','Change language PL / EN','Zmień język PL / EN'),('7','Open clean reader','Otwórz czysty czytnik'),('0','Exit','Zakończ')]: print(f'[{key}] {t(en,pol)}')
        try:
            choice=input('> ').strip()
            if choice=='0': return
            if choice=='1':
                validate(s['source'],s['data'])
                print(t('Close LM Studio before copying. Continue? [y/N]','Zamknij LM Studio przed kopiowaniem. Kontynuować? [t/N]'))
                if input('> ').strip().lower() not in ('y','yes','t','tak'): continue
                viewer,p=backup(s['source'],s['data']); print('Viewer / Czytnik:',viewer); print('Skipped / Pominięte:',len(p['errors']))
            elif choice=='2':
                viewer=Path(s['data'])/'Knowledge-Capsule-Archive.html'
                if not viewer.is_file(): raise ValueError('Create or rebuild a backup first / Najpierw utwórz lub odbuduj kopię')
                webbrowser.open(viewer.resolve().as_uri())
            elif choice=='3': s['source']=choose_folder(s['source'],t('Choose LM Studio conversations','Wybierz folder rozmów LM Studio'))
            elif choice=='4': s['data']=choose_folder(s['data'],t('Choose private data folder','Wybierz folder danych prywatnych'))
            elif choice=='5': viewer,p=rebuild(s['data']); print('Viewer / Czytnik:',viewer); print('Skipped / Pominięte:',len(p['errors']))
            elif choice=='6': s['language']='en' if pl else 'pl'
            elif choice=='7': webbrowser.open((APP/'Knowledge-Capsule.html').as_uri())
            else: continue
            atomic_write(CONFIG,json.dumps(s,ensure_ascii=False,indent=2))
        except (OSError,ValueError,RuntimeError) as e: print('Error / Błąd:',e)
        except (KeyboardInterrupt,EOFError): return

if __name__=='__main__':
    if sys.version_info<(3,10): sys.exit('Python 3.10+ required / wymagany')
    menu()
