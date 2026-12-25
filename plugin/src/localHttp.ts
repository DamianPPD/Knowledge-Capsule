// SPDX-License-Identifier: GPL-3.0-or-later
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { LOG_LABEL } from './version';

export class HttpError extends Error {
 constructor(readonly status: number, readonly code: string) { super(code); }
}

export function json(res: ServerResponse, status: number, value: object) {
 res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
 res.end(JSON.stringify(value));
}

export function html(res: ServerResponse, content: string, attachment?: string) {
 res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', ...(attachment ? {'Content-Disposition':`attachment; filename="${attachment}"`} : {})});
 res.end(content);
}

export async function readBytes(req: IncomingMessage, contentType: string, limit: number): Promise<Buffer> {
 if (req.headers['content-type'] !== contentType) throw new HttpError(415, 'INVALID_REQUEST');
 if (Number(req.headers['content-length'] || 0) > limit) {
  req.resume();
  throw new HttpError(413, 'REQUEST_TOO_LARGE');
 }
 const chunks: Buffer[] = [];
 let bytes = 0;
 for await (const chunk of req.iterator({destroyOnReturn:false})) {
  const part = Buffer.from(chunk);
  bytes += part.length;
  if (bytes > limit) { req.resume(); throw new HttpError(413, 'REQUEST_TOO_LARGE'); }
  chunks.push(part);
 }
 return Buffer.concat(chunks,bytes);
}

export async function readJson(req: IncomingMessage, limit = 32_768): Promise<Record<string, unknown>> {
 const raw = await readBytes(req, 'application/json', limit);
 let value: unknown;
 try { value = JSON.parse(raw.toString('utf8')); }
 catch { throw new HttpError(400, 'INVALID_REQUEST'); }
 if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'INVALID_REQUEST');
 return value as Record<string, unknown>;
}

export type LocalRequest = {req: IncomingMessage; res: ServerResponse; origin: string; route: string; query: URLSearchParams};

export async function startLocal(handler: (ctx: LocalRequest) => Promise<void>, safeCode: (error: unknown) => string, port=0) {
 const prefix = '/'+randomBytes(32).toString('hex')+'/';
 let origin = '';
 let host = '';
 const server: Server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  void (async () => {
   const target = req.url;
   if (!host || req.headers.host !== host || !target?.startsWith(prefix)) {
    json(res, 404, {ok:false, code:'NOT_AUTHORIZED'}); return;
   }
   const raw = target.slice(prefix.length);
   const split = raw.indexOf('?');
   const route = split === -1 ? raw : raw.slice(0, split);
   if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'NOT_AUTHORIZED');
   if (req.method === 'POST' && req.headers.origin !== origin) throw new HttpError(403, 'NOT_AUTHORIZED');
   if (route === 'download' && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') {
    throw new HttpError(403, 'NOT_AUTHORIZED');
   }
   if (req.method === 'POST' || route.startsWith('api/')) {
    const site = req.headers['sec-fetch-site'];
    if (req.headers['x-kc-request'] !== '1' || (site && site !== 'same-origin') ||
        (req.headers.origin && req.headers.origin !== origin)) throw new HttpError(403, 'NOT_AUTHORIZED');
   }
   await handler({req,res,origin,route,query:new URLSearchParams(split === -1 ? '' : raw.slice(split+1))});
  })().catch(error => {
   if (res.headersSent || res.destroyed) { res.end(); return; }
   const code = error instanceof HttpError ? error.code : safeCode(error);
   if (!(error instanceof HttpError)) console.error(LOG_LABEL, code);
   json(res, error instanceof HttpError ? error.status : 500, {ok:false,code});
  });
 });
 server.requestTimeout = 30_000;
 server.headersTimeout = 12_000;
 server.keepAliveTimeout = 2_000;
 server.maxConnections = 32;
 await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => { server.removeListener('error', reject); resolve(); });
 });
 const address = server.address();
 if (!address || typeof address === 'string') throw Error('LOCAL_SERVER_UNAVAILABLE');
 host = '127.0.0.1:'+address.port;
 origin = 'http://'+host;
 let closing: Promise<void> | undefined;
 function close() {
  closing ??= new Promise<void>(resolve => { server.close(() => resolve()); server.closeIdleConnections(); });
  return closing;
 }
 return {url:origin+prefix,origin,close};
}
