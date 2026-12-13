// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const build = path.resolve(process.argv[2] || 'dist');
const modulePath = path.join(build, 'metadata.js');
const { METADATA_FILE, MetadataStore } = require(modulePath);

const first = 'a'.repeat(64);
const second = 'b'.repeat(64);
const third = 'c'.repeat(64);
const never = () => [];
const legacy = (metadata, preferences) => ({ format: 'kapsula-wiedzy-1', metadata, preferences });
const mark = { mi: 2, start: 5, text: 'prywatny tekst', color: 'mint', before: 'aaaaa', after: '!' };

async function archive(t) {
  const tmp = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'kc-test-metadata-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  return tmp;
}

test('opening, reading and exporting an empty archive do not create files', async t => {
  const root = await archive(t);
  const store = await MetadataStore.open(root);
  assert.deepEqual(store.snapshot(), { metadata: {}, legacyCount: 0, preferences: {} });
  assert.deepEqual(store.exportData(), { format: 'kapsula-wiedzy-10', metadata: {}, unresolved: [], preferences: {} });
  await store.reconcile(never);
  assert.deepEqual(await fs.readdir(root), []);
});

test('instances merge concurrent edits, retain explicit choices, and return detached copies', async t => {
  const root = await archive(t);
  const [a, b] = await Promise.all([MetadataStore.open(root), MetadataStore.open(root)]);
  await Promise.all([
    a.patch(first, { note: 'Pierwsza linia\n<script>tekst</script>' }),
    b.patch(first, { customTitle: 'Własny tytuł', favorite: false }),
    b.patch(first, { hidden: true }),
    a.patch(first, { marks: [mark] }),
    a.preferences('language', 'pl'),
    b.preferences('kw-theme', ''),
  ]);
  const saved = b.snapshot();
  assert.deepEqual(saved.metadata[first], { note: 'Pierwsza linia\n<script>tekst</script>', customTitle: 'Własny tytuł', favorite: false, hidden: true, marks: [mark] });
  assert.deepEqual(saved.preferences, { 'kw-language': 'pl', 'kw-theme': '' });
  saved.metadata[first].marks[0].text = 'Changed outside store';
  a.exportData().metadata[first].note = 'Changed outside store';
  assert.equal((await MetadataStore.open(root)).snapshot().metadata[first].marks[0].text, mark.text);
  assert.match(a.snapshot().metadata[first].note, /Pierwsza linia/);
  const stat = await fs.stat(path.join(root, METADATA_FILE));
  if (process.platform !== 'win32') assert.equal(stat.mode & 0o077, 0);
  assert.deepEqual(await fs.readdir(root), [METADATA_FILE]);
});

test('legacy migration preserves titles, notes, favorites, hidden state, marks, category and preferences', async t => {
  const root = await archive(t);
  const store = await MetadataStore.open(root);
  const browserData = legacy({
    1700000000000: { customTitle: 'Żółć', note: 'Dawna notatka', favorite: true, hidden: true, category: 'Wiedza', marks: [mark] },
    'deleted.conversation.json': { note: 'Nadal dostępna po dopasowaniu' },
    'shared.conversation.json': { note: 'Identyfikator niejednoznaczny', favorite: true },
  }, {
    'kw-language': 'pl', theme: 'navy', 'kw-reading-size': '18', uiScale: 125, 'kw-sidebar-width': '380',
    'kw-formatChat': 'md', 'kw-formatArchive': 'txt', 'kw-print-size': '10', 'kapsula-wiedzy-last-chat': '1700000000000',
    'kw-reading-positions-v1': '{"1700000000000":862.25}', ignoredPreference: 'x',
  });
  const original = JSON.stringify(browserData);
  const resolve = id => id === '1700000000000' ? [first, first] : id === 'shared.conversation.json' ? [second, third] : [];
  assert.deepEqual(await store.import(browserData, resolve), { imported: 1, unresolved: 2 });
  assert.equal(JSON.stringify(browserData), original);
  assert.deepEqual(store.snapshot().metadata, { [first]: browserData.metadata['1700000000000'] });
  assert.deepEqual(store.snapshot().preferences, {
    'kw-language': 'pl', 'kw-theme': 'navy', 'kw-reading-size': '18', 'kw-ui-scale': '125', 'kw-sidebar-width': '380',
    'kw-formatChat': 'md', 'kw-formatArchive': 'txt', 'kw-print-size': '10', 'kapsula-wiedzy-last-chat': '1700000000000',
    'kw-reading-positions-v1': '{"1700000000000":862.25}',
  });
  await store.reconcile(id => id === 'deleted.conversation.json' ? [second] : resolve(id));
  assert.deepEqual(store.snapshot().metadata[second], browserData.metadata['deleted.conversation.json']);
  assert.equal(store.snapshot().legacyCount, 1);
  assert.equal(store.exportData().unresolved[0].id, 'shared.conversation.json');
});

test('ambiguous and conflicting annotations survive repeated imports and native export round trips', async t => {
  const one = await MetadataStore.open(await archive(t));
  const two = await MetadataStore.open(await archive(t));
  const resolve = id => id === 'missing' ? [] : id === 'alias-one' || id === 'alias-two' ? [second] : [first];
  await one.patch(first, { note: '', favorite: false });
  await one.preferences('kw-theme', 'light');
  const firstImport = legacy({
    older: { note: 'Zachowaj starszą notatkę', favorite: true, customTitle: 'Wspólny tytuł' },
    'alias-one': { note: 'Pierwszy tekst', hidden: true },
    'alias-two': { note: 'Drugi tekst', hidden: true },
    missing: { note: 'Do dopasowania później' },
  }, { 'kw-theme': 'navy' });
  assert.deepEqual(await one.import(firstImport, resolve), { imported: 0, unresolved: 4 });
  assert.deepEqual(await one.import(firstImport, resolve), { imported: 0, unresolved: 4 });
  assert.deepEqual(one.snapshot().metadata, { [first]: { note: '', favorite: false, customTitle: 'Wspólny tytuł' }, [second]: { hidden: true } });
  assert.equal(one.snapshot().preferences['kw-theme'], 'light');
  await one.import({ format: 'kapsula-wiedzy-10', metadata: { [first]: { note: 'Konflikt nowszego eksportu' } } }, resolve);
  assert.equal(one.snapshot().legacyCount, 5);
  const saved = JSON.parse(JSON.stringify(one.exportData()));
  assert.deepEqual(await two.import(saved, resolve), { imported: 2, unresolved: 5 });
  assert.deepEqual(two.exportData(), saved);
});

test('invalid input, corrupt disk data, and an ENOSPC during rename preserve the previous file', async t => {
  const root = await archive(t);
  const file = path.join(root, METADATA_FILE);
  const store = await MetadataStore.open(root);
  await store.patch(first, { note: 'Previous note' });
  const before = await fs.readFile(file);
  await assert.rejects(store.patch('../outside', { note: 'other' }), { code: 'INVALID_METADATA' });
  await assert.rejects(store.patch('__proto__', { favorite: true }), { code: 'INVALID_METADATA' });
  await assert.rejects(store.patch(first, { note: 'x'.repeat(50_001) }), { code: 'INVALID_METADATA' });
  await assert.rejects(store.patch(first, { marks: [{ ...mark, color: 'injected' }] }), { code: 'INVALID_METADATA' });
  await assert.rejects(store.preferences('kw-theme', 'javascript:'), { code: 'INVALID_METADATA' });
  await assert.rejects(store.preferences('kw-reading-positions-v1', '{"1":-1}'), { code: 'INVALID_METADATA' });
  await assert.rejects(store.import(legacy({ valid: { note: 'Valid' }, broken: { favorite: 'true' } }), () => [second]), { code: 'INVALID_METADATA' });
  const rename = fs.rename;
  try {
    fs.rename = async (from, to) => {
      if (to === file) throw Object.assign(new Error('Simulated full disk'), { code: 'ENOSPC' });
      return rename(from, to);
    };
    await assert.rejects(store.patch(first, { note: 'Uncommitted' }), { code: 'ENOSPC' });
  } finally { fs.rename = rename; }
  assert.deepEqual(await fs.readFile(file), before);
  assert.deepEqual(await fs.readdir(root), [METADATA_FILE]);
  assert.deepEqual(store.snapshot().metadata, { [first]: { note: 'Previous note' } });
  const broken = Buffer.from('not JSON');
  await fs.writeFile(file, broken);
  await assert.rejects(MetadataStore.open(root), { code: 'METADATA_CORRUPT' });
  await assert.rejects(store.patch(first, { note: 'Still not written' }), { code: 'METADATA_CORRUPT' });
  assert.deepEqual(await fs.readFile(file), broken);
});

test('unsafe file links and directories cannot redirect local metadata reads or writes', async t => {
  const root = await archive(t);
  const outside = await archive(t);
  const file = path.join(root, METADATA_FILE);
  const target = path.join(outside, 'private.txt');
  await fs.writeFile(target, 'outside');
  const handle = await MetadataStore.open(root);
  await fs.mkdir(file);
  await assert.rejects(handle.patch(first, { note: 'blocked' }), { code: 'METADATA_UNSAFE_PATH' });
  await fs.rmdir(file);
  await fs.link(target, file);
  await assert.rejects(MetadataStore.open(root), { code: 'METADATA_UNSAFE_PATH' });
  await fs.unlink(file);
  if (process.platform !== 'win32') {
    await fs.symlink(target, file);
    await assert.rejects(handle.patch(first, { note: 'blocked' }), { code: 'METADATA_UNSAFE_PATH' });
    await fs.unlink(file);
    const redirect = path.join(root, 'redirect');
    await fs.symlink(outside, redirect, 'dir');
    await assert.rejects(MetadataStore.open(redirect), { code: 'METADATA_UNSAFE_PATH' });
  }
  assert.equal(await fs.readFile(target, 'utf8'), 'outside');
});

test('separate local processes preserve concurrent writes and recover past a dead claim', async t => {
  const root = await archive(t);
  const store = await MetadataStore.open(root);
  const moduleSource = `const { MetadataStore } = require(process.argv[1]);
    (async () => {
      const store = await MetadataStore.open(process.argv[2]);
      const field = process.argv[3];
      for (let i = 0; i !== 14; i++) await store.patch(String(i).padStart(64, '0'), { [field]: field + i });
    })().catch(error => { console.error(error.code || error.name); process.exitCode = 1; });`;
  function writer(field) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['-e', moduleSource, modulePath, root, field], { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', data => { stderr += data.toString(); });
      child.on('error', reject);
      child.on('close', code => code === 0 ? resolve(child.pid) : reject(Error(stderr)));
    });
  }
  const [pid] = await Promise.all([writer('note'), writer('customTitle'), writer('category')]);
  const stale = path.join(root, `.kc-reader-metadata-claim-${pid}-c443a837-af5e-46e0-8d38-7f6c14500f84`);
  await fs.mkdir(path.join(stale, '1'), { recursive: true });
  await store.patch(first, { favorite: true });
  await store.refresh();
  for (let i = 0; i !== 14; i++) {
    assert.deepEqual(store.snapshot().metadata[String(i).padStart(64, '0')], { note: 'note' + i, customTitle: 'customTitle' + i, category: 'category' + i });
  }
  assert.deepEqual(store.snapshot().metadata[first], { favorite: true });
  assert.deepEqual((await fs.readdir(root)).sort(), [path.basename(stale), METADATA_FILE]);
});
