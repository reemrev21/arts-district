// 예술의 거리에 그림을 건다: 구운 장면의 액자·화폭(색 면 습작) 앞에 바탕지와 그림 면을 덧댄다.
// 그림은 받은 것만 건다. 받지 못한 자리는 구운 습작이 그대로 보인다.
// 그림 파일은 자르거나 색을 바꾸지 않고, 비율대로 바탕지 안에 맞춰 건다.
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import type { PictureSlot } from './artStreetPlan';
import { fitInside, mountWidth } from './pictureFit';

export interface HungPicture {
  slot: PictureSlot;
  /** 그림의 id 와 화소 크기(가로, 세로) */
  picture: { id: string; pixels: [number, number] };
  /** 받을 그림 파일의 주소 */
  url: string;
}

export interface StreetPictures {
  group: Group;
  /** 걸린 그림의 텍스처. 아직 받지 못했거나 받기에 실패했으면 null */
  textureOf(id: string): Texture | null;
  /** 모든 자리가 끝났을 때(걸었거나 실패) 풀린다 */
  settled: Promise<void>;
  dispose(): void;
}

/** 바탕지(그림 둘레에 남는 종이)의 색과, 그림 둘레에 남기는 폭 */
const MOUNT = { color: 0xb9b1a0, margin: 0.025 };
/** 갤러리 벽에 거는 그림의 액자: 그림에 꼭 맞게 두르는 폭과 색. 방 안이라 밝기를 낮추지 않는다. */
const FRAME = { color: 0x8f7748, margin: 0.06 };
/** 해 질 녘 거리의 밝기에 맞춰 그림 면을 조금 낮춘다. 회색 배율이라 색조는 바뀌지 않는다. */
const DIM = 0.86;
/** 한 번에 받는 수 */
const TOGETHER = 2;

/** 그림 한 장을 받아 색 공간과 걸러내기를 맞춘다 */
export async function loadPicture(url: string, anisotropy: number): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(url);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** from 에서 가까운 자리부터 */
export const nearestFirst = <T extends { slot: PictureSlot }>(list: T[], from: { x: number; z: number }): T[] =>
  [...list].sort((a, b) => Math.hypot(a.slot.position[0] - from.x, a.slot.position[2] - from.z) - Math.hypot(b.slot.position[0] - from.x, b.slot.position[2] - from.z));

export function hangPictures(list: HungPicture[], options: { anisotropy: number; from: { x: number; z: number }; load?: typeof loadPicture }): StreetPictures {
  const group = new Group();
  group.name = 'art-street-pictures';
  const load = options.load ?? loadPicture;
  const textures = new Map<string, Texture>();
  const owned: { dispose(): void }[] = [];
  let disposed = false;

  const hang = ({ slot, picture }: HungPicture, texture: Texture) => {
    const aspect = picture.pixels[0] / picture.pixels[1];
    // 이젤은 가로 그림에 맞춰 화폭을 넓힌다. 액자는 그대로다.
    const onWall = slot.kind === 'wall';
    const edge = onWall ? FRAME.margin : MOUNT.margin;
    const dim = onWall ? 1 : DIM;
    const size = fitInside(aspect, { width: onWall ? slot.width : mountWidth(aspect, slot, slot.widest, edge), height: slot.height }, edge);
    if (!size.width) return;
    // 벽의 액자는 그림을 따라 두르고, 거리의 바탕지는 구운 습작을 덮는다.
    const mount = onWall ? { width: size.width + edge * 2, height: size.height + edge * 2 } : { width: mountWidth(aspect, slot, slot.widest, edge), height: slot.height };
    const holder = new Group();
    holder.name = `picture-${slot.id}`;
    holder.position.set(...slot.position);
    holder.rotation.y = slot.yaw;
    const mountGeometry = new PlaneGeometry(mount.width, mount.height);
    const mountMaterial = new MeshBasicMaterial({ color: onWall ? FRAME.color : MOUNT.color, fog: !onWall, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    mountMaterial.color.multiplyScalar(dim);
    const pictureGeometry = new PlaneGeometry(size.width, size.height);
    const pictureMaterial = new MeshBasicMaterial({ map: texture, fog: !onWall, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    pictureMaterial.color.setScalar(dim);
    const face = new Mesh(pictureGeometry, pictureMaterial);
    face.position.z = 0.002;
    holder.add(new Mesh(mountGeometry, mountMaterial), face);
    group.add(holder);
    owned.push(mountGeometry, mountMaterial, pictureGeometry, pictureMaterial);
  };

  const queue = nearestFirst(list, options.from);
  const worker = async () => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      if (disposed) return;
      try {
        const texture = await load(one.url, options.anisotropy);
        if (disposed) {
          texture.dispose();
          return;
        }
        textures.set(one.picture.id, texture);
        hang(one, texture);
      } catch {
        // 받지 못한 자리는 구운 습작이 그대로 보인다. 살펴보기는 정보만 보여 준다.
      }
    }
  };
  const settled = Promise.all(Array.from({ length: TOGETHER }, worker)).then(() => undefined);

  return {
    group,
    textureOf: (id) => textures.get(id) ?? null,
    settled,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
      for (const one of owned) one.dispose();
    },
  };
}
