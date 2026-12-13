// SPDX-License-Identifier: GPL-3.0-or-later
import { createHash } from 'node:crypto';

const nativeName = /^(?:\d{13}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-hjkmnp-tv-z]{26})\.conversation\.json$/i;
const explicitId = /^(?:\d{13}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-hjkmnp-tv-z]{26})$/i;
const conversationId = /^(?=.{8,128}$)[a-z0-9][a-z0-9_.:-]*$/i;

export function digest(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export function searchText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/\0/g, '\uFFFD');
}

function date(value: unknown): number {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d{1,15}$/.test(value))) return 0;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 8_640_000_000_000_000 ? number : 0;
}

function displayName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 10_000;
}

// Only the confirmed top-level LM Studio fields in this list can be omitted.
// A field with an unexpected type survives unchanged, as do all nested objects.
function presentationField(key: string, value: unknown, chosenId: string): boolean {
  if (key === chosenId) return true;
  switch (key) {
    case 'name': return displayName(value);
    case 'createdAt':
    case 'userLastMessagedAt':
    case 'assistantLastMessagedAt': return value === null || !!date(value);
    case 'pinned': return typeof value === 'boolean';
    case 'tokenCount': return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    case 'lastUsedModel': return typeof value === 'string' || value === null;
    default: return false;
  }
}

function canonical(value: unknown, strings: string[], shape: { keys: number }): string {
  if (typeof value === 'string') strings.push(value);
  if (Array.isArray(value)) return '[' + value.map(entry => canonical(entry, strings, shape)).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    shape.keys += keys.length;
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonical(record[key], strings, shape)).join(',') + '}';
  }
  return JSON.stringify(value);
}

function decimalForm(source: string): string {
  const [mantissa, exponent = '0'] = source.toLowerCase().split('e');
  const [integer, fractional = ''] = mantissa.replace(/^-/,'').split('.');
  const digits = (integer + fractional).replace(/^0+/, '');
  if (!digits) return mantissa.startsWith('-') ? '-0' : '0';
  const coefficient = digits.replace(/0+$/, '');
  return `${mantissa.startsWith('-') ? '-' : ''}${coefficient}e${Number(exponent) - fractional.length + digits.length - coefficient.length}`;
}

// JSON.parse keeps the last occurrence of a repeated key and rounds numbers
// to IEEE 754. Give those inputs separate raw fingerprints if normalization
// would obscure a difference. Input was already validated as JSON by storage.
function projectionIsLossless(raw: Buffer, expectedKeys: number): boolean {
  let keys = 0;
  for (let index = 0; index < raw.length; index++) {
    const byte = raw[index];
    if (byte === 34) {
      let end = raw.indexOf(34, index + 1);
      while (end !== -1) {
        let escapes = 0;
        while (raw[end - escapes - 1] === 92) escapes++;
        if (escapes % 2 === 0) break;
        end = raw.indexOf(34, end + 1);
      }
      if (end === -1) return false;
      index = end;
      let after = end + 1;
      while (raw[after] === 32 || raw[after] === 9 || raw[after] === 10 || raw[after] === 13) after++;
      if (raw[after] === 58) keys++;
    } else if (byte === 45 || byte >= 48 && byte <= 57) {
      let end = index + 1;
      while (raw[end] >= 48 && raw[end] <= 57 || [43, 45, 46, 69, 101].includes(raw[end])) end++;
      const number = raw.toString('ascii', index, end);
      const parsed = Number(number);
      if (!Number.isFinite(parsed) || Object.is(parsed, -0) ||
          number !== String(parsed) && decimalForm(number) !== decimalForm(String(parsed))) return false;
      index = end - 1;
    }
  }
  return keys === expectedKeys;
}

const canonicalHash = (parts: string[]) => digest(JSON.stringify(parts));

function firstUserText(messages: unknown): string {
  if (!Array.isArray(messages)) return '';
  for (const message of messages.slice(0, 100)) {
    if (!message || typeof message !== 'object') continue;
    const versions = Array.isArray(message.versions) ? message.versions : [];
    const selected = versions[message.currentlySelected] ?? versions[0] ?? message;
    if (!selected || !['user', 'human'].includes(selected.role)) continue;
    const content = selected.content ?? selected.text;
    const text = typeof content === 'string' ? content : Array.isArray(content)
      ? content.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text.slice(0, 160)).slice(0, 4).join(' ')
      : '';
    const trimmed = text.slice(0, 360).replace(/[\s\p{Cc}]+/gu, ' ').trim();
    if (trimmed) return Array.from(trimmed).slice(0, 84).join('') + (Array.from(trimmed).length > 84 ? '…' : '');
  }
  return '';
}

export function identify(document: object, relativeFile: string, modified: number, raw: Buffer, rawHash: string) {
  const data = document as Record<string, unknown>;
  const normalizedPath = relativeFile.replace(/\\/g, '/');
  const file = normalizedPath.split('/').pop() || normalizedPath;
  const knownShape = Array.isArray(data.messages);
  const chosenId = knownShape && typeof data.conversationId === 'string' && conversationId.test(data.conversationId)
    ? 'conversationId' : knownShape && typeof data.id === 'string' && explicitId.test(data.id) ? 'id' : '';
  const created = date(data.createdAt);
  const legacy = typeof data.createdAt === 'string' && data.createdAt || typeof data.createdAt === 'number' && data.createdAt
    ? String(data.createdAt) : file;
  const title = displayName(data.name) && data.name.trim() || displayName(data.title) && data.title.trim() || firstUserText(data.messages);
  const updated = Math.max(date(data.userLastMessagedAt), date(data.assistantLastMessagedAt), created) || Math.floor(modified);
  const body: Record<string, unknown> = Object.create(null);
  const strings: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (!knownShape || !presentationField(key, value, chosenId)) body[key] = value;
  }
  const shape = { keys: Object.keys(data).length - Object.keys(body).length };
  let content = digest('raw:' + rawHash);
  try {
    const encoded = canonical(body, strings, shape);
    if (projectionIsLossless(raw, shape.keys)) content = digest('json:' + encoded);
  } catch (error) {
    // Very deeply nested JSON can exceed the JS call stack. Keep the whole raw
    // version distinct and searchable by its display metadata in this case.
    if (!(error instanceof RangeError)) throw error;
    strings.length = 0;
  }
  const explicit = chosenId ? String(data[chosenId]) : '';
  const entity = explicit
    ? canonicalHash(['explicit', explicitId.test(explicit) ? explicit.toLowerCase() : explicit])
    : knownShape && created && nativeName.test(file)
      ? canonicalHash(['native', normalizedPath.toLowerCase(), String(created)])
      : canonicalHash(['unverified', normalizedPath, content]);
  return { entity, explicit: Boolean(explicit), content, title, titleSearch: searchText(title), bodySearch: searchText(strings.join('\n')), updated, legacy };
}
