import { DEFAULT_LOOK_SETTINGS, sameSettings, type LookSettings } from '../generator/settings';
import { ownsLook } from '../generator/looks';
import { MAX_ROOM_FACES, ROOM_SIDES, shapeOf, sourceOf, type FaceSource, type RoomFace, type RoomSide, type Surface } from './types';

/** At most this many distinct live looks; faces sharing a look count once. */
export const MAX_LOOKS = 4;

/** Faces that own a look (source 'look', own settings, not sharing), in list order. */
export const lookOwners = (list: Surface[]): Surface[] => list.filter((f) => ownsLook(f));

/** The face itself if it owns a look, else the owner its `lookOf` points at, else null. */
export function ownerOf(list: Surface[], face: Surface): Surface | null {
  if (ownsLook(face)) return face;
  if (sourceOf(face) !== 'look' || face.lookOf === undefined) return null;
  const target = list.find((f) => f.id === face.lookOf);
  return target && target.id !== face.id && ownsLook(target) ? target : null;
}

export const canStartLook = (list: Surface[]): boolean => lookOwners(list).length < MAX_LOOKS;

/** Same face without any source/look keys (a plain Video face). */
function toVideo(f: Surface): Surface {
  const { source: _s, look: _l, lookOf: _o, room: _r, ...rest } = f;
  return rest;
}

function toPattern(f: Surface): Surface {
  const { look: _l, lookOf: _o, room: _r, ...rest } = f;
  return { ...rest, source: 'pattern' };
}

function toOwner(f: Surface, look: LookSettings): Surface {
  const { lookOf: _o, room: _r, ...rest } = f;
  return { ...rest, source: 'look', look };
}

/** A room face is always a plain quad: the window fills its four pins. */
function toRoom(f: Surface, room: RoomFace): Surface {
  const { look: _l, lookOf: _o, shape: _s, ...rest } = f;
  return { ...rest, source: 'room', room };
}

/** The sides no other face has taken yet, in the order they are offered. */
export function freeSides(list: Surface[], exceptId?: string): RoomSide[] {
  const taken = new Set(list.flatMap((f) => (f.id !== exceptId && f.source === 'room' && f.room ? [f.room.side] : [])));
  return ROOM_SIDES.filter((s) => !taken.has(s));
}

export const canStartRoom = (list: Surface[]): boolean => list.filter((f) => f.source === 'room').length < MAX_ROOM_FACES;

/** Change which side a room face is, or its turn. Picking a side another face has swaps the two. */
export function setRoomFace(list: Surface[], id: string, room: RoomFace): Surface[] {
  const face = list.find((f) => f.id === id);
  if (!face || face.source !== 'room' || !face.room) return list;
  const old = face.room;
  if (old.side === room.side && old.turn === room.turn) return list;
  return list.map((f) => {
    if (f.id === id) return { ...f, room };
    if (f.source === 'room' && f.room?.side === room.side) return { ...f, room: { ...f.room, side: old.side } };
    return f;
  });
}

/** True when the face already has exactly the keys its source allows. */
function isClean(f: Surface): boolean {
  switch (f.source) {
    case undefined:
      return f.look === undefined && f.lookOf === undefined && f.room === undefined;
    case 'video':
      return false; // a Video face never carries a source key
    case 'pattern':
      return f.look === undefined && f.lookOf === undefined && f.room === undefined;
    case 'room':
      return f.look === undefined && f.lookOf === undefined && f.room !== undefined && shapeOf(f) === 'quad';
    default:
      return (f.look !== undefined) !== (f.lookOf !== undefined) && f.room === undefined;
  }
}

/**
 * The one repair function for every face list that comes in. Rules: Video/Pattern faces carry no look
 * fields (Video no `source` key either); a face with both `look` and `lookOf` keeps `look`; only the first
 * MAX_LOOKS owners (list order) keep their look, later ones become Video; a sharer whose link is missing,
 * to itself, or to a non-owner (including a demoted owner) is repaired to an own DEFAULT_LOOK_SETTINGS look
 * while a look slot is free, otherwise to Video. A room face must be a quad with a side no earlier room face
 * has, and only the first MAX_ROOM_FACES stay; any other becomes Video. Idempotent; the same array comes back when nothing changed.
 */
export function normalizeSources(list: Surface[]): Surface[] {
  // Pass 1: strip fields a face's source does not allow; a 'look' face with neither field is a repaired sharer.
  const kept = new Set<string>();
  let owners = 0;
  const sides = new Set<RoomSide>();
  const pass1 = list.map((given) => {
    let f = given;
    if (f.source === 'room') {
      if (!f.room || shapeOf(f) !== 'quad' || sides.has(f.room.side) || sides.size >= MAX_ROOM_FACES) return toVideo(f);
      sides.add(f.room.side);
      return isClean(f) ? f : toRoom(f, f.room);
    }
    if (f.source === 'look' && f.room !== undefined) {
      const { room: _r, ...rest } = f;
      f = rest;
    }
    if (sourceOf(f) === 'video') return isClean(f) ? f : toVideo(f);
    if (f.source === 'pattern') return isClean(f) ? f : toPattern(f);
    if (f.look !== undefined) {
      if (owners >= MAX_LOOKS) return toVideo(f);
      owners++;
      kept.add(f.id);
      return f.lookOf === undefined ? f : toOwner(f, f.look);
    }
    return f; // sharer (or broken): decided in pass 2
  });
  // Pass 2: sharers must point at a kept owner; otherwise own default look if a slot is free.
  let changed = pass1.some((f, i) => f !== list[i]);
  const out = pass1.map((f) => {
    if (f.source !== 'look' || f.look !== undefined) return f;
    if (f.lookOf !== undefined && f.lookOf !== f.id && kept.has(f.lookOf)) return f;
    changed = true;
    if (owners >= MAX_LOOKS) return toVideo(f);
    owners++;
    return toOwner(f, DEFAULT_LOOK_SETTINGS);
  });
  return changed || out.some((f, i) => f !== list[i]) ? out : list;
}

/**
 * If `ownerId` owns a look others share, the first sharer (list order) becomes the owner with that same
 * look and the other sharers re-point to it. Returns the list unchanged when there is nothing to promote.
 */
function promoteSharers(list: Surface[], ownerId: string): Surface[] {
  const owner = list.find((f) => f.id === ownerId);
  if (!owner || !ownsLook(owner)) return list;
  const sharers = list.filter((f) => f.id !== ownerId && sourceOf(f) === 'look' && f.lookOf === ownerId && f.look === undefined);
  if (sharers.length === 0) return list;
  const heir = sharers[0].id;
  return list.map((f) => {
    if (f.id === heir) return toOwner(f, owner.look);
    if (sharers.includes(f)) return { ...f, lookOf: heir };
    return f;
  });
}

/** Give a removed owner's look to its first sharer (see promoteSharers). Used by removeSurface. */
export const promoteBeforeRemove = promoteSharers;

/** Switch one face's source. See the module rules; refusals return the very same list. */
export function setFaceSource(list: Surface[], id: string, source: FaceSource, makeLook: () => LookSettings): Surface[] {
  const face = list.find((f) => f.id === id);
  if (!face) return list;
  if (source === 'look') {
    if (ownsLook(face)) return list;
    if (!canStartLook(list)) return list;
    return list.map((f) => (f.id === id ? toOwner(f, makeLook()) : f));
  }
  if (source === 'room') {
    if (sourceOf(face) === 'room' || !canStartRoom(list)) return list;
    const side = freeSides(list)[0];
    return promoteSharers(list, id).map((f) => (f.id === id ? toRoom(f, { side, turn: 0 }) : f));
  }
  if (source === 'video' && face.source === undefined && face.look === undefined && face.lookOf === undefined) return list;
  if (source === 'pattern' && isClean(face) && face.source === 'pattern') return list;
  const promoted = promoteSharers(list, id);
  return promoted.map((f) => (f.id === id ? (source === 'video' ? toVideo(f) : toPattern(f)) : f));
}

/** Make a face show another face's look. Only a different look owner is a valid target. */
export function shareLook(list: Surface[], id: string, ownerId: string): Surface[] {
  const face = list.find((f) => f.id === id);
  const target = list.find((f) => f.id === ownerId);
  if (!face || !target || id === ownerId || !ownsLook(target)) return list;
  if (sourceOf(face) === 'look' && face.lookOf === ownerId) return list;
  const promoted = promoteSharers(list, id);
  return promoted.map((f) => {
    if (f.id !== id) return f;
    const { look: _l, room: _r, ...rest } = f;
    return { ...rest, source: 'look', lookOf: ownerId };
  });
}

/** Write settings into an owner face's own look. Non-owners and unchanged settings return the same list. */
export function setOwnLook(list: Surface[], id: string, settings: LookSettings): Surface[] {
  const face = list.find((f) => f.id === id);
  if (!face || !ownsLook(face) || sameSettings(face.look, settings)) return list;
  return list.map((f) => (f.id === id ? { ...f, look: settings } : f));
}
