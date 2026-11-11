// Blender 스크립트(scripts/blender/sky.py)로 만든 하늘을 받아, 하늘 돔에 입힐 그림과 유리·금속·물에 비칠 환경을 내준다.
import { ClampToEdgeWrapping, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, type WebGLRenderer } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { Theme } from '../ui/theme';
import { assetUrl } from './assets';
import type { Quality } from './lighting';

export interface Sky {
  /** 하늘 돔(SphereGeometry 안쪽)에 입히는 그림 */
  dome: Record<Theme, Texture>;
  /** scene.environment 에 넣는, 흐리게 구운 반사 환경 */
  env: Record<Theme, Texture>;
  dispose(): void;
}

const THEMES: Theme[] = ['light', 'dark'];

/** 돔 그림이 담는 고도의 아래 끝(도). scripts/blender/sky.py 의 LAT_MIN 과 같아야 한다. 그 아래는 그림의 맨 아래 줄(안개 색)이 이어진다. */
export const DOME_LAT_MIN = -22.5;

/** 구 전체에 걸친 UV(v = 0 이 바닥, 1 이 꼭대기)를 돔 그림의 고도 범위에 맞추는 세로 배율과 이동 */
export function domeMapping(latMin = DOME_LAT_MIN): { repeatY: number; offsetY: number } {
  const span = 90 - latMin;
  return { repeatY: 180 / span, offsetY: -(90 + latMin) / span };
}

/** 받을 돔 그림의 크기: 8K(8192×2560)는 GPU 메모리를 110MB 쯤 쓰므로, 품질이 낮음이거나 큰 텍스처를 못 쓰는 기기는 4K 를 받는다. */
export function domeSize(quality: Quality, maxTextureSize: number): '8k' | '4k' {
  return quality !== 'low' && maxTextureSize >= 8192 ? '8k' : '4k';
}

export async function loadSky(renderer: WebGLRenderer, quality: Quality): Promise<Sky> {
  const size = domeSize(quality, renderer.capabilities.maxTextureSize);
  const textures = new TextureLoader();
  const hdr = new HDRLoader();
  const [domes, sources] = await Promise.all([
    Promise.all(THEMES.map((theme) => textures.loadAsync(assetUrl(`sky_${theme}_${size}.webp`)))),
    Promise.all(THEMES.map((theme) => hdr.loadAsync(assetUrl(`sky_${theme}.hdr`)))),
  ]);
  const { repeatY, offsetY } = domeMapping();
  for (const map of domes) {
    map.colorSpace = SRGBColorSpace;
    // 그림은 반사 환경과 같은 방위로 그려져 있다. SphereGeometry 의 UV 는 그것과 좌우가 반대라 뒤집는다 (해가 돔과 반사에서 같은 쪽에 온다).
    map.wrapS = RepeatWrapping;
    map.repeat.x = -1;
    map.offset.x = 1;
    map.wrapT = ClampToEdgeWrapping;
    map.repeat.y = repeatY;
    map.offset.y = offsetY;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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
