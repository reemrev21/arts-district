// 그림을 거는 데 쓰는 것: 그림 목록, 거는 함수, 한 장을 받는 함수. 거리와 회화관이 함께 쓴다.
import type { Texture, WebGLRenderer } from 'three';
import type { PaintingInfo } from '../data/paintings';
import type { hangPictures } from '../world/artStreetPictures';

export interface PaintingKit {
  infos: PaintingInfo[];
  anisotropy: number;
  hang: typeof hangPictures;
  load: (url: string) => Promise<Texture>;
}

export interface Paintings {
  /** 받아 둔 것. 아직 받지 않았거나 받지 못했으면 null */
  readonly current: PaintingKit | null;
  /** 그림 목록과 거는 모듈을 받는다. 예술의 거리에 오거나 회화관에 들어가는 사람만 받고, 받지 못하면 null(다음에 다시 받는다). */
  load(): Promise<PaintingKit | null>;
}

export function createPaintings(renderer: WebGLRenderer): Paintings {
  let paintings: PaintingKit | null = null;
  let kitLoading: Promise<PaintingKit | null> | null = null;
  const paintingKit = (): Promise<PaintingKit | null> =>
    (kitLoading ??= Promise.all([import('../data/paintingCatalog'), import('../world/artStreetPictures')])
      .then(([{ paintingCatalog }, picturesModule]) => {
        const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        paintings = { infos: paintingCatalog, anisotropy, hang: picturesModule.hangPictures, load: (url) => picturesModule.loadPicture(url, anisotropy) };
        return paintings;
      })
      .catch((error: unknown) => {
        console.warn('그림 목록을 받지 못했습니다', error);
        kitLoading = null;
        return null;
      }));
  return {
    get current() {
      return paintings;
    },
    load: paintingKit,
  };
}
