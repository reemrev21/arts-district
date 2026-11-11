// 원본 데이터의 빠진 부분을 불러올 때 보정한다 (모델 파일 자체는 고치지 않는다).
import * as THREE from 'three';

/** 원본이 z축을 위로 두고 만들어진 모델 */
const Z_UP_MODELS = new Set(['khs-15150537']);

/** 색 정보가 없는 모델에 입히는 돌빛 (새하얀 채로 두면 조명 아래에서 하얗게 날아가 형태가 안 보인다) */
const BARE_STONE = 0x8c867c;

export function prepareModel(scene: THREE.Object3D, id: string): void {
  scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial;
      // 텍스처도 꼭짓점 색도 없이 기본값(순백)인 재질만 돌빛으로 바꾼다.
      if (!standard.isMeshStandardMaterial || standard.map || standard.vertexColors) continue;
      if (standard.color.getHex() === 0xffffff) standard.color.set(BARE_STONE);
    }
    const geometry = (child as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    // 법선이 없으면 빛을 받지 못해 한 덩어리 흰 면으로 보인다.
    if (geometry?.getAttribute('position') && !geometry.getAttribute('normal')) geometry.computeVertexNormals();
  });
  if (Z_UP_MODELS.has(id)) scene.rotation.x = -Math.PI / 2;
}
