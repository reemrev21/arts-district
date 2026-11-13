import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { hangPictures, nearestFirst, type HungPicture } from './artStreetPictures';
import type { PictureSlot } from './artStreetPlan';

const slot = (id: string, x: number): PictureSlot => ({ id, kind: 'easel', position: [x, 1.15, 0], face: [0, 1], yaw: 0, width: 0.58, height: 0.76, widest: 0.95, reach: [x, 1.5, 0.5], radius: 2.4 });
const item = (id: string, x: number, pixels: [number, number] = [2000, 1000]): HungPicture => ({ slot: slot(`s-${id}`, x), picture: { id, pixels }, url: `/models/paintings/${id}_1k.webp` });

describe('nearestFirst', () => {
  it('서 있는 곳에서 가까운 자리부터 늘어놓는다', () => {
    const order = nearestFirst([item('far', 60), item('near', 12), item('mid', 30)], { x: 10, z: 0 }).map((one) => one.picture.id);
    expect(order).toEqual(['near', 'mid', 'far']);
  });
});

describe('hangPictures', () => {
  it('받은 그림만 건다: 받지 못한 자리에는 아무것도 덧대지 않는다', async () => {
    const pictures = hangPictures([item('ok', 1), item('gone', 2)], {
      anisotropy: 1,
      from: { x: 0, z: 0 },
      load: async (url) => {
        if (url.includes('gone')) throw new Error('404');
        return new Texture();
      },
    });
    await pictures.settled;
    expect(pictures.group.children.map((one) => one.name)).toEqual(['picture-s-ok']);
    expect(pictures.textureOf('ok')).toBeInstanceOf(Texture);
    expect(pictures.textureOf('gone')).toBeNull();
  });
  it('그림 면은 비율을 지켜 바탕지 안에 들어간다', async () => {
    const pictures = hangPictures([item('wide', 1, [2000, 1000])], { anisotropy: 1, from: { x: 0, z: 0 }, load: async () => new Texture() });
    await pictures.settled;
    const [mount, face] = pictures.group.children[0].children as unknown as { geometry: { parameters: { width: number; height: number } } }[];
    // 가로 그림이라 화폭을 가장 넓은 폭까지 넓힌다.
    expect(mount.geometry.parameters).toMatchObject({ width: 0.95, height: 0.76 });
    expect(face.geometry.parameters.width / face.geometry.parameters.height).toBeCloseTo(2);
    expect(face.geometry.parameters.width).toBeLessThan(0.95);
  });
  it('벽 자리의 그림은 그림에 꼭 맞는 액자를 두르고, 액자까지 자리 안에 들어간다', async () => {
    const wall: PictureSlot = { id: 'g1-wall-0', kind: 'wall', position: [0, 1.6, 0], face: [0, 1], yaw: 0, width: 1.5, height: 1.15, widest: 1.5, reach: [0, 1.5, 0.8], radius: 1.9 };
    for (const pixels of [[2000, 1000], [1000, 2000]] as [number, number][]) {
      const pictures = hangPictures([{ slot: wall, picture: { id: 'p', pixels }, url: '/p.webp' }], { anisotropy: 1, from: { x: 0, z: 0 }, load: async () => new Texture() });
      await pictures.settled;
      const [frame, face] = pictures.group.children[0].children as unknown as { geometry: { parameters: { width: number; height: number } } }[];
      const a = frame.geometry.parameters;
      const b = face.geometry.parameters;
      expect(b.width / b.height).toBeCloseTo(pixels[0] / pixels[1]);
      expect(a.width - b.width).toBeCloseTo(0.12);
      expect(a.height - b.height).toBeCloseTo(0.12);
      expect(a.width).toBeLessThanOrEqual(1.5 + 1e-9);
      expect(a.height).toBeLessThanOrEqual(1.15 + 1e-9);
      expect(Math.max(a.width / 1.5, a.height / 1.15)).toBeCloseTo(1);
    }
  });
  it('가까운 것부터 받는다', async () => {
    const asked: string[] = [];
    const pictures = hangPictures([item('far', 60), item('near', 12), item('mid', 30)], {
      anisotropy: 1,
      from: { x: 10, z: 0 },
      load: async (url) => {
        asked.push(url);
        return new Texture();
      },
    });
    await pictures.settled;
    expect(asked[0]).toContain('near');
    expect(asked[2]).toContain('far');
  });
  it('치운 뒤에 도착한 그림은 걸지 않고 버린다', async () => {
    let release: (texture: Texture) => void = () => undefined;
    const late = new Texture();
    let freed = false;
    late.addEventListener('dispose', () => (freed = true));
    const pictures = hangPictures([item('a', 1)], { anisotropy: 1, from: { x: 0, z: 0 }, load: () => new Promise((resolve) => (release = resolve)) });
    pictures.dispose();
    release(late);
    await pictures.settled;
    expect(pictures.group.children).toHaveLength(0);
    expect(freed).toBe(true);
  });
});
