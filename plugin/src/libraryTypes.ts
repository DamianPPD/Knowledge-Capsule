// SPDX-License-Identifier: GPL-3.0-or-later
export type ArchivePaths = { source: string; archive: string; backups: string };
export type FileStamp = { rel: string; dev: number; mode: number; nlink: number; size: number; mtimeMs: number; ctimeMs: number; birthtimeMs: number; ino: number; blocks: number | null };
export type SnapshotFolder = { name: string; root: string; stamp: string };
export type DiskUsage = {
 snapshotBytes: number; indexBytes: number; readerBytes: number; otherBytes: number;
 totalBytes: number; allocatedBytes: number | null; freeBytes: number | null;
 latestBytes: number; source: string; archive: string;
};
export type BackupResult = { state: 'created' | 'identical'; snapshot: string; files: number };
export type Range = 'live' | 'combined' | 'archives' | 'latest' | 'last10' | 'last30' | 'snapshot';
export type ListQuery = { range: Range; snapshot?: string; q?: string; page?: number; view?: 'all' | 'favorites' | 'hidden'; focus?: string };
export type UserMetadata = { customTitle?: string; note?: string; favorite?: boolean; hidden?: boolean; category?: string; marks?: unknown[] };
export type ChatSummary = {
 id: string; entityId: string; contentKey: string; rawHash?: string; title: string; updated: number; snapshot: string | null;
 versionCount: number; sourceFile?: string; manual?: boolean; matchVersionId?: string; backupStatus: 'new' | 'changed' | 'saved' | 'historical'; legacyId: string;
};
export type ChatVersion = { id: string; entityId: string; contentKey: string; rawHash?: string; title: string; updated: number; snapshot: string | null; legacyId: string; sourceFile?: string; manual?: boolean; copies?: number; titles?: number; origins?: number };
export type ChatDetail = {
 item: ChatSummary; document: object; versions: ChatVersion[]; versionCount: number; versionPage: number;
 versionPageSize?: number; originalCount?: number; grouped?: boolean;
};
export type LibraryStats = {
 snapshotCount: number; archiveChats: number; combinedChats: number; latest: string | null;
 liveCount: number | null; newCount: number | null; changedCount: number | null;
 sourceError: string | null; snapshotBytes: number; snapshotAllocatedBytes?: number | null; latestBytes: number; archiveError: string | null;
};
export type IndexProgress = { state: 'idle' | 'indexing' | 'ready' | 'error'; processed: number; total: number; error?: string };
