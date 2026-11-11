// Blender 로 만든 외관 부품 묶음(public/street/facades.glb)을 받는다.
// 부품은 scripts/blender/facade_kit.py 가 만든다 (외부 자료 없음). 이름은 <박물관>_<부품>, 원점은 밑면 가운데, 치수는 미터.
import type { BufferGeometry } from 'three';
import { loadParts } from './assets';

export interface FacadeKit {
  /** 모델 이름과 재질 이름으로 도형을 찾는다 (예: 'archive_capital', 'stone'). 여럿이 함께 쓰므로 바꾸려면 clone 한다. */
  part(model: string, material: string): BufferGeometry;
  dispose(): void;
}

export async function loadFacadeKit(): Promise<FacadeKit> {
  const parts = await loadParts('facades.glb');
  return { part: parts.part, dispose: parts.dispose };
}
