import {
  BookingItem,
  BookingRequest,
  RoomSpec,
  SemesterMeta,
} from '../../types/roomSync';

export interface WorkspaceBundle {
  rooms: RoomSpec[];
  bookings: BookingItem[];
  requests: BookingRequest[];
  semesterMeta: SemesterMeta;
}

export interface ModifiedBookingDiff {
  before: BookingItem;
  after: BookingItem;
  changedFields: string[];
}

export interface WorkspaceDiffReport {
  addedBookings: BookingItem[];
  modifiedBookings: ModifiedBookingDiff[];
  removedBookings: BookingItem[];
  unchangedCount: number;
  addedRooms: RoomSpec[];
  addedRequests: BookingRequest[];
}

function bookingSemanticKey(b: BookingItem): string {
  return [
    b.roomId,
    b.day,
    b.startMin,
    b.endMin,
    b.title.trim().toLowerCase(),
    b.specificDate ?? 'weekly',
  ].join('|');
}

function listBookingFieldChanges(a: BookingItem, b: BookingItem): string[] {
  const changes: string[] = [];
  if (a.roomId !== b.roomId) changes.push('공간');
  if (a.day !== b.day || a.startMin !== b.startMin || a.endMin !== b.endMin) changes.push('일시');
  if (a.title !== b.title) changes.push('제목');
  if (a.priority !== b.priority) changes.push('우선순위');
  if (a.department !== b.department || a.requester !== b.requester) changes.push('담당자');
  if (a.attendees !== b.attendees) changes.push('인원');
  if (Boolean(a.locked) !== Boolean(b.locked)) changes.push('고정 여부');
  return changes;
}

/**
 * 현재 워크스페이스와 외부 JSON 스냅샷 간의 차이를 비파괴적으로 비교
 */
export function computeWorkspaceDiff(
  current: WorkspaceBundle,
  incoming: WorkspaceBundle,
): WorkspaceDiffReport {
  const currentById = new Map(current.bookings.map((b) => [b.id, b]));
  const currentBySem = new Map(current.bookings.map((b) => [bookingSemanticKey(b), b]));
  const matchedCurrentIds = new Set<string>();

  const addedBookings: BookingItem[] = [];
  const modifiedBookings: ModifiedBookingDiff[] = [];
  let unchangedCount = 0;

  for (const inc of incoming.bookings) {
    const direct = currentById.get(inc.id);
    const matched = direct ?? currentBySem.get(bookingSemanticKey(inc));

    if (!matched) {
      addedBookings.push(inc);
      continue;
    }

    matchedCurrentIds.add(matched.id);
    const changedFields = listBookingFieldChanges(matched, inc);
    if (changedFields.length > 0) {
      modifiedBookings.push({ before: matched, after: inc, changedFields });
    } else {
      unchangedCount++;
    }
  }

  const removedBookings = current.bookings.filter((b) => !matchedCurrentIds.has(b.id));

  const currentRoomIds = new Set(current.rooms.map((r) => r.id));
  const addedRooms = incoming.rooms.filter((r) => !currentRoomIds.has(r.id));

  const currentReqIds = new Set(current.requests.map((r) => r.id));
  const addedRequests = incoming.requests.filter((r) => !currentReqIds.has(r.id));

  return {
    addedBookings,
    modifiedBookings,
    removedBookings,
    unchangedCount,
    addedRooms,
    addedRequests,
  };
}

/**
 * Diff 결과를 바탕으로 안전 병합(신규만 추가 / 선택 반영) 또는 전체 복원 수행
 */
export function mergeWorkspaces(
  current: WorkspaceBundle,
  incoming: WorkspaceBundle,
  options: {
    mode: 'merge_additive' | 'merge_selected' | 'replace';
    selectedAddedIds?: Set<string>;
    selectedModifiedIds?: Set<string>;
    includeNewRooms?: boolean;
    includeNewRequests?: boolean;
  },
): {
  merged: WorkspaceBundle;
  stats: { added: number; updated: number; removed: number; newRooms: number; newRequests: number };
} {
  const diff = computeWorkspaceDiff(current, incoming);

  if (options.mode === 'replace') {
    return {
      merged: {
        rooms: incoming.rooms,
        bookings: incoming.bookings,
        requests: incoming.requests,
        semesterMeta: incoming.semesterMeta,
      },
      stats: {
        added: diff.addedBookings.length,
        updated: diff.modifiedBookings.length,
        removed: diff.removedBookings.length,
        newRooms: diff.addedRooms.length,
        newRequests: diff.addedRequests.length,
      },
    };
  }

  const includeRooms = options.includeNewRooms ?? true;
  const includeRequests = options.includeNewRequests ?? true;

  const rooms = includeRooms ? [...current.rooms, ...diff.addedRooms] : [...current.rooms];
  const requests = includeRequests
    ? [...diff.addedRequests, ...current.requests]
    : [...current.requests];

  const modifiedMap = new Map<string, BookingItem>();
  if (options.mode === 'merge_selected') {
    for (const m of diff.modifiedBookings) {
      if (!options.selectedModifiedIds || options.selectedModifiedIds.has(m.after.id)) {
        modifiedMap.set(m.before.id, { ...m.after, id: m.before.id });
      }
    }
  }

  const updatedBookings = current.bookings.map((b) => modifiedMap.get(b.id) ?? b);

  const toAdd =
    options.mode === 'merge_selected' && options.selectedAddedIds
      ? diff.addedBookings.filter((b) => options.selectedAddedIds!.has(b.id))
      : diff.addedBookings;

  const existingIds = new Set(updatedBookings.map((b) => b.id));
  const safeAdded = toAdd.map((b, idx) =>
    existingIds.has(b.id) ? { ...b, id: `${b.id}-m${Date.now()}-${idx}` } : b,
  );

  return {
    merged: {
      rooms,
      bookings: [...updatedBookings, ...safeAdded],
      requests,
      semesterMeta: current.semesterMeta,
    },
    stats: {
      added: safeAdded.length,
      updated: modifiedMap.size,
      removed: 0,
      newRooms: includeRooms ? diff.addedRooms.length : 0,
      newRequests: includeRequests ? diff.addedRequests.length : 0,
    },
  };
}
