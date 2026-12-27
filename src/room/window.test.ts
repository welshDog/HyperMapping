import { describe, expect, it } from 'vitest';
import { mul, transformPoint, type V3 } from '../sim/math';
import type { RoomFace } from '../surfaces/types';
import type { RoomSettings } from './settings';
import { pinCorners, viewerEye, windowCamera } from './window';

const S: RoomSettings = { box: { width: 0.5, height: 0.7, depth: 0.3 }, viewer: { distance: 2.2, sideDeg: 35, eyeHeight: 1.5 } };
/** World point -> picture space (0..1, v down) of a window. */
const see = (s: RoomSettings, f: RoomFace, p: V3, overscan = 0) => {
  const c = windowCamera(s, f, overscan);
  const [x, y, , w] = transformPoint(mul(c.proj, c.view), p);
  return [(x / w) * 0.5 + 0.5, 0.5 - (y / w) * 0.5];
};
/** Where the line from the eye to `p` crosses the plane of a side. */
const onGlass = (s: RoomSettings, f: RoomFace, uv: number[]): V3 => {
  const [tl, tr, , bl] = pinCorners(s.box, f);
  return [0, 1, 2].map((i) => tl[i] + (tr[i] - tl[i]) * uv[0] + (bl[i] - tl[i]) * uv[1]) as V3;
};
const SIDES = ['front', 'right', 'top'] as const;
const TURNS = [0, 1, 2, 3] as const;

describe('windowCamera', () => {
  for (const side of SIDES)
    for (const turn of TURNS) {
      const f = { side, turn };
      it(`${side} turn ${turn}: the side fills the picture, pins in order`, () => {
        const want = [[0, 0], [1, 0], [1, 1], [0, 1]];
        pinCorners(S.box, f).forEach((c, i) => {
          const got = see(S, f, c);
          expect(got[0]).toBeCloseTo(want[i][0], 9);
          expect(got[1]).toBeCloseTo(want[i][1], 9);
        });
      });
      it(`${side} turn ${turn}: eye, picture point and object are on one line`, () => {
        const p: V3 = [0.05, 0.3, -0.4]; // inside and behind
        const g = onGlass(S, f, see(S, f, p));
        const eye = viewerEye(S);
        const a = p.map((v, i) => v - eye[i]);
        const b = g.map((v, i) => v - eye[i]);
        const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        expect(Math.hypot(...cross)).toBeLessThan(1e-9);
      });
    }

  it('neighbouring windows agree along the edge they share, whatever is seen there', () => {
    const eye = viewerEye(S);
    for (const h of [0.1, 0.35, 0.65]) {
      const edge: V3 = [0.25, h, 0.15]; // on the front/right edge
      for (const depth of [0.8, 1.2, 4]) {
        const p = edge.map((v, i) => eye[i] + (v - eye[i]) * depth) as V3; // in front of, or behind, the glass
        for (const side of ['front', 'right'] as const)
          for (const turn of TURNS) {
            const f = { side, turn };
            onGlass(S, f, see(S, f, p)).forEach((v, i) => expect(v).toBeCloseTo(edge[i], 9));
          }
      }
    }
  });

  it('knows which sides the viewer can see', () => {
    const seen = (['front', 'back', 'left', 'right', 'top'] as const).filter((side) => windowCamera(S, { side, turn: 0 }).visible);
    expect(seen).toEqual(['front', 'right', 'top']);
  });

  it('overscan shows the same thing, slightly smaller', () => {
    const [u, v] = see(S, { side: 'front', turn: 0 }, pinCorners(S.box, { side: 'front', turn: 0 })[0], 0.1);
    expect(u).toBeCloseTo(0.1 / 1.2, 9);
    expect(v).toBeCloseTo(0.1 / 1.2, 9);
  });
});
