import { fadeLevels } from '../audio/motion';

/** Live sound, each 0 to 1. */
export interface Sound {
  bass: number;
  treble: number;
  vol: number;
}

export const SILENCE: Sound = { bass: 0, treble: 0, vol: 0 };

/** Fastest a level may rise and fall, per second. Slow enough that no music can make the picture strobe. */
export const RISE_PER_S = 5;
export const FALL_PER_S = 1.6;
/** A long gap between frames counts as this much at most. */
const MAX_DT_S = 0.1;

const KEYS = ['bass', 'treble', 'vol'] as const;

export interface SoundFollower {
  hear(levels: Sound, nowMs: number): void;
  /** The levels to draw this frame: they follow what was heard, and die away by themselves if it stops. */
  frame(nowMs: number): Sound;
}

export function createSoundFollower(): SoundFollower {
  let heard = SILENCE;
  let heardAt = -Infinity;
  let shown = SILENCE;
  let last: number | null = null;
  return {
    hear(levels, nowMs) {
      heard = levels;
      heardAt = nowMs;
    },
    frame(nowMs) {
      const dt = last === null ? 0 : Math.min(MAX_DT_S, Math.max(0, (nowMs - last) / 1000));
      last = nowMs;
      const target = fadeLevels(heard, nowMs - heardAt);
      const next = { ...shown };
      for (const k of KEYS) {
        const want = Number.isFinite(target[k]) ? Math.min(1, Math.max(0, target[k])) : 0;
        next[k] = Math.min(shown[k] + RISE_PER_S * dt, Math.max(shown[k] - FALL_PER_S * dt, want));
      }
      shown = next;
      return shown;
    },
  };
}
