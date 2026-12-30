import {
  BookingItem,
  BookingRequest,
  FirebaseSyncConfig,
  RoomSpec,
  SemesterMeta,
} from '../../types/roomSync';

const FIREBASE_CFG_KEY = 'roomsync.firebase.config';
const CHANNEL_NAME = 'roomsync-live-collab-v1';

export interface SyncWorkspacePayload {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
  updatedAt: string;
  senderId: string;
}

export const DEFAULT_FIREBASE_CONFIG: FirebaseSyncConfig = {
  enabled: false,
  schoolCode: 'hanbit-middle-2026',
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};

export function loadFirebaseSyncConfig(): FirebaseSyncConfig {
  try {
    const raw = window.localStorage.getItem(FIREBASE_CFG_KEY);
    if (!raw) return DEFAULT_FIREBASE_CONFIG;
    return { ...DEFAULT_FIREBASE_CONFIG, ...(JSON.parse(raw) as Partial<FirebaseSyncConfig>) };
  } catch {
    return DEFAULT_FIREBASE_CONFIG;
  }
}

export function saveFirebaseSyncConfig(cfg: FirebaseSyncConfig): void {
  try {
    window.localStorage.setItem(FIREBASE_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function exportWorkspaceJson(data: {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
}): string {
  return JSON.stringify(
    {
      schema: 'roomsync-snapshot-v2',
      exportedAt: new Date().toISOString(),
      ...data,
    },
    null,
    2,
  );
}

export function parseWorkspaceJson(raw: string): {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
} | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SyncWorkspacePayload>;
    if (!Array.isArray(parsed.rooms) || !Array.isArray(parsed.bookings)) {
      return null;
    }
    return {
      rooms: parsed.rooms,
      bookings: parsed.bookings,
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      semesterMeta: parsed.semesterMeta ?? {
        schoolName: '한빛중학교',
        semesterLabel: '2026-2학기',
        semesterStartDate: '2026-08-31',
        semesterEndDate: '2026-12-24',
      },
    };
  } catch {
    return null;
  }
}

/**
 * 다중 탭 실시간 동기화 (BroadcastChannel)
 */
export function createTabSyncChannel(
  senderId: string,
  onRemoteUpdate: (payload: SyncWorkspacePayload) => void,
): {
  broadcast: (payload: Omit<SyncWorkspacePayload, 'senderId' | 'updatedAt'>) => void;
  close: () => void;
} {
  if (typeof BroadcastChannel === 'undefined') {
    return { broadcast: () => {}, close: () => {} };
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<SyncWorkspacePayload>) => {
    const data = event.data;
    if (!data || data.senderId === senderId) return;
    onRemoteUpdate(data);
  };

  return {
    broadcast: (payload) => {
      try {
        channel.postMessage({
          ...payload,
          senderId,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // ignore channel closed
      }
    },
    close: () => {
      try {
        channel.close();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * 선택적 Firebase Firestore 실시간 협업 어댑터 (동적 import로 번들 경량화 유지)
 */
export async function connectFirebaseRealtimeSync(params: {
  config: FirebaseSyncConfig;
  senderId: string;
  onRemoteUpdate: (payload: SyncWorkspacePayload) => void;
  onStatusChange: (status: 'connected' | 'error', detail?: string) => void;
}): Promise<{
  pushWorkspace: (payload: Omit<SyncWorkspacePayload, 'senderId' | 'updatedAt'>) => Promise<void>;
  disconnect: () => void;
} | null> {
  const { config, senderId, onRemoteUpdate, onStatusChange } = params;
  if (!config.enabled || !config.apiKey || !config.projectId || !config.schoolCode) {
    return null;
  }

  try {
    const [{ initializeApp, getApps }, { getFirestore, doc, onSnapshot, setDoc }] =
      await Promise.all([import('firebase/app'), import('firebase/firestore')]);

    const appName = `roomsync-${config.projectId}`;
    const existing = getApps().find((a) => a.name === appName);
    const app =
      existing ??
      initializeApp(
        {
          apiKey: config.apiKey,
          authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
          projectId: config.projectId,
          appId: config.appId || undefined,
        },
        appName,
      );

    const db = getFirestore(app);
    const docId = config.schoolCode.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const docRef = doc(db, 'roomsync_workspaces', docId);

    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        onStatusChange('connected', `Firestore 실시간 동기화 활성 (${docId})`);
        if (!snap.exists()) return;
        const data = snap.data() as SyncWorkspacePayload;
        if (data.senderId === senderId) return;
        if (Array.isArray(data.rooms) && Array.isArray(data.bookings)) {
          onRemoteUpdate(data);
        }
      },
      (err) => {
        onStatusChange('error', `Firestore 연결 오류: ${err.message}`);
      },
    );

    return {
      pushWorkspace: async (payload) => {
        await setDoc(docRef, {
          ...payload,
          senderId,
          updatedAt: new Date().toISOString(),
        });
      },
      disconnect: () => {
        unsubscribe();
      },
    };
  } catch (err) {
    onStatusChange(
      'error',
      `Firebase 초기화 실패: ${err instanceof Error ? err.message : '설정 확인 필요'}`,
    );
    return null;
  }
}
