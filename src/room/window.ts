import { boxFaces } from '../sim/box';
import { cross, dot, length, normalize, sub, type Mat4, type V3 } from '../sim/math';
import type { RoomFace } from '../surfaces/types';
import type { RoomSettings } from './settings';

/**
 * Each side of the box is a window into one shared 3D world. World space here is the box's own: it stands on
 * y = 0, centred on the origin, its front face towards +Z.
 */
export interface WindowCamera {
  /** False when the viewer cannot see this side (it faces away): draw nothing. */
  visible: boolean;
  view: Mat4;
  proj: Mat4;
}

const FAR = 200;

export function viewerEye(s: RoomSettings): V3 {
  const a = (s.viewer.sideDeg * Math.PI) / 180;
  return [s.viewer.distance * Math.sin(a), s.viewer.eyeHeight, s.viewer.distance * Math.cos(a)];
}

/**
 * The box corners under a face's four pins, in pin order tl, tr, br, bl. `turn` is how many corners round the
 * side the tl pin sits from the side's own top-left (seen from outside; the top's "top" is its back edge).
 */
export function pinCorners(box: RoomSettings['box'], face: RoomFace): V3[] {
  const side = boxFaces({ ...box, yawDeg: 0 }).find((f) => f.id === face.side)!;
  return [0, 1, 2, 3].map((i) => side.corners[(i + face.turn) % 4]);
}

/**
 * The off-axis camera that draws exactly what the viewer's eye would see through this side, with the side
 * filling the picture. `overscan` widens the picture on every edge by that fraction of the side.
 */
export function windowCamera(s: RoomSettings, face: RoomFace, overscan = 0): WindowCamera {
  const eye = viewerEye(s);
  const [tl, tr, , bl] = pinCorners(s.box, face);
  const across = sub(tr, tl);
  const upward = sub(tl, bl);
  const w = length(across);
  const h = length(upward);
  const right = normalize(across);
  const up = normalize(upward);
  const out = cross(right, up); // the outward normal
  const toEye = sub(eye, bl);
  const d = dot(toEye, out); // how far in front of the glass the eye is
  const visible = d > 1e-3;
  // Close to the eye, so things that come OUT of the box are drawn too.
  const near = Math.max(1e-3, d * 0.05);
  const k = near / Math.max(d, 1e-3);
  const l = (-dot(toEye, right) - overscan * w) * k;
  const r = (-dot(toEye, right) + (1 + overscan) * w) * k;
  const b = (-dot(toEye, up) - overscan * h) * k;
  const t = (-dot(toEye, up) + (1 + overscan) * h) * k;
  return {
    visible,
    view: [
      ...right, -dot(right, eye),
      ...up, -dot(up, eye),
      ...out, -dot(out, eye),
      0, 0, 0, 1,
    ],
    proj: [
      (2 * near) / (r - l), 0, (r + l) / (r - l), 0,
      0, (2 * near) / (t - b), (t + b) / (t - b), 0,
      0, 0, -(FAR + near) / (FAR - near), (-2 * FAR * near) / (FAR - near),
      0, 0, -1, 0,
    ],
  };
}
