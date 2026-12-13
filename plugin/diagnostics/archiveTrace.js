"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.traceOperation = traceOperation;
exports.tracingDiagnostic = tracingDiagnostic;
exports.traceAttempt = traceAttempt;
exports.trace = trace;
exports.stampChanges = stampChanges;
// SPDX-License-Identifier: GPL-3.0-or-later
const node_async_hooks_1 = require("node:async_hooks");
const node_crypto_1 = require("node:crypto");
const storage = new node_async_hooks_1.AsyncLocalStorage();
const fields = ['dev', 'ino', 'mode', 'nlink', 'size', 'mtimeMs', 'ctimeMs', 'birthtimeMs'];
function traceOperation(operation, report, run) {
    if (!report)
        return run();
    return storage.run({ operation, id: (0, node_crypto_1.randomUUID)(), attempt: 0, start: performance.now(), key: (0, node_crypto_1.randomBytes)(32), report }, run);
}
function tracingDiagnostic() { return storage.getStore()?.operation === 'diagnostic'; }
function traceAttempt(attempt) { const context = storage.getStore(); if (context)
    context.attempt = attempt; }
function trace(stage, detail = {}, path, before, after) {
    const context = storage.getStore();
    if (!context)
        return;
    const alias = (value) => (0, node_crypto_1.createHmac)('sha256', context.key).update(value).digest('hex').slice(0, 20);
    const stamp = (stat) => ({
        device: alias('device:' + stat.dev), identity: alias('identity:' + stat.dev + ':' + stat.ino),
        mode: stat.mode, links: stat.nlink, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs,
        ...(stat.atimeMs === undefined ? {} : { atimeMs: stat.atimeMs }),
        ...(stat.birthtimeMs === undefined ? {} : { birthtimeMs: stat.birthtimeMs })
    });
    try {
        context.report({ ...detail, operation: context.operation, id: context.id, attempt: context.attempt,
            ms: Math.round(performance.now() - context.start), stage, ...(path === undefined ? {} : { file: alias('path:' + path) }),
            ...(before ? { before: stamp(before) } : {}), ...(after ? { after: stamp(after) } : {}) });
    }
    catch { /* Observers are separate from the archive transaction. */ }
}
function stampChanges(before, after) {
    return fields.filter(field => before[field] !== after[field]).map(field => field === 'dev' || field === 'ino' ? 'identity' : field);
}
//# sourceMappingURL=archiveTrace.js.map