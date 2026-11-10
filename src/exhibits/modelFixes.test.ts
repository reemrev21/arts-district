import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { prepareModel } from './modelFixes';

function bareMesh() {
  // 법선 없이 위치만 있는, z 쪽으로 긴 삼각형
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 5], 3));
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
  return { scene, geometry };
}

describe('prepareModel', () => {
  it('법선이 없는 모델에 법선을 만들어 준다', () => {
    const { scene, geometry } = bareMesh();
    prepareModel(scene, 'si-anything');
    expect(geometry.getAttribute('normal')?.count).toBe(3);
  });

  it('법선이 있는 모델은 그대로 둔다', () => {
    const { scene, geometry } = bareMesh();
    const normal = new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3);
    geometry.setAttribute('normal', normal);
    prepareModel(scene, 'si-anything');
    expect(geometry.getAttribute('normal')).toBe(normal);
  });

  it('z축이 위인 다보탑 모델을 세운다', () => {
    const { scene } = bareMesh();
    prepareModel(scene, 'khs-15150537');
    scene.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(5);
    expect(size.z).toBeCloseTo(0);
  });

  it('다른 모델은 돌리지 않는다', () => {
    const { scene } = bareMesh();
    prepareModel(scene, 'khs-15114594');
    expect(scene.rotation.x).toBe(0);
  });
});
