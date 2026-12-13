// SPDX-License-Identifier: GPL-3.0-or-later
import { createHash, randomUUID } from 'node:crypto';
import { constants, type Stats } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import type { UserMetadata } from './libraryTypes';

export const METADATA_FILE = 'kc-reader-metadata-v1.json';
const FORMAT = 'kapsula-wiedzy-10';
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_RECORDS = 100_000;
const FIELDS = ['customTitle', 'note', 'favorite', 'hidden', 'marks', 'category'] as const;
const CLAIM_NAME = /^\.kc-reader-metadata-claim-([1-9]\d{0,9})-([a-f0-9-]{36})$/;
const PREF_VALUES: Record<string, readonly string[]> = {
  'kw-language': ['en', 'pl'],
  'kw-theme': ['', 'light', 'navy', 'amoled'],
  'kw-reading-size': ['14', '16', '18', '20'],
  'kw-print-size': ['6', '8', '10', '12', '14'],
  'kw-ui-scale': ['80', '90', '100', '110', '125', '150'],
  'kw-formatChat': ['txt', 'md'],
  'kw-formatArchive': ['txt', 'md'],
};
const LAST_CHAT = 'kapsula-wiedzy-last-chat';
const POSITIONS = 'kw-reading-positions-v1';
const WIDTH = 'kw-sidebar-width';
const PREF_ALIASES: Record<string, string> = {
  language: 'kw-language', theme: 'kw-theme', readingSize: 'kw-reading-size', printSize: 'kw-print-size',
  uiScale: 'kw-ui-scale', sidebarWidth: WIDTH, formatChat: 'kw-formatChat', formatArchive: 'kw-formatArchive',
  readingPositions: POSITIONS, lastChat: LAST_CHAT,
};

type Annotation = UserMetadata & { category?: string };
type Pending = { kind: 'legacy' | 'entity'; id: string; metadata: Annotation };
type Resolver = (legacyId: string) => string[];
type Data = { format: typeof FORMAT; metadata: Record<string, Annotation>; unresolved: Pending[]; preferences: Record<string, string> };
type SharedState = { root: Stats; stamp: Stats | null; data: Data; tail: Promise<void> };
const states = new Map<string, SharedState>();

export class MetadataError extends Error {
  constructor(readonly code: 'INVALID_METADATA' | 'METADATA_TOO_LARGE' | 'METADATA_UNSAFE_PATH' | 'METADATA_CHANGED' | 'METADATA_BUSY' | 'METADATA_CORRUPT') {
    super(code);
    this.name = 'MetadataError';
  }
}

function empty(): Data {
  return { format: FORMAT, metadata: {}, unresolved: [], preferences: {} };
}

const own = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
const entityId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9._~-]{1,220}$/.test(id) && !own(Object.prototype, id) && id !== 'prototype';
const legacyId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 1024 && !/[\x00-\x1f\x7f]/.test(id);
const natural = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';
const invalid = (): never => { throw new MetadataError('INVALID_METADATA'); };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return invalid();
  return value as Record<string, unknown>;
}

function boundedText(value: unknown, length: number): string {
  if (typeof value !== 'string' || value.length > length) return invalid();
  return value;
}

function marks(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length > 1000) return invalid();
  return value.map(entry => {
    const { mi, start, text, color, before = '', after = '', version, rawVersion } = record(entry);
    if (!natural(mi) || !natural(start) || !text || typeof color !== 'string' || !['yellow', 'mint', 'pink'].includes(color)) return invalid();
    for (const key of [version,rawVersion]) if (key!==undefined && (typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))) return invalid();
    return { mi, start, text: boundedText(text, 20_000), color, before: boundedText(before, 40),
      after: boundedText(after, 40), ...(version ? {version} : {}), ...(rawVersion ? {rawVersion} : {}) };
  });
}

function annotation(value: unknown, patch = false): Annotation {
  const entry = record(value);
  if (patch && Object.keys(entry).some(key => !FIELDS.some(field => field === key))) return invalid();
  const result: Annotation = {};
  if (own(entry, 'customTitle')) result.customTitle = boundedText(entry.customTitle, 200);
  if (own(entry, 'note')) result.note = boundedText(entry.note, 50_000);
  if (own(entry, 'category')) result.category = boundedText(entry.category, 80);
  if (own(entry, 'marks')) result.marks = marks(entry.marks);
  for (const field of ['favorite', 'hidden'] as const) {
    if (!own(entry, field)) continue;
    if (typeof entry[field] !== 'boolean') return invalid();
    result[field] = entry[field];
  }
  return result;
}

function preferenceKey(key: unknown): string | undefined {
  if (typeof key !== 'string') return;
  if (own(PREF_VALUES, key) || key === WIDTH || key === POSITIONS || key === LAST_CHAT) return key;
  return own(PREF_ALIASES, key) ? PREF_ALIASES[key] : undefined;
}

function preferenceValue(key: string, value: unknown): string {
  if (key === POSITIONS) {
    let parsed = value;
    if (typeof value === 'string') {
      try { parsed = JSON.parse(boundedText(value, 2_000_000)); }
      catch { return invalid(); }
    }
    const positions = Object.entries(record(parsed));
    if (positions.length > 20_000) return invalid();
    for (const [id, offset] of positions) {
      if (!legacyId(id) || typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0 || offset > Number.MAX_SAFE_INTEGER) return invalid();
    }
    return boundedText(JSON.stringify(Object.fromEntries(positions)), 2_000_000);
  }
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : boundedText(value, 1024);
  if (key === LAST_CHAT && (text === '' || legacyId(text))) return text;
  if (key === WIDTH && /^\d{3}$/.test(text) && Number(text) >= 220 && Number(text) <= 600) return text;
  if (own(PREF_VALUES, key) && PREF_VALUES[key].includes(text)) return text;
  return invalid();
}

function readPreferences(value: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (value === undefined) return result;
  const input = record(value);
  for (const [key, val] of Object.entries(input)) {
    const canonical = preferenceKey(key);
    if (canonical && (canonical === key || !own(input, canonical))) result[canonical] = preferenceValue(canonical, val);
  }
  return result;
}

function parseData(payload: unknown, disk = false): Data {
  const input = record(payload);
  const old = input.format === 'kapsula-wiedzy-1';
  if ((disk && input.format !== FORMAT) || (!old && input.format !== FORMAT && input.format !== 'kapsula-wiedzy-2')) return invalid();
  const entries = Object.entries(record(input.metadata));
  if (entries.length > MAX_RECORDS) throw new MetadataError('METADATA_TOO_LARGE');
  const result = empty();
  for (const [id, value] of entries) {
    if (!(old ? legacyId(id) : entityId(id))) return invalid();
    const metadata = annotation(value);
    if (!Object.keys(metadata).length) continue;
    if (old) result.unresolved.push({ kind: 'legacy', id, metadata });
    else result.metadata[id] = metadata;
  }
  if (!old && input.unresolved !== undefined) {
    if (!Array.isArray(input.unresolved)) return invalid();
    if (input.unresolved.length > MAX_RECORDS) throw new MetadataError('METADATA_TOO_LARGE');
    for (const item of input.unresolved) {
      const { kind, id, metadata } = record(item);
      if (kind === 'legacy' && legacyId(id)) result.unresolved.push({ kind, id, metadata: annotation(metadata) });
      else if (kind === 'entity' && entityId(id)) result.unresolved.push({ kind, id, metadata: annotation(metadata) });
      else return invalid();
    }
  }
  result.preferences = readPreferences(input.preferences);
  return result;
}

const pendingKey = ({ kind, id, metadata }: Pending) => JSON.stringify([kind, id, metadata]);
const conflictKey = (entry: Pending) => createHash('sha256').update(pendingKey(entry)).digest('hex');
const targetsFor = (entry: Pending, resolveLegacy: Resolver) => entry.kind === 'entity' ? [entry.id]
  : [...new Set(resolveLegacy(entry.id))].filter(entityId);

function applyPending(data: Data, resolveLegacy: Resolver): void {
  const groups = new Map<string, Pending[]>();
  const targets = new Map<string, string | undefined>();
  for (const entry of data.unresolved) {
    if (entry.kind === 'legacy' && !targets.has(entry.id)) {
      const matches = [...new Set(resolveLegacy(entry.id))];
      targets.set(entry.id, matches.length === 1 && entityId(matches[0]) ? matches[0] : undefined);
    }
    const target = entry.kind === 'entity' ? entry.id : targets.get(entry.id);
    if (!target) continue;
    const group = groups.get(target) ?? [];
    group.push(entry);
    groups.set(target, group);
  }
  const applied = new Set<Pending>();
  for (const [target, group] of groups) {
    const current = { ...data.metadata[target] };
    for (const field of FIELDS) {
      if (own(current, field)) continue;
      const values = group.map(entry => entry.metadata[field]).filter(value => value !== undefined);
      if (values.length && values.every(value => isDeepStrictEqual(value, values[0]))) Object.assign(current, { [field]: values[0] });
    }
    if (Object.keys(current).length) data.metadata[target] = current;
    for (const entry of group) {
      if (FIELDS.every(field => !own(entry.metadata, field) || isDeepStrictEqual(entry.metadata[field], current[field]))) applied.add(entry);
    }
  }
  data.unresolved = data.unresolved.filter(entry => !applied.has(entry));
}

function sameFile(a: Stats, b: Stats): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

function sameVersion(a: Stats | null, b: Stats | null): boolean {
  return a === null || b === null ? a === b : sameFile(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}

async function rootStat(root: string): Promise<Stats> {
  const stat = await lstat(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || relative(root, await realpath(root)) !== '') throw new MetadataError('METADATA_UNSAFE_PATH');
  return stat;
}

async function fileStat(file: string): Promise<Stats | null> {
  let stat: Stats;
  try { stat = await lstat(file); }
  catch (error) { if (missing(error)) return null; throw error; }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new MetadataError('METADATA_UNSAFE_PATH');
  if (stat.size > MAX_FILE_BYTES) throw new MetadataError('METADATA_TOO_LARGE');
  if (relative(file, await realpath(file)) !== '') throw new MetadataError('METADATA_UNSAFE_PATH');
  return stat;
}

async function readFile(file: string, stamp: Stats): Promise<Data> {
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const before = await handle.stat();
    if (!before.isFile() || before.nlink !== 1 || !sameVersion(stamp, before)) throw new MetadataError('METADATA_CHANGED');
    const buffer = Buffer.alloc(stamp.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stamp.size || !sameVersion(stamp, await handle.stat()) || !sameVersion(stamp, await fileStat(file))) throw new MetadataError('METADATA_CHANGED');
    try { return parseData(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset))), true); }
    catch { throw new MetadataError('METADATA_CORRUPT'); }
  } finally { await handle.close(); }
}

async function claimNames(root: string): Promise<string[]> {
  return (await readdir(root)).filter(name => CLAIM_NAME.test(name));
}

function processExists(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
}

async function claimTicket(root: string, name: string): Promise<number | null> {
  const pid = Number(CLAIM_NAME.exec(name)?.[1]);
  if (pid > 0x7fffffff || !processExists(pid)) return null;
  const path = join(root, name);
  try {
    const stat = await lstat(path);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new MetadataError('METADATA_UNSAFE_PATH');
    const tickets = await readdir(path);
    if (!tickets.length) return 0;
    const ticket = Number(tickets[0]);
    if (tickets.length !== 1 || !natural(ticket) || ticket === 0 || String(ticket) !== tickets[0]) throw new MetadataError('METADATA_CHANGED');
    return ticket;
  } catch (error) { if (missing(error)) return null; throw error; }
}

// Directory publication supplies the choosing flag for the bakery lock. Claim
// names carry the PID so a dead writer never blocks reopening the metadata.
async function withWriter<T>(root: string, operation: () => Promise<T>): Promise<T> {
  const name = `.kc-reader-metadata-claim-${process.pid}-${randomUUID()}`;
  const claim = join(root, name);
  await mkdir(claim, { mode: 0o700 });
  let ticketPath: string | undefined;
  try {
    let ticket = 1;
    for (const contender of await claimNames(root)) {
      if (contender !== name) ticket = Math.max(ticket, (await claimTicket(root, contender) ?? 0) + 1);
    }
    if (!Number.isSafeInteger(ticket)) throw new MetadataError('METADATA_BUSY');
    ticketPath = join(claim, String(ticket));
    await mkdir(ticketPath);
    const deadline = performance.now() + 10_000;
    for (const contender of await claimNames(root)) {
      if (contender === name) continue;
      for (;;) {
        const peer = await claimTicket(root, contender);
        if (peer === null || peer > ticket || (peer === ticket && contender > name)) break;
        if (performance.now() >= deadline) throw new MetadataError('METADATA_BUSY');
        await delay(12);
      }
    }
    return await operation();
  } finally {
    if (ticketPath) await rmdir(ticketPath).catch(() => undefined);
    await rmdir(claim).catch(() => undefined);
  }
}

export class MetadataStore {
  private readonly file: string;

  private constructor(private readonly archive: string, private readonly state: SharedState) {
    this.file = join(archive, METADATA_FILE);
  }

  static async open(archive: string): Promise<MetadataStore> {
    if (!isAbsolute(archive) || (process.platform === 'win32' && !/^[A-Za-z]:[\\/]/.test(archive))) throw new MetadataError('METADATA_UNSAFE_PATH');
    const path = resolve(archive);
    const root = await rootStat(path);
    const key = process.platform === 'win32' ? path.toLowerCase() : path;
    let state = states.get(key);
    if (!state || !sameFile(state.root, root)) {
      state = { root, stamp: null, data: empty(), tail: Promise.resolve() };
      states.set(key, state);
    }
    const store = new MetadataStore(path, state);
    await store.enqueue(() => store.reload());
    return store;
  }

  snapshot(): { metadata: Record<string, UserMetadata>; legacyCount: number; preferences: Record<string, string> } {
    const { metadata, unresolved, preferences } = this.state.data;
    return { metadata: structuredClone(metadata), legacyCount: unresolved.length, preferences: { ...preferences } };
  }

  exportData(): Data {
    return structuredClone(this.state.data);
  }

  async patch(id: string, payload: unknown, expected?: unknown): Promise<Annotation> {
    if (!entityId(id)) return invalid();
    const data = annotation(payload, true);
    const before = expected === undefined ? undefined : record(expected);
    const keys = FIELDS.filter(field => own(data, field));
    if (!keys.length || before && keys.some(key => !own(before, key))) return invalid();
    return this.update(next => {
      const current = next.metadata[id] || {};
      if (before && keys.some(key => !isDeepStrictEqual(before[key], current[key] ?? null))) {
        throw new MetadataError('METADATA_CHANGED');
      }
      const updated = { ...current, ...data };
      next.metadata[id] = updated;
      return structuredClone(updated);
    });
  }

  async preferences(key: unknown, value: unknown): Promise<void> {
    const canonical = preferenceKey(key);
    if (!canonical) return invalid();
    const data = preferenceValue(canonical, value);
    return this.update(next => { next.preferences[canonical] = data; });
  }

  async import(payload: unknown, resolveLegacy: Resolver): Promise<{ imported: number; unresolved: number }> {
    const incoming = parseData(payload);
    const imported = new Map<string, Pending>();
    for (const [id, metadata] of Object.entries(incoming.metadata)) {
      const entry: Pending = { kind: 'entity', id, metadata };
      imported.set(pendingKey(entry), entry);
    }
    for (const entry of incoming.unresolved) imported.set(pendingKey(entry), entry);
    return this.update(next => {
      // An export records the chosen values separately from conflicts. Preserve
      // those choices when restoring in another archive, after local edits.
      for (const [id, metadata] of Object.entries(incoming.metadata)) {
        next.metadata[id] = { ...metadata, ...next.metadata[id] };
      }
      const pending = new Map(next.unresolved.map(entry => [pendingKey(entry), entry]));
      for (const [key, entry] of imported) pending.set(key, entry);
      next.unresolved = [...pending.values()];
      for (const key of Object.keys(incoming.preferences)) {
        if (!own(next.preferences, key)) next.preferences[key] = incoming.preferences[key];
      }
      applyPending(next, resolveLegacy);
      const retained = new Set(next.unresolved.map(pendingKey));
      return { imported: [...imported.keys()].filter(key => !retained.has(key)).length, unresolved: retained.size };
    });
  }

  async reconcile(resolveLegacy: Resolver): Promise<void> {
    if (!this.state.data.unresolved.length) return;
    await this.update(next => applyPending(next, resolveLegacy));
  }

  conflicts(resolveLegacy: Resolver, page: number) {
    const {unresolved, metadata} = this.state.data;
    const size = 10;
    return {
      total: unresolved.length, size, page,
      entries: unresolved.slice((page-1)*size, page*size).map(entry => ({
        key: conflictKey(entry), incoming: structuredClone(entry.metadata),
        targets: targetsFor(entry, resolveLegacy).map(id => ({id, current: structuredClone(metadata[id] || {})})),
      })),
    };
  }

  async resolveConflict(key: unknown, id: unknown, choice: unknown, resolveLegacy: Resolver): Promise<void> {
    if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key) || !entityId(id) ||
        (choice !== 'keep' && choice !== 'use' && choice !== 'merge')) return invalid();
    await this.update(next => {
      const index = next.unresolved.findIndex(entry => conflictKey(entry) === key);
      const incoming = next.unresolved[index];
      if (!incoming || !targetsFor(incoming, resolveLegacy).includes(id)) return invalid();
      const current = next.metadata[id] || {};
      if (choice === 'use') next.metadata[id] = {...current, ...incoming.metadata};
      else if (choice === 'merge') {
        const note = [...new Set([current.note, incoming.metadata.note].filter(Boolean))].join('\n\n');
        const joinedMarks = [...new Map([...(current.marks || []), ...(incoming.metadata.marks || [])]
          .map(mark => [JSON.stringify(mark), mark])).values()];
        next.metadata[id] = annotation({...incoming.metadata, ...current, note, marks: joinedMarks});
      } else next.metadata[id] = {...incoming.metadata, ...current};
      next.unresolved.splice(index, 1);
    });
  }

  async refresh(): Promise<void> {
    await this.enqueue(() => this.reload());
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.state.tail.then(operation);
    this.state.tail = result.then(() => undefined, () => undefined);
    return result;
  }

  private async assertRoot(): Promise<void> {
    if (!sameFile(this.state.root, await rootStat(this.archive))) throw new MetadataError('METADATA_CHANGED');
  }

  private async reload(): Promise<void> {
    await this.assertRoot();
    for (let attempt = 0; ; attempt++) {
      try {
        const stamp = await fileStat(this.file);
        if (sameVersion(this.state.stamp, stamp)) return;
        this.state.data = stamp ? await readFile(this.file, stamp) : empty();
        this.state.stamp = stamp;
        return;
      } catch (error) {
        if (attempt === 2 || (!(error instanceof MetadataError && error.code === 'METADATA_CHANGED') && !missing(error))) throw error;
      }
    }
  }

  private update<T>(change: (next: Data) => T): Promise<T> {
    return this.enqueue(async () => {
      await this.assertRoot();
      return withWriter(this.archive, async () => {
        await this.reload();
        const previous = this.state.data;
        const next: Data = { format: FORMAT, metadata: { ...previous.metadata }, unresolved: [...previous.unresolved], preferences: { ...previous.preferences } };
        const result = change(next);
        if (isDeepStrictEqual(next, previous)) return result;
        await this.commit(next);
        return result;
      });
    });
  }

  private async commit(next: Data): Promise<void> {
    const serialized = JSON.stringify(next);
    if (Object.keys(next.metadata).length > MAX_RECORDS || next.unresolved.length > MAX_RECORDS || Buffer.byteLength(serialized) > MAX_FILE_BYTES) throw new MetadataError('METADATA_TOO_LARGE');
    const temporary = join(this.archive, `.kc-reader-metadata-${randomUUID()}.tmp`);
    const handle = await open(temporary, 'wx', 0o600);
    try {
      try {
        await handle.writeFile(serialized, 'utf8');
        await handle.sync();
      } finally { await handle.close(); }
      await this.assertRoot();
      if (!sameVersion(this.state.stamp, await fileStat(this.file))) throw new MetadataError('METADATA_CHANGED');
      await rename(temporary, this.file);
      this.state.data = next;
      this.state.stamp = await fileStat(this.file);
    } finally { await unlink(temporary).catch(() => undefined); }
  }
}
