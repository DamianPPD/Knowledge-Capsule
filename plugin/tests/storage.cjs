// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

const build = path.resolve(process.argv[2] || 'dist');
const archiveModule = path.join(build, 'archive.js');
const { archiveErrorCode, diskUsage, listSnapshots, openArchive, readConversation, saveManualBackup, scanConversations } = require(archiveModule);
const FIRST = '2020-12-01_11-23-24';
const CHAT = 'example.conversation.json';
const json = title => Buffer.from(`\ufeff{ "name": ${JSON.stringify(title)}, "messages": [] }\n`);
const hasCode = code => error => archiveErrorCode(error) === code;

async function isolated(run) {
 const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'kc-storage-')));
 try {
  const source = path.join(root, 'source');
  const dest = path.join(root, 'archive');
  await fs.mkdir(source);
  await run({ root, source, dest, paths: await openArchive(source, dest) });
 } finally { await fs.rm(root, { recursive: true, force: true }); }
}

async function seedSnapshot(paths, name, data, status) {
 const folder = path.join(paths.backups, name);
 const conversations = path.join(folder, 'conversations');
 await fs.mkdir(conversations, { recursive: true });
 if (data) await fs.writeFile(path.join(conversations, CHAT), data);
 if (status) await fs.writeFile(path.join(folder, 'STATUS.txt'), status);
 return conversations;
}

function childBackup(paths) {
 const script = `const storage = require(process.argv[1]);
  storage.saveManualBackup(JSON.parse(process.argv[2])).then(result => console.log(result.state),
   error => console.log(storage.archiveErrorCode(error)));`;
 return new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['-e', script, archiveModule, JSON.stringify(paths)], { windowsHide: true });
  let output = '';
  let errors = '';
  child.stdout.on('data', data => { output += data.toString(); });
  child.stderr.on('data', data => { errors += data.toString(); });
  child.once('error', reject);
  child.once('close', code => code === 0 ? resolve(output.trim()) : reject(Error(errors || `Child exited with ${code}`)));
 });
}

test('opening preserves old HTML and complete archive while the source is missing', async () => {
 await isolated(async ({ source, dest, paths }) => {
  const legacy = path.join(paths.archive, 'Knowledge-Capsule-Archive.html');
  await fs.writeFile(legacy, 'old standalone reader');
  const present = await seedSnapshot(paths, FIRST, json('Old'));
  await seedSnapshot(paths, '2020-12-01_11-23-25', null, 'OK\n');
  await seedSnapshot(paths, '2020-12-01_11-23-26', json('Incomplete'), 'FAILED\n');
  await seedSnapshot(paths, '.pending-abandoned', json('In flight'));
  await fs.mkdir(path.join(paths.backups, '2020-12-01_11-23-27'));
  await fs.rmdir(source);

  const reopened = await openArchive(source, dest);
  const history = await listSnapshots(reopened);
  assert.deepEqual(history.map(entry => entry.name), ['2020-12-01_11-23-25', FIRST]);
  assert.equal(history[1].root, present);
  await assert.rejects(scanConversations(source), hasCode('SOURCE_UNAVAILABLE'));
  await assert.rejects(saveManualBackup(reopened), hasCode('SOURCE_UNAVAILABLE'));
  assert.equal(await fs.readFile(legacy, 'utf8'), 'old standalone reader');
  assert.deepEqual((await listSnapshots(await openArchive(source, dest))).map(entry => entry.name), history.map(entry => entry.name));
  await seedSnapshot(paths, '2020-12-01_11-23-28', json('Added externally'));
  assert.equal((await listSnapshots(reopened))[0].name, '2020-12-01_11-23-28');
 });
});

test('scans and reads exact raw BOM JSON in nested folders while denying traversal and aliases', async () => {
 await isolated(async ({ root, source, paths }) => {
  const left = path.join(source, 'a');
  const right = path.join(source, 'b');
  const outside = path.join(root, 'outside');
  await Promise.all([left, right, outside].map(directory => fs.mkdir(directory)));
  await fs.writeFile(path.join(left, CHAT), json('First'));
  await fs.writeFile(path.join(right, CHAT), json('Second'));
  await fs.writeFile(path.join(outside, CHAT), json('Outside'));
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  await fs.symlink(outside, path.join(source, 'alias'), type);
  await fs.symlink(outside, path.join(paths.backups, '2020-12-01_11-24-00'), type);

  const scanned = await scanConversations(source);
  assert.deepEqual(scanned.map(file => file.rel), [`a/${CHAT}`, `b/${CHAT}`]);
  const first = await readConversation(source, scanned[0]);
  assert.equal(first.document.name, 'First');
  assert.deepEqual(first.raw, json('First'));
  await assert.rejects(readConversation(source, `../outside/${CHAT}`), hasCode('UNSAFE_PATH'));
  await assert.rejects(readConversation(source, `alias/${CHAT}`), hasCode('UNSAFE_PATH'));
  assert.deepEqual(await listSnapshots(paths), []);
  await fs.writeFile(path.join(left, CHAT), json('Edited after scan'));
  await assert.rejects(readConversation(source, scanned[0]), hasCode('SOURCE_CHANGED_DURING_READ'));
 });
});

test('rejects source overlap and Git destinations through configured and resolved paths', async () => {
 await isolated(async ({ root, source }) => {
  await assert.rejects(openArchive(source, source), hasCode('ARCHIVE_LOCATION_REJECTED'));
  const git = path.join(root, 'git');
  await fs.mkdir(path.join(git, '.git'), { recursive: true });
  const alias = path.join(root, 'alias');
  await fs.symlink(git, alias, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(openArchive(source, alias), hasCode('ARCHIVE_LOCATION_REJECTED'));
  await assert.rejects(fs.stat(path.join(git, 'LM-Studio-Plugin')), { code: 'ENOENT' });
 });
});

test('deduplicates complete raw state, preserves existing bytes and archives a genuine deletion', async () => {
 await isolated(async ({ source, paths }) => {
  const file = path.join(source, CHAT);
  const original = json('Before');
  const previous = await seedSnapshot(paths, FIRST, original);
  await fs.writeFile(file, original);
  assert.deepEqual(await saveManualBackup(paths), { state: 'identical', snapshot: FIRST, files: 1 });

  const changed = json('After!');
  assert.equal(original.length, changed.length);
  await fs.writeFile(file, changed);
  const saved = await saveManualBackup(paths);
  assert.equal(saved.state, 'created');
  assert.equal(saved.files, 1);
  assert.deepEqual(await fs.readFile(path.join(paths.backups, saved.snapshot, 'conversations', CHAT)), changed);
  assert.deepEqual(await fs.readFile(path.join(previous, CHAT)), original);
  assert.deepEqual(await saveManualBackup(paths), { state: 'identical', snapshot: saved.snapshot, files: 1 });

  await fs.unlink(file);
  const empty = await saveManualBackup(paths);
  assert.equal(empty.state, 'created');
  assert.equal(empty.files, 0);
  const snapshots = await listSnapshots(paths);
  assert.deepEqual(snapshots.map(entry => entry.name), [empty.snapshot, saved.snapshot, FIRST]);
  assert.deepEqual(await scanConversations(snapshots[0].root), []);
  assert.equal((await saveManualBackup(paths)).state, 'identical');
  assert.deepEqual(await fs.readFile(path.join(previous, CHAT)), original);
 });
});

test('concurrent callers and independent processes cannot publish duplicate or partial history', async () => {
 await isolated(async ({ source, paths }) => {
  await fs.writeFile(path.join(source, CHAT), json('Shared'));
  const concurrent = await Promise.allSettled([saveManualBackup(paths), saveManualBackup(paths)]);
  assert.deepEqual(concurrent.map(result => result.status === 'fulfilled' ? result.value.state : archiveErrorCode(result.reason)).sort(),
   ['BACKUP_BUSY', 'created']);
  await fs.writeFile(path.join(source, CHAT), json('Changed'));
  const results = await Promise.all([childBackup(paths), childBackup(paths)]);
  assert.equal(results.filter(result => result === 'created').length, 1);
  assert.ok(results.includes('identical') || results.includes('BACKUP_BUSY'));
  assert.equal((await listSnapshots(paths)).length, 2);
  assert.ok(!(await fs.readdir(paths.backups)).some(name => name.startsWith('.pending-')));

  const lock = path.join(paths.backups, `.pending-lock-${process.pid}-${randomUUID()}`);
  await fs.mkdir(lock);
  await assert.rejects(saveManualBackup(paths), hasCode('BACKUP_BUSY'));
  await fs.rmdir(lock);
  assert.equal((await saveManualBackup(paths)).state, 'identical');
 });
});

test('reports invalid JSON, unavailable disk space and a staged write failure without touching history', async t => {
 await isolated(async ({ source, paths }) => {
  const previous = await seedSnapshot(paths, FIRST, json('Old'));
  const file = path.join(source, CHAT);
  await fs.writeFile(file, '{ invalid');
  await assert.rejects(saveManualBackup(paths), hasCode('INVALID_CONVERSATION_JSON'));
  assert.deepEqual(await fs.readdir(paths.backups), [FIRST]);
  await fs.writeFile(file, json('New'));

  const space = t.mock.method(fs, 'statfs', async () => ({ bsize: 4096n, bavail: 0n }));
  try { await assert.rejects(saveManualBackup(paths), hasCode('ENOSPC')); }
  finally { space.mock.restore(); }
  assert.deepEqual(await fs.readdir(paths.backups), [FIRST]);

  const realOpen = fs.open;
  const open = t.mock.method(fs, 'open', async (...args) => {
   if (args[1] === 'wx') throw Object.assign(Error('Isolated test failure'), { code: 'EIO' });
   return await realOpen(...args);
  });
  try { await assert.rejects(saveManualBackup(paths), hasCode('EIO')); }
  finally { open.mock.restore(); }
  assert.deepEqual(await fs.readdir(paths.backups), [FIRST]);
  assert.deepEqual(await fs.readFile(path.join(previous, CHAT)), json('Old'));
  assert.equal((await saveManualBackup(paths)).state, 'created');
 });
});

test('a same-size source race or corrupted staged bytes cannot become a dated backup', async t => {
 await isolated(async ({ source, paths }) => {
  const file = path.join(source, CHAT);
  const original = json('Before');
  const edited = json('After!');
  assert.equal(edited.length, original.length);
  await fs.writeFile(file, original);

  const makeTemp = fs.mkdtemp;
  const staged = t.mock.method(fs, 'mkdtemp', async prefix => {
   const folder = await makeTemp(prefix);
   await fs.writeFile(file, edited);
   return folder;
  });
  try { await assert.rejects(saveManualBackup(paths), hasCode('SOURCE_CHANGED_DURING_READ')); }
  finally { staged.mock.restore(); }
  assert.deepEqual(await fs.readdir(paths.backups), []);

  const realOpen = fs.open;
  const corrupted = t.mock.method(fs, 'open', async (...args) => {
   const handle = await realOpen(...args);
   if (args[1] === 'wx') {
    const writeFile = handle.writeFile.bind(handle);
    handle.writeFile = () => writeFile(original);
   }
   return handle;
  });
  try { await assert.rejects(saveManualBackup(paths), hasCode('STAGED_CONTENT_MISMATCH')); }
  finally { corrupted.mock.restore(); }
  assert.deepEqual(await fs.readdir(paths.backups), []);
  assert.deepEqual(await fs.readFile(file), edited);
  assert.equal((await saveManualBackup(paths)).state, 'created');
 });
});

test('disk accounting reports logical sizes from archive storage and available capacity', async () => {
 await isolated(async ({ paths }) => {
  await fs.writeFile(path.join(paths.archive, 'kc-index-v1.sqlite'), '12345');
  await fs.writeFile(path.join(paths.archive, 'kc-index-v1.sqlite-wal'), '123');
  await fs.writeFile(path.join(paths.archive, 'Knowledge-Capsule-Archive.html'), '1234567');
  await fs.writeFile(path.join(paths.archive, 'kc-reader-metadata-v1.json'), '12');
  const result = await diskUsage(paths, 100, 25, 4096);
  assert.equal(result.source, paths.source);
  assert.equal(result.archive, paths.archive);
  assert.equal(result.snapshotBytes, 100);
  assert.equal(result.latestBytes, 25);
  assert.equal(result.indexBytes, 8);
  assert.equal(result.readerBytes, 7);
  assert.equal(result.otherBytes, 2);
  assert.equal(result.totalBytes, 117);
  assert.ok(result.freeBytes === null || result.freeBytes > 0);
  assert.ok(result.allocatedBytes === null || result.allocatedBytes >= 4096);
 });
});
