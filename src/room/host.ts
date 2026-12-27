import type { RoomFace } from '../surfaces/types';
import type { RoomSettings } from './settings';
import type { RoomShow } from './show';
import type { Sound } from './sound';

/** The three.js side (see scene.ts), loaded only when a face first shows the room. */
export interface RoomView {
  canvas: HTMLCanvasElement;
  /** What to draw from the next frame on; no faces: stop drawing. */
  update(faces: RoomFace[], settings: RoomSettings, show: RoomShow): void;
  /** Live sound levels. */
  hear(levels: Sound): void;
  dispose(): void;
}

export interface RoomHost {
  /** The room picture, or null while loading, unused or unavailable. */
  canvas(): HTMLCanvasElement | null;
  /** The 3D code is on its way (it can take several seconds on a busy computer). */
  readonly loading: boolean;
  readonly failed: boolean;
  update(faces: RoomFace[], settings: RoomSettings, show: RoomShow): void;
  /** Live sound levels. */
  hear(levels: Sound): void;
  dispose(): void;
}

const loadScene = async (): Promise<RoomView> => (await import('./scene')).createRoomView();

/**
 * Starts the room on first use and remembers the latest request meanwhile. `onChange` is called when the
 * picture becomes available, or turns out not to be. A failure is not retried: the faces keep their fallback.
 */
export function createRoomHost(onChange: () => void, load: () => Promise<RoomView> = loadScene): RoomHost {
  let view: RoomView | null = null;
  let loading = false;
  let failed = false;
  let disposed = false;
  let latest: { faces: RoomFace[]; settings: RoomSettings; show: RoomShow } | null = null;

  const start = async () => {
    loading = true;
    try {
      const v = await load();
      if (disposed) {
        v.dispose();
        return;
      }
      view = v;
      if (latest) v.update(latest.faces, latest.settings, latest.show);
    } catch (e) {
      failed = true;
      console.warn('[hypermapping] the room could not start', e);
    }
    loading = false;
    if (!disposed) onChange();
  };

  return {
    canvas: () => view?.canvas ?? null,
    get loading() {
      return loading;
    },
    get failed() {
      return failed;
    },
    update(faces, settings, show) {
      if (disposed) return;
      latest = { faces, settings, show };
      if (view) view.update(faces, settings, show);
      else if (faces.length > 0 && !loading && !failed) void start();
    },
    hear: (levels) => view?.hear(levels), // nothing on show yet: nothing to move
    dispose() {
      disposed = true;
      view?.dispose();
      view = null;
    },
  };
}
