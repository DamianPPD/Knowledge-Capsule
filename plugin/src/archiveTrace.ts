// SPDX-License-Identifier: GPL-3.0-or-later
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';

type Stamp = { dev: number; ino: number; mode: number; nlink: number; size: number; mtimeMs: number; ctimeMs: number; atimeMs?: number; birthtimeMs?: number };
export type ArchiveEvent = {
 operation: 'backup' | 'diagnostic'; id: string; attempt: number; ms: number; stage: string;
 file?: string; changes?: string[]; before?: Record<string, number | string>; after?: Record<string, number | string>;
 bytesMatch?: boolean; listMatch?: boolean; files?: number; retry?: number; staging?: string; result?: string;
};
export type ArchiveReporter = (event: ArchiveEvent) => void;
type Context = { operation: ArchiveEvent['operation']; id: string; attempt: number; start: number; key: Buffer; report: ArchiveReporter };
const storage = new AsyncLocalStorage<Context>();
const fields = ['dev','ino','mode','nlink','size','mtimeMs','ctimeMs','birthtimeMs'] as const;

export function traceOperation<T>(operation: Context['operation'], report: ArchiveReporter | undefined, run: () => T): T {
 if (!report) return run();
 return storage.run({operation, id:randomUUID(), attempt:0, start:performance.now(), key:randomBytes(32), report}, run);
}
export function tracingDiagnostic() { return storage.getStore()?.operation === 'diagnostic'; }
export function traceAttempt(attempt: number) { const context = storage.getStore(); if (context) context.attempt = attempt; }
export function trace(stage: string, detail: Partial<ArchiveEvent> = {}, path?: string, before?: Stamp, after?: Stamp) {
 const context = storage.getStore();
 if (!context) return;
 const alias = (value: string) => createHmac('sha256',context.key).update(value).digest('hex').slice(0,20);
 const stamp = (stat: Stamp) => ({
  device:alias('device:'+stat.dev), identity:alias('identity:'+stat.dev+':'+stat.ino),
  mode:stat.mode, links:stat.nlink, size:stat.size, mtimeMs:stat.mtimeMs, ctimeMs:stat.ctimeMs,
  ...(stat.atimeMs === undefined ? {} : {atimeMs:stat.atimeMs}),
  ...(stat.birthtimeMs === undefined ? {} : {birthtimeMs:stat.birthtimeMs})
 });
 try {
  context.report({ ...detail, operation:context.operation, id:context.id, attempt:context.attempt,
   ms:Math.round(performance.now()-context.start), stage, ...(path === undefined ? {} : {file:alias('path:'+path)}),
   ...(before ? {before:stamp(before)} : {}), ...(after ? {after:stamp(after)} : {}) });
 } catch { /* Observers are separate from the archive transaction. */ }
}
export function stampChanges(before: Stamp, after: Stamp) {
 return fields.filter(field => before[field] !== after[field]).map(field => field === 'dev' || field === 'ino' ? 'identity' : field);
}
