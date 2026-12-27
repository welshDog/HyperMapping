import { describe, expect, it } from 'vitest';
import { CLOSED, CLOSE_S, OPEN_S, openness, parseRoomShow, stages, toggled } from './show';

describe('opening and closing', () => {
  it('starts closed, opens in 8 seconds and closes in 2', () => {
    expect(openness(CLOSED, Date.now())).toBe(0);
    const open = toggled(CLOSED, 1000);
    expect(openness(open, 1000)).toBe(0);
    expect(openness(open, 1000 + OPEN_S * 500)).toBeCloseTo(0.5, 9);
    expect(openness(open, 1e9)).toBe(1);
    const shut = toggled(open, 1e9);
    expect(shut.open).toBe(false);
    expect(openness(shut, 1e9 + CLOSE_S * 1000)).toBe(0);
  });
  it('never jumps, however often the button is pressed', () => {
    let show = CLOSED;
    let last = 0;
    for (let ms = 1000; ms < 40000; ms += 33) {
      if (ms % 7 === 0) show = toggled(show, ms);
      const p = openness(show, ms);
      expect(Math.abs(p - last)).toBeLessThanOrEqual(0.034 / CLOSE_S);
      last = p;
    }
  });
  it('copes with a clock that is slightly behind', () => {
    expect(openness({ ...CLOSED, open: true, at: 5000 }, 4000)).toBe(0);
  });
  it('runs every stage from 0 to 1, in order, without going back', () => {
    const keys = ['race', 'tiles', 'core', 'dragon'] as const;
    for (const k of keys) {
      expect(stages(0)[k]).toBe(0);
      expect(stages(1)[k]).toBe(1);
      for (let p = 0; p < 1; p += 0.01) expect(stages(p + 0.01)[k]).toBeGreaterThanOrEqual(stages(p)[k]);
    }
    expect(keys.map((k) => { let p = 0; while (stages(p)[k] < 0.5) p += 0.01; return p; }).every((v, i, a) => i === 0 || v > a[i - 1])).toBe(true);
  });
  it('checks what comes over the channel', () => {
    const good = { check: false, open: true, at: 5, from: 0.5 };
    expect(parseRoomShow({ ...good, extra: 1 })).toEqual(good);
    for (const bad of [null, 1, {}, { ...good, open: 1 }, { ...good, at: NaN }, { ...good, from: 2 }, { ...good, from: NaN }])
      expect(parseRoomShow(bad)).toBeNull();
  });
});
