import type * as THREE from 'three';

/** Something to look at through the box's windows. */
export interface RoomContent {
  group: THREE.Group;
  /** Put everything where it is at time `t` (seconds). The same `t` always gives the same picture. */
  tick(t: number): void;
  dispose(): void;
}
