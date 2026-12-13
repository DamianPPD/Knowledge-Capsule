// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 DamianPPD
//
// Node 22.13+ built-in SQLite. Use a disposable temporary directory on the
// filesystem under test, e.g. KC_BENCH_TMPDIR=/path/to/scratch.
// node tests/benchmark.cjs <compiled-directory> [32,100,300,1000,5000]
// KC_BENCH_HEAP_MIB=96 bounds the V8 old generation for the test workers.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const sizes = [32, 100, 300, 1000, 5000];
const perSnapshot = 32;
const largeInterval = 41;
const broadTerm = 'bursztynowareferencja';
const largeTerm = 'obslugadlugiejrozmowy';
const fixedTerm = 'wspolnywatekprojekcyjny';
const earlyTerm = 'unikatpierwszejkopii';
const addedTerm = 'unikatdodatkowejkopii';
const baseDate = Date.UTC(2010, 0, 1);
const day = 86_400_000;
const indexFilename = 'kc-index-v1.sqlite';

const topics = [
  ['Obserwacje nieba', 'Katalog gwiazd porządkuje pomiary według współrzędnych. Oszacuj wpływ chmur i wybierz następne okno obserwacji.'],
  ['Naprawa roweru', 'Opisz kolejność przeglądu hamulców i sprawdź, czy potrzebne są zapasowe części przed wyruszeniem w trasę.'],
  ['Katalog biblioteczny', 'Przy porządkowaniu książek zachowaj pisownię tytułów, warianty nazwisk oraz informację o roczniku.'],
  ['Plan ogrodu', 'Porównaj rośliny dla cienistej rabaty. Zapisz terminy podlewania i zanotuj zmiany po tygodniu.'],
  ['Archiwum zdjęć', 'Zidentyfikuj zdjęcia z remontu, przypisz im przybliżony okres oraz przygotuj listę brakujących opisów.'],
  ['Analiza pomiarów', 'Ujednolić jednostki, wyznaczyć brakujące przedziały i opisać metodę z użyciem małej tabeli porównawczej.'],
  ['Szlak pieszy', 'Sprawdź orientacyjne odległości między schroniskami i zaproponuj miejsca odpoczynku na trasie.'],
  ['Porządkowanie dokumentów', 'Podziel protokoły według źródła i daty. Oznacz odsyłacze potrzebne do dokończenia weryfikacji.'],
  ['Przygotowanie warsztatów', 'Ustal kolejność ćwiczeń, przewidywany czas i sposób oceny odpowiedzi uczestników.'],
  ['Czytelnia', 'Wybierz artykuły o historii lokalnej. Uporządkuj tematy według miejscowości i aktualności przypisów.'],
  ['Dziennik nauki', 'Powtórz zasady odmiany. Zapisz częste przykłady i sprawdź podobieństwa w wybranych zdaniach.'],
  ['Wnioski z symulacji', 'Porównaj modele według błędów i czasu wykonania; wyjaśnij różnice w przyjętych założeniach.'],
];

function snapshotName(step) {
  return new Date(baseDate + step * day).toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '-');
}

function message(role, text) {
  const content = [{ type: 'text', text }];
  const version = role === 'user'
    ? { type: 'singleStep', role, content }
    : { type: 'multiStep', role, steps: [{ type: 'contentBlock', content }] };
  return { versions: [version], currentlySelected: 0 };
}

function conversation(number, revision = 0, extra = '', isLarge = false) {
  const createdAt = baseDate + number * 1000;
  const [name, subject] = topics[number % topics.length];
  const id = `benchmark-${String(number).padStart(6, '0')}`;
  const messages = [message('user', `Fikcyjne ćwiczenie ${number}. ${subject} ${extra}`)];
  const turns = 2 + number % 8;
  for (let turn = 0; turn < turns; turn++) {
    const paragraphs = Array.from({ length: 1 + (number + turn) % 4 }, (_, paragraph) => {
      const [heading, text] = topics[(number + turn * 3 + paragraph) % topics.length];
      return `Obserwacja ${turn + 1}.${paragraph + 1}. ${heading}. ${text}`;
    });
    messages.push(message('assistant', paragraphs.join('\n\n')));
    if (turn + 1 < turns) messages.push(message('user', `Przejdź do punktu ${turn + 2} i uzupełnij podsumowanie.`));
  }
  if (revision) messages[1] = message('assistant', `Przegląd ${revision}. ${subject}`);
  if (isLarge) {
    const lines = Array.from({ length: 6800 + number % 500 }, (_, line) => {
      const [heading, text] = topics[(number + line * 5 + Math.floor(line / 17)) % topics.length];
      return `Wiersz ${line + 1} protokołu ${number}. ${heading}. ${text}`;
    });
    messages.push(message('assistant', `${largeTerm}\n${lines.join('\n')}`));
  }
  const document = { conversationId: id, createdAt, name: `${name} ${number}`,
    assistantLastMessagedAt: createdAt + revision * day, messages };
  return { id, filename: `${createdAt}.conversation.json`, data: Buffer.from(JSON.stringify(document)) };
}

function makeGenerator(n) {
  const fixed = Array.from({ length: perSnapshot - 1 }, (_, index) =>
    conversation(index, 0, index === 0 ? fixedTerm : ''));
  return step => {
    const revised = step % fixed.length;
    const files = fixed.map((file, index) => {
      if (index !== revised || step === 0) return file;
      return conversation(index, step, index === 0 ? fixedTerm : '');
    });
    if (step > 0) fixed[revised] = files[revised];
    const markers = [broadTerm];
    if (step === n) markers.push(addedTerm);
    if (step === 0) markers.push(earlyTerm);
    const rotating = conversation(perSnapshot - 1 + step, 0, markers.join(' '), step % largeInterval === 0);
    files.push(rotating);
    return { files, rotating };
  };
}

async function writeFiles(folder, files) {
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  await Promise.all(files.map(file => fs.writeFile(path.join(folder, file.filename), file.data, { flag: 'wx', mode: 0o600 })));
}

function archivePaths(root) {
  const archive = path.join(root, 'archive');
  return { archive, source: path.join(root, 'source'), backups: path.join(archive, 'backups') };
}

async function buildFixture(paths, n) {
  const metadata = { snapshotCount: n, archiveBytes: 0, conversationFiles: n * perSnapshot,
    distinctConversations: n + perSnapshot - 1, largeFiles: 0, largestFileBytes: 0,
    shortestFileBytes: Infinity, longDetailBytes: 0, newestLargeSnapshot: '', normalDetailBytes: 0,
    addedBytes: 0, liveBytes: 0 };
  const generate = makeGenerator(n);
  for (let step = 0; step < n; step++) {
    const { files, rotating } = generate(step);
    const dated = snapshotName(step);
    await writeFiles(path.join(paths.backups, dated, 'conversations'), files);
    if (step % largeInterval === 0) {
      metadata.largeFiles++;
      metadata.longDetailBytes = rotating.data.length;
      metadata.newestLargeSnapshot = dated;
    }
    for (const { data } of files) {
      metadata.archiveBytes += data.length;
      metadata.largestFileBytes = Math.max(metadata.largestFileBytes, data.length);
      metadata.shortestFileBytes = Math.min(metadata.shortestFileBytes, data.length);
    }
  }
  const { files } = generate(n);
  metadata.liveBytes = files.reduce((total, file) => total + file.data.length, 0);
  metadata.normalDetailBytes = files[0].data.length;
  metadata.addedBytes = metadata.liveBytes;
  await writeFiles(paths.source, files);
  return metadata;
}

function distribution(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { median, p95: sorted[Math.ceil(sorted.length * 0.95) - 1], runs: samples.length };
}

function recordRangeSwitches(catalog, n) {
  const ranges = ['live', 'combined', 'archives', 'latest', 'last10', 'last30', 'snapshot'];
  const timings = Object.fromEntries(ranges.map(range => [range, []]));
  for (let repeat = 0; repeat < 9; repeat++) {
    for (const range of ranges) {
      const query = range === 'snapshot' ? { range, snapshot: snapshotName(Math.floor(n / 2)) } : { range };
      const start = performance.now();
      const result = catalog.list(query);
      timings[range].push(performance.now() - start);
      const versionsInScope = { live: 1, latest: 1, snapshot: 1, last10: 10, last30: 30, combined: n + 1, archives: n };
      assert.equal(result.total, perSnapshot + versionsInScope[range] - 1, range);
      assert(result.items.length > 0);
    }
  }
  return Object.fromEntries(Object.entries(timings).map(([range, times]) => [range, distribution(times)]));
}

function recordSearch(catalog, n) {
  const samples = [];
  let result;
  for (let repeat = 0; repeat < 9; repeat++) {
    const start = performance.now();
    result = catalog.list({ range: 'archives', q: broadTerm });
    samples.push(performance.now() - start);
    assert.equal(result.total, n);
  }
  const finalPage = Math.ceil(n / result.pageSize);
  const last = catalog.list({ range: 'archives', q: broadTerm, page: finalPage });
  assert(last.items.some(item => item.snapshot === snapshotName(0)), 'Expected oldest body match on final page');
  assert.equal(catalog.list({ range: 'archives', q: earlyTerm }).items[0].snapshot, snapshotName(0));
  assert.equal(catalog.list({ range: 'latest', q: earlyTerm }).total, 0);
  assert.equal(catalog.list({ range: 'archives', q: addedTerm }).total, 0);
  return { ...distribution(samples), matches: n, lastPage: finalPage };
}

async function recordDetail(catalog, query, expectedSnapshot) {
  const summary = catalog.list(query);
  assert.equal(summary.total, 1);
  const samples = [];
  for (let repeat = 0; repeat < 9; repeat++) {
    const start = performance.now();
    const result = await catalog.detail(summary.items[0].id);
    samples.push(performance.now() - start);
    assert.equal(result.item.snapshot, expectedSnapshot);
    assert(Array.isArray(result.document.messages));
  }
  return distribution(samples);
}

async function worker(build, root, n, phase, fixture) {
  const { Catalog } = require(path.join(build, 'catalog.js'));
  const paths = archivePaths(root);
  const result = { initialRssBytes: process.memoryUsage().rss };
  const start = performance.now();
  const catalog = await Catalog.open(paths);
  try {
    const opened = performance.now();
    await catalog.refresh();
    const refreshed = performance.now();
    const stats = catalog.stats();
    const page = catalog.list({ range: 'live' });
    result.openMs = opened - start;
    result.refreshMs = refreshed - opened;
    result.timeToReadyMs = performance.now() - start;
    result.rssAtReadyBytes = process.memoryUsage().rss;
    assert.equal(stats.archiveError, null);
    assert.equal(stats.sourceError, null);
    assert.equal(stats.snapshotCount, n);
    assert.equal(stats.snapshotBytes, fixture.archiveBytes);
    assert.equal(stats.archiveChats, fixture.distinctConversations);
    assert.equal(stats.liveCount, perSnapshot);
    assert.equal(stats.newCount, 1);
    assert.equal(stats.changedCount, 1);
    assert.equal(page.total, perSnapshot);
    result.allocatedConversationBytes = stats.snapshotAllocatedBytes;
    if (phase === 'reopen') {
      result.rangeSwitchMs = recordRangeSwitches(catalog, n);
      result.archiveSearchMs = recordSearch(catalog, n);
      result.liveDetailMs = await recordDetail(catalog, { range: 'live', q: fixedTerm }, null);
      result.longDetailMs = await recordDetail(catalog,
        { range: 'snapshot', snapshot: fixture.newestLargeSnapshot, q: largeTerm }, fixture.newestLargeSnapshot);
      const staged = path.join(paths.backups, '.benchmark-external');
      const added = snapshotName(n);
      await fs.cp(paths.source, path.join(staged, 'conversations'), { recursive: true, mode: 0, errorOnExist: true, force: false });
      await fs.rename(staged, path.join(paths.backups, added));
      const preRefresh = performance.now();
      await catalog.refresh();
      const postRefresh = catalog.stats();
      result.incrementalMs = performance.now() - preRefresh;
      assert.equal(postRefresh.snapshotCount, n + 1);
      assert.equal(postRefresh.latest, added);
      assert.equal(postRefresh.snapshotBytes, fixture.archiveBytes + fixture.addedBytes);
      assert.equal(postRefresh.newCount, 0);
      assert.equal(postRefresh.changedCount, 0);
      assert.equal(catalog.list({ range: 'archives', q: addedTerm }).items[0].snapshot, added);
    }
  } finally { await catalog.close(); }
  result.indexBytes = (await fs.stat(path.join(paths.archive, indexFilename))).size;
  result.peakRssBytes = process.resourceUsage().maxRSS * 1024;
  console.log(JSON.stringify(result));
}

function runWorker(build, root, n, phase, fixture, heapMiB) {
  const args = heapMiB ? [`--max-old-space-size=${heapMiB}`] : [];
  args.push(__filename, '--worker', build, root, String(n), phase, JSON.stringify(fixture));
  return JSON.parse(execFileSync(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }));
}

function filesystemType(type) {
  const names = new Map([[0xef53, 'ext2/ext3/ext4'], [0x01021994, 'tmpfs'], [0x794c7630, 'overlayfs'],
    [0x9123683e, 'btrfs'], [0x58465342, 'xfs']]);
  return names.get(type) ?? `0x${type.toString(16)}`;
}

async function main(buildArg = 'dist', sizeArg = sizes.join(',')) {
  const selected = sizeArg.split(',').map(Number);
  assert(selected.length && new Set(selected).size === selected.length && selected.every(n => sizes.includes(n)),
    `Provide unique archive sizes from ${sizes.join(', ')}`);
  const build = path.resolve(buildArg);
  await fs.access(path.join(build, 'catalog.js'));
  const temporary = await fs.realpath(process.env.KC_BENCH_TMPDIR || os.tmpdir());
  const heapMiB = process.env.KC_BENCH_HEAP_MIB == null ? null : Number(process.env.KC_BENCH_HEAP_MIB);
  assert(heapMiB === null || Number.isSafeInteger(heapMiB) && heapMiB >= 32, 'KC_BENCH_HEAP_MIB must be at least 32');
  const filesystem = await fs.statfs(temporary);
  console.log(JSON.stringify({ node: process.version, sqlite: process.versions.sqlite, os: os.type(), kernel: os.release(), arch: os.arch(),
    cpu: os.cpus()[0]?.model, logicalCpuCount: os.cpus().length, availableCpuCount: os.availableParallelism(),
    machineMemoryBytes: os.totalmem(), filesystem: filesystemType(filesystem.type),
    v8OldGenerationLimitMiB: heapMiB, snapshots: selected }));
  for (const n of selected) {
    const root = await fs.mkdtemp(path.join(temporary, 'kc10-benchmark-'));
    try {
      console.error(`Generating ${n} snapshots in the temporary benchmark directory`);
      const fixture = await buildFixture(archivePaths(root), n);
      console.error(`Measuring first indexing for ${n} snapshots`);
      const fresh = runWorker(build, root, n, 'fresh', fixture, heapMiB);
      console.error(`Measuring reopen, queries and incremental update for ${n} snapshots`);
      const reopen = runWorker(build, root, n, 'reopen', fixture, heapMiB);
      console.log(JSON.stringify({ fixture, fresh, reopen }));
    } finally { await fs.rm(root, { force: true, recursive: true, maxRetries: 2 }); }
  }
}

if (process.argv[2] === '--worker') {
  const [, , , build, root, count, phase, fixture] = process.argv;
  worker(build, root, Number(count), phase, JSON.parse(fixture)).catch(fail);
} else {
  main(process.argv[2], process.argv[3]).catch(fail);
}

function fail(error) {
  console.error(error);
  process.exitCode = 1;
}
