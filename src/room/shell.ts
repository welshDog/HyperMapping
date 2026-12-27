import * as THREE from 'three';
import { boxFaces } from '../sim/box';
import type { RoomSettings } from './settings';
import { boxUnit, seeded } from './universe';
import { viewerEye, windowCamera } from './window';

/**
 * The closed box: dark tiles with light breathing through the cracks, and the box's glowing edges. Opening
 * sends light along the edges to the corner nearest the viewer; the tiles break off from there and tumble in.
 */

/** Tiles along each side of a face. */
const GRID = 6;

const TILE_VERT = /* glsl */ `
  attribute vec3 middle; attribute vec3 inward; attribute vec3 axis; attribute vec2 at; attribute float late;
  uniform float tiles; uniform float unit;
  varying vec2 vAt; varying vec3 vHome; varying float vGo;
  vec3 turn(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
  void main() {
    float go = clamp((tiles - late * 0.62) / 0.38, 0.0, 1.0);
    float q = go * go;
    vec3 p = middle + turn(position - middle, axis, q * 5.5) * (1.0 - smoothstep(0.35, 1.0, go));
    p += inward * unit * (0.004 + min(go * 4.0, 1.0) * 0.09 + q * 1.5);
    p.y -= q * go * unit * 0.45;
    vAt = at; vHome = middle; vGo = go;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const TILE_FRAG = /* glsl */ `
  uniform float time; uniform float race; uniform float unit; uniform float bass;
  varying vec2 vAt; varying vec3 vHome; varying float vGo;
  void main() {
    float d = max(abs(vAt.x), abs(vAt.y));
    float crack = smoothstep(0.93, 1.0, d) + 0.16 * smoothstep(0.55, 1.0, d);
    // Slow patches of light moving about behind the tiles: something is in there.
    vec3 h = vHome / unit * 3.0;
    float patches = 0.5 + 0.5 * sin(h.x * 1.7 + time * 0.5) * sin(h.y * 1.9 - time * 0.4) * cos(h.z * 1.5 + time * 0.3);
    float breath = 0.65 + 0.35 * sin(time * 1.1);
    float power = mix(patches * patches * breath * 0.55 + bass * (0.1 + 0.4 * patches), 0.9, race);
    vec3 tint = mix(vec3(0.03, 0.62, 0.9), vec3(0.42, 0.16, 0.95), patches);
    gl_FragColor = vec4(vec3(0.0025, 0.003, 0.008) + tint * crack * power * (1.0 - 0.5 * vGo), 1.0);
    #include <colorspace_fragment>
  }`;

const EDGE_VERT = /* glsl */ `
  attribute float run;
  varying float vRun;
  void main() { vRun = run; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const EDGE_FRAG = /* glsl */ `
  uniform float time; uniform float race; uniform float bass;
  varying float vRun;
  void main() {
    float front = race * 1.25;
    float done = smoothstep(vRun - 0.02, vRun + 0.06, front) * step(0.001, race);
    float head = exp(-pow((vRun - front) * 9.0, 2.0)) * step(0.001, race) * (1.0 - smoothstep(0.85, 1.0, race));
    float idle = 0.1 + 0.05 * sin(time * 1.1) + 0.15 * bass;
    vec3 cyan = vec3(0.016, 0.65, 0.85);
    gl_FragColor = vec4(cyan * mix(idle, 0.75, done) + vec3(0.7, 0.95, 1.0) * head, 1.0);
    #include <colorspace_fragment>
  }`;

const vec = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);

export interface Shell {
  group: THREE.Group;
  /** `race` and `tiles` run 0 to 1 (see `stages`). `bass`: something inside is thumping. */
  tick(time: number, race: number, tiles: number, bass: number): void;
  dispose(): void;
}

export function buildShell(settings: RoomSettings): Shell {
  const group = new THREE.Group();
  const unit = boxUnit(settings);
  const eye = vec(viewerEye(settings));
  const sides = boxFaces({ ...settings.box, yawDeg: 0 });
  const uniforms = { time: { value: 0 }, race: { value: 0 }, tiles: { value: 0 }, bass: { value: 0 }, unit: { value: unit } };
  const rnd = seeded(88);

  // The box corner nearest the viewer: the light ends there, and the breaking starts there.
  const corners = sides.flatMap((f) => f.corners.map(vec));
  const nearest = corners.reduce((a, b) => (b.distanceToSquared(eye) < a.distanceToSquared(eye) ? b : a));
  const longest = Math.max(...corners.map((c) => c.distanceTo(nearest)));

  // Only the sides the viewer can see have tiles: once they fall, there is nothing but space behind.
  const pos: number[] = [];
  const middle: number[] = [];
  const inward: number[] = [];
  const axis: number[] = [];
  const at: number[] = [];
  const late: number[] = [];
  const index: number[] = [];
  for (const f of sides) {
    if (f.id === 'bottom' || !windowCamera(settings, { side: f.id, turn: 0 }).visible) continue;
    const [tl, tr, , bl] = f.corners.map(vec);
    const x = tr.clone().sub(tl);
    const y = bl.clone().sub(tl);
    // Corners nudged about (not the outer ones), so it looks cracked rather than tiled.
    const knots = Array.from({ length: (GRID + 1) ** 2 }, (_, k) => {
      const i = k % (GRID + 1);
      const j = Math.floor(k / (GRID + 1));
      const nx = (rnd() - 0.5) * 0.62;
      const ny = (rnd() - 0.5) * 0.62;
      return tl
        .clone()
        .addScaledVector(x, (i + (i > 0 && i < GRID ? nx : 0)) / GRID)
        .addScaledVector(y, (j + (j > 0 && j < GRID ? ny : 0)) / GRID);
    });
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const k = j * (GRID + 1) + i;
        const quad = [knots[k], knots[k + 1], knots[k + GRID + 2], knots[k + GRID + 1]];
        const m = quad.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25);
        const spin = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        const wait = Math.min(1, (m.distanceTo(nearest) / longest) * 0.82 + rnd() * 0.18);
        const first = pos.length / 3;
        quad.forEach((p, c) => {
          pos.push(p.x, p.y, p.z);
          middle.push(m.x, m.y, m.z);
          inward.push(-f.normal[0], -f.normal[1], -f.normal[2]);
          axis.push(spin.x, spin.y, spin.z);
          at.push(c === 0 || c === 3 ? -1 : 1, c < 2 ? -1 : 1);
          late.push(wait);
        });
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
  }
  const tileGeo = new THREE.BufferGeometry();
  const set = (name: string, data: number[], size: number) => tileGeo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  set('position', pos, 3);
  set('middle', middle, 3);
  set('inward', inward, 3);
  set('axis', axis, 3);
  set('at', at, 2);
  set('late', late, 1);
  tileGeo.setIndex(index);
  const tileMat = new THREE.ShaderMaterial({ vertexShader: TILE_VERT, fragmentShader: TILE_FRAG, side: THREE.DoubleSide, uniforms });
  const tileMesh = new THREE.Mesh(tileGeo, tileMat);
  tileMesh.frustumCulled = false;

  // The edges, as rods with real thickness. `run` is 0 at the far corner and 1 at the nearest one.
  const edgePos: number[] = [];
  const run: number[] = [];
  const seen = new Set<string>();
  const runAt = (p: THREE.Vector3) => {
    const { width, height, depth } = settings.box;
    return 1 - (Math.abs(p.x - nearest.x) / width + Math.abs(p.y - nearest.y) / height + Math.abs(p.z - nearest.z) / depth) / 3;
  };
  for (const f of sides)
    f.corners.forEach((ca, i) => {
      const cb = f.corners[(i + 1) % 4];
      const key = [ca, cb].map((p) => p.map((n) => n.toFixed(5)).join()).sort().join('|');
      if (seen.has(key)) return;
      seen.add(key);
      const a = vec(ca);
      const way = vec(cb).sub(a);
      const rod = new THREE.CylinderGeometry(unit * 0.004, unit * 0.004, way.length(), 5, 1, true).toNonIndexed();
      rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
      const mid = a.clone().addScaledVector(way, 0.5);
      rod.translate(mid.x, mid.y, mid.z);
      const p = rod.attributes.position;
      const v = new THREE.Vector3();
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        edgePos.push(v.x, v.y, v.z);
        run.push(runAt(v));
      }
      rod.dispose();
    });
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  edgeGeo.setAttribute('run', new THREE.Float32BufferAttribute(run, 1));
  const edgeMat = new THREE.ShaderMaterial({ vertexShader: EDGE_VERT, fragmentShader: EDGE_FRAG, side: THREE.DoubleSide, uniforms });
  const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
  edgeMesh.frustumCulled = false;
  group.add(tileMesh, edgeMesh);

  return {
    group,
    tick(time, race, tiles, bass) {
      uniforms.time.value = time;
      uniforms.race.value = race;
      uniforms.tiles.value = tiles;
      uniforms.bass.value = bass;
      tileMesh.visible = tiles < 1;
    },
    dispose() {
      for (const x of [tileGeo, tileMat, edgeGeo, edgeMat]) x.dispose();
    },
  };
}
