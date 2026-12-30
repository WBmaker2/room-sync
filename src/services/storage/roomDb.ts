import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  AcademicBlockout,
  AuditLogEntry,
  BookingItem,
  BookingRequest,
  NamedSnapshot,
  RoomSpec,
  SemesterMeta,
  SemesterWorkspaceRecord,
  SharedResource,
} from '../../types/roomSync';

interface RoomSyncDbSchema extends DBSchema {
  workspace: {
    key: string;
    value: {
      id: string;
      rooms: RoomSpec[];
      bookings: BookingItem[];
      requests?: BookingRequest[];
      sharedResources?: SharedResource[];
      blockouts?: AcademicBlockout[];
      auditLogs?: AuditLogEntry[];
      semesterMeta: SemesterMeta;
      updatedAt: string;
    };
  };
  semesters: {
    key: string;
    value: SemesterWorkspaceRecord;
  };
  snapshots: {
    key: string;
    value: NamedSnapshot;
  };
}

const DB_NAME = 'room-sync-db';
const DB_VERSION = 2;
const STORE_NAME = 'workspace';
const SEMESTERS_STORE = 'semesters';
const SNAPSHOTS_STORE = 'snapshots';
const ACTIVE_KEY = 'active-semester';
const LS_FALLBACK_KEY = 'roomsync.workspace.backup';
const LS_SEMESTERS_KEY = 'roomsync.semesters.backup';
const LS_SNAPSHOTS_KEY = 'roomsync.snapshots.backup';

export interface PersistedWorkspace {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests?: BookingRequest[];
  sharedResources?: SharedResource[];
  blockouts?: AcademicBlockout[];
  auditLogs?: AuditLogEntry[];
  semesterMeta: SemesterMeta;
  updatedAt: string;
}

let dbPromise: Promise<IDBPDatabase<RoomSyncDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<RoomSyncDbSchema>> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<RoomSyncDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(SEMESTERS_STORE)) {
          db.createObjectStore(SEMESTERS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
          db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function loadWorkspaceFromDb(): Promise<PersistedWorkspace | null> {
  try {
    const db = await getDb();
    if (db) {
      const record = await db.get(STORE_NAME, ACTIVE_KEY);
      if (record && Array.isArray(record.rooms) && Array.isArray(record.bookings)) {
        return {
          rooms: record.rooms,
          bookings: record.bookings,
          requests: Array.isArray(record.requests) ? record.requests : undefined,
          sharedResources: Array.isArray(record.sharedResources) ? record.sharedResources : undefined,
          blockouts: Array.isArray(record.blockouts) ? record.blockouts : undefined,
          auditLogs: Array.isArray(record.auditLogs) ? record.auditLogs : undefined,
          semesterMeta: record.semesterMeta,
          updatedAt: record.updatedAt,
        };
      }
    }
  } catch {
    // fallback below
  }

  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedWorkspace;
    if (Array.isArray(parsed.rooms) && Array.isArray(parsed.bookings)) {
      return parsed;
    }
  } catch {
    return null;
  }

  return null;
}

export async function saveWorkspaceToDb(data: Omit<PersistedWorkspace, 'updatedAt'>): Promise<void> {
  const payload = {
    id: ACTIVE_KEY,
    ...data,
    updatedAt: new Date().toISOString(),
  };

  try {
    const db = await getDb();
    if (db) {
      await db.put(STORE_NAME, payload);
    }
  } catch {
    // ignore IDB write error
  }

  try {
    window.localStorage.setItem(
      LS_FALLBACK_KEY,
      JSON.stringify({
        rooms: data.rooms,
        bookings: data.bookings,
        requests: data.requests,
        sharedResources: data.sharedResources,
        blockouts: data.blockouts,
        auditLogs: data.auditLogs?.slice(0, 120),
        semesterMeta: data.semesterMeta,
        updatedAt: payload.updatedAt,
      }),
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function clearWorkspaceDb(): Promise<void> {
  try {
    const db = await getDb();
    if (db) {
      await db.delete(STORE_NAME, ACTIVE_KEY);
    }
  } catch {
    // ignore
  }
  try {
    window.localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // ignore
  }
}

// 다학기 아카이브 CRUD
export async function loadAllSemestersFromDb(): Promise<SemesterWorkspaceRecord[]> {
  try {
    const db = await getDb();
    if (db) {
      const all = await db.getAll(SEMESTERS_STORE);
      if (all.length > 0) return all;
    }
  } catch {
    // fallback
  }
  try {
    const raw = window.localStorage.getItem(LS_SEMESTERS_KEY);
    if (raw) return JSON.parse(raw) as SemesterWorkspaceRecord[];
  } catch {
    // ignore
  }
  return [];
}

export async function saveSemesterRecordToDb(record: SemesterWorkspaceRecord): Promise<void> {
  try {
    const db = await getDb();
    if (db) await db.put(SEMESTERS_STORE, record);
  } catch {
    // ignore
  }
  try {
    const existing = await loadAllSemestersFromDb();
    const merged = existing.some((s) => s.id === record.id)
      ? existing.map((s) => (s.id === record.id ? record : s))
      : [...existing, record];
    window.localStorage.setItem(LS_SEMESTERS_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

export async function deleteSemesterRecordFromDb(semesterId: string): Promise<void> {
  try {
    const db = await getDb();
    if (db) await db.delete(SEMESTERS_STORE, semesterId);
  } catch {
    // ignore
  }
  try {
    const existing = await loadAllSemestersFromDb();
    const filtered = existing.filter((s) => s.id !== semesterId);
    window.localStorage.setItem(LS_SEMESTERS_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
}

// 명명된 스냅샷 CRUD
export async function loadSnapshotsFromDb(): Promise<NamedSnapshot[]> {
  try {
    const db = await getDb();
    if (db) {
      const all = await db.getAll(SNAPSHOTS_STORE);
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch {
    // fallback
  }
  try {
    const raw = window.localStorage.getItem(LS_SNAPSHOTS_KEY);
    if (raw) return JSON.parse(raw) as NamedSnapshot[];
  } catch {
    // ignore
  }
  return [];
}

export async function saveSnapshotToDb(snapshot: NamedSnapshot): Promise<void> {
  try {
    const db = await getDb();
    if (db) await db.put(SNAPSHOTS_STORE, snapshot);
  } catch {
    // ignore
  }
  try {
    const existing = await loadSnapshotsFromDb();
    const merged = [snapshot, ...existing.filter((s) => s.id !== snapshot.id)].slice(0, 20);
    window.localStorage.setItem(LS_SNAPSHOTS_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

export async function deleteSnapshotFromDb(snapshotId: string): Promise<void> {
  try {
    const db = await getDb();
    if (db) await db.delete(SNAPSHOTS_STORE, snapshotId);
  } catch {
    // ignore
  }
  try {
    const existing = await loadSnapshotsFromDb();
    window.localStorage.setItem(
      LS_SNAPSHOTS_KEY,
      JSON.stringify(existing.filter((s) => s.id !== snapshotId)),
    );
  } catch {
    // ignore
  }
}
