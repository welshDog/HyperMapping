import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { V3 } from '../sim/math';
import type { RoomContent } from './content';
import type { RoomSettings } from './settings';
import { buildShell } from './shell';
import { ease, stages } from './show';
import { boxCentre, boxUnit, DRAGON_SCALE, dragonAt, dragonGirth, eyeFrame, farPoint, LAP_S, seeded } from './universe';

/**
 * The Little Universe: a crystal core, floating islands, deep space and a red Welsh dragon made of light.
 *
 * Every side of the box has its own camera, turned its own way. So nothing here may face "the camera" (sprites,
 * points, view-space tricks): it would not match at the box's edges. Flat glows are built facing the viewer's
 * eye instead, which is the same for every side.
 */

const CYAN = 0x22d3ee;
const VIOLET = 0x8b5cf6;
const PINK = 0xf472b6;
const RED = 0xff1f3a;
const GOLD = 0xffb52e;

const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** Flat-shaded solid lit by the core, with its own glow and a bright rim. */
const SOLID_VERT = /* glsl */ `
  attribute vec3 tint;
  attribute float glow;
  varying vec3 vP; varying vec3 vTint; varying float vGlow;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    vP = p.xyz; vTint = tint; vGlow = glow;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const SOLID_FRAG = /* glsl */ `
  uniform vec3 core; uniform vec3 rim; uniform float unit; uniform float power;
  varying vec3 vP; varying vec3 vTint; varying float vGlow;
  void main() {
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    vec3 v = normalize(cameraPosition - vP);
    if (dot(n, v) < 0.0) n = -n;
    vec3 toCore = core - vP;
    float near = 1.0 / (1.0 + dot(toCore, toCore) / (unit * unit) * 3.0);
    float lit = max(dot(n, normalize(toCore)), 0.0) * near * 1.6 * power + max(n.y, 0.0) * 0.18 + 0.14;
    float edge = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    gl_FragColor = vec4(vTint * (lit + vGlow) + rim * edge * (0.2 + 0.4 * power), 1.0);
    #include <colorspace_fragment>
  }`;

/** Soft round light, added on top of what is behind it. */
const LIGHT_VERT = /* glsl */ `
  attribute vec3 tint; attribute vec2 at; attribute vec2 twinkle;
  uniform float time; uniform float sparkle;
  varying vec3 vTint; varying vec2 vAt;
  void main() {
    vAt = at;
    vTint = tint * (1.0 - twinkle.y * (0.5 + 0.5 * sin(time * 1.7 + twinkle.x)));
    // High sounds: each star glitters in its own time, so the sky as a whole never flashes.
    float glint = max(sin(time * 5.0 + twinkle.x * 13.0), 0.0);
    vTint *= 1.0 + sparkle * step(0.5, twinkle.y) * glint * 2.2;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const LIGHT_FRAG = /* glsl */ `
  uniform float sharp;
  varying vec3 vTint; varying vec2 vAt;
  void main() {
    float d = 1.0 - min(length(vAt), 1.0);
    gl_FragColor = vec4(vTint * pow(d, sharp), 1.0);
    #include <colorspace_fragment>
  }`;

/** Give a shape one colour and glow, and drop what the shader does not use. */
function paint(geo: THREE.BufferGeometry, colour: number, glow: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const n = g.attributes.position.count;
  const c = new THREE.Color(colour);
  const tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(tint, i * 3);
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  return g;
}

function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

/** A thin rod from a to b: real thickness, so it matches across sides (lines do not). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, colour: number, glow: number): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, way.length(), 5, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return paint(g, colour, glow);
}

interface Glow {
  at: THREE.Vector3;
  size: number;
  colour: THREE.Color;
  phase?: number;
  /** How much of its light comes and goes, 0 to 1. */
  twinkle?: number;
}

/** Many soft lights as one mesh, all facing the viewer. */
function glows(list: Glow[], right: THREE.Vector3, up: THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [];
  const tint: number[] = [];
  const at: number[] = [];
  const twinkle: number[] = [];
  const index: number[] = [];
  list.forEach((s, i) => {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = s.at.clone().addScaledVector(right, x * s.size).addScaledVector(up, y * s.size);
      pos.push(p.x, p.y, p.z);
      tint.push(s.colour.r, s.colour.g, s.colour.b);
      at.push(x, y);
      twinkle.push(s.phase ?? 0, s.twinkle ?? 0);
    }
    const k = i * 4;
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  g.setAttribute('twinkle', new THREE.Float32BufferAttribute(twinkle, 2));
  g.setIndex(index);
  return g;
}

/** An island about 1 wide: rock hanging down, glowing moss on top, neon crystals. */
function island(rnd: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rock = new THREE.ConeGeometry(0.5, 0.75, 7, 3);
  const p = rock.attributes.position;
  // Seeded by position, so the corners shared by two triangles stay together.
  for (let i = 0; i < p.count; i++) {
    const j = 1 + 0.28 * Math.sin(p.getX(i) * 23 + p.getY(i) * 17 + p.getZ(i) * 31);
    p.setX(i, p.getX(i) * j);
    p.setZ(i, p.getZ(i) * j);
  }
  rock.rotateX(Math.PI);
  rock.translate(0, -0.375, 0);
  parts.push(paint(rock, 0x4c3f8f, 0.12));
  const moss = new THREE.CylinderGeometry(0.5, 0.42, 0.09, 9);
  parts.push(paint(moss, 0x0f9f8f, 0.1));
  const colours = [CYAN, PINK, VIOLET];
  const count = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < count; i++) {
    const h = 0.22 + rnd() * 0.42;
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(rnd()) * 0.32;
    const c = new THREE.OctahedronGeometry(1);
    c.scale(0.07, h / 1.6, 0.07);
    c.rotateZ((rnd() - 0.5) * 0.7);
    c.translate(Math.cos(a) * r, h / 2.4, Math.sin(a) * r);
    parts.push(paint(c, colours[i % 3], 0.75));
  }
  return join(parts);
}

/** Facing +Z, up +Y, in box units. */
function dragonHead(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, colour: number, glow: number) => parts.push(paint(g, colour, glow));
  const skull = new THREE.IcosahedronGeometry(1, 1);
  skull.scale(0.031, 0.029, 0.042);
  add(skull, RED, 0.4);
  const snout = new THREE.CylinderGeometry(0.013, 0.026, 0.062, 6);
  snout.scale(1, 1, 0.75);
  snout.rotateX(Math.PI / 2);
  snout.translate(0, 0.004, 0.058);
  add(snout, RED, 0.45);
  const jaw = new THREE.CylinderGeometry(0.008, 0.02, 0.058, 5);
  jaw.scale(1, 1, 0.45);
  jaw.rotateX(Math.PI / 2 + 0.32);
  jaw.translate(0, -0.021, 0.046);
  add(jaw, 0xd0142c, 0.35);
  const mouth = new THREE.IcosahedronGeometry(1, 0);
  mouth.scale(0.012, 0.007, 0.026);
  mouth.translate(0, -0.011, 0.052);
  add(mouth, GOLD, 1.6);
  for (const side of [-1, 1]) {
    const horn = new THREE.ConeGeometry(0.0085, 0.066, 5);
    horn.rotateX(-1.05);
    horn.rotateY(side * 0.35);
    horn.translate(side * 0.019, 0.043, -0.03);
    add(horn, GOLD, 0.6);
    const ear = new THREE.ConeGeometry(0.009, 0.04, 4);
    ear.rotateZ(-side * 1.1);
    ear.rotateY(side * 0.5);
    ear.translate(side * 0.042, 0.012, -0.018);
    add(ear, PINK, 0.4);
    const eye = new THREE.IcosahedronGeometry(0.0085, 1);
    eye.translate(side * 0.023, 0.017, 0.022);
    add(eye, 0xbffcff, 2.2);
    const nostril = new THREE.IcosahedronGeometry(0.0042, 0);
    nostril.translate(side * 0.008, 0.012, 0.085);
    add(nostril, GOLD, 1.2);
  }
  return join(parts);
}

/** The wing on the +X side, in box units, root at the origin and front edge towards +Z. */
function dragonWing(side: 1 | -1): THREE.BufferGeometry {
  const root = new THREE.Vector3(0, 0, 0);
  const wrist = new THREE.Vector3(side * 0.07, 0.03, 0.035);
  const tips = [
    [0.158, 0.006, 0.012],
    [0.142, -0.002, -0.048],
    [0.098, -0.006, -0.085],
    [0.04, -0.004, -0.08],
  ].map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
  const parts: THREE.BufferGeometry[] = [];
  const sheet: THREE.Vector3[] = [];
  tips.forEach((tip, i) => {
    parts.push(rod(wrist, tip, 0.0022, GOLD, 0.45));
    const next = tips[i + 1] ?? root;
    // The edge between two fingers curves in, like a bat's wing.
    const mid = tip.clone().add(next).multiplyScalar(0.5).lerp(wrist, 0.28);
    sheet.push(wrist, tip, mid, wrist, mid, next);
  });
  parts.push(rod(root, wrist, 0.0045, RED, 0.45));
  parts.push(paint(new THREE.BufferGeometry().setFromPoints(sheet), 0xe11d48, 0.35));
  return join(parts);
}

/** Two bent legs with claws, hanging from the body. */
function dragonLegs(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Vector3(side * 0.018, -0.012, 0);
    const knee = new THREE.Vector3(side * 0.036, -0.03, -0.012);
    const foot = new THREE.Vector3(side * 0.034, -0.048, 0.008);
    parts.push(rod(hip, knee, 0.0085, RED, 0.35), rod(knee, foot, 0.006, RED, 0.35));
    for (const x of [-0.007, 0, 0.007]) {
      const claw = new THREE.ConeGeometry(0.0028, 0.016, 4);
      claw.rotateX(Math.PI / 2);
      claw.translate(foot.x + x, foot.y, foot.z + 0.009);
      parts.push(paint(claw, GOLD, 0.7));
    }
  }
  return join(parts);
}

/** The arrow at the end of a Welsh dragon's tail, pointing towards -Z. */
function dragonTailTip(): THREE.BufferGeometry {
  const tip = new THREE.ConeGeometry(0.026, 0.055, 4);
  tip.scale(1, 1, 0.3);
  tip.rotateX(-Math.PI / 2);
  tip.translate(0, 0, -0.018);
  return paint(tip, RED, 0.6);
}

const RINGS = 60;
const AROUND = 8;
const SPIKES = 26;

/** The body is rebuilt each frame along the swimming line; only its colours stay put. */
function dragonBody(): THREE.BufferGeometry {
  const tint: number[] = [];
  const glow: number[] = [];
  const index: number[] = [];
  const red = new THREE.Color(RED);
  const deep = new THREE.Color(0xb0126a);
  const belly = new THREE.Color(GOLD);
  for (let i = 0; i <= RINGS; i++)
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * 2 * Math.PI;
      const under = Math.sin(a) < -0.6;
      const c = under ? belly.clone().multiplyScalar(0.75) : red.clone().lerp(deep, (i / RINGS) * 0.8);
      tint.push(c.r, c.g, c.b);
      glow.push(i % 4 < 2 ? 0.32 : 0.5); // bands of scales
      if (i < RINGS) {
        const k = i * AROUND + j;
        const n = i * AROUND + ((j + 1) % AROUND);
        index.push(k, n, k + AROUND, n, n + AROUND, k + AROUND);
      }
    }
  const spike = new THREE.Color(GOLD);
  const first = (RINGS + 1) * AROUND;
  for (let i = 0; i < SPIKES * 3; i++) {
    tint.push(spike.r, spike.g, spike.b);
    glow.push(0.55);
    index.push(first + i);
  }
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array((first + SPIKES * 3) * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(index);
  return g;
}

/** A paw print, from -1 to 1: the pad's outline, then four toes. */
const PAW_PAD = [[0, -0.05], [0.34, -0.3], [0.46, -0.68], [0.18, -0.82], [0, -0.74], [-0.18, -0.82], [-0.46, -0.68], [-0.34, -0.3]];
const PAW_TOES = [[-0.72, 0.02], [-0.3, 0.5], [0.3, 0.5], [0.72, 0.02]];

export function buildLittleUniverse(settings: RoomSettings): RoomContent {
  const group = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    trash.push(x);
    return x;
  };
  const unit = boxUnit(settings);
  const centre = vec(boxCentre(settings));
  const frame = eyeFrame(settings);
  const right = vec(frame.right);
  const up = vec(frame.up);
  const rnd = seeded(20261227);

  /** How brightly the core shines, 0 to 1. */
  const power = { value: 1 };
  const solid = (rim: number) =>
    keep(
      new THREE.ShaderMaterial({
        vertexShader: SOLID_VERT,
        fragmentShader: SOLID_FRAG,
        side: THREE.DoubleSide,
        uniforms: { core: { value: centre }, unit: { value: unit }, power, rim: { value: new THREE.Color(rim) } },
      }),
    );
  const time = { value: 0 };
  const sparkle = { value: 0 };
  const light = (sharp: number) =>
    keep(
      new THREE.ShaderMaterial({
        vertexShader: LIGHT_VERT,
        fragmentShader: LIGHT_FRAG,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: { sharp: { value: sharp }, time, sparkle },
      }),
    );
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.frustumCulled = false; // small scene, and the body moves without its bounds being updated
    group.add(m);
    return m;
  };
  const cool = solid(0x3b82f6);

  // --- The closed box's tiles, and its glowing edges.
  const shell = keep(buildShell(settings));
  const outside = new THREE.Group(); // the shell shows when everything else is still hidden
  outside.add(shell.group, group);

  // --- Deep space: all behind the box, seen through it.
  const far = (x: number, y: number, depth: number) => vec(farPoint(frame, x, y, depth));
  const across = (depth: number) => frame.spread * depth; // half the view's width at that depth
  const clouds: Glow[] = [
    [-0.5, 0.35, 0.95, VIOLET, 0.06],
    [0.55, -0.3, 0.9, 0x2563eb, 0.06],
    [0.25, 0.6, 0.7, PINK, 0.03],
    [-0.55, -0.55, 0.7, 0x0891b2, 0.035],
  ].map(([x, y, size, colour, bright]) => {
    const depth = frame.behind * 7;
    return { at: far(x, y, depth), size: size * across(depth), colour: new THREE.Color(colour).multiplyScalar(bright) };
  });
  mesh(glows(clouds, right, up), light(1.6));

  const starColours = [0xffffff, 0xbfe9ff, 0xffd6f0, 0xd8ccff];
  const stars: Glow[] = [];
  for (let i = 0; i < 520; i++) {
    const depth = frame.behind * (1.3 + rnd() * 5);
    stars.push({
      at: far(rnd() * 2.1 - 1.05, rnd() * 2.1 - 1.05, depth),
      size: across(depth) * (0.007 + 0.022 * Math.pow(rnd(), 6)),
      colour: new THREE.Color(starColours[i % 4]).multiplyScalar(0.55 + rnd() * 0.45),
      phase: rnd() * 6.28,
      twinkle: 0.55,
    });
  }
  // The paw print, hiding among them.
  const pawDepth = frame.behind * 2.2;
  const paw = ([x, y]: number[]) => far(-0.44 + x * 0.2, 0.4 + y * 0.2, pawDepth);
  for (const p of [...PAW_PAD, ...PAW_TOES])
    stars.push({ at: paw(p), size: across(pawDepth) * (PAW_TOES.includes(p) ? 0.075 : 0.034), colour: new THREE.Color(0xffe08a), phase: p[0] * 3, twinkle: 0.25 });
  mesh(glows(stars, right, up), light(3.2));
  mesh(join(PAW_PAD.map((p, i) => rod(paw(p), paw(PAW_PAD[(i + 1) % PAW_PAD.length]), across(pawDepth) * 0.003, 0xffe08a, 0.35))), cool);

  // A ringed planet a long way off.
  const planetDepth = frame.behind * 3;
  const planet = new THREE.IcosahedronGeometry(1, 3);
  const ringBand = new THREE.RingGeometry(1.45, 2.05, 56);
  ringBand.rotateX(Math.PI / 2);
  const world = mesh(join([paint(planet, 0x7c3aed, 0.22), paint(ringBand, PINK, 0.12)]), solid(CYAN));
  world.position.copy(far(0.5, 0.42, planetDepth));
  world.scale.setScalar(across(planetDepth) * 0.115);
  world.rotation.set(0.45, 0, 0.35);

  // --- Islands: four in the box, six far behind it.
  const nearIslands = [0, 1, 2, 3].map(() => {
    const m = mesh(island(rnd), cool);
    m.scale.setScalar(unit * 0.17);
    return m;
  });
  const farIslands = [[-0.75, -0.1], [0.78, -0.12], [-0.3, 0.72], [0.12, -0.66], [-0.62, -0.6], [0.66, -0.62]].map(([x, y], i) => {
    const depth = frame.behind * (1.15 + i * 0.28);
    const m = mesh(island(rnd), cool);
    m.scale.setScalar(across(depth) * 0.2);
    m.position.copy(far(x, y, depth));
    return { m, home: m.position.clone(), bob: across(depth) * 0.02, phase: i * 1.7 };
  });

  // --- The crystal core.
  const heart = mesh(paint(new THREE.IcosahedronGeometry(1, 0), 0x67e8f9, 0.85), solid(0xffffff));
  heart.position.copy(centre);
  const cageGeo = new THREE.IcosahedronGeometry(1, 0);
  const cageEdges = new THREE.EdgesGeometry(cageGeo);
  const ends = cageEdges.attributes.position;
  const bars: THREE.BufferGeometry[] = [];
  for (let i = 0; i < ends.count; i += 2)
    bars.push(rod(new THREE.Vector3().fromBufferAttribute(ends, i), new THREE.Vector3().fromBufferAttribute(ends, i + 1), 0.022, VIOLET, 1.1));
  cageGeo.dispose();
  cageEdges.dispose();
  const cage = mesh(join(bars), cool);
  cage.position.copy(centre);
  const hoops = [CYAN, PINK].map((colour, i) => {
    const m = mesh(paint(new THREE.TorusGeometry(unit * (0.165 + i * 0.03), unit * 0.0028, 5, 64), colour, 0.9), cool);
    m.position.copy(centre);
    return m;
  });
  const halo = mesh(
    glows(
      [
        { at: new THREE.Vector3(), size: 1, colour: new THREE.Color(VIOLET).multiplyScalar(0.4) },
        { at: new THREE.Vector3(), size: 0.5, colour: new THREE.Color(CYAN).multiplyScalar(0.6) },
      ],
      right,
      up,
    ),
    light(2),
  );
  halo.position.copy(centre);

  // --- The dragon.
  const skin = solid(0xff7a3c);
  const body = mesh(dragonBody(), skin);
  const part = (geo: THREE.BufferGeometry) => mesh(geo, skin);
  const head = part(dragonHead());
  const wings = [part(dragonWing(1)), part(dragonWing(-1))];
  const legs = [part(dragonLegs()), part(dragonLegs())];
  const tail = part(dragonTailTip());

  const spine = Array.from({ length: RINGS + 1 }, () => ({ p: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3(), ahead: new THREE.Vector3() }));
  const basis = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);

  const placeOn = (m: THREE.Object3D, ring: number, grown: number, roll = 0) => {
    m.visible = grown > 0;
    m.scale.setScalar(unit * DRAGON_SCALE * grown);
    const s = spine[ring];
    m.position.copy(s.p);
    m.quaternion.setFromRotationMatrix(basis.makeBasis(s.side, s.up, s.ahead));
    if (roll) m.rotateZ(roll);
  };

  /** `out`: 0 while it is still light inside the core, 1 when it has unwound, head first. */
  const moveDragon = (t: number, out: number, loud: number) => {
    const come = (u: number) => ease((out - u * 0.55) / 0.45);
    // Straight from the core to its place: both are inside the box's outline, so all the way between is too.
    spine.forEach((s, i) => s.p.fromArray(dragonAt(settings, t, i / RINGS)).lerp(centre, 1 - come(i / RINGS)));
    spine.forEach((s, i) => {
      s.ahead.copy(spine[Math.max(0, i - 1)].p).sub(spine[Math.min(RINGS, i + 1)].p).normalize();
      s.side.crossVectors(UP, s.ahead).normalize();
      s.up.crossVectors(s.ahead, s.side);
    });
    // A ripple down the body, added after the directions so the head stays steady.
    spine.forEach((s, i) => {
      const u = i / RINGS;
      s.p.addScaledVector(s.side, Math.sin(u * 16 - t * 2.6) * 0.012 * unit * Math.min(1, u * 3) * come(u));
    });
    const pos = body.geometry.attributes.position as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    let k = 0;
    const put = (p: THREE.Vector3, side: THREE.Vector3, x: number, upward: THREE.Vector3, y: number) => {
      a[k++] = p.x + side.x * x + upward.x * y;
      a[k++] = p.y + side.y * x + upward.y * y;
      a[k++] = p.z + side.z * x + upward.z * y;
    };
    spine.forEach((s, i) => {
      const r = dragonGirth(i / RINGS) * unit * come(i / RINGS);
      for (let j = 0; j < AROUND; j++) {
        const angle = (j / AROUND) * 2 * Math.PI;
        put(s.p, s.side, Math.cos(angle) * r, s.up, Math.sin(angle) * r);
      }
    });
    for (let i = 0; i < SPIKES; i++) {
      const at = 2 + i * 2;
      const s = spine[at];
      const next = spine[at + 1];
      const grown = come(at / RINGS);
      const r = dragonGirth(at / RINGS) * unit * grown;
      put(s.p, s.side, 0, s.up, r * 0.9);
      put(next.p, next.side, 0, next.up, r * 0.9);
      put(next.p, next.side, 0, next.up, r * 0.9 + unit * 0.008 * grown + r * 0.55);
    }
    pos.needsUpdate = true;
    placeOn(head, 0, come(0));
    const flap = 0.25 + Math.sin(t * 3.2) * (0.5 + 0.3 * loud); // louder: bigger wing beats
    placeOn(wings[0], 18, come(18 / RINGS), flap);
    placeOn(wings[1], 18, come(18 / RINGS), -flap);
    placeOn(legs[0], 14, come(14 / RINGS));
    placeOn(legs[1], 30, come(0.5));
    placeOn(tail, RINGS, come(1));
  };

  return {
    group: outside,
    tick(t, open, sound) {
      const { race, tiles, core, dragon } = stages(open);
      // Kept small for the graphics chip. Every slow wave in the shaders runs at a multiple of 0.1, so they all
      // come round together after this long and nothing skips.
      time.value = t % (20 * Math.PI);
      shell.tick(time.value, race, tiles, sound.bass);
      sparkle.value = sound.treble;
      group.visible = tiles > 0; // shut: nothing can be seen, so nothing is drawn
      if (!group.visible) return;
      power.value = core * (1 + 0.7 * sound.bass);
      const lit = 0.12 + 0.88 * core;
      const beat = 1 + 0.05 * Math.sin(t * 1.9) + 0.4 * sound.bass;
      heart.scale.setScalar(unit * 0.062 * beat * lit);
      heart.rotation.set(t * 0.21, t * 0.33, 0);
      cage.scale.setScalar(unit * 0.105 * lit);
      cage.rotation.set(-t * 0.13, t * 0.19, t * 0.07);
      halo.scale.setScalar(unit * 0.34 * beat * core + 1e-6);
      hoops.forEach((h) => h.scale.setScalar(lit * (1 + 0.12 * sound.bass)));
      hoops[0].rotation.set(1.2 + Math.sin(t * 0.23) * 0.4, t * 0.31, 0);
      hoops[1].rotation.set(t * 0.27, 0.6, Math.cos(t * 0.19) * 0.5);
      const { width, height, depth } = settings.box;
      nearIslands.forEach((m, i) => {
        const a = (i / 4) * 2 * Math.PI + (t / (LAP_S * 5)) * 2 * Math.PI;
        const high = i % 2 === 0;
        m.position.set(
          Math.sin(a) * width * 0.33,
          (high ? height - unit * 0.17 : unit * 0.16) + Math.sin(t * 0.6 + i * 2) * unit * 0.012,
          Math.cos(a) * depth * 0.33,
        );
        m.rotation.y = t * 0.12 + i;
      });
      farIslands.forEach(({ m, home, bob, phase }) => {
        m.position.copy(home).addScaledVector(up, Math.sin(t * 0.4 + phase) * bob);
        m.rotation.y = t * 0.08 + phase;
      });
      world.rotation.y = t * 0.03;
      body.visible = dragon > 0;
      moveDragon(t, dragon, sound.vol);
    },
    dispose: () => trash.forEach((x) => x.dispose()),
  };
}
