import { describe, expect, it } from 'vitest';
import { parseMsg } from '../output/protocol';
import { listSetups, parseSetupFile, saveSetup, setupToFile, type KeyValueStore } from '../setups/setups';
import { boxFaces } from '../sim/box';
import { DEFAULT_PROJECTOR } from '../sim/defaults';
import { projectorCamera, projectToUnit, roomFromSim, solveFaces, toSurfaces } from '../sim/solve';
import { DEFAULT_LOOK_SETTINGS } from '../generator/settings';
import { setSurfaceShape } from '../surfaces/model';
import { parseSurfaceList } from '../surfaces/parse';
import { normalizeSources, setFaceSource, setRoomFace } from '../surfaces/sources';
import { FULL_RECT, type RoomFace, type Surface } from '../surfaces/types';
import { cornersToArray, UNIT_CORNERS } from '../warp/types';
import { DEFAULT_ROOM } from './settings';
import { pinCorners, viewerEye } from './window';

const face = (id: string, extra: Partial<Surface> = {}): Surface => ({ id, corners: UNIT_CORNERS, srcRect: FULL_RECT, ...extra });
const room = (id: string, side: RoomFace['side'], turn: RoomFace['turn'] = 0) => face(id, { source: 'room', room: { side, turn } });
const look = () => DEFAULT_LOOK_SETTINGS;

describe('room faces in a face list', () => {
  it('survive parsing unchanged', () => {
    const list = [room('a', 'front'), room('b', 'top', 3)];
    expect(parseSurfaceList(JSON.parse(JSON.stringify(list)))).toEqual(list);
  });
  it('become Video when broken, duplicated or not a quad', () => {
    const list = [room('a', 'front'), room('b', 'front'), face('c', { source: 'room' }), { ...room('d', 'left'), shape: 'circle' as const }];
    const out = normalizeSources(list);
    expect(out[0]).toBe(list[0]);
    expect(out.slice(1).map((f) => [f.source, f.room])).toEqual([[undefined, undefined], [undefined, undefined], [undefined, undefined]]);
    expect(normalizeSources(out)).toBe(out);
    expect(parseSurfaceList([{ ...room('a', 'front'), room: { side: 'inside', turn: 0 } }])).toEqual([face('a')]);
    expect(parseSurfaceList([{ ...room('a', 'front'), room: { side: 'front', turn: 4 } }])).toEqual([face('a')]);
  });
  it('drops a stray room field from other sources', () => {
    const stray = { room: { side: 'front', turn: 0 } as RoomFace };
    const out = normalizeSources([face('a', stray), face('b', { source: 'pattern', ...stray }), face('c', { source: 'look', look: look(), ...stray })]);
    expect(out).toEqual([face('a'), face('b', { source: 'pattern' }), face('c', { source: 'look', look: look() })]);
  });
  it('takes the first free side, at most four, and makes the face a quad', () => {
    let list = ['a', 'b', 'c', 'd', 'e'].map((id) => face(id, { shape: 'triangle' }));
    for (const f of list) list = setFaceSource(list, f.id, 'room', look);
    expect(list.map((f) => f.room?.side)).toEqual(['front', 'right', 'left', 'top', undefined]);
    expect(list[0].shape).toBeUndefined();
    expect(list[4].shape).toBe('triangle');
  });
  it('hands a shared look on when its owner becomes a room face', () => {
    const out = setFaceSource([face('a', { source: 'look', look: look() }), face('b', { source: 'look', lookOf: 'a' })], 'a', 'room', look);
    expect(out[0]).toEqual(room('a', 'front'));
    expect(out[1].look).toEqual(look());
  });
  it('swaps sides instead of having two the same, and leaves the room when reshaped', () => {
    const list = [room('a', 'front', 1), room('b', 'top', 2)];
    expect(setRoomFace(list, 'a', { side: 'top', turn: 1 }).map((f) => f.room)).toEqual([{ side: 'top', turn: 1 }, { side: 'front', turn: 2 }]);
    expect(setSurfaceShape(list, 'a', 'circle')[0]).toEqual(face('a', { shape: 'circle' }));
  });
});

describe('room settings on the wire and in setups', () => {
  const store = (): KeyValueStore => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  };
  it('validates the messages', () => {
    const show = { check: true, open: true, at: 5, from: 0.5 };
    expect(parseMsg({ type: 'room', settings: DEFAULT_ROOM, show })).toEqual({ type: 'room', settings: DEFAULT_ROOM, show });
    expect(parseMsg({ type: 'room', settings: DEFAULT_ROOM, show: { ...show, from: 7 } })).toBeNull();
    expect(parseMsg({ type: 'room', settings: {}, show })).toBeNull();
    expect(parseMsg({ type: 'openBox', x: 1 })).toEqual({ type: 'openBox' });
    expect(parseMsg({ type: 'layout', surfaces: [face('a')], room: DEFAULT_ROOM })).toEqual({ type: 'layout', surfaces: [face('a')], room: DEFAULT_ROOM });
    expect(parseMsg({ type: 'layout', surfaces: [face('a')], room: 'x' })).toEqual({ type: 'layout', surfaces: [face('a')] });
  });
  it('are saved only with room faces, and old setups are untouched', () => {
    const s = store();
    saveSetup(s, 'old', [face('a')], 1, DEFAULT_ROOM);
    saveSetup(s, 'new', [room('a', 'front')], 2, DEFAULT_ROOM);
    const [fresh, old] = listSetups(s);
    expect(old).toEqual({ name: 'old', savedAt: 1, surfaces: [face('a')] });
    expect(fresh.room).toEqual(DEFAULT_ROOM);
    expect(parseSetupFile(setupToFile(fresh))).toEqual(fresh);
    expect(setupToFile(old)).not.toContain('room');
  });
});

describe('the simulator knows every side and turn', () => {
  it('puts each pin on the right box corner for many boxes and projector places', () => {
    let checked = 0;
    const turns = new Set<number>();
    for (const yawDeg of [-170, -100, -45, -20, 0, 30, 60, 90, 135])
      for (const azimuthDeg of [-150, -60, 0, 25, 80])
        for (const height of [0.3, 1.5, 3.5]) {
          const box = { width: 0.6, height: 0.8, depth: 0.4, yawDeg };
          const p = { ...DEFAULT_PROJECTOR, azimuthDeg, height };
          const cam = projectorCamera(p, box);
          const a = (yawDeg * Math.PI) / 180;
          for (const s of toSurfaces(solveFaces(box, p), true)) {
            turns.add(s.room!.turn);
            pinCorners(box, s.room!).forEach(([x, y, z], i) => {
              const at = projectToUnit(cam.viewProj, [Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z])!;
              expect(at[0]).toBeCloseTo(cornersToArray(s.corners)[i][0], 9);
              expect(at[1]).toBeCloseTo(cornersToArray(s.corners)[i][1], 9);
              checked++;
            });
          }
          // People start where the projector is, measured from the box's own front.
          const e = viewerEye(roomFromSim(box, p));
          expect(Math.cos(a) * e[0] + Math.sin(a) * e[2]).toBeCloseTo(cam.eye[0], 9);
          expect(-Math.sin(a) * e[0] + Math.cos(a) * e[2]).toBeCloseTo(cam.eye[2], 9);
        }
    expect(checked).toBeGreaterThan(500);
    expect(turns.size).toBeGreaterThan(1); // a fixed turn would have been wrong
    expect(boxFaces({ width: 1, height: 1, depth: 1, yawDeg: 0 })).toHaveLength(6);
  });
});
