import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  BookingItem,
  BookingRequest,
  RoomSpec,
  SemesterMeta,
} from '../../types/roomSync';

interface RoomSyncDbSchema extends DBSchema {
  workspace: {
    key: string;
    value: {
      id: string;
      rooms: RoomSpec[];
      bookings: BookingItem[];
      requests?: BookingRequest[];
      semesterMeta: SemesterMeta;
      updatedAt: string;
    };
  };
}

const DB_NAME = 'room-sync-db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const ACTIVE_KEY = 'active-semester';
const LS_FALLBACK_KEY = 'roomsync.workspace.backup';

export interface PersistedWorkspace {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests?: BookingRequest[];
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
          semesterMeta: record.semesterMeta,
          updatedAt: record.updatedAt,
        };
      }
    }
  } catch {
    // IndexedDB unavailable -> fallback to localStorage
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
