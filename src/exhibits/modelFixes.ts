// 원본 데이터의 빠진 부분을 불러올 때 보정한다 (모델 파일 자체는 고치지 않는다).
import * as THREE from 'three';

/** 원본이 z축을 위로 두고 만들어진 모델 */
const Z_UP_MODELS = new Set(['khs-15150537']);

export function prepareModel(scene: THREE.Object3D, id: string): void {
  scene.traverse((child) => {
    const geometry = (child as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    // 법선이 없으면 빛을 받지 못해 한 덩어리 흰 면으로 보인다.
    if (geometry?.getAttribute('position') && !geometry.getAttribute('normal')) geometry.computeVertexNormals();
  });
  if (Z_UP_MODELS.has(id)) scene.rotation.x = -Math.PI / 2;
}
