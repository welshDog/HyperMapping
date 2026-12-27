import { describe, expect, it, vi } from 'vitest';
import { createRoomHost, type RoomView } from './host';
import { DEFAULT_ROOM } from './settings';

const FRONT = [{ side: 'front', turn: 0 } as const];
const view = () => ({ canvas: {} as HTMLCanvasElement, update: vi.fn(), dispose: vi.fn() }) satisfies RoomView;
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('room host', () => {
  it('loads once, only when a face needs it, with the latest request', async () => {
    const v = view();
    const load = vi.fn(async () => v);
    const changed = vi.fn();
    const host = createRoomHost(changed, load);
    host.update([], DEFAULT_ROOM, false);
    expect(load).not.toHaveBeenCalled();
    host.update(FRONT, DEFAULT_ROOM, false);
    host.update([], DEFAULT_ROOM, false);
    expect(host.canvas()).toBeNull();
    expect(host.loading).toBe(true);
    await settle();
    expect(host.loading).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    expect(v.update).toHaveBeenLastCalledWith([], DEFAULT_ROOM, false);
    expect(host.canvas()).toBe(v.canvas);
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it('reports a failure once and does not keep trying', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const load = vi.fn(async () => Promise.reject(new Error('no webgl')));
    const changed = vi.fn();
    const host = createRoomHost(changed, load);
    host.update(FRONT, DEFAULT_ROOM, false);
    await settle();
    host.update(FRONT, DEFAULT_ROOM, false);
    await settle();
    expect(host.failed).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it('frees a view that arrives after it was disposed', async () => {
    const v = view();
    const changed = vi.fn();
    const host = createRoomHost(changed, async () => v);
    host.update(FRONT, DEFAULT_ROOM, false);
    host.dispose();
    await settle();
    expect(v.dispose).toHaveBeenCalledTimes(1);
    expect(changed).not.toHaveBeenCalled();
  });
});
