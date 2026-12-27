import type { Corners } from '../warp/types';
import type { LookSettings } from '../generator/settings';

/** A rectangle of the video, in video space: 0..1, v down (v = 0 is the top row). */
export interface SrcRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export type FaceShape = 'quad' | 'triangle' | 'circle';
export const FACE_SHAPES: readonly FaceShape[] = ['quad', 'triangle', 'circle'];

/**
 * One mapped face: where its four-pin frame sits on the canvas, and which slice of the video it shows.
 * `shape` is cut out of the frame; missing means a plain quad (so old setups still load).
 */
export interface Surface {
  id: string;
  corners: Corners;
  srcRect: SrcRect;
  shape?: FaceShape;
  /** What the face shows; missing means the loaded video (so old setups still load). */
  source?: FaceSource;
  /** This face's own visual look (used when `source` is 'look' and `lookOf` is unset). */
  look?: LookSettings;
  /** Id of the face whose look this face shares instead of owning one. */
  lookOf?: string;
  /** Which side of the box this face is (only when `source` is 'room'). */
  room?: RoomFace;
}

export type RoomSide = 'front' | 'right' | 'left' | 'top' | 'back';
export const ROOM_SIDES: readonly RoomSide[] = ['front', 'right', 'left', 'top', 'back'];

/** One side of the box as a window into the room; `turn` = corners round from the side's own top-left to the tl pin. */
export interface RoomFace {
  side: RoomSide;
  turn: 0 | 1 | 2 | 3;
}

/** The room canvas has four windows (nobody can see more than three sides of a box at once). */
export const MAX_ROOM_FACES = 4;

export type FaceSource = 'video' | 'pattern' | 'look' | 'room';
export const FACE_SOURCES: readonly FaceSource[] = ['video', 'pattern', 'look', 'room'];

export const sourceOf = (s: Surface): FaceSource => s.source ?? 'video';

export const shapeOf = (s: Surface): FaceShape => s.shape ?? 'quad';

export const MAX_SURFACES = 6;
/** A slice is never smaller than this fraction of the video, in width or height. */
export const MIN_SLICE = 0.05;
export const FULL_RECT: SrcRect = { u0: 0, v0: 0, u1: 1, v1: 1 };
