import * as THREE from 'three';
import { markDrawn } from '../renderer/live-canvas';
import { toColumnMajor } from '../sim/math';
import type { RoomFace } from '../surfaces/types';
import { ATLAS_SIZE, OVERSCAN, SLOT_SIZE } from './atlas';
import { buildCheckCorners } from './check-corners';
import type { RoomView } from './host';
import type { RoomSettings } from './settings';
import { windowCamera } from './window';

/** 30 pictures a second: 60 and 120 Hz screens skip the frames in between. */
const MIN_GAP_MS = 30;
const HIDDEN_FRAME_MS = 33;

/** Draws every room face's window into one canvas. Throws when the browser cannot do WebGL. */
export function createRoomView(): RoomView {
  const canvas = document.createElement('canvas');
  // The picture is read by another graphics context between our frames, so it must be kept.
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  gl.setPixelRatio(1);
  gl.setSize(ATLAS_SIZE, ATLAS_SIZE, false);
  gl.setClearColor(0x000000, 1);
  gl.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  camera.matrixAutoUpdate = false;
  let faces: RoomFace[] = [];
  let settings: RoomSettings | null = null;
  let content: ReturnType<typeof buildCheckCorners> | null = null;
  let builtFor = '';
  let lastDraw = -Infinity;
  let raf: number | null = null;
  let timer: number | null = null;
  let disposed = false;

  const draw = () => {
    if (!settings || !content) return;
    // From the shared clock, so every window shows the same moment.
    content.tick((Date.now() / 1000) % 100000);
    gl.setScissorTest(false);
    gl.clear();
    gl.setScissorTest(true);
    faces.forEach((face, slot) => {
      const cam = windowCamera(settings!, face, OVERSCAN);
      if (!cam.visible) return; // stays black
      const x = (slot % 2) * SLOT_SIZE;
      const y = ATLAS_SIZE - (Math.floor(slot / 2) + 1) * SLOT_SIZE; // slots count from the top, GL from the bottom
      gl.setViewport(x, y, SLOT_SIZE, SLOT_SIZE);
      gl.setScissor(x, y, SLOT_SIZE, SLOT_SIZE);
      camera.matrix.fromArray(toColumnMajor(cam.view)).invert();
      camera.matrixWorldNeedsUpdate = true;
      camera.projectionMatrix.fromArray(toColumnMajor(cam.proj));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      gl.render(scene, camera);
    });
    markDrawn(canvas);
  };

  const stop = () => {
    if (raf !== null) cancelAnimationFrame(raf);
    if (timer !== null) window.clearTimeout(timer);
    raf = null;
    timer = null;
  };
  const schedule = () => {
    if (disposed || faces.length === 0 || raf !== null || timer !== null) return;
    // A hidden tab gets no animation frames, but its picture may still be on show elsewhere.
    if (document.hidden) timer = window.setTimeout(tick, HIDDEN_FRAME_MS);
    else raf = requestAnimationFrame(tick);
  };
  function tick() {
    raf = null;
    timer = null;
    const now = performance.now();
    if (now - lastDraw >= MIN_GAP_MS && !gl.getContext().isContextLost()) {
      lastDraw = now;
      draw();
    }
    schedule();
  }
  const onVisibility = () => {
    stop();
    schedule();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    canvas,
    update(nextFaces, nextSettings) {
      if (disposed) return;
      const wasIdle = faces.length === 0;
      faces = nextFaces.map((f) => ({ ...f }));
      settings = nextSettings;
      const key = JSON.stringify(nextSettings.box);
      if (faces.length > 0 && key !== builtFor) {
        if (content) {
          scene.remove(content.group);
          content.dispose();
        }
        content = buildCheckCorners(nextSettings);
        scene.add(content.group);
        builtFor = key;
      }
      if (faces.length === 0) stop();
      else {
        if (wasIdle) draw(); // never start on an old or empty picture
        schedule();
      }
    },
    dispose() {
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      content?.dispose();
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}
