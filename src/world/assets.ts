// Blender 로 만든 에셋(public/street)을 받는 공통 코드. 에셋은 scripts/blender/ 의 스크립트가 만든다 (외부 자료 없음).
import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from './lighting';

export const assetUrl = (path: string): string => `${import.meta.env.BASE_URL}street/${path}`;

/** 재질 세트의 맵: 색(c), 법선(n), ORM(R=AO, G=거칠기, B=금속) */
export type PbrMap = 'c' | 'n' | 'orm';
/** 품질 단계에서 받는 맵. 낮음은 색만 받아 전송량과 셰이더 부담을 줄인다. */
export const pbrMaps = (quality: Quality): PbrMap[] => (quality === 'low' ? ['c'] : ['c', 'n', 'orm']);

export interface Parts {
  /** 모델 이름과 재질 이름으로 도형을 찾는다 (예: 'bench', 'wood'). 여럿이 함께 쓰므로 바꾸려면 clone 한다. */
  part(model: string, material: string): BufferGeometry;
  has(model: string, material: string): boolean;
  /** 받은 도형을 바꿔 끼운다 (잎처럼 다듬은 도형) */
  replace(model: string, material: string, geometry: BufferGeometry): void;
  entries(): [string, BufferGeometry][];
  dispose(): void;
}

/** GLB 한 파일의 메시를 `모델/재질` 로 모은다. 재질이 여럿인 모델은 그룹 아래에 재질별 메시로 나뉘어 들어온다. */
export async function loadParts(file: string): Promise<Parts> {
  const gltf = await new GLTFLoader().loadAsync(assetUrl(file));
  const parts = new Map<string, BufferGeometry>();
  gltf.scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const model = mesh.parent && mesh.parent !== gltf.scene ? mesh.parent.name : mesh.name;
    parts.set(`${model}/${(mesh.material as MeshStandardMaterial).name}`, mesh.geometry);
  });
  return {
    part(model, material) {
      const found = parts.get(`${model}/${material}`);
      if (!found) throw new Error(`${file} 에 ${model}/${material} 이 없습니다.`);
      return found;
    },
    has: (model, material) => parts.has(`${model}/${material}`),
    replace(model, material, geometry) {
      parts.get(`${model}/${material}`)?.dispose();
      parts.set(`${model}/${material}`, geometry);
    },
    entries: () => [...parts.entries()],
    dispose() {
      for (const geometry of parts.values()) geometry.dispose();
    },
  };
}
