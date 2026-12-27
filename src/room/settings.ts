import type { KeyValueStore } from '../setups/setups';

/** The box and where people stand, in metres. One shared set for every face that shows the room. */
export interface RoomSettings {
  box: { width: number; height: number; depth: number };
  /** `sideDeg`: 0 is straight in front of the front face, positive is towards the right face. */
  viewer: { distance: number; sideDeg: number; eyeHeight: number };
}

export const ROOM_KEY = 'hypermapping.room.v1';

export const DEFAULT_ROOM: RoomSettings = {
  box: { width: 0.4, height: 0.4, depth: 0.4 },
  viewer: { distance: 2, sideDeg: 25, eyeHeight: 0.9 },
};

export const ROOM_LIMITS = {
  size: [0.05, 5],
  distance: [0.2, 20],
  sideDeg: [-180, 180],
  eyeHeight: [0, 10],
} as const;

const within = (v: unknown, [lo, hi]: readonly [number, number]): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Rebuilt from validated fields only (channel, storage, imported file), or null if anything is wrong. */
export function parseRoomSettings(raw: unknown): RoomSettings | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { box, viewer } = raw as Record<string, Record<string, unknown> | null | undefined>;
  if (typeof box !== 'object' || box === null || typeof viewer !== 'object' || viewer === null) return null;
  const { width, height, depth } = box;
  const { distance, sideDeg, eyeHeight } = viewer;
  const L = ROOM_LIMITS;
  if (!within(width, L.size) || !within(height, L.size) || !within(depth, L.size)) return null;
  if (!within(distance, L.distance) || !within(sideDeg, L.sideDeg) || !within(eyeHeight, L.eyeHeight)) return null;
  return { box: { width, height, depth }, viewer: { distance, sideDeg, eyeHeight } };
}

/** The remembered settings, or the defaults. Never throws. */
export function loadRoomSettings(store: KeyValueStore | null): RoomSettings {
  try {
    const raw = store?.getItem(ROOM_KEY);
    return (raw ? parseRoomSettings(JSON.parse(raw)) : null) ?? DEFAULT_ROOM;
  } catch {
    return DEFAULT_ROOM;
  }
}

/** Never throws: forgetting is fine when storage is full or blocked. */
export function saveRoomSettings(store: KeyValueStore | null, settings: RoomSettings): void {
  try {
    store?.setItem(ROOM_KEY, JSON.stringify(settings));
  } catch {
    // forgetting is fine
  }
}
