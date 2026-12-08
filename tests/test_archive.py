# Copyright (C) 2026 DamianPPD
# SPDX-License-Identifier: GPL-3.0-or-later
# See LICENSE for the GNU GPL v3 text and BRANDING.md for the GPLv3 section 7(e) notice.

import sys,tempfile,json,re,time,os,hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import archive_manager as m
root=m.APP
with tempfile.TemporaryDirectory() as t:
 p=Path(t); src=p/'source'; src.mkdir(); data=p/'private'
 for f in (root/'demo/conversations').glob('*.json'): (src/f.name).write_bytes(f.read_bytes())
 hashes={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in src.iterdir()}
 v,a=m.backup(src,data); assert len(a['snapshots'])==1 and len(a['documents'])==10
 time.sleep(1.1); f=next(src.glob('*.json')); o=json.loads(f.read_text());o['messages'][1]['content']+='\nTest literal </script> and &.';f.write_text(json.dumps(o))
 v,b=m.backup(src,data); assert len(b['snapshots'])==2 and len(b['documents'])==11
 html=v.read_text(); assert json.loads(html.split(m.OPENING,1)[1].split('</script>',1)[0])==b
 assert 'Test literal </script>' not in html
 assert all(hashlib.sha256(x.read_bytes()).hexdigest()==hashes[x.name] for x in src.iterdir() if x!=f)
 for bad in [src,root/'private',root.parent]:
  try:m.validate(src,bad)
  except ValueError:pass
  else:raise AssertionError(bad)
 # broken JSON gets retained in snapshot, flagged in reader report
 (src/'bad.conversation.json').write_text('{bad');time.sleep(1.1);v,c=m.backup(src,data);assert len(c['errors'])==1 and len(c['snapshots'])==3
 assert (data/'backups'/c['snapshots'][0]['name']/'conversations/bad.conversation.json').exists()
 print('PASS: snapshots, deduplication, versions, JSON escaping, source preservation, path checks, malformed file reporting')
