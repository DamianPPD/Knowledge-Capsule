// SPDX-License-Identifier: GPL-3.0-or-later
import { constants, type Stats } from 'node:fs';
import { lstat, realpath, readdir, mkdir, open, rename, mkdtemp, rm, rmdir, statfs } from 'node:fs/promises';
import { join, dirname, resolve, relative, isAbsolute, basename, sep } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { stampChanges, trace, traceAttempt, traceOperation, tracingDiagnostic, type ArchiveReporter } from './archiveTrace';
import type { ArchivePaths, BackupResult, DiskUsage, FileStamp, SnapshotFolder } from './libraryTypes';

const CONVERSATION = /\.conversation\.json$/i;
const SNAPSHOT = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;
const LOCK = /^\.pending-lock-([1-9]\d{0,9})-([a-f0-9-]{36})$/;
const decoder = new TextDecoder('utf-8', { fatal: true });
const runningBackups = new Set<string>();

export class ArchiveLocationError extends Error {
 constructor() {
  super('Choose a private archive folder outside the source, plugin and Git directories. / Wybierz prywatny folder archiwum poza katalogiem źródła, wtyczek i repozytoriów Git.');
  this.name = 'ArchiveLocationError';
 }
}

type ArchiveDataCode = 'SOURCE_UNAVAILABLE' | 'ARCHIVE_UNAVAILABLE' | 'ARCHIVE_CHANGED_DURING_READ' |
 'SOURCE_CHANGED_DURING_READ' |
 'INVALID_CONVERSATION_JSON' | 'UNSAFE_PATH' | 'BACKUP_BUSY' | 'SNAPSHOT_TIME_COLLISION' |
 'STAGED_METADATA_UNSTABLE' | 'STAGED_FILE_CHANGED' | 'STAGED_CONTENT_MISMATCH' |
 'BACKUP_FINAL_VERIFICATION_FAILED' | 'ENOSPC';
class ArchiveDataError extends Error {
 constructor(readonly code: ArchiveDataCode, readonly retrySource = false) { super(code); }
}

type ReadChange = 'SOURCE_CHANGED_DURING_READ' | 'ARCHIVE_CHANGED_DURING_READ' | 'STAGED_FILE_CHANGED';
const stageRetryDelays = [5, 15, 35];
class StagedCtimeChanged extends Error {}
class InitialSourceCtimeChanged extends ArchiveDataError {
 constructor() { super('SOURCE_CHANGED_DURING_READ',true); }
}
const sourceRecoveryBudgetMs = 5000;

const safeErrnos = new Set([
 'EACCES', 'EBUSY', 'EDQUOT', 'EEXIST', 'EINVAL', 'EIO', 'EISDIR', 'ELOOP', 'EMFILE',
 'ENAMETOOLONG', 'ENOENT', 'ENOSPC', 'ENOTDIR', 'ENOTEMPTY', 'EPERM', 'EROFS', 'EXDEV',
]);
function errno(error: unknown) { return (error as NodeJS.ErrnoException | null)?.code; }
export function archiveErrorCode(error: unknown): string {
 if (error instanceof ArchiveLocationError) return 'ARCHIVE_LOCATION_REJECTED';
 if (error instanceof ArchiveDataError) return error.code;
 if (error instanceof SyntaxError) return 'INVALID_JSON';
 const code = errno(error);
 return code && safeErrnos.has(code) ? code : 'UNEXPECTED_ERROR';
}

function contains(a: string, b: string) {
 const rel = relative(a, b);
 return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));
}
function samePath(a: string, b: string) { return relative(a, b) === ''; }
function overlaps(a: string, b: string) { return contains(a, b) || contains(b, a); }
function sameIdentity(a: Stats, b: Stats) { return a.dev === b.dev && a.ino === b.ino; }
function sameStatExceptCtime(a: Stats, b: Stats) {
 return sameIdentity(a, b) && a.mode === b.mode && a.nlink === b.nlink && a.size === b.size && a.mtimeMs === b.mtimeMs;
}
function sameStat(a: Stats, b: Stats) { return sameStatExceptCtime(a, b) && a.ctimeMs === b.ctimeMs; }
function sameStagedFile(a: Stats, b: Stats) {
 return b.isFile() && !b.isSymbolicLink() && b.nlink === 1 && a.birthtimeMs === b.birthtimeMs && sameStatExceptCtime(a, b);
}
function changedSource(code: ReadChange, stage: string, path: string, changes: string[], before?: Stats | FileStamp, after?: Stats | FileStamp) {
 trace(stage, {changes, result:code}, path, before, after);
 const retry = code === 'SOURCE_CHANGED_DURING_READ' &&
  changes.every(change => ['ctimeMs','mtimeMs','size','content','added','removed','busy','directory'].includes(change));
 return new ArchiveDataError(code, retry);
}
function onlyCtimeChange(differences: string[]) {
 return differences.length === 1 && differences[0] === 'ctimeMs';
}
function requireReadStat(expected: Stats, current: Stats, changed: ReadChange, stage: string, path: string, prepareSource: boolean) {
 if (!current.isFile() || current.isSymbolicLink()) {
  throw changedSource(changed,stage,path,['path-or-link','replacement'],expected,current);
 }
 if (changed === 'STAGED_FILE_CHANGED' && !sameStagedFile(expected, current)) {
  throw changedSource(changed, stage, path, ['staging', ...stampChanges(expected, current)], expected, current);
 }
 if (expected.birthtimeMs!==current.birthtimeMs && (prepareSource || stage.includes('VERIFICATION'))) {
  throw changedSource(changed,stage,path,['birthtimeMs',...stampChanges(expected,current)],expected,current);
 }
 if (sameStat(expected, current)) return;
 const differences = stampChanges(expected,current);
 if (prepareSource && onlyCtimeChange(differences)) {
  trace(stage,{changes:differences,result:'PREPARATORY_READ'},path,expected,current);
  return;
 }
 const failure = changedSource(changed, stage, path, differences, expected, current);
 if (changed === 'STAGED_FILE_CHANGED') throw new StagedCtimeChanged();
 if (stage === 'SOURCE_HANDLE_BEFORE_READ' && onlyCtimeChange(differences)) throw new InitialSourceCtimeChanged();
 throw failure;
}
async function maybeStat(path: string) {
 try { return await lstat(path); }
 catch (error) { if (errno(error) === 'ENOENT') return null; throw error; }
}

async function checkedDirectory(path: string) {
 const stat = await lstat(path);
 if (!stat.isDirectory() || stat.isSymbolicLink() || !samePath(path, await realpath(path))) {
  throw new ArchiveDataError('UNSAFE_PATH');
 }
 const after = await lstat(path);
 if (!after.isDirectory() || !sameIdentity(stat, after)) {
  trace('DIRECTORY_IDENTITY_CHECK',{changes:['identity','replacement'],result:'UNSAFE_PATH'},path,stat,after);
  throw new ArchiveDataError('UNSAFE_PATH');
 }
 return after;
}

async function canonicalCandidate(path: string): Promise<string> {
 let ancestor = resolve(path);
 while (!await maybeStat(ancestor)) {
  const parent = dirname(ancestor);
  if (parent === ancestor) throw new ArchiveDataError('UNSAFE_PATH');
  ancestor = parent;
 }
 return join(await realpath(ancestor), relative(ancestor, resolve(path)));
}

function readStage(changed: ReadChange, stage: string) {
 return changed === 'STAGED_FILE_CHANGED' ? 'STAGED_' + stage :
  changed === 'ARCHIVE_CHANGED_DURING_READ' ? 'ARCHIVE_' + stage : 'SOURCE_' + stage;
}
async function readFileBytes(path: string, expected: Stats, changed: ReadChange = 'SOURCE_CHANGED_DURING_READ', phase?: 'preparation' | 'verification'): Promise<Buffer> {
 const stageName = (step: string) => readStage(changed, phase ? phase.toUpperCase()+'_'+step : step);
 let stage = stageName('PATH_BEFORE_READ');
 try {
  if (!expected.isFile() || expected.isSymbolicLink() || !samePath(path, await realpath(path))) {
   trace(stage, {changes:['path-or-link'],result:'UNSAFE_PATH'}, path);
   throw new ArchiveDataError('UNSAFE_PATH');
  }
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
   stage = stageName('HANDLE_BEFORE_READ');
   const opened = await handle.stat();
   requireReadStat(expected, opened, changed, stage, path, phase === 'preparation');
   if (!samePath(path, await realpath(path))) throw changedSource(changed, stage, path, ['path-or-link']);
   stage = stageName('HANDLE_AFTER_READ');
   const raw = await handle.readFile();
   const after = await handle.stat();
   const accessedBefore=phase || tracingDiagnostic() ? opened : undefined;
   if (accessedBefore && accessedBefore.atimeMs !== after.atimeMs) trace(stage,{changes:['atimeMs']},path,accessedBefore,after);
   requireReadStat(expected, after, changed, stage, path, phase === 'preparation');
   if (raw.length !== expected.size) throw changedSource(changed, stage, path, ['size'], expected, after);
   stage = stageName('PATH_AFTER_READ');
   const atPath = await lstat(path);
   requireReadStat(expected, atPath, changed, stage, path, phase === 'preparation');
   if (accessedBefore && after.atimeMs !== atPath.atimeMs) trace(stage,{changes:['atimeMs']},path,after,atPath);
   if (!samePath(path, await realpath(path))) throw changedSource(changed, stage, path, ['path-or-link']);
   return raw;
  } finally { await handle.close(); }
 } catch (error) {
  if (errno(error) === 'ENOENT') throw changedSource(changed, stage, path, ['removed']);
  if (['EBUSY','EACCES','EPERM'].includes(errno(error) ?? '') && changed === 'SOURCE_CHANGED_DURING_READ') {
   trace(stage, {result:archiveErrorCode(error)}, path);
   throw changedSource(changed, stage, path, ['busy']);
  }
  if (!(error instanceof ArchiveDataError || error instanceof StagedCtimeChanged)) trace(stage, {result:archiveErrorCode(error)}, path);
  throw error;
 }
}

async function protectDestination(requested: string, canonical: string) {
 const runtime = resolve(__dirname);
 const roots = [runtime, join(homedir(), '.lmstudio')];
 if (['src', 'dist'].includes(basename(runtime).toLowerCase())) roots.push(dirname(runtime));
 const candidates = new Set([requested, canonical]);
 for (const root of roots) {
  const actualRoot = await sourceCandidate(root);
  for (const candidate of candidates) {
   if (contains(root, candidate) || contains(actualRoot, candidate)) throw new ArchiveLocationError();
  }
 }
 // Detect other installed or development copies of plugins, including non-Git release folders.
 const inspected = new Set<string>();
 for (const candidate of candidates) {
  for (let folder = candidate; !inspected.has(folder); folder = dirname(folder)) {
   inspected.add(folder);
   if (await maybeStat(join(folder, '.git'))) throw new ArchiveLocationError();
   for (const name of ['manifest.json', 'package.json']) {
    const marker = join(folder, name);
    const stat = await maybeStat(marker);
    if (!stat) continue;
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 1024 * 1024) throw new ArchiveLocationError();
    let data: Record<string, unknown>;
    try {
     // A configured ancestor may be aliased. The canonical counterpart is also checked.
     data = JSON.parse(decoder.decode(await readFileBytes(await realpath(marker), stat)));
    } catch { throw new ArchiveLocationError(); }
    if (data && (data.type === 'plugin' || (typeof data.name === 'string' && data.name.startsWith('lms-plugin-')))) {
     throw new ArchiveLocationError();
    }
   }
  }
 }
}

function configured(value: string, fallback: string) {
 const path = value.trim() || fallback;
 if (!isAbsolute(path) || /[\x00-\x1f]/.test(path)) throw new ArchiveLocationError();
 if (process.platform === 'win32' && (!/^[A-Za-z]:[\\/]/.test(path) || /[<>:"|?*]/.test(path.slice(2)))) {
  throw new ArchiveLocationError();
 }
 return resolve(path);
}
export function previewPaths(sourceSetting: string, destSetting: string) {
 const source = configured(sourceSetting, join(homedir(), '.lmstudio', 'conversations'));
 const folder = join(configured(destSetting, join(homedir(), 'Documents', 'Knowledge-Capsule-Data')), 'LM-Studio-Plugin');
 return { source, folder };
}

async function sourceCandidate(path: string) {
 try { return await canonicalCandidate(path); }
 catch (error) {
  if (['EACCES', 'EIO', 'ELOOP', 'ENOENT', 'ENOTDIR', 'EPERM'].includes(errno(error) ?? '') ||
    error instanceof ArchiveDataError) return path;
  throw error;
 }
}

export async function openArchive(sourceSetting: string, destSetting: string): Promise<ArchivePaths> {
 const { source: requestedSource, folder: requestedArchive } = previewPaths(sourceSetting, destSetting);
 if (overlaps(requestedSource, requestedArchive)) throw new ArchiveLocationError();
 const [source, archive, archiveStat] = await Promise.all([
  sourceCandidate(requestedSource), canonicalCandidate(requestedArchive), maybeStat(requestedArchive),
 ]);
 if (archiveStat && (!archiveStat.isDirectory() || archiveStat.isSymbolicLink())) throw new ArchiveLocationError();
 if (overlaps(source, archive) || overlaps(source, requestedArchive) || overlaps(requestedSource, archive)) {
  throw new ArchiveLocationError();
 }
 await protectDestination(requestedArchive, archive);
 await mkdir(archive, { recursive: true, mode: 0o700 });
 await checkedDirectory(archive);
 const backups = join(archive, 'backups');
 await mkdir(backups, { recursive: true, mode: 0o700 });
 await checkedDirectory(backups);
 // Allow existing history to open even when the configured source cannot be read.
 const sourceStat = await maybeStat(requestedSource).catch(() => null);
 return { source: sourceStat?.isDirectory() && !sourceStat.isSymbolicLink() ? source : requestedSource, archive, backups };
}

async function checkedArchive(paths: ArchivePaths) {
 if (!samePath(paths.backups, join(paths.archive, 'backups')) || overlaps(paths.source, paths.archive)) {
  throw new ArchiveLocationError();
 }
 await checkedDirectory(paths.archive);
 return await checkedDirectory(paths.backups);
}

export async function checkedFolderShortcut(paths: ArchivePaths, kind: 'archive'|'backups'|'source') {
 if (kind === 'source') {
  await checkedDirectory(paths.source);
  return paths.source;
 }
 await checkedArchive(paths);
 return kind === 'backups' ? paths.backups : paths.archive;
}

function statKey(stat: Stats) { return [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':'); }
async function findSnapshot(backups: string, name: string): Promise<SnapshotFolder | null> {
 const folder = join(backups, name);
 const root = join(folder, 'conversations');
 const candidate = await maybeStat(root);
 if (!candidate?.isDirectory() || candidate.isSymbolicLink()) return null;
 const statusPath = join(folder, 'STATUS.txt');
 const status = await maybeStat(statusPath);
 try {
  const [snapshot, conversations] = await Promise.all([checkedDirectory(folder), checkedDirectory(root)]);
  // Older external archives may carry a completion marker. The previous plugin wrote none.
  if (status && (!status.isFile() || status.size > 65536 ||
    !(await readFileBytes(statusPath, status, 'ARCHIVE_CHANGED_DURING_READ')).toString('utf8').trim().startsWith('OK'))) return null;
  return { name, root, stamp: [statKey(snapshot), statKey(conversations), status && statKey(status)].join('/') };
 } catch (error) {
  if (errno(error) === 'ENOENT') throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
  if (archiveErrorCode(error) === 'UNSAFE_PATH') return null;
  throw error;
 }
}

async function datedFolders(backups: string) {
 return (await readdir(backups, { withFileTypes: true }))
  .filter(entry => entry.isDirectory() && !entry.isSymbolicLink() && SNAPSHOT.test(entry.name))
  .map(entry => entry.name).sort().reverse();
}

export async function listSnapshots(paths: ArchivePaths): Promise<SnapshotFolder[]> {
 const backups = await checkedArchive(paths);
 const names = await datedFolders(paths.backups);
 const snapshots: SnapshotFolder[] = [];
 const batchSize = 32;
 for (let offset = 0; offset < names.length; offset += batchSize) {
  const batch = await Promise.all(names.slice(offset, offset + batchSize).map(name => findSnapshot(paths.backups, name)));
  for (const snapshot of batch) if (snapshot) snapshots.push(snapshot);
 }
 if (!sameIdentity(backups, await checkedDirectory(paths.backups))) throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
 return snapshots;
}

function blocksFor(stat: Stats): number | null {
 if (process.platform === 'win32' && stat.size > 0 && stat.blocks === 0) return null;
 return Number.isFinite(stat.blocks) && stat.blocks >= 0 ? stat.blocks : null;
}
function fileStamp(rel: string, stat: Stats): FileStamp {
 return { rel, dev: stat.dev, mode: stat.mode, nlink: stat.nlink, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, birthtimeMs: stat.birthtimeMs, ino: stat.ino, blocks: blocksFor(stat) };
}
function sameStamp(a: FileStamp, b: FileStamp) {
 return a.rel === b.rel && a.dev === b.dev && a.mode === b.mode && a.nlink === b.nlink && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.birthtimeMs === b.birthtimeMs;
}
function sameFiles(a: FileStamp[], b: FileStamp[]) { return a.length === b.length && a.every((file, i) => sameStamp(file, b[i])); }

function conversationPath(root: string, rel: string) {
 const parts = rel.split('/');
 if (!isAbsolute(root) || !CONVERSATION.test(rel) || parts.some(part => !part || part === '.' || part === '..' ||
   part.includes('\0') || (process.platform === 'win32' && /[:\\]/.test(part)))) {
  throw new ArchiveDataError('UNSAFE_PATH');
 }
 const path = join(root, ...parts);
 if (!contains(root, path) || samePath(root, path)) throw new ArchiveDataError('UNSAFE_PATH');
 return path;
}

function readChange(historical: boolean): ReadChange {
 return historical ? 'ARCHIVE_CHANGED_DURING_READ' : 'SOURCE_CHANGED_DURING_READ';
}

type DirectoryStamps = Map<string, Stats>;
export async function scanConversations(root: string, historical = false, directories?: DirectoryStamps, phase = 'SCAN_INITIAL'): Promise<FileStamp[]> {
 const changed = phase === 'STAGED_INVENTORY' ? 'STAGED_FILE_CHANGED' : readChange(historical);
 const unavailable = historical ? 'ARCHIVE_UNAVAILABLE' : 'SOURCE_UNAVAILABLE';
 const files: FileStamp[] = [];
 const scanStage = changed === 'STAGED_FILE_CHANGED' ? phase : readStage(changed, phase);
 const dirStage = readStage(changed, 'DIRECTORY_CHECK');
 const scan = async (directory: string, prefix: string) => {
  try {
   const before = await checkedDirectory(directory);
   for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    const rel = prefix + entry.name;
    if (entry.isDirectory()) await scan(path, rel + '/');
    else if (entry.isFile() && CONVERSATION.test(entry.name)) {
     const stat = await maybeStat(conversationPath(root, rel));
     if (!stat) throw changedSource(changed, scanStage, path, ['removed']);
     if (!stat.isFile() || stat.isSymbolicLink()) throw changedSource(changed, scanStage, path, ['path-or-link', 'replacement']);
     files.push(fileStamp(rel, stat));
    }
   }
   const after = await checkedDirectory(directory);
   if (!sameStat(before, after)) {
    const differences = stampChanges(before,after);
    if (directories && changed === 'SOURCE_CHANGED_DURING_READ' && differences.every(field=>['ctimeMs','mtimeMs','size'].includes(field))) {
     trace(scanStage,{result:'INVENTORY_UNVERIFIED'},directory);
    }
    throw changedSource(changed,dirStage,directory,['directory',...differences],before,after);
   }
   directories?.set(directory, after);
  } catch (error) {
   if (errno(error) === 'ENOENT' && directory !== root) throw changedSource(changed, dirStage, directory, ['directory', 'removed']);
   if (archiveErrorCode(error) === 'UNSAFE_PATH') trace(dirStage, {changes:['path-or-link','directory'],result:'UNSAFE_PATH'}, directory);
   throw error;
  }
 };
 try { await scan(root, ''); }
 catch (error) {
  if (error instanceof ArchiveDataError && (error.code === changed || error.code === 'UNSAFE_PATH')) throw error;
  trace(scanStage, {result:archiveErrorCode(error)}, root);
  throw new ArchiveDataError(unavailable, changed === 'SOURCE_CHANGED_DURING_READ' && ['EBUSY','EACCES','EPERM'].includes(errno(error) ?? ''));
 }
 trace(scanStage, {files:files.length,result:'OK'});
 return files.sort((a, b) => a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);
}

async function conversationBytes(root: string, file: FileStamp | string, historical = false): Promise<Buffer> {
 const rel = typeof file === 'string' ? file : file.rel;
 const path = conversationPath(root, rel);
 const changed = readChange(historical);
 const stage = readStage(changed, 'FILE_BEFORE_READ');
 try {
  await checkedDirectory(root);
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink()) throw changedSource(changed, stage, path, ['path-or-link','replacement']);
  if (typeof file !== 'string' && !sameStamp(file, fileStamp(rel, stat))) {
   const differences: string[] = stampChanges(file, stat);
   if (differences.includes('identity')) differences.push('replacement');
   const failure = changedSource(changed,stage,path,differences,file,stat);
   if (!historical && onlyCtimeChange(differences)) throw new InitialSourceCtimeChanged();
   throw failure;
  }
  return await readFileBytes(path, stat, changed);
 } catch (error) {
  if (errno(error) === 'ENOENT') throw changedSource(changed, stage, path, ['removed']);
  if (['EBUSY','EACCES','EPERM'].includes(errno(error) ?? '') && !historical) {
   trace(stage, {result:archiveErrorCode(error)}, path);
   throw changedSource(changed, stage, path, ['busy']);
  }
  if (archiveErrorCode(error) === 'UNSAFE_PATH') trace(stage, {changes:['path-or-link'],result:'UNSAFE_PATH'}, path);
  throw error;
 }
}

function parseConversation(raw: Buffer): object {
 try {
  const document: unknown = JSON.parse(decoder.decode(raw));
  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new ArchiveDataError('INVALID_CONVERSATION_JSON');
  return document;
 } catch { throw new ArchiveDataError('INVALID_CONVERSATION_JSON'); }
}

export async function readConversation(root: string, file: FileStamp | string, historical = false): Promise<{ raw: Buffer; document: object }> {
 const raw = await conversationBytes(root, file, historical);
 return {raw,document:parseConversation(raw)};
}

function digest(raw: Buffer) { return createHash('sha256').update(raw).digest('hex'); }
function snapshotName() {
 const date = new Date();
 const pad = (part: number) => String(part).padStart(2, '0');
 return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function liveProcess(pid: number) {
 try { process.kill(pid, 0); return true; }
 catch (error) { return errno(error) !== 'ESRCH'; }
}
async function backupAttempt<T>(paths: ArchivePaths, operation: (backups: Stats) => Promise<T>): Promise<{ result: T } | null> {
 const backups = await checkedArchive(paths);
 const claim = `.pending-lock-${process.pid}-${randomUUID()}`;
 const directory = join(paths.backups, claim);
 await mkdir(directory, { mode: 0o700 });
 try {
  // Each writer registers before looking for peers. Two live writers cannot both see themselves alone.
  for (const entry of await readdir(paths.backups, { withFileTypes: true })) {
   const owner = LOCK.exec(entry.name);
   if (!owner || entry.name === claim || !entry.isDirectory() || entry.isSymbolicLink()) continue;
   if (liveProcess(Number(owner[1]))) return null;
   await rmdir(join(paths.backups, entry.name)).catch(() => {});
  }
  if (!sameIdentity(backups, await checkedDirectory(paths.backups))) throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
  return { result: await operation(backups) };
 } finally {
  await checkedDirectory(paths.backups).then(stat => {
   if (sameIdentity(backups, stat)) return rmdir(directory);
  }).catch(() => {});
 }
}

async function withBackupLock<T>(paths: ArchivePaths, operation: (backups: Stats) => Promise<T>): Promise<T> {
 const key = process.platform === 'win32' ? paths.backups.toLowerCase() : paths.backups;
 if (runningBackups.has(key)) throw new ArchiveDataError('BACKUP_BUSY');
 runningBackups.add(key);
 try {
  for (let attempt = 0; attempt < 3; attempt++) {
   const acquired = await backupAttempt(paths, operation);
   if (acquired) return acquired.result;
   // Concurrent claims can see each other and both withdraw. Retry after they are released.
   if (attempt < 2) await delay(25 + Math.random() * 50);
  }
  throw new ArchiveDataError('BACKUP_BUSY');
 } finally { runningBackups.delete(key); }
}

async function newestSnapshot(paths: ArchivePaths): Promise<SnapshotFolder | null> {
 // A manual save compares just the newest complete dated folder.
 for (const name of await datedFolders(paths.backups)) {
  const snapshot = await findSnapshot(paths.backups, name);
  if (snapshot) return snapshot;
 }
 return null;
}

async function identicalFiles(source: string, observation: SourceObservation, snapshot: SnapshotFolder, previous: FileStamp[]) {
 const {files,hashes} = observation;
 const sameList = files.length === previous.length && files.every((file, i) => file.rel === previous[i].rel);
 trace('ARCHIVE_COMPARE', {listMatch:sameList,files:files.length});
 if (!sameList || files.some((file,i)=>file.size !== previous[i].size)) return false;
 for (let i = 0; i < files.length; i++) {
  const raw = await readObservedSource(source,files[i],observation);
  parseConversation(raw);
  const old = await conversationBytes(snapshot.root, previous[i], true);
  if (!raw.equals(old)) { trace('ARCHIVE_COMPARE', {bytesMatch:false}, conversationPath(source,files[i].rel)); return false; }
  hashes.set(files[i].rel,digest(raw));
 }
 trace('ARCHIVE_COMPARE', {bytesMatch:true});
 return true;
}

async function freeSpace(directory: string) {
 try {
  const stat = await statfs(directory, { bigint: true });
  if (stat.bsize > 0n && stat.bavail >= 0n) return { block: stat.bsize, free: stat.bsize * stat.bavail };
 } catch { /* Some local filesystems do not expose this information. Writes still report ENOSPC. */ }
 return null;
}

async function checkSpace(directory: string, files: FileStamp[]) {
 const space = await freeSpace(directory);
 if (!space) return;
 let required = 2n * space.block; // Staging and conversations directories.
 const folders = new Set<string>();
 for (const file of files) {
  required += ((BigInt(file.size) + space.block - 1n) / space.block) * space.block;
  for (let slash = file.rel.lastIndexOf('/'); slash !== -1; slash = file.rel.lastIndexOf('/', slash - 1)) {
   const folder = file.rel.slice(0, slash);
   if (folders.has(folder)) break;
   folders.add(folder);
   required += space.block;
  }
 }
 if (space.free < required) throw new ArchiveDataError('ENOSPC');
}

async function assertSourceUnchanged(source: string, files: FileStamp[], directories: DirectoryStamps, hashes: Map<string,string>) {
 // Reopen every source file with its original stamp, then confirm the inventory. The
 // second byte read also detects equal-length changes that have no observable stamp change.
 for (const file of files) {
  const current = await conversationBytes(source, file);
  if (digest(current) !== hashes.get(file.rel)) {
   const path = conversationPath(source,file.rel);
   trace('SOURCE_BYTES_FINAL', {bytesMatch:false}, path);
   throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_BYTES_FINAL',path,['content']);
  }
 }
 trace('SOURCE_BYTES_FINAL', {bytesMatch:true,files:files.length});
 const finalDirectories: DirectoryStamps = new Map();
 const after = await scanConversations(source,false,finalDirectories,'SCAN_FINAL');
 const listMatch = files.length === after.length && files.every((file,i)=>file.rel===after[i].rel);
 trace('SOURCE_SCAN_FINAL', {listMatch,files:after.length});
 if (!listMatch) {
  const beforeNames = new Set(files.map(file=>file.rel));
  const afterNames = new Set(after.map(file=>file.rel));
  for (const file of after) if (!beforeNames.has(file.rel)) trace('SOURCE_SCAN_FINAL',{changes:['added']},conversationPath(source,file.rel));
  for (const file of files) {
   if (afterNames.has(file.rel)) continue;
   const target = conversationPath(source,file.rel);
   const now = await maybeStat(target);
   if (now) throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_SCAN_FINAL',target,['replacement','path-or-link'],file,now);
   trace('SOURCE_SCAN_FINAL',{changes:['removed']},target);
  }
  throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ',true);
 }
 for (const [i,file] of files.entries()) {
  if (!sameStamp(file,after[i])) {
   const differences: string[] = stampChanges(file, after[i]);
   if (differences.includes('identity')) differences.push('replacement');
   throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_SCAN_FINAL',conversationPath(source,file.rel),differences,file,after[i]);
  }
 }
 for (const [path,before] of directories) {
  const current = finalDirectories.get(path);
  if (!current || !sameStat(before,current)) throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_DIRECTORY_CHECK',path,
   ['directory', ...(current ? stampChanges(before,current) : ['removed'])],before,current);
 }
 if (directories.size !== finalDirectories.size) {
  const added = [...finalDirectories].find(([path])=>!directories.has(path));
  throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_DIRECTORY_CHECK',added?.[0] ?? source,['directory','added'],undefined,added?.[1]);
 }
}

interface SourceObservation {
 files: FileStamp[]; directories: DirectoryStamps; hashes: Map<string,string>;
 recovered: Set<string>; recoveryMs: number;
}
async function checkSourceAncestors(root: string, path: string, directories: DirectoryStamps) {
 for (let directory=dirname(path); contains(root,directory); directory=dirname(directory)) {
  const expected=directories.get(directory);
  if (!expected) throw new ArchiveDataError('UNSAFE_PATH');
  const current=await checkedDirectory(directory);
  if (!sameStat(expected,current)) throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_DIRECTORY_CHECK',
   directory,['directory',...stampChanges(expected,current)],expected,current);
  if (samePath(directory,root)) break;
 }
}

async function readObservedSource(root: string, file: FileStamp, source: SourceObservation): Promise<Buffer> {
 try { return await conversationBytes(root,file); }
 catch (error) {
  if (!(error instanceof InitialSourceCtimeChanged) || source.recovered.has(file.rel) ||
   source.recoveryMs >= sourceRecoveryBudgetMs) throw error;
 }
 // This read only supplies a digest. Its bytes cannot go to staging or the identical-state result.
 source.recovered.add(file.rel);
 const started=performance.now();
 const path=conversationPath(root,file.rel);
 const stage='SOURCE_CTIME_RECOVERY';
 const checkedStamp=async()=>{
  await checkSourceAncestors(root,path,source.directories);
  const current=await lstat(path);
  const differences=stampChanges(file,current);
  if (!current.isFile() || current.isSymbolicLink()) {
   throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,['path-or-link','replacement'],file,current);
  }
  if (differences.length && !onlyCtimeChange(differences)) {
   throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,differences,file,current);
  }
  return current;
 };
 try {
  const prepare=await checkedStamp();
  const priorHash=digest(await readFileBytes(path,prepare,'SOURCE_CHANGED_DURING_READ','preparation'));
  const fresh=await checkedStamp();
  if (fresh.birthtimeMs!==prepare.birthtimeMs) {
   throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,['birthtimeMs'],prepare,fresh);
  }
  if (performance.now()-started+source.recoveryMs >= sourceRecoveryBudgetMs) {
   trace(stage,{result:'RECOVERY_BUDGET_EXHAUSTED'},path);
   throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ');
  }
  const verified=await readFileBytes(path,fresh,'SOURCE_CHANGED_DURING_READ','verification');
  if (digest(verified)!==priorHash) {
   trace(stage,{bytesMatch:false},path);
   throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,['content']);
  }
  await checkSourceAncestors(root,path,source.directories);
  if (performance.now()-started+source.recoveryMs > sourceRecoveryBudgetMs) {
   trace(stage,{result:'RECOVERY_BUDGET_EXHAUSTED'},path);
   throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ');
  }
  trace(stage,{bytesMatch:true,result:'BASELINE_VERIFIED'},path,prepare,fresh);
  file.ctimeMs=fresh.ctimeMs;
  return verified;
 } catch (error) {
  if (errno(error)==='ENOENT') throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,['removed']);
  if (['EBUSY','EACCES','EPERM'].includes(errno(error) ?? '')) throw changedSource('SOURCE_CHANGED_DURING_READ',stage,path,['busy']);
  throw error;
 } finally { source.recoveryMs+=performance.now()-started; }
}
async function observeSource(source: string): Promise<SourceObservation> {
 const directories: DirectoryStamps = new Map();
 return {files:await scanConversations(source,false,directories), directories, hashes:new Map(), recovered:new Set(), recoveryMs:0};
}

export async function inspectArchiveSource(requested: string, report: ArchiveReporter, pause = 100) {
 return await traceOperation('diagnostic',report,async()=>{
  const info = await maybeStat(requested).catch(()=>null);
  const source = info?.isDirectory() && !info.isSymbolicLink() ? await sourceCandidate(requested) : requested;
  let passed = true;
  for (let attempt = 1; attempt <= 3; attempt++) {
   traceAttempt(attempt);
   trace('OBSERVATION_START');
   try {
    const observation=await observeSource(source);
    const {files,directories,hashes}=observation;
    for (const file of files) hashes.set(file.rel,digest(await readObservedSource(source,file,observation)));
    await delay(pause);
    await assertSourceUnchanged(source,files,directories,hashes);
    trace('OBSERVATION', {result:'PASS',files:files.length});
   } catch (error) {
    passed = false;
    trace('OBSERVATION', {result:archiveErrorCode(error)});
   }
  }
  trace('RESULT',{result:passed ? 'PASS' : 'FAIL'});
  return passed;
 });
}

type StagedFile = { rel: string; verified: Stats; parent: Stats; hash: string };

async function verifyStagedFile(target: string, owned: Stats, parent: Stats, matches: (bytes: Buffer) => boolean) {
 // Only an isolated file created by our writer may get a fresh ctime baseline.
 for (let attempt = 0; ; attempt++) {
  if (!sameIdentity(parent, await checkedDirectory(dirname(target)))) throw new ArchiveDataError('STAGED_FILE_CHANGED');
  const current = await maybeStat(target);
  if (!current || !sameStagedFile(owned, current)) throw changedSource('STAGED_FILE_CHANGED','STAGED_VERIFY',target,
   current ? ['staging',...stampChanges(owned,current)] : ['removed'],owned,current ?? undefined);
  if (owned.ctimeMs !== current.ctimeMs) trace('STAGED_VERIFY',{changes:['ctimeMs']},target,owned,current ?? undefined);
  try {
   const bytes = await readFileBytes(target, current, 'STAGED_FILE_CHANGED');
   if (!matches(bytes)) {
    trace('STAGED_VERIFY',{bytesMatch:false,result:'STAGED_CONTENT_MISMATCH'},target);
    throw new ArchiveDataError('STAGED_CONTENT_MISMATCH');
   }
   if (!sameIdentity(parent, await checkedDirectory(dirname(target)))) throw new ArchiveDataError('STAGED_FILE_CHANGED');
   return current;
  } catch (error) {
   if (errno(error) === 'ENOENT') throw new ArchiveDataError('STAGED_FILE_CHANGED');
   if (!(error instanceof StagedCtimeChanged)) throw error;
   if (attempt === stageRetryDelays.length) throw new ArchiveDataError('STAGED_METADATA_UNSTABLE');
   trace('STAGED_VERIFY',{retry:attempt+1},target);
   await delay(stageRetryDelays[attempt]);
  }
 }
}

async function saveStagedFile(root: string, rootIdentity: Stats, file: FileStamp, raw: Buffer): Promise<StagedFile> {
 if (!sameIdentity(rootIdentity, await checkedDirectory(root))) throw new ArchiveDataError('STAGED_FILE_CHANGED');
 const target = conversationPath(root, file.rel);
 await mkdir(dirname(target), { recursive: true, mode: 0o700 });
 const parent = await checkedDirectory(dirname(target));
 const handle = await open(target, 'wx', 0o600);
 let written: Stats;
 try {
  await handle.writeFile(raw);
  const modified = new Date(file.mtimeMs);
  await handle.utimes(modified, modified);
  await handle.sync();
  // Pin the identity of the file we wrote before releasing the handle.
  written = await handle.stat();
 } finally { await handle.close(); }
 if (!written.isFile() || written.nlink !== 1) throw new ArchiveDataError('STAGED_FILE_CHANGED');
 if (written.size !== raw.length) throw new ArchiveDataError('STAGED_CONTENT_MISMATCH');
 const verified = await verifyStagedFile(target, written, parent, bytes => bytes.equals(raw));
 trace('STAGED_COPY',{bytesMatch:true},target);
 return { rel: file.rel, verified, parent, hash: digest(raw) };
}

async function verifyStagedSnapshot(root: string, rootIdentity: Stats, copied: StagedFile[]) {
 try {
  if (!sameIdentity(rootIdentity, await checkedDirectory(root))) throw new ArchiveDataError('STAGED_FILE_CHANGED');
  for (const file of copied) {
   const target = conversationPath(root, file.rel);
   file.verified = await verifyStagedFile(target, file.verified, file.parent, bytes => digest(bytes) === file.hash);
  }
 } catch (error) {
  trace('STAGED_VERIFY',{result:archiveErrorCode(error)});
  throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
 }
}

async function promoteSnapshot(paths: ArchivePaths, staged: string, stageDirectory: Stats, backups: Stats,
    rootIdentity: Stats, source: SourceObservation, copied: StagedFile[]) {
 const root = join(staged, 'conversations');
 for (let attempt = 0; attempt < 4; attempt++) {
  const name = snapshotName();
  const destination = join(paths.backups, name);
  if (!await maybeStat(destination)) {
   await verifyStagedSnapshot(root, rootIdentity, copied);
   await assertSourceUnchanged(paths.source,source.files,source.directories,source.hashes);
   try {
    if (!sameFiles(copied.map(file => fileStamp(file.rel, file.verified)), await scanConversations(root,false,undefined,'STAGED_INVENTORY')) ||
      !sameIdentity(rootIdentity, await checkedDirectory(root)) ||
      !sameIdentity(stageDirectory, await checkedDirectory(staged)) ||
      !sameIdentity(backups, await checkedArchive(paths))) {
     throw new ArchiveDataError('STAGED_FILE_CHANGED');
    }
   } catch (error) {
    trace('SNAPSHOT_PROMOTION',{result:archiveErrorCode(error)});
    throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
   }
   try {
    // Historical copies contain the conversations directory and cannot be replaced by directory rename.
    if (!await maybeStat(destination)) { await rename(staged, destination); trace('SNAPSHOT_PROMOTION',{result:'OK',staging:'published'}); return name; }
   } catch (error) {
    if (!await maybeStat(destination)) throw error;
   }
  }
  if (attempt < 3) await delay(1000 - Date.now() % 1000 + 5);
 }
 throw new ArchiveDataError('SNAPSHOT_TIME_COLLISION');
}

type BackupPins = { source?: Stats; files: Map<string,FileStamp>; directories: DirectoryStamps };
function pinSource(source: string, observation: SourceObservation, pins: BackupPins) {
 for (const [directory,current] of observation.directories) {
  const before = pins.directories.get(directory);
  if (before && (!sameIdentity(before,current) || before.mode !== current.mode)) {
   throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_DIRECTORY_CHECK',directory,
    ['directory',...stampChanges(before,current)],before,current);
  }
  pins.directories.set(directory,current);
 }
 for (const current of observation.files) {
  const before = pins.files.get(current.rel);
  if (before && (before.dev !== current.dev || before.ino !== current.ino || before.mode !== current.mode || before.nlink !== current.nlink || before.birthtimeMs !== current.birthtimeMs)) {
   throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_SCAN_INITIAL',conversationPath(source,current.rel),
    stampChanges(before,current),before,current);
  }
  pins.files.set(current.rel,current);
 }
}

async function saveSnapshot(paths: ArchivePaths, backups: Stats, pins: BackupPins): Promise<BackupResult> {
 if (!sameIdentity(backups, await checkedArchive(paths))) throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
 try {
  const current = await checkedDirectory(paths.source);
  if (pins.source && !sameIdentity(pins.source,current)) {
   throw changedSource('SOURCE_CHANGED_DURING_READ','SOURCE_DIRECTORY_CHECK',paths.source,
    ['directory','identity','replacement'],pins.source,current);
  }
  pins.source ??= current;
 } catch (error) {
  if (error instanceof ArchiveDataError) throw error;
  trace('SOURCE_SCAN_INITIAL',{result:archiveErrorCode(error)},paths.source);
  throw new ArchiveDataError('SOURCE_UNAVAILABLE',['EBUSY','EACCES','EPERM'].includes(errno(error) ?? ''));
 }
 const source = await observeSource(paths.source);
 const root = source.directories.get(paths.source);
 if (!root || !sameIdentity(pins.source,root)) throw new ArchiveDataError('UNSAFE_PATH');
 pinSource(paths.source,source,pins);
 const {files,directories,hashes} = source;
 const latest = await newestSnapshot(paths);
 if (latest) {
  const previous = await scanConversations(latest.root,true);
  if (await identicalFiles(paths.source,source,latest,previous)) {
   await assertSourceUnchanged(paths.source,files,directories,hashes);
   const now = await newestSnapshot(paths);
   if (now?.name !== latest.name || now.stamp !== latest.stamp || !sameFiles(previous, await scanConversations(latest.root,true))) {
    trace('ARCHIVE_COMPARE',{result:'ARCHIVE_CHANGED_DURING_READ'});
    throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
   }
   if (!sameIdentity(backups,await checkedArchive(paths))) throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
   return {state:'identical',snapshot:latest.name,files:files.length};
  }
 }
 await checkSpace(paths.backups,files);
 if (!sameIdentity(backups,await checkedArchive(paths))) throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
 const staged = await mkdtemp(join(paths.backups,'.pending-'));
 trace('STAGED_COPY',{staging:'created'});
 let stageDirectory: Stats | undefined;
 let promoted = false;
 try {
  stageDirectory = await checkedDirectory(staged);
  const root = join(staged,'conversations');
  await mkdir(root,{mode:0o700});
  const rootIdentity = await checkedDirectory(root);
  const copied: StagedFile[] = [];
  for (const file of files) {
   const raw = await readObservedSource(paths.source,file,source);
   parseConversation(raw);
   try { copied.push(await saveStagedFile(root,rootIdentity,file,raw)); }
   catch (error) { trace('STAGED_COPY',{result:archiveErrorCode(error)}); throw error; }
   hashes.set(file.rel,copied[copied.length-1].hash);
  }
  const snapshot = await promoteSnapshot(paths,staged,stageDirectory,backups,rootIdentity,source,copied);
  promoted = true;
  return {state:'created',snapshot,files:files.length};
 } finally {
  if (!promoted) {
   // Remove only our own staging after revalidating its directory and the archive.
   let removed = false;
   await checkedDirectory(paths.backups).then(async stat=>{
    if (stageDirectory && sameIdentity(backups,stat) && sameIdentity(stageDirectory,await checkedDirectory(staged))) {
     await rm(staged,{recursive:true,force:true});
     removed = true;
    }
   }).catch(()=>{});
   trace('STAGED_CLEANUP',{staging:removed ? 'removed' : 'unconfirmed'});
   if (!removed) throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
  }
 }
}

export async function saveManualBackup(paths: ArchivePaths, report?: ArchiveReporter): Promise<BackupResult> {
 return await traceOperation('backup',report,async()=>{
  try {
   await protectDestination(paths.archive,paths.archive);
   const result = await withBackupLock(paths,async backups=>{
    const pins: BackupPins = {files:new Map(),directories:new Map()};
    const started = performance.now();
    const waits = [80,240];
    for (let attempt = 0; ; attempt++) {
     traceAttempt(attempt+1);
     try { return await saveSnapshot(paths,backups,pins); }
     catch (error) {
      if (!(error instanceof ArchiveDataError && error.retrySource) || attempt >= waits.length ||
        performance.now()-started+waits[attempt] > 5000) throw error;
      trace('RETRY',{retry:attempt+1,result:error.code});
      await delay(waits[attempt]);
      if (performance.now()-started > 5000) throw error;
     }
    }
   });
   trace('RESULT',{result:result.state,files:result.files});
   return result;
  } catch (error) {
   trace('RESULT',{result:archiveErrorCode(error)});
   throw error;
  }
 });
}

export async function diskUsage(paths: ArchivePaths, snapshotBytes: number, latestBytes: number, snapshotAllocatedBytes?: number | null, full?: {latest:string|null}): Promise<DiskUsage> {
 await checkedArchive(paths);
 let indexBytes = 0;
 let readerBytes = 0;
 let otherBytes = 0;
 let allocatedBytes = full ? 0 : snapshotAllocatedBytes ?? (snapshotBytes === 0 ? 0 : null);
 if (full) { snapshotBytes = 0; latestBytes = 0; }
 // Raw snapshot sizes come from the index. Account for other archive files without walking every historical copy.
 const visit = async (directory: string) => {
  await checkedDirectory(directory);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
   if (entry.isSymbolicLink()) continue;
   const path = join(directory, entry.name);
   if (!full && samePath(path, paths.backups)) continue;
   if (entry.isDirectory()) { await visit(path); continue; }
   if (!entry.isFile()) continue;
   const stat = await maybeStat(path);
   if (!stat?.isFile() || stat.isSymbolicLink()) continue;
   if (contains(paths.backups,path)) {
    const [snapshot,part,...parts] = relative(paths.backups,path).split(sep);
    if (snapshot === full?.latest) latestBytes += stat.size;
    if (SNAPSHOT.test(snapshot) && part === 'conversations' && parts.length && CONVERSATION.test(entry.name)) snapshotBytes += stat.size;
    else otherBytes += stat.size;
   } else if (/^kc-index-v1\.sqlite(?:$|[-.])/i.test(entry.name)) indexBytes += stat.size;
   else if (/^Knowledge-Capsule(?:-.*)?\.html$/i.test(entry.name)) readerBytes += stat.size;
   else otherBytes += stat.size;
   const blocks = blocksFor(stat);
   allocatedBytes = allocatedBytes !== null && blocks !== null ? allocatedBytes + blocks * 512 : null;
  }
 };
 await visit(paths.archive);
 const space = await freeSpace(paths.archive);
 return {
  source: paths.source, archive: paths.archive, snapshotBytes, latestBytes, indexBytes, readerBytes, otherBytes,
  totalBytes: snapshotBytes + indexBytes + readerBytes + otherBytes, allocatedBytes,
  freeBytes: space ? Number(space.free) : null,
 };
}
