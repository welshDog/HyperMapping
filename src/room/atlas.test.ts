import { describe, expect, it } from 'vitest';
import { isValidSrcRect } from '../surfaces/model';
import { FULL_RECT, type Surface } from '../surfaces/types';
import { UNIT_CORNERS } from '../warp/types';
import { roomFaces, slotRect, surfacesForRenderer } from './atlas';

const face = (id: string, extra: Partial<Surface> = {}): Surface => ({ id, corners: UNIT_CORNERS, srcRect: FULL_RECT, ...extra });
const room = (id: string, side: 'front' | 'left') => face(id, { source: 'room', room: { side, turn: 0 } });

describe('room atlas', () => {
  it('has four valid slots that never touch', () => {
    const r = [0, 1, 2, 3].map(slotRect);
    r.forEach((x) => expect(isValidSrcRect(x)).toBe(true));
    expect(r[0].u1).toBeLessThan(r[1].u0);
    expect(r[0].v1).toBeLessThan(r[2].v0);
  });
  it('swaps in slots only for faces really showing the room, without touching the list', () => {
    const list = [face('a'), room('b', 'front'), room('c', 'left')];
    const out = surfacesForRenderer(list, new Map([['a', { kind: 'video' }], ['b', { kind: 'pattern' }], ['c', { kind: 'room' }]]));
    expect(out.map((f) => f.srcRect)).toEqual([FULL_RECT, FULL_RECT, slotRect(1)]);
    expect(list[2].srcRect).toEqual(FULL_RECT);
    expect(roomFaces(list).map((f) => f.side)).toEqual(['front', 'left']);
  });
  it('gives the same array back when no face shows the room', () => {
    const list = [face('a')];
    expect(surfacesForRenderer(list, new Map([['a', { kind: 'video' }]]))).toBe(list);
  });
});
