import { describe, expect, it } from 'vitest';
import { drawnVersion, isPictureReady, markDrawn } from './live-canvas';

describe('live canvas', () => {
  it('is ready only once something was drawn, and each draw counts', () => {
    const c = { getContext: () => null, width: 4, height: 4 } as unknown as HTMLCanvasElement;
    expect(isPictureReady(c)).toBe(false);
    markDrawn(c);
    expect(isPictureReady(c)).toBe(true);
    expect(drawnVersion(c)).toBe(1);
    markDrawn(c);
    expect(drawnVersion(c)).toBe(2);
  });
  it('still judges videos by their own state', () => {
    expect(isPictureReady({ readyState: 2, videoWidth: 1, videoHeight: 1 } as HTMLVideoElement)).toBe(true);
    expect(isPictureReady({ readyState: 1, videoWidth: 1, videoHeight: 1 } as HTMLVideoElement)).toBe(false);
  });
});
