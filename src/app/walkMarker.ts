// 눌러서 걸어갈 자리의 바닥 표시.
import * as THREE from 'three';

export interface WalkMarker {
  /** 바닥의 그 점에 표시한다 */
  show(x: number, y: number, z: number): void;
  hide(): void;
  setColor(color: THREE.ColorRepresentation): void;
}

export function createWalkMarker(scene: THREE.Scene): WalkMarker {
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.26, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, fog: false }),
  );
  marker.visible = false;
  scene.add(marker);
  return {
    show(x, y, z) {
      marker.visible = true;
      marker.position.set(x, y + 0.03, z);
    },
    hide() {
      marker.visible = false;
    },
    setColor(color) {
      marker.material.color.set(color);
    },
  };
}
