import { describe, expect, it } from 'vitest';
import { createSoundFollower, FALL_PER_S, RISE_PER_S, SILENCE } from './sound';

const LOUD = { bass: 1, treble: 0.5, vol: 0.8 };

describe('sound follower', () => {
  it('is silent until something is heard', () => {
    const f = createSoundFollower();
    expect(f.frame(0)).toEqual(SILENCE);
    expect(f.frame(33)).toEqual(SILENCE);
  });
  it('rises to a steady sound, then dies away when the sound stops arriving', () => {
    const f = createSoundFollower();
    for (let t = 0; t <= 500; t += 33) {
      f.hear(LOUD, t);
      f.frame(t);
    }
    const up = f.frame(510);
    expect(up.bass).toBeCloseTo(1, 5);
    expect(up.treble).toBeCloseTo(0.5, 5);
    let end = up;
    for (let t = 520; t < 2500; t += 33) end = f.frame(t);
    expect(end).toEqual(SILENCE);
  });
  it('cannot strobe: hammering it on and off never moves faster than the limits', () => {
    const f = createSoundFollower();
    let last = f.frame(0);
    for (let i = 1; i < 600; i++) {
      const t = i * 33;
      f.hear(i % 2 ? LOUD : SILENCE, t);
      const now = f.frame(t);
      expect(now.bass - last.bass).toBeLessThanOrEqual(RISE_PER_S * 0.033 + 1e-9);
      expect(last.bass - now.bass).toBeLessThanOrEqual(FALL_PER_S * 0.033 + 1e-9);
      last = now;
    }
  });
  it('shrugs off nonsense and long gaps', () => {
    const f = createSoundFollower();
    f.frame(0);
    f.hear({ bass: NaN, treble: 9, vol: -3 }, 10_000);
    const s = f.frame(10_000);
    expect(s.bass).toBe(0);
    expect(s.vol).toBe(0);
    expect(s.treble).toBeLessThanOrEqual(0.5);
  });
});
