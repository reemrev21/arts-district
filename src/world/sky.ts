// Blender 스크립트(scripts/blender/sky.py)로 만든 하늘을 받아, 하늘 돔에 입힐 그림과 유리·금속·물에 비칠 환경을 내준다.
import { PMREMGenerator, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, type WebGLRenderer } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { Theme } from '../ui/theme';
import { assetUrl } from './assets';

export interface Sky {
  /** 하늘 돔(SphereGeometry 안쪽)에 입히는 그림 */
  dome: Record<Theme, Texture>;
  /** scene.environment 에 넣는, 흐리게 구운 반사 환경 */
  env: Record<Theme, Texture>;
  dispose(): void;
}

const THEMES: Theme[] = ['light', 'dark'];

export async function loadSky(renderer: WebGLRenderer): Promise<Sky> {
  const textures = new TextureLoader();
  const hdr = new HDRLoader();
  const [domes, sources] = await Promise.all([
    Promise.all(THEMES.map((theme) => textures.loadAsync(assetUrl(`sky_${theme}.webp`)))),
    Promise.all(THEMES.map((theme) => hdr.loadAsync(assetUrl(`sky_${theme}.hdr`)))),
  ]);
  for (const map of domes) {
    map.colorSpace = SRGBColorSpace;
    // 그림은 반사 환경과 같은 방위로 그려져 있다. SphereGeometry 의 UV 는 그것과 좌우가 반대라 뒤집는다 (해가 돔과 반사에서 같은 쪽에 온다).
    map.wrapS = RepeatWrapping;
    map.repeat.x = -1;
    map.offset.x = 1;
    map.anisotropy = 4;
  }
  const pmrem = new PMREMGenerator(renderer);
  const envs = sources.map((source) => {
    const env = pmrem.fromEquirectangular(source).texture;
    source.dispose();
    return env;
  });
  pmrem.dispose();
  return {
    dome: { light: domes[0], dark: domes[1] },
    env: { light: envs[0], dark: envs[1] },
    dispose() {
      for (const map of [...domes, ...envs]) map.dispose();
    },
  };
}

/** 지금 장면에 쓸 반사 환경: 실내이거나 하늘을 받지 못했으면 방 환경(room)이다. */
export function pickEnvironment(sky: Sky | null, room: Texture, theme: Theme, indoor: boolean): Texture {
  return indoor || !sky ? room : sky.env[theme];
}
