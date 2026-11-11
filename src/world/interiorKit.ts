// Blender 로 만든 실내 마감 부품 묶음(public/street/interior.glb)을 받는다.
// 부품은 scripts/blender/interior_kit.py 가 만든다 (외부 자료 없음). 재질 이름은 모두 'body'.
import { loadParts } from './assets';
import type { FacadeKit } from './facadeKit';

let cached: Promise<FacadeKit> | null = null;

/** 한 번 받은 것을 박물관 사이에서 함께 쓴다. 받지 못했으면 다음에 들어갈 때 다시 받는다. */
export function loadInteriorKit(): Promise<FacadeKit> {
  if (!cached) {
    const load = loadParts('interior.glb').then((parts) => ({ part: parts.part, dispose: parts.dispose }));
    cached = load;
    load.catch(() => {
      if (cached === load) cached = null;
    });
  }
  return cached;
}
