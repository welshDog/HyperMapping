import * as THREE from 'three';
import { boxFaces } from '../sim/box';
import { ROOM_SIDES } from '../surfaces/types';
import type { RoomContent } from './content';
import type { RoomSettings } from './settings';

/** One colour per box corner, so the same corner has the same dot on every side that shares it. */
const CORNER_COLOURS = [0xff4d6d, 0x22d3ee, 0xa3e635, 0xf472b6, 0xa78bfa, 0xfacc15, 0xffffff, 0x38bdf8];
const SIDE_COLOUR = { front: '#22d3ee', right: '#f472b6', left: '#a3e635', top: '#facc15', back: '#a78bfa' } as const;

function label(text: string, colour: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.font = 'bold 64px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(text, 128, 50);
  return new THREE.CanvasTexture(c);
}

const v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);

/**
 * The Check corners picture: side names and coloured corner dots on the glass, the box's outline, and a long
 * grid tunnel, a cube and a ring with a moving ball INSIDE. When sides, turns and pins are right, every line
 * carries on across the box's edges. `glass` is the side being drawn: the grid is cut off there, or its near
 * wall would hang between the viewer and the box.
 */
export function buildCheckCorners({ box }: RoomSettings, glass: THREE.Plane): RoomContent {
  const group = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    trash.push(x);
    return x;
  };
  const size = Math.min(box.width, box.height, box.depth);
  const mid = box.height / 2;
  const lines = (points: THREE.Vector3[], colour: number, opacity = 1, cut = false) =>
    group.add(
      new THREE.LineSegments(
        keep(new THREE.BufferGeometry().setFromPoints(points)),
        keep(new THREE.LineBasicMaterial({ color: colour, transparent: opacity < 1, opacity, clippingPlanes: cut ? [glass] : null })),
      ),
    );

  const faces = boxFaces({ ...box, yawDeg: 0 });
  const outline: THREE.Vector3[] = [];
  const corners = new Map<string, THREE.Vector3>();
  for (const f of faces)
    f.corners.forEach((c, i) => {
      outline.push(v3(c), v3(f.corners[(i + 1) % 4]));
      corners.set(c.map((n) => n.toFixed(6)).join(), v3(c));
    });
  lines(outline, 0x88ffff);

  const dot = keep(new THREE.SphereGeometry(size * 0.035, 16, 12));
  // Sorted by position, so a corner keeps its colour whatever order the sides list it in.
  [...corners.values()]
    .sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z)
    .forEach((p, i) => {
      const m = new THREE.Mesh(dot, keep(new THREE.MeshBasicMaterial({ color: CORNER_COLOURS[i] })));
      m.position.copy(p);
      group.add(m);
    });

  // Side names, just inside the glass, reading the right way up from outside.
  for (const f of faces) {
    const side = ROOM_SIDES.find((s) => s === f.id);
    if (!side) continue;
    const [tl, tr, , bl] = f.corners.map(v3);
    const right = tr.clone().sub(tl);
    const up = tl.clone().sub(bl);
    const w = Math.min(right.length() * 0.6, up.length() * 1.2);
    const plane = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(w, (w * 96) / 256)),
      keep(new THREE.MeshBasicMaterial({ map: keep(label(side.toUpperCase(), SIDE_COLOUR[side])), transparent: true, depthWrite: false })),
    );
    const n = v3(f.normal);
    plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right.normalize(), up.clone().normalize(), n));
    plane.position.copy(bl).add(tr).multiplyScalar(0.5).addScaledVector(up, 0.3).addScaledVector(n, -size * 0.01);
    group.add(plane);
  }

  // A room far bigger than the box: a floor, ceiling and four walls of grid lines all around it.
  const R = Math.max(box.width, box.height, box.depth) * 3;
  const grid: THREE.Vector3[] = [];
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const a = -R + (2 * R * i) / N;
    for (const s of [-R, R]) {
      grid.push(new THREE.Vector3(a, mid + s, -R), new THREE.Vector3(a, mid + s, R), new THREE.Vector3(-R, mid + s, a), new THREE.Vector3(R, mid + s, a));
      grid.push(new THREE.Vector3(a, mid - R, s), new THREE.Vector3(a, mid + R, s), new THREE.Vector3(-R, mid + a, s), new THREE.Vector3(R, mid + a, s));
      grid.push(new THREE.Vector3(s, mid - R, a), new THREE.Vector3(s, mid + R, a), new THREE.Vector3(s, mid + a, -R), new THREE.Vector3(s, mid + a, R));
    }
  }
  lines(grid, 0x5b6cff, 0.55, true);

  const cube = new THREE.LineSegments(
    keep(new THREE.EdgesGeometry(keep(new THREE.BoxGeometry(size * 0.35, size * 0.35, size * 0.35)))),
    keep(new THREE.LineBasicMaterial({ color: 0xff66dd })),
  );
  cube.position.y = mid;
  group.add(cube);

  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(size * 0.42, size * 0.012, 8, 72)), keep(new THREE.MeshBasicMaterial({ color: 0xff3344 })));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = mid;
  const ball = new THREE.Mesh(keep(new THREE.SphereGeometry(size * 0.06, 20, 14)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })));
  group.add(ring, ball);

  return {
    group,
    tick(t) {
      cube.rotation.set(t * 0.3, t * 0.4, 0);
      ball.position.set(size * 0.42 * Math.sin(t * 0.8), mid, size * 0.42 * Math.cos(t * 0.8));
    },
    dispose: () => trash.forEach((x) => x.dispose()),
  };
}
