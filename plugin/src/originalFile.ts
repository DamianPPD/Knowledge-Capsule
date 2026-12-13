// SPDX-License-Identifier: GPL-3.0-or-later
import type { Stats } from 'node:fs';
import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';

function sameFile(a: Stats, b: Stats) {
 return a.dev === b.dev && a.ino === b.ino && a.birthtimeMs === b.birthtimeMs && a.mode === b.mode && a.nlink === b.nlink;
}

export async function verifiedConversation<T>(root: string, rel: string, verify: () => Promise<T>) {
 const parts = rel.split('/');
 if (!isAbsolute(root) || !/\.conversation\.json$/i.test(rel) ||
     parts.some(part => !part || part === '.' || part === '..' || /[\\:\x00-\x1f\x7f]/.test(part)) ||
     (process.platform === 'win32' && parts.some(part => /[<>?"|*]|[. ]$/.test(part)))) {
  throw new Error('UNSAFE_PATH');
 }
 const chain = [root];
 for (const part of parts) chain.push(join(chain[chain.length-1], part));
 const file = chain[chain.length-1];
 const statPath = async (target: string, last: boolean) => {
  const info = await lstat(target);
  if (info.isSymbolicLink() || relative(target, await realpath(target)) !== '' ||
      (last ? !info.isFile() || info.nlink !== 1 : !info.isDirectory())) throw new Error('UNSAFE_PATH');
  return info;
 };
 const before: Stats[] = [];
 for (const target of chain) before.push(await statPath(target, target===file));
 const result=await verify();
 for (const [index,target] of chain.entries()) {
  const after = await statPath(target, target===file);
  const old = before[index];
  if (!sameFile(after,old) || target === file &&
      (after.size !== old.size || after.mtimeMs !== old.mtimeMs || after.ctimeMs !== old.ctimeMs)) throw new Error('FILE_CHANGED');
 }
 return {file,result};
}

export async function verifiedConversationPath(root: string, rel: string, verify: () => Promise<void>) {
 return (await verifiedConversation(root,rel,verify)).file;
}
