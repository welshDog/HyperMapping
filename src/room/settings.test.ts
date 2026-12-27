import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../setups/setups';
import { DEFAULT_ROOM, loadRoomSettings, parseRoomSettings, ROOM_KEY, saveRoomSettings } from './settings';

const memory = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('room settings', () => {
  it('accepts the defaults and drops unknown keys', () => {
    expect(parseRoomSettings({ ...DEFAULT_ROOM, evil: 1, box: { ...DEFAULT_ROOM.box, x: 2 } })).toEqual(DEFAULT_ROOM);
  });
  it.each([
    null, 5, {}, { box: null, viewer: null }, { box: DEFAULT_ROOM.box },
    { ...DEFAULT_ROOM, box: { width: 0, height: 1, depth: 1 } },
    { ...DEFAULT_ROOM, box: { width: NaN, height: 1, depth: 1 } },
    { ...DEFAULT_ROOM, viewer: { distance: '2', sideDeg: 0, eyeHeight: 1 } },
    { ...DEFAULT_ROOM, viewer: { distance: 2, sideDeg: 999, eyeHeight: 1 } },
  ])('rejects %j', (bad) => expect(parseRoomSettings(bad)).toBeNull());
  it('is remembered, and falls back to the defaults on rubbish or no store', () => {
    const store = memory();
    const mine = { ...DEFAULT_ROOM, box: { width: 1, height: 2, depth: 3 } };
    saveRoomSettings(store, mine);
    expect(loadRoomSettings(store)).toEqual(mine);
    store.setItem(ROOM_KEY, '{nope');
    expect(loadRoomSettings(store)).toEqual(DEFAULT_ROOM);
    expect(loadRoomSettings(null)).toEqual(DEFAULT_ROOM);
  });
});
