// 조명과 품질 단계. 유물마다 실시간 광원을 두지 않고, 층 단위의 소수 광원만 쓴다.
import * as THREE from 'three';
import type { FloorNo } from '../data/types';
import { A, FLOOR_COUNT, FLOOR_HEIGHT, HALF } from './layout';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['low', 'medium', 'high'];
export const QUALITY_LABELS: Record<Quality, string> = { low: '낮음', medium: '보통', high: '높음' };

const BACKGROUND = 0x0d0b09;

export interface Lighting {
  setQuality(quality: Quality): void;
  /** 플레이어가 있는 층으로 전시실 조명을 옮긴다 */
  setFloor(floor: FloorNo): void;
  /** 품질 단계에 따른 블룸 사용 여부 */
  readonly bloom: boolean;
}

export function createLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Lighting {
  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.FogExp2(BACKGROUND, 0.011);

  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2118, 0.22));

  // 천창으로 드는 주광
  const sun = new THREE.DirectionalLight(0xffe6bd, 2.4);
  sun.position.set(7, FLOOR_COUNT * FLOOR_HEIGHT + 30, 5);
  sun.target.position.set(0, 0, 0);
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -22;
  sun.shadow.camera.right = sun.shadow.camera.top = 22;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // 현재 층의 네 날개와 아트리움을 비추는 광원 (층을 옮길 때 높이만 바꾼다)
  const spots: [number, number, number][] = [
    [0, 0, -(A + HALF) / 2],
    [0, 0, (A + HALF) / 2],
    [(A + HALF) / 2, 0, 0],
    [-(A + HALF) / 2, 0, 0],
    [-24, 0, -24],
    [24, 0, -24],
    [-24, 0, 24],
    [24, 0, 24],
  ];
  const lamps = spots.map(([x, , z]) => {
    const lamp = new THREE.PointLight(0xffd9a3, 90, 46, 1.7);
    lamp.position.set(x, 6.5, z);
    scene.add(lamp);
    return lamp;
  });
  const atrium = new THREE.PointLight(0xffe9c9, 110, 60, 1.6);
  atrium.position.set(0, 7, 0);
  scene.add(atrium);

  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  let bloom = false;
  return {
    setQuality(quality) {
      const shadows = quality !== 'low';
      const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
      renderer.shadowMap.enabled = shadows;
      sun.castShadow = shadows;
      renderer.shadowMap.needsUpdate = true;
      scene.traverse((object) => {
        const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!material) return;
        for (const one of Array.isArray(material) ? material : [material]) one.needsUpdate = true;
      });
      bloom = quality === 'high';
    },
    setFloor(floor) {
      const y = (floor - 1) * FLOOR_HEIGHT;
      for (const lamp of lamps) lamp.position.y = y + 6.5;
      atrium.position.y = y + 7;
    },
    get bloom() {
      return bloom;
    },
  };
}
