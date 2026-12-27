import type * as THREE from 'three';

/** Something to look at through the box's windows. */
export interface RoomContent {
  group: THREE.Group;
  /**
   * Put everything where it is at time `t` (seconds). `open`: how far open the box is, 0 to 1. The same two always give
   * the same picture.
   */
  tick(t: number, open: number): void;
  dispose(): void;
}
