import type * as THREE from 'three';
import type { Sound } from './sound';

/** Something to look at through the box's windows. */
export interface RoomContent {
  group: THREE.Group;
  /**
   * Put everything where it is at time `t` (seconds). `open`: how far open the box is, 0 to 1. `sound`: what the
   * microphone hears. The same three always give the same picture.
   */
  tick(t: number, open: number, sound: Sound): void;
  dispose(): void;
}
