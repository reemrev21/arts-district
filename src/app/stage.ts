// 3D 장면의 바탕: 장면, 카메라, 조명, 그리고 하늘을 받기 전과 실내에서 쓰는 주변 반사.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createLighting, type Lighting } from '../world/lighting';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  lighting: Lighting;
  /** 유리와 금속에 비칠 주변 */
  roomEnv: THREE.Texture;
}

export function createStage(renderer: THREE.WebGLRenderer): Stage {
  const scene = new THREE.Scene();
  // 거리 끝의 건물과 하늘까지 보이도록 멀리 그린다.
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 900);
  const lighting = createLighting(scene, renderer);
  // 유리와 금속에 비칠 주변 (코드로 만든 방 하나를 흐리게 구운 것)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = roomEnv;
  pmrem.dispose();
  return { scene, camera, lighting, roomEnv };
}
