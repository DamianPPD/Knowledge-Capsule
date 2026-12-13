"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArchiveLocationError = void 0;
exports.archiveErrorCode = archiveErrorCode;
exports.previewPaths = previewPaths;
exports.openArchive = openArchive;
exports.checkedFolderShortcut = checkedFolderShortcut;
exports.listSnapshots = listSnapshots;
exports.scanConversations = scanConversations;
exports.readConversation = readConversation;
exports.inspectArchiveSource = inspectArchiveSource;
exports.saveManualBackup = saveManualBackup;
exports.diskUsage = diskUsage;
// SPDX-License-Identifier: GPL-3.0-or-later
const node_fs_1 = require("node:fs");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const node_crypto_1 = require("node:crypto");
const node_os_1 = require("node:os");
const promises_2 = require("node:timers/promises");
const archiveTrace_1 = require("./archiveTrace");
const CONVERSATION = /\.conversation\.json$/i;
const SNAPSHOT = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/;
const LOCK = /^\.pending-lock-([1-9]\d{0,9})-([a-f0-9-]{36})$/;
const decoder = new TextDecoder('utf-8', { fatal: true });
const runningBackups = new Set();
class ArchiveLocationError extends Error {
    constructor() {
        super('Choose a private archive folder outside the source, plugin and Git directories. / Wybierz prywatny folder archiwum poza katalogiem źródła, wtyczek i repozytoriów Git.');
        this.name = 'ArchiveLocationError';
    }
}
exports.ArchiveLocationError = ArchiveLocationError;
class ArchiveDataError extends Error {
    constructor(code, retrySource = false) {
        super(code);
        this.code = code;
        this.retrySource = retrySource;
    }
}
const stageRetryDelays = [5, 15, 35];
class StagedCtimeChanged extends Error {
}
class InitialSourceCtimeChanged extends ArchiveDataError {
    constructor() { super('SOURCE_CHANGED_DURING_READ', true); }
}
const sourceRecoveryBudgetMs = 5000;
const safeErrnos = new Set([
    'EACCES', 'EBUSY', 'EDQUOT', 'EEXIST', 'EINVAL', 'EIO', 'EISDIR', 'ELOOP', 'EMFILE',
    'ENAMETOOLONG', 'ENOENT', 'ENOSPC', 'ENOTDIR', 'ENOTEMPTY', 'EPERM', 'EROFS', 'EXDEV',
]);
function errno(error) { return error?.code; }
function archiveErrorCode(error) {
    if (error instanceof ArchiveLocationError)
        return 'ARCHIVE_LOCATION_REJECTED';
    if (error instanceof ArchiveDataError)
        return error.code;
    if (error instanceof SyntaxError)
        return 'INVALID_JSON';
    const code = errno(error);
    return code && safeErrnos.has(code) ? code : 'UNEXPECTED_ERROR';
}
function contains(a, b) {
    const rel = (0, node_path_1.relative)(a, b);
    return rel === '' || (!(0, node_path_1.isAbsolute)(rel) && rel !== '..' && !rel.startsWith('..' + node_path_1.sep));
}
function samePath(a, b) { return (0, node_path_1.relative)(a, b) === ''; }
function overlaps(a, b) { return contains(a, b) || contains(b, a); }
function sameIdentity(a, b) { return a.dev === b.dev && a.ino === b.ino; }
function sameStatExceptCtime(a, b) {
    return sameIdentity(a, b) && a.mode === b.mode && a.nlink === b.nlink && a.size === b.size && a.mtimeMs === b.mtimeMs;
}
function sameStat(a, b) { return sameStatExceptCtime(a, b) && a.ctimeMs === b.ctimeMs; }
function sameStagedFile(a, b) {
    return b.isFile() && !b.isSymbolicLink() && b.nlink === 1 && a.birthtimeMs === b.birthtimeMs && sameStatExceptCtime(a, b);
}
function changedSource(code, stage, path, changes, before, after) {
    (0, archiveTrace_1.trace)(stage, { changes, result: code }, path, before, after);
    const retry = code === 'SOURCE_CHANGED_DURING_READ' &&
        changes.every(change => ['ctimeMs', 'mtimeMs', 'size', 'content', 'added', 'removed', 'busy', 'directory'].includes(change));
    return new ArchiveDataError(code, retry);
}
function onlyCtimeChange(differences) {
    return differences.length === 1 && differences[0] === 'ctimeMs';
}
function requireReadStat(expected, current, changed, stage, path, prepareSource) {
    if (!current.isFile() || current.isSymbolicLink()) {
        throw changedSource(changed, stage, path, ['path-or-link', 'replacement'], expected, current);
    }
    if (changed === 'STAGED_FILE_CHANGED' && !sameStagedFile(expected, current)) {
        throw changedSource(changed, stage, path, ['staging', ...(0, archiveTrace_1.stampChanges)(expected, current)], expected, current);
    }
    if (expected.birthtimeMs !== current.birthtimeMs && (prepareSource || stage.includes('VERIFICATION'))) {
        throw changedSource(changed, stage, path, ['birthtimeMs', ...(0, archiveTrace_1.stampChanges)(expected, current)], expected, current);
    }
    if (sameStat(expected, current))
        return;
    const differences = (0, archiveTrace_1.stampChanges)(expected, current);
    if (prepareSource && onlyCtimeChange(differences)) {
        (0, archiveTrace_1.trace)(stage, { changes: differences, result: 'PREPARATORY_READ' }, path, expected, current);
        return;
    }
    const failure = changedSource(changed, stage, path, differences, expected, current);
    if (changed === 'STAGED_FILE_CHANGED')
        throw new StagedCtimeChanged();
    if (stage === 'SOURCE_HANDLE_BEFORE_READ' && onlyCtimeChange(differences))
        throw new InitialSourceCtimeChanged();
    throw failure;
}
async function maybeStat(path) {
    try {
        return await (0, promises_1.lstat)(path);
    }
    catch (error) {
        if (errno(error) === 'ENOENT')
            return null;
        throw error;
    }
}
async function checkedDirectory(path) {
    const stat = await (0, promises_1.lstat)(path);
    if (!stat.isDirectory() || stat.isSymbolicLink() || !samePath(path, await (0, promises_1.realpath)(path))) {
        throw new ArchiveDataError('UNSAFE_PATH');
    }
    const after = await (0, promises_1.lstat)(path);
    if (!after.isDirectory() || !sameIdentity(stat, after)) {
        (0, archiveTrace_1.trace)('DIRECTORY_IDENTITY_CHECK', { changes: ['identity', 'replacement'], result: 'UNSAFE_PATH' }, path, stat, after);
        throw new ArchiveDataError('UNSAFE_PATH');
    }
    return after;
}
async function canonicalCandidate(path) {
    let ancestor = (0, node_path_1.resolve)(path);
    while (!await maybeStat(ancestor)) {
        const parent = (0, node_path_1.dirname)(ancestor);
        if (parent === ancestor)
            throw new ArchiveDataError('UNSAFE_PATH');
        ancestor = parent;
    }
    return (0, node_path_1.join)(await (0, promises_1.realpath)(ancestor), (0, node_path_1.relative)(ancestor, (0, node_path_1.resolve)(path)));
}
function readStage(changed, stage) {
    return changed === 'STAGED_FILE_CHANGED' ? 'STAGED_' + stage :
        changed === 'ARCHIVE_CHANGED_DURING_READ' ? 'ARCHIVE_' + stage : 'SOURCE_' + stage;
}
async function readFileBytes(path, expected, changed = 'SOURCE_CHANGED_DURING_READ', phase) {
    const stageName = (step) => readStage(changed, phase ? phase.toUpperCase() + '_' + step : step);
    let stage = stageName('PATH_BEFORE_READ');
    try {
        if (!expected.isFile() || expected.isSymbolicLink() || !samePath(path, await (0, promises_1.realpath)(path))) {
            (0, archiveTrace_1.trace)(stage, { changes: ['path-or-link'], result: 'UNSAFE_PATH' }, path);
            throw new ArchiveDataError('UNSAFE_PATH');
        }
        const handle = await (0, promises_1.open)(path, node_fs_1.constants.O_RDONLY | (node_fs_1.constants.O_NOFOLLOW ?? 0) | (node_fs_1.constants.O_NONBLOCK ?? 0));
        try {
            stage = stageName('HANDLE_BEFORE_READ');
            const opened = await handle.stat();
            requireReadStat(expected, opened, changed, stage, path, phase === 'preparation');
            if (!samePath(path, await (0, promises_1.realpath)(path)))
                throw changedSource(changed, stage, path, ['path-or-link']);
            stage = stageName('HANDLE_AFTER_READ');
            const raw = await handle.readFile();
            const after = await handle.stat();
            const accessedBefore = phase || (0, archiveTrace_1.tracingDiagnostic)() ? opened : undefined;
            if (accessedBefore && accessedBefore.atimeMs !== after.atimeMs)
                (0, archiveTrace_1.trace)(stage, { changes: ['atimeMs'] }, path, accessedBefore, after);
            requireReadStat(expected, after, changed, stage, path, phase === 'preparation');
            if (raw.length !== expected.size)
                throw changedSource(changed, stage, path, ['size'], expected, after);
            stage = stageName('PATH_AFTER_READ');
            const atPath = await (0, promises_1.lstat)(path);
            requireReadStat(expected, atPath, changed, stage, path, phase === 'preparation');
            if (accessedBefore && after.atimeMs !== atPath.atimeMs)
                (0, archiveTrace_1.trace)(stage, { changes: ['atimeMs'] }, path, after, atPath);
            if (!samePath(path, await (0, promises_1.realpath)(path)))
                throw changedSource(changed, stage, path, ['path-or-link']);
            return raw;
        }
        finally {
            await handle.close();
        }
    }
    catch (error) {
        if (errno(error) === 'ENOENT')
            throw changedSource(changed, stage, path, ['removed']);
        if (['EBUSY', 'EACCES', 'EPERM'].includes(errno(error) ?? '') && changed === 'SOURCE_CHANGED_DURING_READ') {
            (0, archiveTrace_1.trace)(stage, { result: archiveErrorCode(error) }, path);
            throw changedSource(changed, stage, path, ['busy']);
        }
        if (!(error instanceof ArchiveDataError || error instanceof StagedCtimeChanged))
            (0, archiveTrace_1.trace)(stage, { result: archiveErrorCode(error) }, path);
        throw error;
    }
}
async function protectDestination(requested, canonical) {
    const runtime = (0, node_path_1.resolve)(__dirname);
    const roots = [runtime, (0, node_path_1.join)((0, node_os_1.homedir)(), '.lmstudio')];
    if (['src', 'dist'].includes((0, node_path_1.basename)(runtime).toLowerCase()))
        roots.push((0, node_path_1.dirname)(runtime));
    const candidates = new Set([requested, canonical]);
    for (const root of roots) {
        const actualRoot = await sourceCandidate(root);
        for (const candidate of candidates) {
            if (contains(root, candidate) || contains(actualRoot, candidate))
                throw new ArchiveLocationError();
        }
    }
    // Detect other installed or development copies of plugins, including non-Git release folders.
    const inspected = new Set();
    for (const candidate of candidates) {
        for (let folder = candidate; !inspected.has(folder); folder = (0, node_path_1.dirname)(folder)) {
            inspected.add(folder);
            if (await maybeStat((0, node_path_1.join)(folder, '.git')))
                throw new ArchiveLocationError();
            for (const name of ['manifest.json', 'package.json']) {
                const marker = (0, node_path_1.join)(folder, name);
                const stat = await maybeStat(marker);
                if (!stat)
                    continue;
                if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 1024 * 1024)
                    throw new ArchiveLocationError();
                let data;
                try {
                    // A configured ancestor may be aliased. The canonical counterpart is also checked.
                    data = JSON.parse(decoder.decode(await readFileBytes(await (0, promises_1.realpath)(marker), stat)));
                }
                catch {
                    throw new ArchiveLocationError();
                }
                if (data && (data.type === 'plugin' || (typeof data.name === 'string' && data.name.startsWith('lms-plugin-')))) {
                    throw new ArchiveLocationError();
                }
            }
        }
    }
}
function configured(value, fallback) {
    const path = value.trim() || fallback;
    if (!(0, node_path_1.isAbsolute)(path) || /[\x00-\x1f]/.test(path))
        throw new ArchiveLocationError();
    if (process.platform === 'win32' && (!/^[A-Za-z]:[\\/]/.test(path) || /[<>:"|?*]/.test(path.slice(2)))) {
        throw new ArchiveLocationError();
    }
    return (0, node_path_1.resolve)(path);
}
function previewPaths(sourceSetting, destSetting) {
    const source = configured(sourceSetting, (0, node_path_1.join)((0, node_os_1.homedir)(), '.lmstudio', 'conversations'));
    const folder = (0, node_path_1.join)(configured(destSetting, (0, node_path_1.join)((0, node_os_1.homedir)(), 'Documents', 'Knowledge-Capsule-Data')), 'LM-Studio-Plugin');
    return { source, folder };
}
async function sourceCandidate(path) {
    try {
        return await canonicalCandidate(path);
    }
    catch (error) {
        if (['EACCES', 'EIO', 'ELOOP', 'ENOENT', 'ENOTDIR', 'EPERM'].includes(errno(error) ?? '') ||
            error instanceof ArchiveDataError)
            return path;
        throw error;
    }
}
async function openArchive(sourceSetting, destSetting) {
    const { source: requestedSource, folder: requestedArchive } = previewPaths(sourceSetting, destSetting);
    if (overlaps(requestedSource, requestedArchive))
        throw new ArchiveLocationError();
    const [source, archive, archiveStat] = await Promise.all([
        sourceCandidate(requestedSource), canonicalCandidate(requestedArchive), maybeStat(requestedArchive),
    ]);
    if (archiveStat && (!archiveStat.isDirectory() || archiveStat.isSymbolicLink()))
        throw new ArchiveLocationError();
    if (overlaps(source, archive) || overlaps(source, requestedArchive) || overlaps(requestedSource, archive)) {
        throw new ArchiveLocationError();
    }
    await protectDestination(requestedArchive, archive);
    await (0, promises_1.mkdir)(archive, { recursive: true, mode: 0o700 });
    await checkedDirectory(archive);
    const backups = (0, node_path_1.join)(archive, 'backups');
    await (0, promises_1.mkdir)(backups, { recursive: true, mode: 0o700 });
    await checkedDirectory(backups);
    // Allow existing history to open even when the configured source cannot be read.
    const sourceStat = await maybeStat(requestedSource).catch(() => null);
    return { source: sourceStat?.isDirectory() && !sourceStat.isSymbolicLink() ? source : requestedSource, archive, backups };
}
async function checkedArchive(paths) {
    if (!samePath(paths.backups, (0, node_path_1.join)(paths.archive, 'backups')) || overlaps(paths.source, paths.archive)) {
        throw new ArchiveLocationError();
    }
    await checkedDirectory(paths.archive);
    return await checkedDirectory(paths.backups);
}
async function checkedFolderShortcut(paths, kind) {
    if (kind === 'source') {
        await checkedDirectory(paths.source);
        return paths.source;
    }
    await checkedArchive(paths);
    return kind === 'backups' ? paths.backups : paths.archive;
}
function statKey(stat) { return [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':'); }
async function findSnapshot(backups, name) {
    const folder = (0, node_path_1.join)(backups, name);
    const root = (0, node_path_1.join)(folder, 'conversations');
    const candidate = await maybeStat(root);
    if (!candidate?.isDirectory() || candidate.isSymbolicLink())
        return null;
    const statusPath = (0, node_path_1.join)(folder, 'STATUS.txt');
    const status = await maybeStat(statusPath);
    try {
        const [snapshot, conversations] = await Promise.all([checkedDirectory(folder), checkedDirectory(root)]);
        // Older external archives may carry a completion marker. The previous plugin wrote none.
        if (status && (!status.isFile() || status.size > 65536 ||
            !(await readFileBytes(statusPath, status, 'ARCHIVE_CHANGED_DURING_READ')).toString('utf8').trim().startsWith('OK')))
            return null;
        return { name, root, stamp: [statKey(snapshot), statKey(conversations), status && statKey(status)].join('/') };
    }
    catch (error) {
        if (errno(error) === 'ENOENT')
            throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
        if (archiveErrorCode(error) === 'UNSAFE_PATH')
            return null;
        throw error;
    }
}
async function datedFolders(backups) {
    return (await (0, promises_1.readdir)(backups, { withFileTypes: true }))
        .filter(entry => entry.isDirectory() && !entry.isSymbolicLink() && SNAPSHOT.test(entry.name))
        .map(entry => entry.name).sort().reverse();
}
async function listSnapshots(paths) {
    const backups = await checkedArchive(paths);
    const names = await datedFolders(paths.backups);
    const snapshots = [];
    const batchSize = 32;
    for (let offset = 0; offset < names.length; offset += batchSize) {
        const batch = await Promise.all(names.slice(offset, offset + batchSize).map(name => findSnapshot(paths.backups, name)));
        for (const snapshot of batch)
            if (snapshot)
                snapshots.push(snapshot);
    }
    if (!sameIdentity(backups, await checkedDirectory(paths.backups)))
        throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
    return snapshots;
}
function blocksFor(stat) {
    if (process.platform === 'win32' && stat.size > 0 && stat.blocks === 0)
        return null;
    return Number.isFinite(stat.blocks) && stat.blocks >= 0 ? stat.blocks : null;
}
function fileStamp(rel, stat) {
    return { rel, dev: stat.dev, mode: stat.mode, nlink: stat.nlink, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, birthtimeMs: stat.birthtimeMs, ino: stat.ino, blocks: blocksFor(stat) };
}
function sameStamp(a, b) {
    return a.rel === b.rel && a.dev === b.dev && a.mode === b.mode && a.nlink === b.nlink && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.birthtimeMs === b.birthtimeMs;
}
function sameFiles(a, b) { return a.length === b.length && a.every((file, i) => sameStamp(file, b[i])); }
function conversationPath(root, rel) {
    const parts = rel.split('/');
    if (!(0, node_path_1.isAbsolute)(root) || !CONVERSATION.test(rel) || parts.some(part => !part || part === '.' || part === '..' ||
        part.includes('\0') || (process.platform === 'win32' && /[:\\]/.test(part)))) {
        throw new ArchiveDataError('UNSAFE_PATH');
    }
    const path = (0, node_path_1.join)(root, ...parts);
    if (!contains(root, path) || samePath(root, path))
        throw new ArchiveDataError('UNSAFE_PATH');
    return path;
}
function readChange(historical) {
    return historical ? 'ARCHIVE_CHANGED_DURING_READ' : 'SOURCE_CHANGED_DURING_READ';
}
async function scanConversations(root, historical = false, directories, phase = 'SCAN_INITIAL') {
    const changed = phase === 'STAGED_INVENTORY' ? 'STAGED_FILE_CHANGED' : readChange(historical);
    const unavailable = historical ? 'ARCHIVE_UNAVAILABLE' : 'SOURCE_UNAVAILABLE';
    const files = [];
    const scanStage = changed === 'STAGED_FILE_CHANGED' ? phase : readStage(changed, phase);
    const dirStage = readStage(changed, 'DIRECTORY_CHECK');
    const scan = async (directory, prefix) => {
        try {
            const before = await checkedDirectory(directory);
            for (const entry of await (0, promises_1.readdir)(directory, { withFileTypes: true })) {
                if (entry.isSymbolicLink())
                    continue;
                const path = (0, node_path_1.join)(directory, entry.name);
                const rel = prefix + entry.name;
                if (entry.isDirectory())
                    await scan(path, rel + '/');
                else if (entry.isFile() && CONVERSATION.test(entry.name)) {
                    const stat = await maybeStat(conversationPath(root, rel));
                    if (!stat)
                        throw changedSource(changed, scanStage, path, ['removed']);
                    if (!stat.isFile() || stat.isSymbolicLink())
                        throw changedSource(changed, scanStage, path, ['path-or-link', 'replacement']);
                    files.push(fileStamp(rel, stat));
                }
            }
            const after = await checkedDirectory(directory);
            if (!sameStat(before, after)) {
                const differences = (0, archiveTrace_1.stampChanges)(before, after);
                if (directories && changed === 'SOURCE_CHANGED_DURING_READ' && differences.every(field => ['ctimeMs', 'mtimeMs', 'size'].includes(field))) {
                    (0, archiveTrace_1.trace)(scanStage, { result: 'INVENTORY_UNVERIFIED' }, directory);
                }
                throw changedSource(changed, dirStage, directory, ['directory', ...differences], before, after);
            }
            directories?.set(directory, after);
        }
        catch (error) {
            if (errno(error) === 'ENOENT' && directory !== root)
                throw changedSource(changed, dirStage, directory, ['directory', 'removed']);
            if (archiveErrorCode(error) === 'UNSAFE_PATH')
                (0, archiveTrace_1.trace)(dirStage, { changes: ['path-or-link', 'directory'], result: 'UNSAFE_PATH' }, directory);
            throw error;
        }
    };
    try {
        await scan(root, '');
    }
    catch (error) {
        if (error instanceof ArchiveDataError && (error.code === changed || error.code === 'UNSAFE_PATH'))
            throw error;
        (0, archiveTrace_1.trace)(scanStage, { result: archiveErrorCode(error) }, root);
        throw new ArchiveDataError(unavailable, changed === 'SOURCE_CHANGED_DURING_READ' && ['EBUSY', 'EACCES', 'EPERM'].includes(errno(error) ?? ''));
    }
    (0, archiveTrace_1.trace)(scanStage, { files: files.length, result: 'OK' });
    return files.sort((a, b) => a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);
}
async function conversationBytes(root, file, historical = false) {
    const rel = typeof file === 'string' ? file : file.rel;
    const path = conversationPath(root, rel);
    const changed = readChange(historical);
    const stage = readStage(changed, 'FILE_BEFORE_READ');
    try {
        await checkedDirectory(root);
        const stat = await (0, promises_1.lstat)(path);
        if (!stat.isFile() || stat.isSymbolicLink())
            throw changedSource(changed, stage, path, ['path-or-link', 'replacement']);
        if (typeof file !== 'string' && !sameStamp(file, fileStamp(rel, stat))) {
            const differences = (0, archiveTrace_1.stampChanges)(file, stat);
            if (differences.includes('identity'))
                differences.push('replacement');
            const failure = changedSource(changed, stage, path, differences, file, stat);
            if (!historical && onlyCtimeChange(differences))
                throw new InitialSourceCtimeChanged();
            throw failure;
        }
        return await readFileBytes(path, stat, changed);
    }
    catch (error) {
        if (errno(error) === 'ENOENT')
            throw changedSource(changed, stage, path, ['removed']);
        if (['EBUSY', 'EACCES', 'EPERM'].includes(errno(error) ?? '') && !historical) {
            (0, archiveTrace_1.trace)(stage, { result: archiveErrorCode(error) }, path);
            throw changedSource(changed, stage, path, ['busy']);
        }
        if (archiveErrorCode(error) === 'UNSAFE_PATH')
            (0, archiveTrace_1.trace)(stage, { changes: ['path-or-link'], result: 'UNSAFE_PATH' }, path);
        throw error;
    }
}
function parseConversation(raw) {
    try {
        const document = JSON.parse(decoder.decode(raw));
        if (!document || typeof document !== 'object' || Array.isArray(document))
            throw new ArchiveDataError('INVALID_CONVERSATION_JSON');
        return document;
    }
    catch {
        throw new ArchiveDataError('INVALID_CONVERSATION_JSON');
    }
}
async function readConversation(root, file, historical = false) {
    const raw = await conversationBytes(root, file, historical);
    return { raw, document: parseConversation(raw) };
}
function digest(raw) { return (0, node_crypto_1.createHash)('sha256').update(raw).digest('hex'); }
function snapshotName() {
    const date = new Date();
    const pad = (part) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}
function liveProcess(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (error) {
        return errno(error) !== 'ESRCH';
    }
}
async function backupAttempt(paths, operation) {
    const backups = await checkedArchive(paths);
    const claim = `.pending-lock-${process.pid}-${(0, node_crypto_1.randomUUID)()}`;
    const directory = (0, node_path_1.join)(paths.backups, claim);
    await (0, promises_1.mkdir)(directory, { mode: 0o700 });
    try {
        // Each writer registers before looking for peers. Two live writers cannot both see themselves alone.
        for (const entry of await (0, promises_1.readdir)(paths.backups, { withFileTypes: true })) {
            const owner = LOCK.exec(entry.name);
            if (!owner || entry.name === claim || !entry.isDirectory() || entry.isSymbolicLink())
                continue;
            if (liveProcess(Number(owner[1])))
                return null;
            await (0, promises_1.rmdir)((0, node_path_1.join)(paths.backups, entry.name)).catch(() => { });
        }
        if (!sameIdentity(backups, await checkedDirectory(paths.backups)))
            throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
        return { result: await operation(backups) };
    }
    finally {
        await checkedDirectory(paths.backups).then(stat => {
            if (sameIdentity(backups, stat))
                return (0, promises_1.rmdir)(directory);
        }).catch(() => { });
    }
}
async function withBackupLock(paths, operation) {
    const key = process.platform === 'win32' ? paths.backups.toLowerCase() : paths.backups;
    if (runningBackups.has(key))
        throw new ArchiveDataError('BACKUP_BUSY');
    runningBackups.add(key);
    try {
        for (let attempt = 0; attempt < 3; attempt++) {
            const acquired = await backupAttempt(paths, operation);
            if (acquired)
                return acquired.result;
            // Concurrent claims can see each other and both withdraw. Retry after they are released.
            if (attempt < 2)
                await (0, promises_2.setTimeout)(25 + Math.random() * 50);
        }
        throw new ArchiveDataError('BACKUP_BUSY');
    }
    finally {
        runningBackups.delete(key);
    }
}
async function newestSnapshot(paths) {
    // A manual save compares just the newest complete dated folder.
    for (const name of await datedFolders(paths.backups)) {
        const snapshot = await findSnapshot(paths.backups, name);
        if (snapshot)
            return snapshot;
    }
    return null;
}
async function identicalFiles(source, observation, snapshot, previous) {
    const { files, hashes } = observation;
    const sameList = files.length === previous.length && files.every((file, i) => file.rel === previous[i].rel);
    (0, archiveTrace_1.trace)('ARCHIVE_COMPARE', { listMatch: sameList, files: files.length });
    if (!sameList || files.some((file, i) => file.size !== previous[i].size))
        return false;
    for (let i = 0; i < files.length; i++) {
        const raw = await readObservedSource(source, files[i], observation);
        parseConversation(raw);
        const old = await conversationBytes(snapshot.root, previous[i], true);
        if (!raw.equals(old)) {
            (0, archiveTrace_1.trace)('ARCHIVE_COMPARE', { bytesMatch: false }, conversationPath(source, files[i].rel));
            return false;
        }
        hashes.set(files[i].rel, digest(raw));
    }
    (0, archiveTrace_1.trace)('ARCHIVE_COMPARE', { bytesMatch: true });
    return true;
}
async function freeSpace(directory) {
    try {
        const stat = await (0, promises_1.statfs)(directory, { bigint: true });
        if (stat.bsize > 0n && stat.bavail >= 0n)
            return { block: stat.bsize, free: stat.bsize * stat.bavail };
    }
    catch { /* Some local filesystems do not expose this information. Writes still report ENOSPC. */ }
    return null;
}
async function checkSpace(directory, files) {
    const space = await freeSpace(directory);
    if (!space)
        return;
    let required = 2n * space.block; // Staging and conversations directories.
    const folders = new Set();
    for (const file of files) {
        required += ((BigInt(file.size) + space.block - 1n) / space.block) * space.block;
        for (let slash = file.rel.lastIndexOf('/'); slash !== -1; slash = file.rel.lastIndexOf('/', slash - 1)) {
            const folder = file.rel.slice(0, slash);
            if (folders.has(folder))
                break;
            folders.add(folder);
            required += space.block;
        }
    }
    if (space.free < required)
        throw new ArchiveDataError('ENOSPC');
}
async function assertSourceUnchanged(source, files, directories, hashes) {
    // Reopen every source file with its original stamp, then confirm the inventory. The
    // second byte read also detects equal-length changes that have no observable stamp change.
    for (const file of files) {
        const current = await conversationBytes(source, file);
        if (digest(current) !== hashes.get(file.rel)) {
            const path = conversationPath(source, file.rel);
            (0, archiveTrace_1.trace)('SOURCE_BYTES_FINAL', { bytesMatch: false }, path);
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_BYTES_FINAL', path, ['content']);
        }
    }
    (0, archiveTrace_1.trace)('SOURCE_BYTES_FINAL', { bytesMatch: true, files: files.length });
    const finalDirectories = new Map();
    const after = await scanConversations(source, false, finalDirectories, 'SCAN_FINAL');
    const listMatch = files.length === after.length && files.every((file, i) => file.rel === after[i].rel);
    (0, archiveTrace_1.trace)('SOURCE_SCAN_FINAL', { listMatch, files: after.length });
    if (!listMatch) {
        const beforeNames = new Set(files.map(file => file.rel));
        const afterNames = new Set(after.map(file => file.rel));
        for (const file of after)
            if (!beforeNames.has(file.rel))
                (0, archiveTrace_1.trace)('SOURCE_SCAN_FINAL', { changes: ['added'] }, conversationPath(source, file.rel));
        for (const file of files) {
            if (afterNames.has(file.rel))
                continue;
            const target = conversationPath(source, file.rel);
            const now = await maybeStat(target);
            if (now)
                throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_SCAN_FINAL', target, ['replacement', 'path-or-link'], file, now);
            (0, archiveTrace_1.trace)('SOURCE_SCAN_FINAL', { changes: ['removed'] }, target);
        }
        throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ', true);
    }
    for (const [i, file] of files.entries()) {
        if (!sameStamp(file, after[i])) {
            const differences = (0, archiveTrace_1.stampChanges)(file, after[i]);
            if (differences.includes('identity'))
                differences.push('replacement');
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_SCAN_FINAL', conversationPath(source, file.rel), differences, file, after[i]);
        }
    }
    for (const [path, before] of directories) {
        const current = finalDirectories.get(path);
        if (!current || !sameStat(before, current))
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_DIRECTORY_CHECK', path, ['directory', ...(current ? (0, archiveTrace_1.stampChanges)(before, current) : ['removed'])], before, current);
    }
    if (directories.size !== finalDirectories.size) {
        const added = [...finalDirectories].find(([path]) => !directories.has(path));
        throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_DIRECTORY_CHECK', added?.[0] ?? source, ['directory', 'added'], undefined, added?.[1]);
    }
}
async function checkSourceAncestors(root, path, directories) {
    for (let directory = (0, node_path_1.dirname)(path); contains(root, directory); directory = (0, node_path_1.dirname)(directory)) {
        const expected = directories.get(directory);
        if (!expected)
            throw new ArchiveDataError('UNSAFE_PATH');
        const current = await checkedDirectory(directory);
        if (!sameStat(expected, current))
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_DIRECTORY_CHECK', directory, ['directory', ...(0, archiveTrace_1.stampChanges)(expected, current)], expected, current);
        if (samePath(directory, root))
            break;
    }
}
async function readObservedSource(root, file, source) {
    try {
        return await conversationBytes(root, file);
    }
    catch (error) {
        if (!(error instanceof InitialSourceCtimeChanged) || source.recovered.has(file.rel) ||
            source.recoveryMs >= sourceRecoveryBudgetMs)
            throw error;
    }
    // This read only supplies a digest. Its bytes cannot go to staging or the identical-state result.
    source.recovered.add(file.rel);
    const started = performance.now();
    const path = conversationPath(root, file.rel);
    const stage = 'SOURCE_CTIME_RECOVERY';
    const checkedStamp = async () => {
        await checkSourceAncestors(root, path, source.directories);
        const current = await (0, promises_1.lstat)(path);
        const differences = (0, archiveTrace_1.stampChanges)(file, current);
        if (!current.isFile() || current.isSymbolicLink()) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, ['path-or-link', 'replacement'], file, current);
        }
        if (differences.length && !onlyCtimeChange(differences)) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, differences, file, current);
        }
        return current;
    };
    try {
        const prepare = await checkedStamp();
        const priorHash = digest(await readFileBytes(path, prepare, 'SOURCE_CHANGED_DURING_READ', 'preparation'));
        const fresh = await checkedStamp();
        if (fresh.birthtimeMs !== prepare.birthtimeMs) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, ['birthtimeMs'], prepare, fresh);
        }
        if (performance.now() - started + source.recoveryMs >= sourceRecoveryBudgetMs) {
            (0, archiveTrace_1.trace)(stage, { result: 'RECOVERY_BUDGET_EXHAUSTED' }, path);
            throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ');
        }
        const verified = await readFileBytes(path, fresh, 'SOURCE_CHANGED_DURING_READ', 'verification');
        if (digest(verified) !== priorHash) {
            (0, archiveTrace_1.trace)(stage, { bytesMatch: false }, path);
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, ['content']);
        }
        await checkSourceAncestors(root, path, source.directories);
        if (performance.now() - started + source.recoveryMs > sourceRecoveryBudgetMs) {
            (0, archiveTrace_1.trace)(stage, { result: 'RECOVERY_BUDGET_EXHAUSTED' }, path);
            throw new ArchiveDataError('SOURCE_CHANGED_DURING_READ');
        }
        (0, archiveTrace_1.trace)(stage, { bytesMatch: true, result: 'BASELINE_VERIFIED' }, path, prepare, fresh);
        file.ctimeMs = fresh.ctimeMs;
        return verified;
    }
    catch (error) {
        if (errno(error) === 'ENOENT')
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, ['removed']);
        if (['EBUSY', 'EACCES', 'EPERM'].includes(errno(error) ?? ''))
            throw changedSource('SOURCE_CHANGED_DURING_READ', stage, path, ['busy']);
        throw error;
    }
    finally {
        source.recoveryMs += performance.now() - started;
    }
}
async function observeSource(source) {
    const directories = new Map();
    return { files: await scanConversations(source, false, directories), directories, hashes: new Map(), recovered: new Set(), recoveryMs: 0 };
}
async function inspectArchiveSource(requested, report, pause = 100) {
    return await (0, archiveTrace_1.traceOperation)('diagnostic', report, async () => {
        const info = await maybeStat(requested).catch(() => null);
        const source = info?.isDirectory() && !info.isSymbolicLink() ? await sourceCandidate(requested) : requested;
        let passed = true;
        for (let attempt = 1; attempt <= 3; attempt++) {
            (0, archiveTrace_1.traceAttempt)(attempt);
            (0, archiveTrace_1.trace)('OBSERVATION_START');
            try {
                const observation = await observeSource(source);
                const { files, directories, hashes } = observation;
                for (const file of files)
                    hashes.set(file.rel, digest(await readObservedSource(source, file, observation)));
                await (0, promises_2.setTimeout)(pause);
                await assertSourceUnchanged(source, files, directories, hashes);
                (0, archiveTrace_1.trace)('OBSERVATION', { result: 'PASS', files: files.length });
            }
            catch (error) {
                passed = false;
                (0, archiveTrace_1.trace)('OBSERVATION', { result: archiveErrorCode(error) });
            }
        }
        (0, archiveTrace_1.trace)('RESULT', { result: passed ? 'PASS' : 'FAIL' });
        return passed;
    });
}
async function verifyStagedFile(target, owned, parent, matches) {
    // Only an isolated file created by our writer may get a fresh ctime baseline.
    for (let attempt = 0;; attempt++) {
        if (!sameIdentity(parent, await checkedDirectory((0, node_path_1.dirname)(target))))
            throw new ArchiveDataError('STAGED_FILE_CHANGED');
        const current = await maybeStat(target);
        if (!current || !sameStagedFile(owned, current))
            throw changedSource('STAGED_FILE_CHANGED', 'STAGED_VERIFY', target, current ? ['staging', ...(0, archiveTrace_1.stampChanges)(owned, current)] : ['removed'], owned, current ?? undefined);
        if (owned.ctimeMs !== current.ctimeMs)
            (0, archiveTrace_1.trace)('STAGED_VERIFY', { changes: ['ctimeMs'] }, target, owned, current ?? undefined);
        try {
            const bytes = await readFileBytes(target, current, 'STAGED_FILE_CHANGED');
            if (!matches(bytes)) {
                (0, archiveTrace_1.trace)('STAGED_VERIFY', { bytesMatch: false, result: 'STAGED_CONTENT_MISMATCH' }, target);
                throw new ArchiveDataError('STAGED_CONTENT_MISMATCH');
            }
            if (!sameIdentity(parent, await checkedDirectory((0, node_path_1.dirname)(target))))
                throw new ArchiveDataError('STAGED_FILE_CHANGED');
            return current;
        }
        catch (error) {
            if (errno(error) === 'ENOENT')
                throw new ArchiveDataError('STAGED_FILE_CHANGED');
            if (!(error instanceof StagedCtimeChanged))
                throw error;
            if (attempt === stageRetryDelays.length)
                throw new ArchiveDataError('STAGED_METADATA_UNSTABLE');
            (0, archiveTrace_1.trace)('STAGED_VERIFY', { retry: attempt + 1 }, target);
            await (0, promises_2.setTimeout)(stageRetryDelays[attempt]);
        }
    }
}
async function saveStagedFile(root, rootIdentity, file, raw) {
    if (!sameIdentity(rootIdentity, await checkedDirectory(root)))
        throw new ArchiveDataError('STAGED_FILE_CHANGED');
    const target = conversationPath(root, file.rel);
    await (0, promises_1.mkdir)((0, node_path_1.dirname)(target), { recursive: true, mode: 0o700 });
    const parent = await checkedDirectory((0, node_path_1.dirname)(target));
    const handle = await (0, promises_1.open)(target, 'wx', 0o600);
    let written;
    try {
        await handle.writeFile(raw);
        const modified = new Date(file.mtimeMs);
        await handle.utimes(modified, modified);
        await handle.sync();
        // Pin the identity of the file we wrote before releasing the handle.
        written = await handle.stat();
    }
    finally {
        await handle.close();
    }
    if (!written.isFile() || written.nlink !== 1)
        throw new ArchiveDataError('STAGED_FILE_CHANGED');
    if (written.size !== raw.length)
        throw new ArchiveDataError('STAGED_CONTENT_MISMATCH');
    const verified = await verifyStagedFile(target, written, parent, bytes => bytes.equals(raw));
    (0, archiveTrace_1.trace)('STAGED_COPY', { bytesMatch: true }, target);
    return { rel: file.rel, verified, parent, hash: digest(raw) };
}
async function verifyStagedSnapshot(root, rootIdentity, copied) {
    try {
        if (!sameIdentity(rootIdentity, await checkedDirectory(root)))
            throw new ArchiveDataError('STAGED_FILE_CHANGED');
        for (const file of copied) {
            const target = conversationPath(root, file.rel);
            file.verified = await verifyStagedFile(target, file.verified, file.parent, bytes => digest(bytes) === file.hash);
        }
    }
    catch (error) {
        (0, archiveTrace_1.trace)('STAGED_VERIFY', { result: archiveErrorCode(error) });
        throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
    }
}
async function promoteSnapshot(paths, staged, stageDirectory, backups, rootIdentity, source, copied) {
    const root = (0, node_path_1.join)(staged, 'conversations');
    for (let attempt = 0; attempt < 4; attempt++) {
        const name = snapshotName();
        const destination = (0, node_path_1.join)(paths.backups, name);
        if (!await maybeStat(destination)) {
            await verifyStagedSnapshot(root, rootIdentity, copied);
            await assertSourceUnchanged(paths.source, source.files, source.directories, source.hashes);
            try {
                if (!sameFiles(copied.map(file => fileStamp(file.rel, file.verified)), await scanConversations(root, false, undefined, 'STAGED_INVENTORY')) ||
                    !sameIdentity(rootIdentity, await checkedDirectory(root)) ||
                    !sameIdentity(stageDirectory, await checkedDirectory(staged)) ||
                    !sameIdentity(backups, await checkedArchive(paths))) {
                    throw new ArchiveDataError('STAGED_FILE_CHANGED');
                }
            }
            catch (error) {
                (0, archiveTrace_1.trace)('SNAPSHOT_PROMOTION', { result: archiveErrorCode(error) });
                throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
            }
            try {
                // Historical copies contain the conversations directory and cannot be replaced by directory rename.
                if (!await maybeStat(destination)) {
                    await (0, promises_1.rename)(staged, destination);
                    (0, archiveTrace_1.trace)('SNAPSHOT_PROMOTION', { result: 'OK', staging: 'published' });
                    return name;
                }
            }
            catch (error) {
                if (!await maybeStat(destination))
                    throw error;
            }
        }
        if (attempt < 3)
            await (0, promises_2.setTimeout)(1000 - Date.now() % 1000 + 5);
    }
    throw new ArchiveDataError('SNAPSHOT_TIME_COLLISION');
}
function pinSource(source, observation, pins) {
    for (const [directory, current] of observation.directories) {
        const before = pins.directories.get(directory);
        if (before && (!sameIdentity(before, current) || before.mode !== current.mode)) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_DIRECTORY_CHECK', directory, ['directory', ...(0, archiveTrace_1.stampChanges)(before, current)], before, current);
        }
        pins.directories.set(directory, current);
    }
    for (const current of observation.files) {
        const before = pins.files.get(current.rel);
        if (before && (before.dev !== current.dev || before.ino !== current.ino || before.mode !== current.mode || before.nlink !== current.nlink || before.birthtimeMs !== current.birthtimeMs)) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_SCAN_INITIAL', conversationPath(source, current.rel), (0, archiveTrace_1.stampChanges)(before, current), before, current);
        }
        pins.files.set(current.rel, current);
    }
}
async function saveSnapshot(paths, backups, pins) {
    if (!sameIdentity(backups, await checkedArchive(paths)))
        throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
    try {
        const current = await checkedDirectory(paths.source);
        if (pins.source && !sameIdentity(pins.source, current)) {
            throw changedSource('SOURCE_CHANGED_DURING_READ', 'SOURCE_DIRECTORY_CHECK', paths.source, ['directory', 'identity', 'replacement'], pins.source, current);
        }
        pins.source ??= current;
    }
    catch (error) {
        if (error instanceof ArchiveDataError)
            throw error;
        (0, archiveTrace_1.trace)('SOURCE_SCAN_INITIAL', { result: archiveErrorCode(error) }, paths.source);
        throw new ArchiveDataError('SOURCE_UNAVAILABLE', ['EBUSY', 'EACCES', 'EPERM'].includes(errno(error) ?? ''));
    }
    const source = await observeSource(paths.source);
    const root = source.directories.get(paths.source);
    if (!root || !sameIdentity(pins.source, root))
        throw new ArchiveDataError('UNSAFE_PATH');
    pinSource(paths.source, source, pins);
    const { files, directories, hashes } = source;
    const latest = await newestSnapshot(paths);
    if (latest) {
        const previous = await scanConversations(latest.root, true);
        if (await identicalFiles(paths.source, source, latest, previous)) {
            await assertSourceUnchanged(paths.source, files, directories, hashes);
            const now = await newestSnapshot(paths);
            if (now?.name !== latest.name || now.stamp !== latest.stamp || !sameFiles(previous, await scanConversations(latest.root, true))) {
                (0, archiveTrace_1.trace)('ARCHIVE_COMPARE', { result: 'ARCHIVE_CHANGED_DURING_READ' });
                throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
            }
            if (!sameIdentity(backups, await checkedArchive(paths)))
                throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
            return { state: 'identical', snapshot: latest.name, files: files.length };
        }
    }
    await checkSpace(paths.backups, files);
    if (!sameIdentity(backups, await checkedArchive(paths)))
        throw new ArchiveDataError('ARCHIVE_CHANGED_DURING_READ');
    const staged = await (0, promises_1.mkdtemp)((0, node_path_1.join)(paths.backups, '.pending-'));
    (0, archiveTrace_1.trace)('STAGED_COPY', { staging: 'created' });
    let stageDirectory;
    let promoted = false;
    try {
        stageDirectory = await checkedDirectory(staged);
        const root = (0, node_path_1.join)(staged, 'conversations');
        await (0, promises_1.mkdir)(root, { mode: 0o700 });
        const rootIdentity = await checkedDirectory(root);
        const copied = [];
        for (const file of files) {
            const raw = await readObservedSource(paths.source, file, source);
            parseConversation(raw);
            try {
                copied.push(await saveStagedFile(root, rootIdentity, file, raw));
            }
            catch (error) {
                (0, archiveTrace_1.trace)('STAGED_COPY', { result: archiveErrorCode(error) });
                throw error;
            }
            hashes.set(file.rel, copied[copied.length - 1].hash);
        }
        const snapshot = await promoteSnapshot(paths, staged, stageDirectory, backups, rootIdentity, source, copied);
        promoted = true;
        return { state: 'created', snapshot, files: files.length };
    }
    finally {
        if (!promoted) {
            // Remove only our own staging after revalidating its directory and the archive.
            let removed = false;
            await checkedDirectory(paths.backups).then(async (stat) => {
                if (stageDirectory && sameIdentity(backups, stat) && sameIdentity(stageDirectory, await checkedDirectory(staged))) {
                    await (0, promises_1.rm)(staged, { recursive: true, force: true });
                    removed = true;
                }
            }).catch(() => { });
            (0, archiveTrace_1.trace)('STAGED_CLEANUP', { staging: removed ? 'removed' : 'unconfirmed' });
            if (!removed)
                throw new ArchiveDataError('BACKUP_FINAL_VERIFICATION_FAILED');
        }
    }
}
async function saveManualBackup(paths, report) {
    return await (0, archiveTrace_1.traceOperation)('backup', report, async () => {
        try {
            await protectDestination(paths.archive, paths.archive);
            const result = await withBackupLock(paths, async (backups) => {
                const pins = { files: new Map(), directories: new Map() };
                const started = performance.now();
                const waits = [80, 240];
                for (let attempt = 0;; attempt++) {
                    (0, archiveTrace_1.traceAttempt)(attempt + 1);
                    try {
                        return await saveSnapshot(paths, backups, pins);
                    }
                    catch (error) {
                        if (!(error instanceof ArchiveDataError && error.retrySource) || attempt >= waits.length ||
                            performance.now() - started + waits[attempt] > 5000)
                            throw error;
                        (0, archiveTrace_1.trace)('RETRY', { retry: attempt + 1, result: error.code });
                        await (0, promises_2.setTimeout)(waits[attempt]);
                        if (performance.now() - started > 5000)
                            throw error;
                    }
                }
            });
            (0, archiveTrace_1.trace)('RESULT', { result: result.state, files: result.files });
            return result;
        }
        catch (error) {
            (0, archiveTrace_1.trace)('RESULT', { result: archiveErrorCode(error) });
            throw error;
        }
    });
}
async function diskUsage(paths, snapshotBytes, latestBytes, snapshotAllocatedBytes, full) {
    await checkedArchive(paths);
    let indexBytes = 0;
    let readerBytes = 0;
    let otherBytes = 0;
    let allocatedBytes = full ? 0 : snapshotAllocatedBytes ?? (snapshotBytes === 0 ? 0 : null);
    if (full) {
        snapshotBytes = 0;
        latestBytes = 0;
    }
    // Raw snapshot sizes come from the index. Account for other archive files without walking every historical copy.
    const visit = async (directory) => {
        await checkedDirectory(directory);
        for (const entry of await (0, promises_1.readdir)(directory, { withFileTypes: true })) {
            if (entry.isSymbolicLink())
                continue;
            const path = (0, node_path_1.join)(directory, entry.name);
            if (!full && samePath(path, paths.backups))
                continue;
            if (entry.isDirectory()) {
                await visit(path);
                continue;
            }
            if (!entry.isFile())
                continue;
            const stat = await maybeStat(path);
            if (!stat?.isFile() || stat.isSymbolicLink())
                continue;
            if (contains(paths.backups, path)) {
                const [snapshot, part, ...parts] = (0, node_path_1.relative)(paths.backups, path).split(node_path_1.sep);
                if (snapshot === full?.latest)
                    latestBytes += stat.size;
                if (SNAPSHOT.test(snapshot) && part === 'conversations' && parts.length && CONVERSATION.test(entry.name))
                    snapshotBytes += stat.size;
                else
                    otherBytes += stat.size;
            }
            else if (/^kc-index-v1\.sqlite(?:$|[-.])/i.test(entry.name))
                indexBytes += stat.size;
            else if (/^Knowledge-Capsule(?:-.*)?\.html$/i.test(entry.name))
                readerBytes += stat.size;
            else
                otherBytes += stat.size;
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
//# sourceMappingURL=archive.js.map