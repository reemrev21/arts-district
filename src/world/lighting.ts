// 조명과 품질 단계. 거리와 박물관 실내가 같은 광원을 쓰고, 환경(Environment)만 바꿔 끼운다.
// 유물마다 실시간 광원을 두지 않는다: 하늘빛 + 방향광 하나 (실내에서는 천장에서 곧게 내려오는 빛).
import * as THREE from 'three';
import { t } from '../i18n/lang';
import type { Environment } from './types';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['low', 'medium', 'high'];
export const QUALITY_LABELS: Record<Quality, string> = t({ low: '낮음', medium: '보통', high: '높음' }, { low: 'Low', medium: 'Medium', high: 'High' });

export interface Lighting {
  setQuality(quality: Quality): void;
  /** 장소(거리, 박물관 실내)와 화면 모드에 맞는 빛으로 바꾼다 */
  setEnvironment(env: Environment): void;
  /** 그림자가 플레이어 둘레에 맺히도록 따라간다 */
  follow(position: THREE.Vector3): void;
  readonly quality: Quality;
  /** 블룸 세기 (0 이면 끔) */
  readonly bloom: number;
  /** 주변광 차폐(AO)를 쓸지 */
  readonly ao: boolean;
}

export function createLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Lighting {
  const background = new THREE.Color();
  scene.background = background;
  const fog = new THREE.Fog(0x000000, 40, 200);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight();
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const dir = new THREE.Vector3(0.2, 1, 0.2).normalize();
  let quality: Quality = 'medium';
  let env: Environment | null = null;
  let range = 60;

  const frame = () => {
    const camera = sun.shadow.camera;
    camera.left = camera.bottom = -range;
    camera.right = camera.top = range;
    camera.updateProjectionMatrix();
  };

  return {
    setQuality(next) {
      quality = next;
      const shadows = next !== 'low';
      const cap = next === 'low' ? 1 : next === 'medium' ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
      renderer.shadowMap.enabled = shadows;
      sun.castShadow = shadows;
      const size = next === 'high' ? 4096 : 2048;
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      scene.traverse((object) => {
        const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!material) return;
        for (const one of Array.isArray(material) ? material : [material]) one.needsUpdate = true;
      });
    },
    setEnvironment(next) {
      env = next;
      background.set(next.background);
      fog.color.set(next.fog);
      fog.near = next.fogNear;
      fog.far = next.fogFar;
      hemi.color.set(next.hemiSky);
      hemi.groundColor.set(next.hemiGround);
      hemi.intensity = next.hemi;
      sun.color.set(next.sun);
      sun.intensity = next.sunIntensity;
      dir.set(...next.sunDir).normalize();
      range = next.indoor ? 34 : 64;
      frame();
      renderer.toneMappingExposure = next.exposure;
    },
    follow(position) {
      // 그림자가 떨리지 않게 2 m 단위로만 옮긴다.
      const x = Math.round(position.x / 2) * 2;
      const z = Math.round(position.z / 2) * 2;
      const y = Math.round(position.y);
      sun.target.position.set(x, y, z);
      sun.position.set(x + dir.x * 150, y + dir.y * 150, z + dir.z * 150);
      sun.target.updateMatrixWorld();
    },
    get quality() {
      return quality;
    },
    get bloom() {
      return quality === 'low' || !env ? 0 : env.bloom * (quality === 'high' ? 1 : 0.7);
    },
    get ao() {
      return quality === 'high';
    },
  };
}
