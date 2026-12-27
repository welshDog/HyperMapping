import { describe, expect, it } from 'vitest';
import { dot, length, sub, type V3 } from '../sim/math';
import { DEFAULT_ROOM, type RoomSettings } from './settings';
import { boxUnit, DRAGON_SCALE, dragonAt, dragonGirth, eyeFrame, farPoint, LAP_S, POKE_EVERY_S, pokeAmount, seeded } from './universe';
import { viewerEye } from './window';

const ROOMS: RoomSettings[] = [
  DEFAULT_ROOM,
  { box: { width: 1, height: 1, depth: 1 }, viewer: { distance: 3, sideDeg: 25, eyeHeight: 1.5 } },
  { box: { width: 1.5, height: 0.8, depth: 1 }, viewer: { distance: 3, sideDeg: 90, eyeHeight: 1.5 } },
  { box: { width: 0.3, height: 0.9, depth: 0.4 }, viewer: { distance: 1.5, sideDeg: -130, eyeHeight: 0.2 } },
];
const inside = (s: RoomSettings, p: V3) =>
  Math.abs(p[0]) <= s.box.width / 2 && p[1] >= 0 && p[1] <= s.box.height && Math.abs(p[2]) <= s.box.depth / 2;

/** Does the line from the eye through `p` meet the box at all? */
function withinOutline(s: RoomSettings, p: V3): boolean {
  const eye = viewerEye(s);
  const d = sub(p, eye);
  const lo = [-s.box.width / 2, 0, -s.box.depth / 2];
  const hi = [s.box.width / 2, s.box.height, s.box.depth / 2];
  let near = -Infinity;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (lo[i] - eye[i]) / (d[i] || 1e-12);
    const b = (hi[i] - eye[i]) / (d[i] || 1e-12);
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far && far > 0;
}

describe('the dragon', () => {
  it('stays inside the box outline from the viewing spot, wings, horns and all', () => {
    for (const s of ROOMS)
      for (let t = 0; t < LAP_S * POKE_EVERY_S; t += 0.37)
        for (const [u, reach] of [[0, 0.11], [0.1, 0.045], [0.23, 0.05], [0.3, 0.158], [0.5, 0.05], [1, 0.05]]) {
          const p = dragonAt(s, t, u);
          const r = reach * DRAGON_SCALE * boxUnit(s);
          for (const o of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]])
            if (!withinOutline(s, [p[0] + o[0], p[1] + o[1], p[2] + o[2]])) expect.fail(`t ${t} u ${u} box ${JSON.stringify(s)}`);
        }
  });
  it('comes right out of the box now and then, and is otherwise inside', () => {
    for (const s of ROOMS) {
      let out = 0;
      for (let t = 0; t < POKE_EVERY_S; t += 0.1) {
        if (!inside(s, dragonAt(s, t, 0))) out++;
        if (pokeAmount(t) === 0) expect(inside(s, dragonAt(s, t, 0))).toBe(true);
        expect(inside(s, dragonAt(s, t, 0.5))).toBe(true);
      }
      expect(out).toBeGreaterThan(10);
      expect(out).toBeLessThan(80);
    }
  });
  it('moves smoothly, with no jumps in time or along its body', () => {
    const s = ROOMS[1];
    for (let t = 0; t < 120; t += 0.033) {
      expect(length(sub(dragonAt(s, t + 0.033, 0), dragonAt(s, t, 0)))).toBeLessThan(0.05);
    }
    for (let t = 0; t < 60; t += 0.5)
      for (let u = 0; u < 1; u += 0.02) expect(length(sub(dragonAt(s, t, u + 0.02), dragonAt(s, t, u)))).toBeLessThan(0.15);
  });
  it('is the same in every window at the same time', () => {
    expect(dragonAt(DEFAULT_ROOM, 1234.5, 0.2)).toEqual(dragonAt({ ...DEFAULT_ROOM }, 1234.5, 0.2));
    expect(dragonGirth(1)).toBeLessThan(dragonGirth(0.3));
  });
});

describe('the sky', () => {
  it('puts far things behind the whole box', () => {
    for (const s of ROOMS) {
      const f = eyeFrame(s);
      for (const x of [-1, 0, 1])
        for (const y of [-1, 0, 1]) {
          const p = farPoint(f, x, y, f.behind);
          for (const cx of [-0.5, 0.5])
            for (const cy of [0, 1])
              for (const cz of [-0.5, 0.5]) {
                const corner: V3 = [cx * s.box.width, cy * s.box.height, cz * s.box.depth];
                expect(dot(sub(p, f.eye), f.forward)).toBeGreaterThanOrEqual(dot(sub(corner, f.eye), f.forward) - 1e-9);
              }
        }
    }
  });
  it('is the same sky every time', () => {
    const a = seeded(7);
    const b = seeded(7);
    const list = Array.from({ length: 50 }, a);
    expect(list).toEqual(Array.from({ length: 50 }, b));
    expect(Math.min(...list)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...list)).toBeLessThan(1);
    expect(new Set(list).size).toBe(50);
  });
});
