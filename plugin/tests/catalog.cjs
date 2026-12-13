// SPDX-License-Identifier: GPL-3.0-or-later
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const build = path.resolve(process.argv[2] || 'dist');
const { Catalog, INDEX_FILENAME } = require(path.join(build, 'catalog.js'));
const { identify, digest } = require(path.join(build, 'identity.js'));

const snapshots = ['2026-03-01_08-00-00', '2026-03-21_08-00-00', '2026-04-15_08-00-00'];
const timestamp = 1748764800000;
const native = (number) => `${timestamp + number}.conversation.json`;
const base = (number, name, text, additions = {}) => ({
  createdAt: timestamp + number,
  name,
  messages: [{ currentlySelected: 0, versions: [{ role: 'user', type: 'singleStep', content: [{ type: 'text', text }] }] }],
  ...additions,
});
async function isolated(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kc-catalog-'));
  const catalogs = new Set();
  t.after(async () => {
    const closings = await Promise.allSettled([...catalogs].map(async catalog => { await catalog.close(); }));
    await fs.rm(root, { force: true, recursive: true });
    const error = closings.find(result => result.status === 'rejected');
    if (error) throw error.reason;
  });
  const archive = path.join(root, 'archive');
  const source = path.join(root, 'source');
  const backups = path.join(archive, 'backups');
  await Promise.all([fs.mkdir(backups, { recursive: true }), fs.mkdir(source)]);
  return { root, archive, source, backups, catalogs };
}
async function place(paths, location, filename, data) {
  const dir = location ? path.join(paths.backups, location, 'conversations') : paths.source;
  const target = path.join(dir, filename);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const raw = typeof data === 'string' ? data : JSON.stringify(data);
  await fs.writeFile(target, raw);
  return target;
}

async function opened(t, paths) {
  const catalog = await Catalog.open(paths);
  paths.catalogs.add(catalog);
  await catalog.refresh();
  return catalog;
}

test('range, deduplication, versions, provenance, migration and coverage', async t => {
  const paths = await isolated(t);
  const first = base(1, 'Poprzedni tytuł', 'stara treść \"cytat\"');
  const edited = base(1, 'Nowy tytuł', 'zmieniono treść bez zmiany liczby wiadomości');
  const alias = base(2, 'Drugi identyfikator', edited.messages[0].versions[0].content[0].text);
  const starts = base(3, 'Nowy tytuł', 'inna rozmowa o takim samym tytule');
  const vanished = base(4, 'Tylko kopia', 'historyczny zapis');
  await place(paths, snapshots[0], native(1), first);
  await place(paths, snapshots[0], native(4), vanished);
  await place(paths, snapshots[1], native(1), edited);
  await place(paths, snapshots[1], native(2), alias);
  await place(paths, snapshots[2], native(1), edited);
  await place(paths, snapshots[2], native(2), alias);
  await place(paths, null, native(1), { ...edited, name: 'Tytuł po zmianie', tokenCount: 9, pinned: true });
  await place(paths, null, native(2), alias);
  await place(paths, null, native(3), starts);
  const catalog = await opened(t, paths);
  assert.deepEqual(catalog.progress, { state: 'ready', processed: 3, total: 3 });
  assert.deepEqual(catalog.snapshots('', 1).items, [...snapshots].reverse());
  assert.deepEqual(catalog.snapshots('2026-03', 1).items, snapshots.slice(0, 2).reverse());
  assert.equal(catalog.stats().liveCount, 3);
  assert.equal(catalog.stats().newCount, 1);
  assert.equal(catalog.stats().changedCount, 0);
  assert.equal(catalog.stats().archiveChats, 2);
  assert.equal(catalog.stats().snapshotCount, 3);
  assert.equal(catalog.stats().latest, snapshots[2]);
  assert.equal(catalog.list({ range: 'live' }).total, 2);
  assert.equal(catalog.list({ range: 'combined' }).total, 3);
  assert.equal(catalog.list({ range: 'archives' }).total, 2);
  assert.equal(catalog.list({ range: 'latest' }).total, 1);
  assert.equal(catalog.list({ range: 'last10' }).total, 2);
  assert.equal(catalog.list({ range: 'last30' }).total, 2);
  assert.equal(catalog.list({ range: 'snapshot', snapshot: snapshots[0] }).total, 2);
  const search = catalog.list({ range: 'archives', q: 'stara tresc "cytat"' });
  assert.equal(search.total, 1);
  assert.equal(search.items[0].title, edited.name);
  const matches = catalog.list({ range: 'live', q: 'Drugi identyfikator' });
  const detail = await catalog.detail(matches.items[0].id);
  assert.deepEqual(detail.document, alias);
  assert.equal(detail.versionCount, 7);
  assert.equal(new Set(detail.versions.map(v => v.entityId)).size, 2);
  assert.equal(new Set(detail.versions.map(v => v.sourceFile)).size, 2);
  const old = detail.versions.find(v => v.title === first.name);
  assert.deepEqual((await catalog.detail(old.id)).document, first);
  assert.deepEqual(catalog.resolveLegacy(String(edited.createdAt)), [old.entityId]);
  const metadata = { [old.entityId]: { customTitle: 'Łącznik', favorite: true, note: 'Szybkie żółte notatki' }, [detail.item.entityId]: { hidden: true } };
  assert.equal(catalog.list({ range: 'live', view: 'favorites', q: 'zolte' }, metadata).items[0].title, 'Łącznik');
  assert.equal(catalog.list({ range: 'live', view: 'hidden' }, metadata).items[0].entityId, detail.item.entityId);

  const extended = structuredClone(edited);
  extended.messages.push(base(99, '', 'dodano wiadomość').messages[0]);
  await place(paths, null, native(1), extended);
  await catalog.refresh();
  assert.equal(catalog.stats().changedCount, 1);
  assert.equal(catalog.list({ range: 'live' }).total, 3);
  assert.equal(catalog.list({ range: 'live', q: 'dodano wiadomosc' }).items[0].entityId, old.entityId);
  await fs.unlink(path.join(paths.source, native(1)));
  await catalog.refresh();
  assert.equal(catalog.stats().liveCount, 2);
  assert.equal(catalog.list({ range: 'archives', q: 'stara tresc' }).total, 1);
  await fs.rename(paths.source, `${paths.source}-unavailable`);
  await catalog.refresh();
  assert.equal(catalog.stats().liveCount, null);
  assert.equal(catalog.stats().sourceError, 'SOURCE_UNAVAILABLE');
  assert.equal(catalog.list({ range: 'live' }).total, 0);
  assert.equal(catalog.list({ range: 'combined' }).total, 2);
  await fs.mkdir(paths.source);
  await catalog.refresh();
  assert.equal(catalog.stats().liveCount, 0);
  assert.equal(catalog.stats().sourceError, null);
});

test('canonical fingerprint retains messages, alternate versions, tools, attachments and unknown fields', () => {
  const variant = base(1, 'title', '  code ```\r\n const a = 1; \n```');
  const inspectRaw = (rawJson, name = native(1)) => {
    const raw = Buffer.from(rawJson);
    return identify(JSON.parse(rawJson), name, timestamp, raw, digest(raw));
  };
  const inspect = (data, name = native(1)) => inspectRaw(JSON.stringify(data), name);
  const original = inspect(variant);
  const metadata = { pinned: true, userLastMessagedAt: timestamp + 20, tokenCount: 12, lastUsedModel: 'a-model' };
  assert.equal(inspect({ ...metadata, ...variant, name: 'other' }).content, original.content);
  assert.equal(inspect(base(2, 'copy', variant.messages[0].versions[0].content[0].text), native(2)).content, original.content);
  assert.notEqual(inspect({ ...variant, name: { attachment: 'unknown shape' } }).content, original.content);
  for (const change of [
    value => value.messages[0].versions[0].role = 'assistant',
    value => value.messages[0].versions[0].content[0].text = value.messages[0].versions[0].content[0].text.trim(),
    value => value.messages[0].versions.push({ role: 'assistant', content: 'alternative' }),
    value => value.messages[0].versions[0].toolCalls = [{ result: 'kept tool data' }],
    value => value.messages[0].versions[0].opaqueField = { attachment: 'unknown but potentially meaningful' },
    value => value.looseFiles = ['long.txt'],
    value => value.clientInputFiles = [{ text: 'preview' }],
    value => value.systemPrompt = 'different role instructions',
    value => value.unknown = 'other information',
  ]) {
    const updated = structuredClone(variant);
    change(updated);
    assert.notEqual(inspect(updated).content, original.content);
    assert.equal(inspect(updated).entity, original.entity);
  }
  assert.notEqual(inspect(base(1, 'title', 'other'), 'one.conversation.json').entity, inspect(variant, 'one.conversation.json').entity);
  const serialized = JSON.stringify(variant);
  assert.notEqual(inspectRaw(serialized.replace('"name":"title"', '"name":"unknown","name":"title"')).content, original.content);
  assert.notEqual(inspectRaw(serialized.replace(/}$/, ',"value":9007199254740993}')).content, inspect({ ...variant, value: 9007199254740992 }).content);
  assert.notEqual(inspectRaw(serialized.replace(/}$/, ',"value":0.10000000000000001}')).content, inspect({ ...variant, value: 0.1 }).content);
  assert.equal(inspectRaw(serialized.replace(/}$/, ',"value":0.10}')).content, inspect({ ...variant, value: 0.1 }).content);
  const explicit = { ...variant, conversationId: 'original-Id' };
  assert.equal(inspect(explicit).entity, inspect({ ...explicit, name: 'renamed' }, 'backup.conversation.json').entity);
  assert.notEqual(inspect(explicit).entity, inspect({ ...explicit, conversationId: 'original-id' }).entity);
});

test('pagination searches beyond current results, recognizes external snapshots and rejects stale versions', async t => {
  const paths = await isolated(t);
  for (let i = 0; i < 61; i++) await place(paths, snapshots[0], native(i), base(i, `-title-${i}-`, `unikat ${i === 0 ? 'ARCHIWALNY CEL' : i}`));
  const sourceFile = await place(paths, null, native(1), base(1, 'live', 'current content'));
  const catalog = await opened(t, paths);
  assert.equal(catalog.list({ range: 'archives', page: 1 }).items.length, 50);
  assert.equal(catalog.list({ range: 'archives', page: 2 }).items.length, 11);
  assert.equal(catalog.list({ range: 'archives', page: 1, q: 'archiwalny cel' }).items[0].sourceFile, native(0));
  const before = catalog.list({ range: 'live' }).items[0].id;
  await fs.writeFile(sourceFile, JSON.stringify(base(1, 'live', 'different content')));
  await assert.rejects(() => catalog.detail(before), /FILE_CHANGED/);
  await place(paths, snapshots[1], native(1), base(1, 'external', 'different content'));
  await catalog.refresh();
  assert.equal(catalog.list({ range: 'latest' }).items[0].title, 'external');
  assert.equal(catalog.snapshotIndexed(snapshots[1]), true);
  await place(paths, snapshots[2], native(66), '{invalid JSON');
  await catalog.refresh();
  assert.equal(catalog.snapshotIndexed(snapshots[1]), true);
  assert.equal(catalog.snapshotIndexed(snapshots[2]), false);
  assert.equal(catalog.stats().archiveError, 'INVALID_CONVERSATION_JSON');
  assert.equal(catalog.stats().newCount, 0);
  assert.equal(catalog.stats().changedCount, 0);
});

test('index rebuild and corrupt index quarantine preserve every original byte', async t => {
  const paths = await isolated(t);
  const document = base(1, 'Źródło', 'Zapis trwale pozostaje');
  const location = await place(paths, snapshots[0], native(1), JSON.stringify(document, null, 2) + '\n');
  const other = await place(paths, snapshots[0], native(2), base(1, 'Different origin with same legacy key', 'Other content'));
  const expected = await fs.readFile(location);
  let catalog = await opened(t, paths);
  const originalId = catalog.list({ range: 'archives', q: 'trwale' }).items[0].id;
  assert.equal(catalog.resolveLegacy(String(document.createdAt)).length, 2);
  await catalog.rebuild();
  assert.deepEqual((await catalog.detail(originalId)).document, document);
  assert.deepEqual(await fs.readFile(location), expected);
  assert.ok(await fs.readFile(other));
  await catalog.close();
  const index = path.join(paths.archive, INDEX_FILENAME);
  await fs.writeFile(index, '{} not a SQLite database');
  catalog = await opened(t, paths);
  assert.ok((await fs.readdir(paths.archive)).some(file => file.startsWith(INDEX_FILENAME + '.corrupt-')));
  assert.equal((await catalog.detail(originalId)).document.name, document.name);
  assert.deepEqual(await fs.readFile(location), expected);
  await catalog.close();
  await fs.unlink(index);
  const alternate = new DatabaseSync(index);
  try { alternate.exec('CREATE TABLE other(value)'); }
  finally { alternate.close(); }
  await assert.rejects(() => Catalog.open(paths), /UNRECOGNIZED_INDEX/);
});

test('a linked index or SQLite journal cannot point Catalog at someone else’s file', async t => {
  const paths = await isolated(t);
  const sentinel = path.join(paths.root, 'must-remain-unchanged');
  const index = path.join(paths.archive, INDEX_FILENAME);
  await fs.writeFile(sentinel, 'arbitrary external contents');
  await fs.link(sentinel, index);
  await assert.rejects(() => Catalog.open(paths), /UNSAFE_INDEX_PATH/);
  await fs.unlink(index);
  const journal = index + '-journal';
  await fs.link(sentinel, journal);
  await assert.rejects(() => Catalog.open(paths), /UNSAFE_INDEX_PATH/);
  await fs.unlink(journal);
  if (process.platform !== 'win32') {
    await fs.symlink(sentinel, index);
    await assert.rejects(() => Catalog.open(paths), /UNSAFE_INDEX_PATH/);
  }
  assert.equal(await fs.readFile(sentinel, 'utf8'), 'arbitrary external contents');
});
