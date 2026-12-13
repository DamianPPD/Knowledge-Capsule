// SPDX-License-Identifier: GPL-3.0-or-later
import { digest, identify, searchText } from './identity';
import type { ChatDetail, ChatSummary, ListQuery, UserMetadata } from './libraryTypes';

export const manualFileLimit = 8 * 1024 * 1024;
const memoryLimit = 128 * 1024 * 1024;
const entryLimit = 5000;
const pageSize = 50;
const historySize = 40;
const utf8 = new TextDecoder('utf-8', {fatal:true});
type Entry = { summary: ChatSummary; raw: Buffer; search: string };
type Search = Omit<ListQuery,'range'> & {range:'manual'};

function documentFrom(raw: Buffer) {
 const result: unknown = JSON.parse(utf8.decode(raw));
 if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('INVALID_JSON');
 return result;
}

export class ManualLibrary {
 private readonly entries = new Map<string,Entry>();
 private memory = 0;

 get size() { return this.entries.size; }
 clear() { this.entries.clear(); this.memory = 0; }

 add(raw: Buffer, name: string, modified: number, match: (name:string,legacy:string,content:string)=>string|undefined) {
  if (raw.length > manualFileLimit) return 'limited';
  if (!name || name.length > 255 || !/\.json$/i.test(name) || /[\\/\x00-\x1f\x7f]/.test(name)) return 'invalid';
  const id = 'kc-manual.' + digest(raw);
  if (this.entries.has(id)) return 'duplicate';
  let document: object;
  try { document = documentFrom(raw); } catch { return 'invalid'; }
  if (this.entries.size >= entryLimit || this.memory + raw.length > memoryLimit) return 'limited';
  const identity = identify(document,name,modified,raw,id.slice('kc-manual.'.length));
  const size = raw.length + identity.bodySearch.length * 2;
  if (this.memory + size > memoryLimit) return 'limited';
  const entityId = identity.explicit ? identity.entity : match(name,identity.legacy,identity.content) || digest(JSON.stringify(['manual',name.toLowerCase(),identity.legacy,identity.content]));
  const summary: ChatSummary = {
   id,entityId,contentKey:identity.content,rawHash:id.slice('kc-manual.'.length),title:identity.title,updated:identity.updated,
   snapshot:null,versionCount:1,sourceFile:name,backupStatus:'historical',legacyId:identity.legacy,manual:true,
  };
  this.entries.set(id,{summary,raw,search:identity.titleSearch+'\n'+identity.bodySearch});
  this.memory += size;
  return 'added';
 }

 private groups(query: Search, metadata: Record<string,UserMetadata>, focus?: string) {
  const needle = searchText(query.q || '');
  const newest = new Map<string,Entry>();
  const matches = new Map<string,Entry>();
  for (const item of this.entries.values()) {
   const {entityId,title,updated} = item.summary;
   const details = metadata[entityId];
   const previous = newest.get(entityId);
   if (!previous || previous.summary.updated < updated) newest.set(entityId,item);
   if (needle && (item.search.includes(needle) ||
       searchText(`${details?.customTitle || title}\n${details?.note || ''}\n${details?.category || ''}`).includes(needle))) {
    const found = matches.get(entityId);
    if (!found || found.summary.updated < updated) matches.set(entityId,item);
   }
  }
  const eligible = [...newest.values()].filter(item=>!needle || matches.has(item.summary.entityId));
  eligible.sort((a,b)=>Number(b.summary.entityId===focus)-Number(a.summary.entityId===focus) ||
   b.summary.updated-a.summary.updated || a.summary.id.localeCompare(b.summary.id));
  return {eligible,matches};
 }

 private distinct(items: Entry[]) {
  const content = new Set<string>();
  return items.filter(({summary})=>{
   if (content.has(summary.contentKey)) return false;
   content.add(summary.contentKey);
   return true;
  });
 }

 list(query: Search, metadata: Record<string,UserMetadata>) {
  const {eligible,matches} = this.groups(query,metadata,query.focus);
  const visible = eligible.filter(item=>!metadata[item.summary.entityId]?.hidden);
  const all = this.distinct(visible);
  const favorites = this.distinct(visible.filter(item=>metadata[item.summary.entityId]?.favorite));
  const hidden = this.distinct(eligible.filter(item=>metadata[item.summary.entityId]?.hidden));
  const rows = query.view==='hidden' ? hidden : query.view==='favorites' ? favorites : all;
  const position = query.focus ? rows.findIndex(item=>item.summary.entityId===query.focus) : -1;
  const page = position < 0 ? query.page || 1 : 1 + Math.floor(position/pageSize);
  const items = rows.slice((page-1)*pageSize,page*pageSize).map(({summary})=>{
   const matchVersion = matches.get(summary.entityId)?.summary.id;
   return {...summary,title:metadata[summary.entityId]?.customTitle || summary.title,
    ...(matchVersion && matchVersion!==summary.id ? {matchVersionId:matchVersion} : {})};
  });
  const global = query.q ? this.groups({...query,q:''},metadata).eligible : eligible;
  return {items,total:rows.length,page,pageSize,counts:{all:all.length,favorites:favorites.length,hidden:hidden.length},
   globalFlags:{favorites:this.distinct(global.filter(item=>metadata[item.summary.entityId]?.favorite && !metadata[item.summary.entityId]?.hidden)).length,
    hidden:this.distinct(global.filter(item=>metadata[item.summary.entityId]?.hidden)).length}};
 }

 detail(id: string, page = 1, grouped = false, content?: string): ChatDetail {
  const initial = this.entries.get(id);
  if (!initial) throw new Error('DETAIL_UNAVAILABLE');
  const originals = [...this.entries.values()].filter(item=>item.summary.entityId===initial.summary.entityId ||
    item.summary.contentKey===initial.summary.contentKey).sort((a,b)=>b.summary.updated-a.summary.updated);
  const selected = originals.find(item=>item.summary.entityId===initial.summary.entityId && item.summary.contentKey===content) ?? initial;
  const unique = grouped ? this.distinct([selected,...originals]) : originals;
  const versionPage = Math.min(page,Math.ceil(unique.length/historySize));
  const versions = unique.slice((versionPage-1)*historySize,versionPage*historySize).map(({summary})=>{
   if (!grouped) return summary;
   const copies=originals.filter(item=>item.summary.contentKey===summary.contentKey);
   return {...summary,copies:copies.length,titles:new Set(copies.map(item=>item.summary.title)).size,
    origins:new Set(copies.map(item=>item.summary.entityId)).size};
  });
  const item = {...selected.summary,versionCount:unique.length};
  return {item,document:documentFrom(selected.raw),versions,versionCount:unique.length,
   originalCount:originals.length,versionPage,versionPageSize:historySize,grouped};
 }

 exportRows(query: Search, metadata: Record<string,UserMetadata>, includeHidden:boolean) {
  const {eligible} = this.groups(query,metadata);
  return this.distinct(eligible.filter(({summary})=>{
   const details=metadata[summary.entityId];
   if (query.view==='hidden') return Boolean(details?.hidden);
   return (includeHidden || !details?.hidden) && (query.view!=='favorites' || Boolean(details?.favorite));
  }));
 }

 originalBytes(id: string) {
  const entry=this.entries.get(id);
  if(!entry || !entry.summary.sourceFile) throw new Error('DETAIL_UNAVAILABLE');
  return {name:entry.summary.sourceFile,raw:entry.raw};
 }

 document(entry: Entry) { return documentFrom(entry.raw); }
}
