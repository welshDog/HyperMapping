import type { FaceSourceRef } from '../sources/resolve';
import type { RoomFace, SrcRect, Surface } from '../surfaces/types';

/** The room canvas: a 2 x 2 grid of windows, one per face showing the room. */
export const ATLAS_SIZE = 768;
export const SLOT_SIZE = ATLAS_SIZE / 2;
/** Each window is drawn a little past its edges, so smoothing at a box edge never picks up a neighbour. */
export const GUTTER = 4;
export const OVERSCAN = GUTTER / (SLOT_SIZE - 2 * GUTTER);

/** The part of the canvas (v down) a face in this slot shows. */
export function slotRect(slot: number): SrcRect {
  const u = (slot % 2) * SLOT_SIZE;
  const v = Math.floor(slot / 2) * SLOT_SIZE;
  return {
    u0: (u + GUTTER) / ATLAS_SIZE,
    v0: (v + GUTTER) / ATLAS_SIZE,
    u1: (u + SLOT_SIZE - GUTTER) / ATLAS_SIZE,
    v1: (v + SLOT_SIZE - GUTTER) / ATLAS_SIZE,
  };
}

/** The faces that are set to the room, in slot order. */
export function roomFaces(list: Surface[]): RoomFace[] {
  return list.flatMap((f) => (f.source === 'room' && f.room ? [f.room] : []));
}

/**
 * The face list as the renderer must draw it: a face that is really showing the room samples its window in the
 * room canvas; every other face keeps its own slice (so the test pattern still looks right on a room face).
 * The stored list is never changed; the same array comes back when nothing shows the room.
 */
export function surfacesForRenderer(list: Surface[], resolved: ReadonlyMap<string, FaceSourceRef>): Surface[] {
  let slot = 0;
  let changed = false;
  const out = list.map((f) => {
    if (f.source !== 'room' || !f.room) return f;
    const mine = slot++;
    if (resolved.get(f.id)?.kind !== 'room') return f;
    changed = true;
    return { ...f, srcRect: slotRect(mine) };
  });
  return changed ? out : list;
}
