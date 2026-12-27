import { isVideoReady } from './video-ready';

/** What a face can show: a video, or a canvas something else keeps drawing into. */
export type Picture = HTMLVideoElement | HTMLCanvasElement;

const versions = new WeakMap<object, number>();

/** Call after drawing into a live canvas, so the renderers upload it again (and only then). */
export function markDrawn(canvas: object): void {
  versions.set(canvas, (versions.get(canvas) ?? 0) + 1);
}

/** 0 until the first `markDrawn`. */
export const drawnVersion = (canvas: object): number => versions.get(canvas) ?? 0;

export const isCanvas = (p: Picture): p is HTMLCanvasElement => 'getContext' in p;

export const isPictureReady = (p: Picture): boolean =>
  isCanvas(p) ? drawnVersion(p) > 0 && p.width > 0 && p.height > 0 : isVideoReady(p);
