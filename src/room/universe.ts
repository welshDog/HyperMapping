import { cross, dot, length, normalize, sub, type V3 } from '../sim/math';
import type { RoomSettings } from './settings';
import { viewerEye } from './window';

/**
 * Where everything in the Little Universe is, worked out from the time alone, so every window shows the same
 * moment. Pure: no three.js here.
 */

/** Always the same numbers for the same seed, so every window builds the same sky. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** The size everything is scaled by: the box's shortest side. */
export const boxUnit = ({ box }: RoomSettings) => Math.min(box.width, box.height, box.depth);
export const boxCentre = ({ box }: RoomSettings): V3 => [0, box.height / 2, 0];

/** Seconds for one swim round the core. */
export const LAP_S = 20;
/** Every so often the dragon's head comes out of the box towards the viewer. */
export const POKE_EVERY_S = 26;
const POKE_START_S = 12;
const POKE_LENGTH_S = 7;
/** How much of a lap the body is long. */
const BODY_LAP = 0.52;
/** Behind this part of the body nothing leaves the box. */
const NECK = 0.3;
/** How far the head comes out, in box units. */
const POKE_OUT = 0.34;
/** Room kept between the swimming line and the glass, in box units: a wing's reach. */
const MARGIN = 0.225;

/** 0 while swimming, up to 1 when the head is right out. */
export function pokeAmount(t: number): number {
  const x = (((t - POKE_START_S) % POKE_EVERY_S) + POKE_EVERY_S) % POKE_EVERY_S;
  return x < POKE_LENGTH_S ? smooth(x / 2.5) * smooth((POKE_LENGTH_S - x) / 2.5) : 0;
}

function swim(s: RoomSettings, lap: number): V3 {
  const a = lap * 2 * Math.PI;
  const m = MARGIN * boxUnit(s);
  const { width, height, depth } = s.box;
  return [
    (width / 2 - m) * Math.sin(a),
    height / 2 + Math.max(0, height / 2 - m) * 0.55 * Math.sin(2 * a + 0.7),
    (depth / 2 - m) * Math.cos(a),
  ];
}

/** How far from `p` (inside the box) towards the eye the box ends, as a fraction of the way. */
function exitFraction(s: RoomSettings, p: V3, eye: V3): number {
  const lo = [-s.box.width / 2, 0, -s.box.depth / 2];
  const hi = [s.box.width / 2, s.box.height, s.box.depth / 2];
  let best = 1;
  for (let i = 0; i < 3; i++) {
    const d = eye[i] - p[i];
    if (Math.abs(d) < 1e-9) continue;
    best = Math.min(best, ((d > 0 ? hi[i] : lo[i]) - p[i]) / d);
  }
  return Math.max(0, best);
}

/**
 * The middle of the dragon's body, `u` from 0 (head) to 1 (tail tip). Coming out of the box moves the head
 * along its own line of sight, so from the viewing spot it can never slip past the box's outline.
 */
export function dragonAt(s: RoomSettings, t: number, u: number): V3 {
  const p = swim(s, t / LAP_S - u * BODY_LAP);
  const poke = pokeAmount(t) * (1 - smooth(u / NECK));
  if (poke === 0) return p;
  const eye = viewerEye(s);
  const way = sub(eye, p);
  const k = Math.min(0.4, exitFraction(s, p, eye) + (POKE_OUT * boxUnit(s)) / Math.max(length(way), 1e-6));
  return add(p, scale(way, k * poke));
}

/** The dragon's head, wings and legs are drawn this many times the size they are modelled at. */
export const DRAGON_SCALE = 1.35;

/** Body thickness at `u`, in box units: slim neck, full chest, long thin tail. */
export function dragonGirth(u: number): number {
  return 0.044 * (0.6 + 0.4 * smooth(u / 0.25)) * Math.pow(1 - u, 0.75) + 0.004;
}

export interface EyeFrame {
  eye: V3;
  right: V3;
  up: V3;
  forward: V3;
  /** Distance from the eye to the box's centre. */
  distance: number;
  /** Half the width of the view that just holds the box, at distance 1. */
  spread: number;
  /** Everything further than this is behind the box. */
  behind: number;
}

/** The viewer's own axes. Far things are placed along them: always seen through the box, never in front of it. */
export function eyeFrame(s: RoomSettings): EyeFrame {
  const eye = viewerEye(s);
  const to = sub(boxCentre(s), eye);
  const distance = length(to);
  const forward = normalize(to);
  const right = normalize(cross(forward, Math.abs(dot(forward, [0, 1, 0])) > 0.999 ? [0, 0, -1] : [0, 1, 0]));
  const up = cross(right, forward);
  const radius = Math.hypot(s.box.width, s.box.height, s.box.depth) / 2;
  // The box is a ball of this radius at most: the sine, not the tangent, gives the cone that holds it.
  const sin = Math.min(0.9, radius / distance);
  return { eye, right, up, forward, distance, spread: sin / Math.sqrt(1 - sin * sin), behind: distance + radius };
}

/** A far point: `x`, `y` from -1 to 1 across the view that holds the box, `depth` from the eye. */
export function farPoint(f: EyeFrame, x: number, y: number, depth: number): V3 {
  const k = f.spread * depth;
  return add(add(add(f.eye, scale(f.forward, depth)), scale(f.right, x * k)), scale(f.up, y * k));
}
