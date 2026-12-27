/** What the box is doing. Every window gets the same one, and works out the moment from the shared clock. */
export interface RoomShow {
  /** The Check corners lines are showing instead of the scene. */
  check: boolean;
  /** Opening or open; false: closing or closed. */
  open: boolean;
  /** Clock time (ms) of the last press. */
  at: number;
  /** How far open the box was at that press, 0 to 1. */
  from: number;
}

export const OPEN_S = 8;
export const CLOSE_S = 2;

/** The box always starts closed. */
export const CLOSED: RoomShow = { check: false, open: false, at: 0, from: 0 };

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

/** How far open the box is: 0 closed, 1 open. */
export function openness(show: RoomShow, nowMs: number): number {
  const s = Math.max(0, nowMs - show.at) / 1000;
  return clamp(show.open ? show.from + s / OPEN_S : show.from - s / CLOSE_S);
}

/** The button: turns round from wherever it is, so pressing half way never jumps. */
export const toggled = (show: RoomShow, nowMs: number): RoomShow => ({
  ...show,
  open: !show.open,
  at: nowMs,
  from: openness(show, nowMs),
});

/** Null for anything that is not a show (channel). */
export function parseRoomShow(raw: unknown): RoomShow | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { check, open, at, from } = raw as Record<string, unknown>;
  if (typeof check !== 'boolean' || typeof open !== 'boolean') return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  if (typeof from !== 'number' || !(from >= 0 && from <= 1)) return null;
  return { check, open, at, from };
}

export interface Stages {
  /** Light racing along the box's edges to the corner nearest you. */
  race: number;
  /** The tiles breaking off and tumbling inwards. */
  tiles: number;
  /** The core lighting up. */
  core: number;
  /** The dragon unwinding out of the core. */
  dragon: number;
}

/** What each part is doing when the box is this far open. Closing plays the same thing backwards, faster. */
export const stages = (p: number): Stages => ({
  race: clamp(p / 0.24),
  tiles: clamp((p - 0.2) / 0.42),
  core: ease((p - 0.45) / 0.27),
  dragon: clamp((p - 0.62) / 0.38),
});
