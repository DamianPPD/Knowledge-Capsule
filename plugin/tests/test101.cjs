// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {setTimeout: delay} = require('node:timers/promises');
const build = path.resolve(process.argv[2] || 'dist');
const {archiveErrorCode, listSnapshots, openArchive, saveManualBackup} = require(path.join(build, 'archive.js'));
const {startReader} = require(path.join(build, 'localReader.js'));

const chat = i => (1765301000000 + i) + '.conversation.json';
const raw = (i, answer = 'Fikcyjna odpowiedź') => Buffer.from(JSON.stringify({
 createdAt: 1765301000000 + i, name: 'Fikcyjna rozmowa ' + i,
 messages: [
  {versions: [{type: 'singleStep', role: 'user', content: [{type: 'text', text: 'Pytanie testowe ' + i}]}], currentlySelected: 0},
  {versions: [{type: 'multiStep', role: 'assistant', steps: [{type: 'contentBlock', content: [{type: 'text', text: answer}]}]}], currentlySelected: 0},
 ],
}, null, 2) + '\n');

async function isolated(run) {
 const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'kc101-fiction-')));
 try {
  const source = path.join(temp, 'Rozmowy fikcyjne');
  await fs.mkdir(source);
  const paths = await openArchive(source, path.join(temp, 'Kopie fikcyjne'));
  await run(paths);
 } finally { await fs.rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 50}); }
}

const dated = i => '2020-12-01_11-23-' + String(i).padStart(2, '0');
const sameCode = expected => error => archiveErrorCode(error) === expected;
const inStage = target => typeof target === 'string' && target.split(path.sep)
 .some(part => part.startsWith('.pending-') && !part.startsWith('.pending-lock-'));
const stagedChat = target => inStage(target) && target.endsWith('.conversation.json');

async function seedHistory(paths, copies = 1, count = 1) {
 for (let i = 0; i < copies; i++) {
  const folder = path.join(paths.backups, dated(i));
  const root = path.join(folder, 'conversations');
  await fs.mkdir(root, {recursive: true});
  await fs.writeFile(path.join(folder, 'STATUS.txt'), 'OK\n');
  for (let j = 0; j < count; j++) await fs.writeFile(path.join(root, chat(j)), raw(j));
 }
}
async function archiveFiles(paths) {
 const files = new Map();
 async function visit(root, prefix) {
  for (const entry of (await fs.readdir(root, {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name))) {
   const absolute = path.join(root, entry.name);
   const name = prefix + entry.name;
   if (entry.isDirectory()) await visit(absolute, name + '/');
   else files.set(name, await fs.readFile(absolute));
  }
 }
 await visit(paths.backups, '');
 return files;
}
function assertHistory(before, after) {
 for (const [file, bytes] of before) assert.deepEqual(after.get(file), bytes, 'Historical fixture bytes changed');
}

function modifyStagedOpen(t, wrap) {
 const original = fs.open;
 return t.mock.method(fs, 'open', async (...args) => {
  const handle = await original(...args);
  if (stagedChat(args[0])) wrap(handle, args[0], args[1]);
  return handle;
 });
}

for (const shifts of [[5.02], [0.125], [2, 19, 63]]) {
 test('staged ctime shifts ' + shifts.join('/') + ' ms still produce an exact backup', async t => isolated(async paths => {
  await seedHistory(paths);
  const before = await archiveFiles(paths);
  const data = raw(0, 'Treść nowej, fikcyjnej rozmowy');
  await fs.writeFile(path.join(paths.source, chat(0)), data);
  let observed = 0;
  let ctimeOffset = 0;
  const originalLstat = fs.lstat;
  t.mock.method(fs, 'lstat', async (...args) => {
   const stat = await originalLstat(...args);
   if (stagedChat(args[0])) stat.ctimeMs += ctimeOffset;
   return stat;
  });
  const hook = modifyStagedOpen(t, (handle, _target, flags) => {
   if (flags === 'wx') return;
   const stat = handle.stat.bind(handle);
   handle.stat = async (...args) => {
    if (observed < shifts.length) ctimeOffset = shifts[observed++];
    const current = await stat(...args);
    current.ctimeMs += ctimeOffset;
    return current;
   };
  });
  const result = await saveManualBackup(paths);
  assert.equal(observed, shifts.length);
  hook.mock.restore();
  assert.equal(result.state, 'created');
  assert.equal(result.files, 1);
  assert.deepEqual(await fs.readFile(path.join(paths.backups, result.snapshot, 'conversations', chat(0))), data);
  assertHistory(before, await archiveFiles(paths));
  assert.deepEqual(await saveManualBackup(paths), {...result, state: 'identical'});
 }));
}

test('the final verification adopts a late ctime shift only after verifying the bytes again', async t => isolated(async paths => {
 const data = raw(0);
 await fs.writeFile(path.join(paths.source, chat(0)), data);
 let verifiedReads = 0;
 let offset = 0;
 const originalLstat = fs.lstat;
 t.mock.method(fs, 'lstat', async (...args) => {
  const stat = await originalLstat(...args);
  if (stagedChat(args[0])) stat.ctimeMs += offset;
  return stat;
 });
 modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags === 'wx') return;
  const stat = handle.stat.bind(handle);
  handle.stat = async () => {
   const current = await stat();
   current.ctimeMs += offset;
   return current;
  };
  const close = handle.close.bind(handle);
  handle.close = async () => {
   await close();
   if (++verifiedReads === 1) offset = 37.5;
  };
 });
 const result = await saveManualBackup(paths);
 assert.equal(verifiedReads, 2);
 assert.equal(result.state, 'created');
 assert.deepEqual(await fs.readFile(path.join(paths.backups, result.snapshot, 'conversations', chat(0))), data);
}));

test('permanently unstable staging metadata fails, with no pending directory or historical writes', async t => isolated(async paths => {
 await seedHistory(paths);
 const before = await archiveFiles(paths);
 await fs.writeFile(path.join(paths.source, chat(0)), raw(0, 'Inna fikcyjna treść'));
 let reads = 0;
 modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags === 'wx') return;
  const stat = handle.stat.bind(handle);
  handle.stat = async () => {
   const current = await stat();
   current.ctimeMs += 5.02;
   reads++;
   return current;
  };
 });
 await assert.rejects(saveManualBackup(paths), sameCode('STAGED_METADATA_UNSTABLE'));
 assert.equal(reads, 4);
 assert.deepEqual(await fs.readdir(paths.backups), [dated(0)]);
 assert.deepEqual(await archiveFiles(paths), before);
}));

test('a same-size change in staged bytes is rejected even with a ctime shift', async t => isolated(async paths => {
 const data = raw(0);
 const changed = raw(0, 'fikcyjna odpowiedź');
 assert.equal(data.length, changed.length);
 await fs.writeFile(path.join(paths.source, chat(0)), data);
 let shift = 0;
 const originalLstat = fs.lstat;
 t.mock.method(fs, 'lstat', async (...args) => {
  const stat = await originalLstat(...args);
  if (stagedChat(args[0])) stat.ctimeMs += shift;
  return stat;
 });
 modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags === 'wx') {
   handle.writeFile = handle.writeFile.bind(handle, changed);
   return;
  }
  const stat = handle.stat.bind(handle);
  handle.stat = async () => {
   const current = await stat();
   shift = 5.02;
   current.ctimeMs += shift;
   return current;
  };
 });
 await assert.rejects(saveManualBackup(paths), sameCode('STAGED_CONTENT_MISMATCH'));
 assert.equal(shift, 5.02);
 assert.deepEqual(await fs.readdir(paths.backups), []);
}));

test('a different file identity is rejected before staged contents are read', async t => isolated(async paths => {
 await fs.writeFile(path.join(paths.source, chat(0)), raw(0));
 let reads = 0;
 modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags === 'wx') return;
  const stat = handle.stat.bind(handle);
  handle.stat = async () => {
   const current = await stat();
   current.ino += 1048576;
   return current;
  };
  const read = handle.readFile.bind(handle);
  handle.readFile = (...args) => { reads++; return read(...args); };
 });
 await assert.rejects(saveManualBackup(paths), sameCode('STAGED_FILE_CHANGED'));
 assert.equal(reads, 0);
 assert.deepEqual(await fs.readdir(paths.backups), []);
}));

test('replacement of the staged path with an equal-byte file fails after writer close', async t => isolated(async paths => {
 const data = raw(0);
 await fs.writeFile(path.join(paths.source, chat(0)), data);
 const original = fs.open;
 t.mock.method(fs, 'open', async (target, flags, ...rest) => {
  const handle = await original(target, flags, ...rest);
  if (flags === 'wx' && stagedChat(target)) {
   const close = handle.close.bind(handle);
   handle.close = async () => {
    await close();
    await fs.rename(target, target + '.replaced');
    await fs.writeFile(target, data);
   };
  }
  return handle;
 });
 await assert.rejects(saveManualBackup(paths), sameCode('STAGED_FILE_CHANGED'));
 assert.deepEqual(await fs.readdir(paths.backups), []);
}));

test('a staged file changed after byte verification fails the final verification', async t => isolated(async paths => {
 await seedHistory(paths);
 const before = await archiveFiles(paths);
 const data = raw(0, 'Zmieniona treść');
 const modified = raw(0, 'zmieniona treść');
 await fs.writeFile(path.join(paths.source, chat(0)), data);
 let altered = false;
 modifyStagedOpen(t, (handle, target, flags) => {
  if (flags === 'wx' || altered) return;
  const close = handle.close.bind(handle);
  handle.close = async () => {
   await close();
   const st = await fs.stat(target);
   await fs.writeFile(target, modified);
   await fs.utimes(target, st.atime, st.mtime);
   altered = true;
  };
 });
 await assert.rejects(saveManualBackup(paths), sameCode('BACKUP_FINAL_VERIFICATION_FAILED'));
 assert(altered);
 assert.deepEqual(await fs.readdir(paths.backups), [dated(0)]);
 assert.deepEqual(await archiveFiles(paths), before);
}));

test('a late source modification blocks promotion and preserves previous copies', async t => isolated(async paths => {
 await seedHistory(paths);
 const before = await archiveFiles(paths);
 const sourceFile = path.join(paths.source, chat(0));
 await fs.writeFile(sourceFile, raw(0, 'Treść zakwalifikowana do kopii'));
 let edit;
 let reads = 0;
 modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags === 'wx') return;
  const close = handle.close.bind(handle);
  handle.close = async () => {
   await close();
   if (++reads % 2 === 0) {
    edit = raw(0, 'Edycja fikcyjnego źródła po zapisaniu '+reads);
    await fs.writeFile(sourceFile,edit);
   }
  };
 });
 await assert.rejects(saveManualBackup(paths), sameCode('SOURCE_CHANGED_DURING_READ'));
 assert.equal(reads, 6);
 assert.deepEqual(await fs.readFile(sourceFile), edit);
 assert.deepEqual(await fs.readdir(paths.backups), [dated(0)]);
 assert.deepEqual(await archiveFiles(paths), before);
}));

for (const historical of [false, true]) {
 test((historical ? 'historical' : 'source') + ' ctime mismatch retains the strict read guard', async t => isolated(async paths => {
  await seedHistory(paths);
  await fs.writeFile(path.join(paths.source, chat(0)), raw(0));
  const original = fs.open;
  t.mock.method(fs, 'open', async (target, flags, ...rest) => {
   const handle = await original(target, flags, ...rest);
   const root = historical ? paths.backups : paths.source;
   if (target.startsWith(root + path.sep) && target.endsWith(chat(0))) {
    const stat = handle.stat.bind(handle);
    handle.stat = async () => {
     const info = await stat();
     info.ctimeMs += 5.02;
     return info;
    };
   }
   return handle;
  });
  await assert.rejects(saveManualBackup(paths), sameCode(historical ? 'ARCHIVE_CHANGED_DURING_READ' : 'SOURCE_CHANGED_DURING_READ'));
  assert.deepEqual(await fs.readdir(paths.backups), [dated(0)]);
 }));
}

function apiFor(service) {
 return async (route, body) => {
  const options = {headers: {'X-KC-Request': '1'}, signal: AbortSignal.timeout(10_000)};
  if (body !== undefined) {
   options.method = 'POST';
   options.headers.Origin = service.origin;
   options.headers['Content-Type'] = 'application/json';
   options.body = JSON.stringify(body);
  }
  const resp = await fetch(new URL('api/' + route, service.url), options);
  return resp.json();
 };
}
async function index(api, route = 'refresh') {
 let {progress} = await api(route, {});
 const deadline = Date.now() + 90_000;
 while (Date.now() < deadline && progress?.state === 'indexing') {
  await delay(25);
  ({progress} = await api('progress'));
 }
 assert.equal(progress?.state, 'ready');
 return (await api('status')).stats;
}

test('first indexing recovers transient source and archive reads, and refresh leaves history byte-exact', async t => isolated(async paths => {
 await seedHistory(paths, 32, 62);
 const before = await archiveFiles(paths);
 for (let i = 0; i < 63; i++) await fs.writeFile(path.join(paths.source, chat(i)), raw(i));

 // Inject one busy read for 23 source files and one archived detail during the first index.
 const busy = new Set(Array.from({length: 23}, (_, i) => path.join(paths.source, chat(40 + i))));
 busy.add(path.join(paths.backups, dated(31), 'conversations', chat(0)));
 const original = fs.open;
 const hook = t.mock.method(fs, 'open', async (target, ...args) => {
  if (busy.delete(target)) throw Object.assign(new Error('Synthetic busy file'), {code: 'EBUSY'});
  return original(target, ...args);
 });
 const service = await startReader(paths, {authorize: async () => true, openFolder: async () => {}});
 try {
  const api = apiFor(service);
  const first = await index(api);
  assert.equal(busy.size, 0);
  assert.deepEqual([first.liveCount, first.archiveChats, first.snapshotCount, first.sourceError, first.archiveError], [63, 62, 32, null, null]);
  assert.equal((await api('list', {range: 'live'})).total, 63);
  assert.equal((await api('snapshots')).total, 32);
  hook.mock.restore();
  const second = await index(api);
  assert.deepEqual(second, first);
  const rebuilt = await index(api, 'rebuild');
  assert.deepEqual(rebuilt, first);
  assert.deepEqual(await archiveFiles(paths), before);

  const changed = raw(62, 'Treść do zapisania przez rzeczywiste API czytnika');
  await fs.writeFile(path.join(paths.source, chat(62)), changed);
  const saved = await api('backup', {});
  assert.equal(saved.ok, true, saved.code);
  assert.equal(saved.indexUpdated, true);
  assert.equal(saved.result.state, 'created');
  assert.equal(saved.result.files, 63);
  const savedRoot = path.join(paths.backups, saved.result.snapshot, 'conversations');
 for (let i = 0; i < 63; i++) {
  assert.deepEqual(await fs.readFile(path.join(savedRoot, chat(i))), await fs.readFile(path.join(paths.source, chat(i))));
 }
  assert.equal((await listSnapshots(paths)).length, 33);
  assertHistory(before, await archiveFiles(paths));
  assert.equal((await api('backup', {})).result.state, 'identical');
 } finally { await service.close(); }
}));

test('failed indexing reports a private-safe operation code and an ordinary refresh recovers', async t => isolated(async paths => {
 await seedHistory(paths);
 const history = await archiveFiles(paths);
 await fs.writeFile(path.join(paths.source, chat(0)), raw(0));
 const service = await startReader(paths, {authorize: async () => true, openFolder: async () => {}});
 const originalLstat = fs.lstat;
 const indexPath = path.join(paths.archive, 'kc-index-v1.sqlite');
 const broken = t.mock.method(fs, 'lstat', async (...args) => {
  if (args[0] === indexPath) throw new Error('FIKCYJNY-PRYWATNY-TEKST');
  return originalLstat(...args);
 });
 try {
  const api = apiFor(service);
  let {progress} = await api('refresh', {});
  for (let i = 0; i < 100 && progress.state === 'indexing'; i++) {
   await delay(15);
   ({progress} = await api('progress'));
  }
  assert.deepEqual(progress, {state: 'error', processed: 0, total: 0, error: 'INDEX_UPDATE_FAILED'});
  assert.deepEqual(await api('list', {range: 'live'}), {ok: false, code: 'INDEX_UNAVAILABLE'});
  broken.mock.restore();
  assert.equal((await index(api)).liveCount, 1);
  assert.deepEqual(await archiveFiles(paths), history);
 } finally { await service.close(); }
}));

test('staged write failure is returned by the reader and leaves the archive and source bytes intact', async t => isolated(async paths => {
 await seedHistory(paths);
 const before = await archiveFiles(paths);
 const data = raw(0, 'Fikcyjny zapis po awarii');
 const sourceFile = path.join(paths.source, chat(0));
 await fs.writeFile(sourceFile, data);
 const hook = modifyStagedOpen(t, (handle, _target, flags) => {
  if (flags !== 'wx') return;
  const write = handle.writeFile.bind(handle);
  handle.writeFile = async () => {
   await write(data.subarray(0, 4));
   throw Object.assign(new Error('Synthetic write failure'), {code: 'EIO'});
  };
 });
 const service = await startReader(paths, {authorize: async () => true, openFolder: async () => {}});
 try {
  const api = apiFor(service);
  await index(api);
  assert.deepEqual(await api('backup', {}), {ok: false, code: 'EIO'});
  assert.deepEqual(await fs.readdir(paths.backups), [dated(0)]);
  assert.deepEqual(await archiveFiles(paths), before);
  assert.deepEqual(await fs.readFile(sourceFile), data);
  hook.mock.restore();
  assert.equal((await api('backup', {})).result.state, 'created');
  assertHistory(before, await archiveFiles(paths));
 } finally { await service.close(); }
}));
