// SPDX-License-Identifier: GPL-3.0-or-later
import { lstat, open, realpath, unlink } from 'node:fs/promises';
import { renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setImmediate as yieldToReader, setTimeout as delay } from 'node:timers/promises';
import { archiveErrorCode, listSnapshots, readConversation, scanConversations } from './archive';
import { verifiedConversation, verifiedConversationPath } from './originalFile';
import { digest, identify, searchText } from './identity';
import type { ArchivePaths, ChatDetail, ChatSummary, ChatVersion, FileStamp, IndexProgress, LibraryStats, ListQuery, UserMetadata } from './libraryTypes';

export const INDEX_FILENAME = 'kc-index-v1.sqlite';
const LIVE = '~live';
const ARCHIVE_MAX = '9999-99-99_99-99-99';
const archiveName = /^(?:\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})$/;
const versionHash = /^[a-f0-9]{64}$/;
const pageSize = 50;
const snapshotsPerPage = 40;
const versionsPerPage = 40;
const applicationId = 1262709041;
const schemaVersion = 1;
const sidecars = ['', '-journal', '-wal', '-shm'];
const indexRetryDelays = [25, 100];
const retryableReads = new Set([
  'SOURCE_CHANGED_DURING_READ', 'ARCHIVE_CHANGED_DURING_READ', 'SOURCE_UNAVAILABLE', 'ARCHIVE_UNAVAILABLE',
  'EBUSY', 'ENOENT', 'EACCES', 'EPERM', 'EIO',
]);

type Scalar = number | string | null;
type Bindings = Record<string, Scalar>;
type Row = Record<string, Scalar>;
type Statement = {
  get(...args: Scalar[] | [Bindings]): Row | undefined;
  all(...args: Scalar[] | [Bindings]): Row[];
  run(...args: Scalar[] | [Bindings]): { changes: number };
};
type Database = { exec(sql: string): void; prepare(sql: string): Statement; close(): void };
type Scope = { min: string; max: string };
type Scanned = { stamp: FileStamp; rawHash: string; data: ReturnType<typeof identify> };

class CatalogError extends Error {
  constructor(readonly code: string) { super(code); }
}

const schema = `
CREATE TABLE snapshots (
  name TEXT PRIMARY KEY, stamp TEXT NOT NULL, bytes INTEGER NOT NULL,
  allocated INTEGER, error TEXT
) WITHOUT ROWID;
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE entities (id TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE contents (id INTEGER PRIMARY KEY, hash TEXT NOT NULL UNIQUE);
CREATE VIRTUAL TABLE search USING fts5(body, tokenize='trigram');
CREATE TABLE files (
  location TEXT NOT NULL, rel TEXT NOT NULL, size INTEGER NOT NULL, mtime REAL NOT NULL, ctime REAL NOT NULL,
  ino REAL NOT NULL, raw TEXT NOT NULL, version TEXT NOT NULL, entity TEXT NOT NULL, content INTEGER NOT NULL,
  title TEXT NOT NULL, title_search TEXT NOT NULL, updated INTEGER NOT NULL, legacy TEXT NOT NULL,
  PRIMARY KEY(location, rel)
) WITHOUT ROWID;
CREATE UNIQUE INDEX files_version ON files(version);
CREATE INDEX files_entity ON files(entity, location DESC, updated DESC, rel);
CREATE INDEX files_content ON files(content, location, entity);
CREATE INDEX files_legacy ON files(legacy, entity);
PRAGMA application_id = ${applicationId};
PRAGMA user_version = ${schemaVersion};
`;

const preferredFiles = `
preferred AS MATERIALIZED (
  SELECT f.* FROM entities e JOIN files f ON f.version = (
    SELECT version FROM files WHERE entity = e.id AND location BETWEEN :min AND :max
    ORDER BY location DESC, updated DESC, rel ASC LIMIT 1
  )
)`;

const rollback = (db: Database) => { try { db.exec('ROLLBACK'); } catch { /* The failed operation may have rolled back already. */ } };
function transaction<T>(db: Database, run: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const result = run(); db.exec('COMMIT'); return result; }
  catch (error) { rollback(db); throw error; }
}

function indexError(error: unknown): string {
  if (error instanceof CatalogError) return error.code;
  if (isCorruption(error)) return 'INDEX_CORRUPT';
  if (isSqliteFailure(error)) {
    const code = (error as { errcode?: number }).errcode;
    if (typeof code === 'number' && (code & 255) === 13) return 'ENOSPC';
    if (typeof code === 'number' && [5, 6].includes(code & 255)) return 'EBUSY';
  }
  const code = archiveErrorCode(error);
  return code === 'UNEXPECTED_ERROR' ? 'INDEX_UPDATE_FAILED' : code;
}

function isCorruption(error: unknown): boolean {
  const code = (error as { errcode?: number } | null)?.errcode;
  return typeof code === 'number' && [11, 26].includes(code & 255);
}

function isSqliteFailure(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return typeof code === 'string' && code.startsWith('ERR_SQLITE');
}

async function checkIndexPaths(filename: string): Promise<void> {
  for (const suffix of sidecars) {
    try {
      const st = await lstat(filename + suffix);
      if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1) throw new CatalogError('UNSAFE_INDEX_PATH');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

function connect(filename: string, verify: boolean): Database {
  let SQLite: { DatabaseSync: new (path: string) => Database };
  try { SQLite = require('node:sqlite'); }
  catch { throw new CatalogError('SQLITE_UNAVAILABLE'); }
  const db = new SQLite.DatabaseSync(filename);
  try {
    db.exec('PRAGMA trusted_schema = OFF; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY;');
    const id = Number(db.prepare('PRAGMA application_id').get()?.application_id);
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (id === applicationId && version === schemaVersion) {
      if (verify) {
        const integrity = db.prepare('PRAGMA quick_check(1)').get();
        if (integrity?.quick_check !== 'ok') throw new CatalogError('INDEX_CORRUPT');
        const tables = db.prepare("SELECT count(*) AS total FROM sqlite_schema WHERE type='table' AND name IN ('snapshots','settings','entities','contents','search','files')").get();
        if (tables?.total !== 6) throw new CatalogError('INDEX_CORRUPT');
      }
    } else if (id === 0 && version === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
      transaction(db, () => {
        if (db.prepare('PRAGMA application_id').get()?.application_id !== applicationId) db.exec(schema);
      });
    } else {
      throw new CatalogError('UNRECOGNIZED_INDEX');
    }
    db.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = NORMAL;');
    return db;
  } catch (error) { db.close(); throw error; }
}

async function initialize(filename: string): Promise<Database> {
  await checkIndexPaths(filename);
  try { const handle = await open(filename, 'wx', 0o600); await handle.close(); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  return connect(filename, true);
}

async function quarantine(filename: string): Promise<void> {
  await checkIndexPaths(filename);
  const destination = `${filename}.corrupt-${randomUUID()}`;
  for (const suffix of sidecars) {
    try { renameSync(filename + suffix, destination + suffix); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
}

function integerPage(value = 1): number {
  return Number.isSafeInteger(value) ? Math.min(Math.max(1, value), 2_000_000_000) : 1;
}

function sameFile(file: FileStamp, row: Row | undefined): boolean {
  return !!row && file.size === row.size && file.mtimeMs === row.mtime && file.ctimeMs === row.ctime && file.ino === row.ino;
}

function routeId(selected: string, anchor: string, scope: Scope): string {
  return `kc1.${selected}.${selected === anchor ? '-' : anchor}.${scope.min || '-'}.${scope.max}`;
}

function parseRoute(id: string): { selected: string; anchor: string; scope: Scope } {
  const [kind, selected, anchor, min, max, ...rest] = id.split('.');
  if (kind !== 'kc1' || !versionHash.test(selected) || !(anchor === '-' || versionHash.test(anchor)) ||
      !(min === '-' || min === LIVE || archiveName.test(min)) || !(max === LIVE || archiveName.test(max)) || rest.length) {
    throw new CatalogError('DETAIL_UNAVAILABLE');
  }
  return { selected, anchor: anchor === '-' ? selected : anchor, scope: { min: min === '-' ? '' : min, max } };
}

export class Catalog {
  progress: IndexProgress = { state: 'idle', processed: 0, total: 0 };
  private operation: { kind: 'refresh' | 'rebuild'; promise: Promise<void> } | undefined;
  private sourceAvailable = false;
  private verified = new Set<string>();
  private sourceError: string | null = null;
  private archiveError: string | null = null;
  private archiveScanUnavailable = false;
  private closed = false;
  private closing: Promise<void> | undefined;

  private constructor(private readonly paths: ArchivePaths, private readonly filename: string, private db: Database) {}

  static async open(paths: ArchivePaths): Promise<Catalog> {
    const st = await lstat(paths.archive);
    const real = await realpath(paths.archive);
    const comparePath = process.platform === 'win32' ? (p: string) => p.toLowerCase() : (p: string) => p;
    if (!st.isDirectory() || st.isSymbolicLink() || comparePath(resolve(paths.archive)) !== comparePath(real)) {
      throw new CatalogError('UNSAFE_INDEX_PATH');
    }
    const filename = join(real, INDEX_FILENAME);
    try { return new Catalog(paths, filename, await initialize(filename)); }
    catch (error) {
      if (!isCorruption(error) && indexError(error) !== 'INDEX_CORRUPT') throw error;
      await quarantine(filename);
      return new Catalog(paths, filename, await initialize(filename));
    }
  }

  private run(kind: 'refresh' | 'rebuild', action: () => Promise<void>): Promise<void> {
    if (this.closed) return Promise.reject(new CatalogError('INDEX_CLOSED'));
    if (this.operation) {
      if (kind === 'refresh' || this.operation.kind === 'rebuild') return this.operation.promise;
      return this.operation.promise.catch(() => undefined).then(() => this.run(kind, action));
    }
    this.progress = { state: 'indexing', processed: 0, total: 0 };
    const promise = action().then(() => {
      this.progress = { ...this.progress, state: 'ready' };
    }, error => {
      const code = indexError(error);
      this.progress = { ...this.progress, state: 'error', error: code };
      throw new CatalogError(code);
    }).finally(() => {
      this.operation = undefined;
      if (this.closed) this.db.close();
    });
    this.operation = { kind, promise };
    return promise;
  }

  refresh(): Promise<void> {
    return this.run('refresh', () => this.updateWithRetry());
  }

  rebuild(): Promise<void> {
    return this.run('rebuild', async () => {
      const temporary = `${this.filename}.rebuild-${randomUUID()}`;
      let building: Catalog | undefined;
      try {
        building = new Catalog(this.paths, temporary, await initialize(temporary));
        building.progress = this.progress;
        await building.updateWithRetry();
        if (building.archiveScanUnavailable) throw new CatalogError(building.archiveError || 'ARCHIVE_UNAVAILABLE');
        await checkIndexPaths(this.filename);
        await building.close();
        this.db.close();
        try { renameSync(temporary, this.filename); }
        finally { this.db = connect(this.filename, false); }
        this.sourceAvailable = building.sourceAvailable;
        this.verified = building.verified;
        this.sourceError = building.sourceError;
        this.archiveError = building.archiveError;
        this.archiveScanUnavailable = building.archiveScanUnavailable;
      } finally {
        if (building) await building.close();
        for (const suffix of sidecars) await unlink(temporary + suffix).catch(() => undefined);
      }
    });
  }

  close(): Promise<void> {
    if (this.closing) return this.closing;
    this.closed = true;
    if (this.operation) {
      this.closing = this.operation.promise.then(() => undefined, () => undefined);
    } else {
      this.db.close();
      this.closing = Promise.resolve();
    }
    return this.closing;
  }

  private async updateWithRetry(): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      let retry: boolean;
      try {
        retry = await this.update();
      } catch (error) {
        if (indexError(error) !== 'EBUSY' || attempt === indexRetryDelays.length) throw error;
        retry = true;
      }
      if (!retry || attempt === indexRetryDelays.length) return;
      await delay(indexRetryDelays[attempt]);
    }
  }

  private async update(): Promise<boolean> {
    this.progress.total = this.progress.processed = 0;
    let retry = false;
    await checkIndexPaths(this.filename);
    // Refresh only old fallback labels. Keep identities, annotation keys and the v1 schema.
    if (!this.db.prepare("SELECT 1 FROM settings WHERE key='friendly_titles'").get()) {
      transaction(this.db, () => {
        this.db.exec(`UPDATE snapshots SET error='TITLE_REFRESH' WHERE name IN
          (SELECT location FROM files WHERE title=rel OR substr(rel,-length(title)-1)='/'||title);
          DELETE FROM files WHERE title=rel OR substr(rel,-length(title)-1)='/'||title;
          INSERT INTO settings VALUES ('friendly_titles','1');`);
      });
    }
    this.archiveError = null;
    this.archiveScanUnavailable = false;
    this.verified.clear();
    // Start the live read first. It remains available while older snapshots are indexed.
    const sourcePath = digest(resolve(this.paths.source));
    if (this.db.prepare("SELECT value FROM settings WHERE key='source'").get()?.value !== sourcePath) {
      transaction(this.db, () => {
        this.db.prepare('DELETE FROM files WHERE location=?').run(LIVE);
        this.db.prepare("INSERT OR REPLACE INTO settings VALUES ('source', ?)").run(sourcePath);
      });
      this.sourceAvailable = false;
    }
    try {
      const live = await this.indexFolder(LIVE, this.paths.source);
      this.sourceError = live.error;
      retry = live.retry;
      this.sourceAvailable = true;
    } catch (error) {
      if (isSqliteFailure(error)) throw error;
      this.sourceError = indexError(error);
      retry = retryableReads.has(this.sourceError);
      this.sourceAvailable = false;
    }

    let snapshots;
    try { snapshots = await listSnapshots(this.paths); }
    catch (error) {
      this.archiveError = indexError(error);
      this.archiveScanUnavailable = true;
      return retry || retryableReads.has(this.archiveError);
    }
    this.progress.total = snapshots.length;
    const previous = new Map(this.db.prepare('SELECT * FROM snapshots').all().map(row => [String(row.name), row]));
    for (const snapshot of snapshots) {
      const indexed = previous.get(snapshot.name);
      previous.delete(snapshot.name);
      if (indexed?.stamp !== snapshot.stamp || indexed.error) {
        let error: string | null = null;
        try {
          const result = await this.indexFolder(snapshot.name, snapshot.root, snapshot.stamp,
            indexed?.error === 'ARCHIVE_CHANGED_DURING_READ');
          error = result.error;
          retry ||= result.retry;
        } catch (failure) {
          if (isSqliteFailure(failure)) throw failure;
          error = indexError(failure);
          retry ||= retryableReads.has(error);
          if (indexed) this.db.prepare('UPDATE snapshots SET error=? WHERE name=?').run(error, snapshot.name);
        }
        if (error && !this.archiveError) this.archiveError = error;
      }
      this.progress.processed++;
      if (this.progress.processed % 32 === 0) await yieldToReader();
    }
    if (previous.size) {
      const removeFiles = this.db.prepare('DELETE FROM files WHERE location=?');
      const removeSnapshot = this.db.prepare('DELETE FROM snapshots WHERE name=?');
      transaction(this.db, () => {
        for (const key of previous.keys()) { removeFiles.run(key); removeSnapshot.run(key); }
      });
    }
    if (this.sourceAvailable && await this.verifyLiveProtection()) retry = true;
    // Prune unused projections only. Original JSON and its directories are never written here.
    transaction(this.db, () => {
      this.db.exec(`
        DELETE FROM entities WHERE NOT EXISTS (SELECT 1 FROM files WHERE entity = entities.id);
        DELETE FROM search WHERE rowid IN (SELECT id FROM contents WHERE NOT EXISTS (SELECT 1 FROM files WHERE content = contents.id));
        DELETE FROM contents WHERE NOT EXISTS (SELECT 1 FROM files WHERE content = contents.id);
      `);
    });
    return retry;
  }

  // Directory stamps keep the index cheap to reopen. Verify actual archived
  // bytes before promising protection for any currently visible live file.
  private async verifyLiveProtection() {
    const live = this.db.prepare('SELECT version, entity, content FROM files WHERE location=?').all(LIVE);
    const candidates = this.db.prepare(`SELECT f.location,f.rel,f.raw FROM files f JOIN snapshots s ON s.name=f.location
      WHERE f.entity=? AND f.content=? AND s.error IS NULL ORDER BY f.location DESC, f.rel LIMIT 5`);
    const stale = new Set<string>();
    for (const chat of live) {
      for (const candidate of candidates.all(chat.entity,chat.content)) {
        const name = String(candidate.location);
        if (!archiveName.test(name)) continue;
        try {
          const {raw} = await readConversation(join(this.paths.backups,name,'conversations'),String(candidate.rel), true);
          if (digest(raw) === candidate.raw) { this.verified.add(String(chat.version)); break; }
        } catch { /* A missing or unreadable copy cannot verify protection. */ }
        stale.add(name);
      }
    }
    if (stale.size) {
      const mark = this.db.prepare('UPDATE snapshots SET error=? WHERE name=?');
      transaction(this.db, () => { for (const name of stale) mark.run('ARCHIVE_CHANGED_DURING_READ',name); });
      this.archiveError ??= 'ARCHIVE_CHANGED_DURING_READ';
    }
    return stale.size > 0;
  }

  private async indexFolder(location: string, root: string, snapshotStamp?: string, recheckContents = false) {
    const historical = location !== LIVE;
    const stamps = await scanConversations(root, historical);
    const old = new Map(this.db.prepare('SELECT rel,size,mtime,ctime,ino FROM files WHERE location=?').all(location).map(row => [String(row.rel), row]));
    const additions: Scanned[] = [];
    const removals: string[] = [];
    let total = 0;
    let allocated: number | null = 0;
    let error: string | null = null;
    let retry = false;
    const seenInFolder = new Set<string>();
    const alreadyIndexed = this.db.prepare('SELECT 1 FROM contents WHERE hash=?');
    for (const stamp of stamps) {
      total += stamp.size;
      allocated = allocated === null || stamp.blocks === null ? null : allocated + stamp.blocks * 512;
      const prior = old.get(stamp.rel);
      old.delete(stamp.rel);
      if (!recheckContents && sameFile(stamp, prior)) continue;
      let source: Awaited<ReturnType<typeof readConversation>>;
      try { source = await readConversation(root, stamp, historical); }
      catch (failure) {
        // Preserve the last known historical entry and flag its snapshot. The
        // live protection and detail reads still require verified bytes.
        if (prior && !historical) removals.push(stamp.rel);
        const code = indexError(failure);
        retry ||= retryableReads.has(code);
        error ??= code;
        continue;
      }
      const rawHash = digest(source.raw);
      const data = identify(source.document, stamp.rel, stamp.mtimeMs, source.raw, rawHash);
      if (seenInFolder.has(data.content) || alreadyIndexed.get(data.content)) data.bodySearch = '';
      seenInFolder.add(data.content);
      additions.push({ stamp, rawHash, data });
    }
    if (snapshotStamp || additions.length || old.size || removals.length) {
      const put = this.db.prepare('INSERT OR REPLACE INTO files VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
      const insertEntity = this.db.prepare('INSERT OR IGNORE INTO entities VALUES (?)');
      const findBody = this.db.prepare('SELECT id FROM contents WHERE hash=?');
      const insertBody = this.db.prepare('INSERT INTO contents(hash) VALUES (?) RETURNING id');
      const insertSearch = this.db.prepare('INSERT INTO search(rowid,body) VALUES (?,?)');
      const remove = this.db.prepare('DELETE FROM files WHERE location=? AND rel=?');
      transaction(this.db, () => {
        for (const rel of [...old.keys(), ...removals]) remove.run(location, rel);
        for (const { stamp, rawHash, data } of additions) {
          let content = findBody.get(data.content)?.id;
          if (content === undefined) {
            content = Number(insertBody.get(data.content)?.id);
            insertSearch.run(content, data.bodySearch);
          }
          insertEntity.run(data.entity);
          const version = digest(JSON.stringify([location, stamp.rel, rawHash]));
          put.run(location, stamp.rel, stamp.size, stamp.mtimeMs, stamp.ctimeMs, stamp.ino, rawHash, version,
            data.entity, content, data.title, data.titleSearch, data.updated, data.legacy);
        }
        if (snapshotStamp) this.db.prepare('INSERT OR REPLACE INTO snapshots VALUES (?,?,?,?,?)').run(location, snapshotStamp, total, allocated, error);
      });
    }
    return { error, retry };
  }

  // Read each distinct version once. Retain the locations of identical copies.
  async capture() {
    const scope = this.scope({range:'combined'});
    const found = this.db.prepare(`SELECT f.*,c.hash AS content_key FROM files f
      JOIN contents c ON c.id=f.content WHERE f.location<=?
      ORDER BY f.location DESC, f.updated DESC, f.rel LIMIT 50001`).all(scope.max);
    const files: Record<string,string> = Object.create(null);
    const items: ChatSummary[] = [];
    let bytes = 0, skipped = 0;
    for (const row of found) {
      if(items.length>=50000){ skipped++; break; }
      const hash=String(row.raw);
      if(!files[hash]){
        if (bytes+Number(row.size)>96*1024*1024){skipped++;continue;}
        try {
          const {raw}=await this.readIndexedBytes(row);
          bytes+=raw.length;
          files[hash]=raw.toString('base64');
        } catch { skipped++; continue; }
      }
      items.push({...this.version(row,scope),versionCount:1,backupStatus:this.backupStatus(row)});
    }
    const names=this.db.prepare('SELECT name FROM snapshots WHERE error IS NULL ORDER BY name DESC').all().map(row=>String(row.name));
    return {files,items,names,skipped,at:Date.now()};
  }

  private scope(query: ListQuery): Scope {
    if (query.range === 'live') return this.sourceAvailable ? { min: LIVE, max: LIVE } : { min: LIVE, max: ARCHIVE_MAX };
    if (query.range === 'combined') return { min: '', max: this.sourceAvailable ? LIVE : ARCHIVE_MAX };
    if (query.range === 'archives') return { min: '', max: ARCHIVE_MAX };
    if (query.range === 'snapshot') {
      if (query.snapshot && archiveName.test(query.snapshot)) return { min: query.snapshot, max: query.snapshot };
      return { min: LIVE, max: ARCHIVE_MAX };
    }
    const limit = query.range === 'latest' ? 1 : query.range === 'last10' ? 10 : 30;
    const first = this.db.prepare('SELECT min(name) AS name FROM (SELECT name FROM snapshots ORDER BY name DESC LIMIT ?)').get(limit)?.name;
    return { min: first ? String(first) : LIVE, max: ARCHIVE_MAX };
  }

  private version(row: Row, scope: Scope, anchor = String(row.version)): ChatVersion {
    return {
      id: routeId(String(row.version), anchor, scope), entityId: String(row.entity), contentKey: String(row.content_key),
      title: String(row.title), rawHash:typeof row.raw==='string'?row.raw:undefined,
      snapshot: row.location === LIVE ? null : String(row.location), updated: Number(row.updated),
      legacyId: String(row.legacy), sourceFile: String(row.rel),
    };
  }

  private backupStatus(row: Row): ChatSummary['backupStatus'] {
    if (row.location !== LIVE) return 'historical';
    if (this.verified.has(String(row.version))) return 'saved';
    const existing = this.db.prepare('SELECT 1 FROM files WHERE entity=? AND location<? LIMIT 1').get(row.entity,LIVE);
    return existing ? 'changed' : 'new';
  }

  readErrors() {
    return { sourceError: this.sourceError, archiveError: this.archiveError };
  }

  stats(): LibraryStats {
    const archive = this.db.prepare('SELECT count(*) AS total, max(name) AS latest, coalesce(sum(bytes),0) AS bytes, sum(allocated) AS allocated, count(allocated) AS measured FROM snapshots').get();
    const latest = archive?.latest ? String(archive.latest) : null;
    const unique = this.db.prepare(`WITH ${preferredFiles} SELECT count(DISTINCT content) AS total FROM preferred`);
    const archiveChats = Number(unique.get({ min: '', max: ARCHIVE_MAX })?.total);
    const combinedChats = this.sourceAvailable ? Number(unique.get({ min: '', max: LIVE })?.total) : archiveChats;
    const live = this.sourceAvailable ? this.db.prepare(`
      SELECT count(*) AS total,
        count(CASE WHEN NOT EXISTS (SELECT 1 FROM files WHERE entity=f.entity AND location<?) THEN 1 END) AS fresh
      FROM files f WHERE location=?
    `).get(LIVE,LIVE) : undefined;
    return {
      snapshotCount: Number(archive?.total), latest, archiveChats, combinedChats,
      snapshotBytes: Number(archive?.bytes),
      snapshotAllocatedBytes: archive?.measured === archive?.total ? Number(archive?.allocated ?? 0) : null,
      latestBytes: latest ? Number(this.db.prepare('SELECT bytes FROM snapshots WHERE name=?').get(latest)?.bytes) : 0,
      liveCount: live ? Number(live.total) : null, newCount: live ? Number(live.fresh) : null,
      changedCount: live ? Math.max(0,Number(live.total)-Number(live.fresh)-this.verified.size) : null,
      ...this.readErrors(),
    };
  }

  portableAnnotations(entities: string[]) {
    if (!entities.length) return {records: [], truncated: false};
    const records = this.db.prepare(`
      SELECT DISTINCT f.legacy AS legacy, f.entity AS entity, f.raw AS raw, c.hash AS content
      FROM json_each(?) ids JOIN files f ON f.entity=ids.value JOIN contents c ON c.id=f.content
      WHERE NOT EXISTS (SELECT 1 FROM files other WHERE other.legacy=f.legacy AND other.entity<>f.entity)
      LIMIT 10001
    `).all(JSON.stringify(entities));
    return {records:records.slice(0,10000),truncated:records.length>10000};
  }

  private selection(query: ListQuery, metadata: Record<string, UserMetadata>) {
    const scope = this.scope(query);
    const params: Bindings = { ...scope, metadata: JSON.stringify(Object.entries(metadata).map(([id, value]) => ({
      id, title: value.customTitle, terms: searchText(`${value.customTitle || ''}\n${value.note || ''}\n${value.category || ''}`),
      favorite: value.favorite === true, hidden: value.hidden === true,
    }))) };
    const needle = searchText((query.q || '').trim().slice(0, 500));
    const useFts = [...needle].length >= 3;
    let matches = '';
    if (needle) {
      params.needle = needle;
      if (useFts) params.phrase = `"${needle.replace(/"/g, '""')}"`;
      matches = `, body_matches AS MATERIALIZED (
        SELECT rowid AS id FROM search WHERE ${useFts ? 'search MATCH :phrase' : 'instr(body,:needle)>0'}
      )`;
    }
    const available = `WITH ${preferredFiles},
      preferences AS MATERIALIZED (
        SELECT value ->> '$.id' AS id, value ->> '$.title' AS title, value ->> '$.terms' AS terms,
          value ->> '$.hidden' AS hidden, value ->> '$.favorite' AS favorite FROM json_each(:metadata)
      )${matches},
      eligible AS MATERIALIZED (
        SELECT p.*, coalesce(nullif(m.title,''),p.title) AS display_title, coalesce(m.hidden,0) AS hidden,
          coalesce(m.favorite,0) AS favorite FROM preferred p LEFT JOIN preferences m ON m.id=p.entity
        ${needle ? `WHERE instr(coalesce(m.terms,''),:needle)>0 OR EXISTS (
          SELECT 1 FROM files old WHERE old.entity=p.entity AND old.location BETWEEN :min AND :max
          AND (instr(old.title_search,:needle)>0 OR old.content IN (SELECT id FROM body_matches))
        )` : ''}
      )`;
    const view: NonNullable<ListQuery['view']> = query.view === 'hidden' || query.view === 'favorites' ? query.view : 'all';
    const filter = view === 'hidden' ? 'hidden=1' : view === 'favorites' ? 'hidden=0 AND favorite=1' : 'hidden=0';
    return { scope, params, needle, available, view, filter };
  }

  private globalFlags(metadata: Record<string, UserMetadata>) {
    const marked = Object.entries(metadata).filter(([, value]) => value.favorite || value.hidden)
      .map(([id,value]) => ({id, favorite: value.favorite === true, hidden: value.hidden === true}));
    if (!marked.length) return {favorites: 0, hidden: 0};
    const totals = this.db.prepare(`WITH marked AS (
      SELECT value->>'$.id' AS entity, value->>'$.favorite' AS favorite, value->>'$.hidden' AS hidden FROM json_each(?)
    ), newest AS (
      SELECT marked.*, (SELECT content FROM files WHERE entity=marked.entity AND location<=?
        ORDER BY location DESC, updated DESC, rel LIMIT 1) AS content FROM marked
    ) SELECT count(DISTINCT CASE WHEN favorite=1 AND hidden=0 THEN content END) AS favorites,
      count(DISTINCT CASE WHEN hidden=1 THEN content END) AS hidden FROM newest`)
      .get(JSON.stringify(marked), this.sourceAvailable ? LIVE : ARCHIVE_MAX);
    return {favorites: Number(totals?.favorites), hidden: Number(totals?.hidden)};
  }

  list(query: ListQuery, metadata: Record<string, UserMetadata> = {}) {
    const {scope, params, needle, available, view, filter} = this.selection(query, metadata);
    let page = integerPage(query.page);
    const totals = this.db.prepare(`${available} SELECT
      count(DISTINCT CASE WHEN hidden=0 THEN content END) AS all_count,
      count(DISTINCT CASE WHEN hidden=0 AND favorite=1 THEN content END) AS favorite_count,
      count(DISTINCT CASE WHEN hidden=1 THEN content END) AS hidden_count FROM eligible`).get(params);
    const counts = { all: Number(totals?.all_count), favorites: Number(totals?.favorite_count), hidden: Number(totals?.hidden_count) };
    const ordering = 'updated DESC, location DESC, entity ASC, rel ASC';
    const ranked = `${available}, ranked AS (
      SELECT *, row_number() OVER (PARTITION BY content ORDER BY
        ${query.focus ? '(entity=:focus) DESC, ' : ''}location DESC, updated DESC, entity ASC, rel ASC) AS rank
      FROM eligible WHERE ${filter}
    )`;
    if (query.focus) {
      params.focus = query.focus;
      const position = this.db.prepare(`${ranked}, positions AS (
        SELECT entity,row_number() OVER (ORDER BY ${ordering}) AS position FROM ranked WHERE rank=1
      ) SELECT position FROM positions WHERE entity=:focus`).get(params)?.position;
      if (position) page = Math.ceil(Number(position) / pageSize);
    }
    const matchField = needle ? `, (SELECT candidate.version FROM files candidate
      WHERE candidate.entity=s.entity AND candidate.location BETWEEN :min AND :max
      AND (instr(candidate.title_search,:needle)>0 OR candidate.content IN (SELECT id FROM body_matches))
      ORDER BY candidate.location DESC, candidate.updated DESC, candidate.rel LIMIT 1) AS match_version` : '';
    const data = this.db.prepare(`${ranked},
      selected AS MATERIALIZED (
        SELECT * FROM ranked WHERE rank=1 ORDER BY ${ordering} LIMIT :limit OFFSET :offset
      ),
      versions AS (
        SELECT p.content, count(*) AS version_count FROM selected s JOIN preferred p USING(content)
        JOIN files history ON history.entity=p.entity AND history.location<=:historyMax GROUP BY p.content
      )
      SELECT s.*, c.hash AS content_key, v.version_count${matchField} FROM selected s
      JOIN versions v USING(content) JOIN contents c ON c.id=s.content
      ORDER BY s.updated DESC, s.location DESC, s.entity ASC, s.rel ASC
    `).all({ ...params, limit: pageSize, offset: (page - 1) * pageSize, historyMax: this.sourceAvailable ? LIVE : ARCHIVE_MAX });
    const items = data.map((row): ChatSummary => ({
      ...this.version(row, scope), title: String(row.display_title), versionCount: Number(row.version_count), backupStatus: this.backupStatus(row),
      ...(row.match_version && row.match_version!==row.version ? {matchVersionId:routeId(String(row.match_version),String(row.version),scope)} : {}),
    }));
    return { items, total: counts[view], page, pageSize, counts, globalFlags: this.globalFlags(metadata) };
  }

  exportRows(query: ListQuery, metadata: Record<string, UserMetadata>, includeHidden: boolean) {
    const {params, available, filter, view} = this.selection(query, metadata);
    const where = includeHidden && view === 'all' ? '1' : includeHidden && view === 'favorites' ? 'favorite=1' : filter;
    return this.db.prepare(`${available}, ranked AS (
      SELECT entity, location, rel, raw, display_title, updated,
        row_number() OVER (PARTITION BY content ORDER BY hidden, location DESC, updated DESC, entity, rel) AS rank
      FROM eligible WHERE ${where}
    ) SELECT entity,location,rel,raw,display_title FROM ranked WHERE rank=1
      ORDER BY updated DESC, location DESC, entity, rel`).all(params);
  }

  async exportDocument(row: Row) {
    return await this.readIndexed(row);
  }

  snapshots(q: string, requestedPage: number): { items: string[]; total: number; page: number; pageSize: number } {
    const page = integerPage(requestedPage);
    const needle = q.trim().slice(0, 100).replace(/[. :_-]/g, '');
    const match = `WHERE instr(replace(replace(name,'-',''),'_',''),?)>0 OR ?=''`;
    const total = Number(this.db.prepare(`SELECT count(*) AS total FROM snapshots ${match}`).get(needle, needle)?.total);
    const items = this.db.prepare(`SELECT name FROM snapshots ${match} ORDER BY name DESC LIMIT ? OFFSET ?`)
      .all(needle, needle, snapshotsPerPage, (page - 1) * snapshotsPerPage).map(row => String(row.name));
    return { items, total, page, pageSize: snapshotsPerPage };
  }

  snapshotIndexed(name: string): boolean {
    return !this.archiveScanUnavailable && Boolean(this.db.prepare('SELECT 1 FROM snapshots WHERE name=? AND error IS NULL').get(name));
  }

  private indexedRoot(row: Row) {
    const historical = row.location !== LIVE;
    const location = String(row.location);
    if (!versionHash.test(String(row.raw)) || (historical ? !archiveName.test(location) : !this.sourceAvailable)) {
      throw new CatalogError('DETAIL_UNAVAILABLE');
    }
    const root = historical ? join(this.paths.backups, location, 'conversations') : this.paths.source;
    return {root,historical};
  }

  private async readIndexedBytes(row: Row) {
    const {root,historical}=this.indexedRoot(row);
    const result=await readConversation(root,String(row.rel),historical);
    if(digest(result.raw)!==row.raw) throw new CatalogError('FILE_CHANGED');
    return result;
  }

  private async readIndexed(row: Row) {
    return (await this.readIndexedBytes(row)).document;
  }

  async originalBytes(id: string) {
    const {row}=this.selectedVersion(id);
    const {root}=this.indexedRoot(row);
    const relative=String(row.rel);
    const {result}=await verifiedConversation(root,relative,()=>this.readIndexedBytes(row));
    return {name:relative.split('/').at(-1)!,raw:result.raw};
  }

  async originalLocation(id: string) {
    const { selected } = parseRoute(id);
    const row = this.db.prepare('SELECT location,rel FROM files WHERE version=?').get(selected);
    if (!row) throw new CatalogError('DETAIL_UNAVAILABLE');
    const location = String(row.location);
    const historical = location !== LIVE;
    if (historical && !archiveName.test(location)) throw new CatalogError('DETAIL_UNAVAILABLE');
    const root = historical ? join(this.paths.backups, location, 'conversations') : this.paths.source;
    const rel = String(row.rel);
    return verifiedConversationPath(root, rel, async () => {
      // The detail route proves membership of the requested version and checks its raw digest.
      await this.detail(id, 1, true);
    });
  }

  matchingManualEntity(name: string, legacy: string, content: string) {
    const rows = this.db.prepare(`SELECT DISTINCT f.entity FROM contents c JOIN files f ON f.content=c.id
      WHERE c.hash=? AND f.legacy=? AND (f.rel=? OR substr(f.rel,-length(?)-1)='/'||?) LIMIT 2`)
      .all(content,legacy,name,name,name);
    return rows.length === 1 ? String(rows[0].entity) : undefined;
  }

  private selectedVersion(id: string, content?: string) {
    const { selected, anchor, scope } = parseRoute(id);
    const byVersion = this.db.prepare('SELECT f.*,c.hash AS content_key FROM files f JOIN contents c ON c.id=f.content WHERE f.version=?');
    const origin = byVersion.get(anchor);
    const rowById = byVersion.get(selected);
    if (!rowById || !origin || origin.location === LIVE && !this.sourceAvailable ||
        origin.location === null || String(origin.location) < scope.min || String(origin.location) > scope.max) {
      throw new CatalogError('DETAIL_UNAVAILABLE');
    }
    const historyMax = this.sourceAvailable ? LIVE : ARCHIVE_MAX;
    const resumed = content && versionHash.test(content) ? this.db.prepare(`SELECT f.*,c.hash AS content_key
      FROM files f JOIN contents c ON c.id=f.content WHERE f.entity=? AND c.hash=? AND f.location<=?
      ORDER BY CASE WHEN f.location BETWEEN ? AND ? THEN 0 ELSE 1 END, f.location DESC, f.updated DESC, f.rel LIMIT 1`)
      .get(rowById.entity, content, historyMax, scope.min, scope.max) : undefined;
    const row = resumed || rowById;
    const params = { ...scope, content: origin.content, historyMax, originEntity: origin.entity };
    const members = `WITH ${preferredFiles},
      origins AS MATERIALIZED (
        SELECT entity FROM preferred WHERE content=:content
        UNION SELECT :originEntity
      ),
      history AS MATERIALIZED (
        SELECT history.*,c.hash AS content_key FROM origins JOIN files history USING(entity)
        JOIN contents c ON c.id=history.content WHERE history.location<=:historyMax
      )`;
    if (!this.db.prepare(`${members} SELECT 1 FROM history WHERE version=:selected`).get({...params, selected: row.version})) {
      throw new CatalogError('DETAIL_UNAVAILABLE');
    }
    return {row,scope,anchor,params,members};
  }

  async detail(id: string, requestedVersionPage = 1, grouped = false, content?: string): Promise<ChatDetail> {
    const {row,scope,anchor,params,members}=this.selectedVersion(id,content);
    const counts = this.db.prepare(`${members}
      SELECT count(*) AS originals${grouped ? ',count(DISTINCT content) AS unique_content' : ''} FROM history`).get(params);
    const originalCount = Number(counts?.originals);
    const versionCount = grouped ? Number(counts?.unique_content) : originalCount;
    const versionPage = Math.min(integerPage(requestedVersionPage), Math.ceil(versionCount / versionsPerPage));
    const ranking = grouped ? `, ranked AS (
      SELECT *, row_number() OVER(PARTITION BY content ORDER BY (version=:current) DESC, (entity=:originEntity) DESC,
        location DESC, updated DESC, entity, rel) AS rank FROM history
    ), summary AS (
      SELECT content,count(*) AS copies,count(DISTINCT title) AS titles,count(DISTINCT entity) AS origins FROM history GROUP BY content
    )` : '';
    const select = grouped ? 'ranked JOIN summary USING(content) WHERE rank=1' : 'history';
    const versionParams = { ...params, limit: versionsPerPage, offset: (versionPage - 1) * versionsPerPage };
    const rows = this.db.prepare(`${members}${ranking} SELECT * FROM ${select}
      ORDER BY location DESC, updated DESC, entity ASC, rel ASC LIMIT :limit OFFSET :offset`)
      .all(grouped ? {...versionParams, current: row.version} : versionParams);
    const versions = rows.map(version => ({
      ...this.version(version, scope, anchor),
      ...(grouped ? {copies:Number(version.copies), titles:Number(version.titles), origins:Number(version.origins)} : {}),
    }));
    const item = { ...this.version(row, scope, anchor), versionCount, backupStatus: this.backupStatus(row) };
    const document = await this.readIndexed(row);
    return { document, item, versions, versionCount, versionPage, versionPageSize: versionsPerPage, originalCount, grouped };
  }

  entityTitle(id: string) {
    return String(this.db.prepare(`SELECT title FROM files WHERE entity=? AND location<=?
      ORDER BY location DESC, updated DESC, rel LIMIT 1`).get(id,this.sourceAvailable ? LIVE : ARCHIVE_MAX)?.title ?? '');
  }

  resolveLegacy(legacyId: string): string[] {
    return this.db.prepare('SELECT DISTINCT entity FROM files WHERE legacy=? ORDER BY entity').all(legacyId).map(row => String(row.entity));
  }
}
