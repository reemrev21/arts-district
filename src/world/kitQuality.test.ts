// @vitest-environment jsdom
import { TextureLoader, type MeshStandardMaterial, type Texture } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mat, setAssetQuality } from './kit';

// jsdom 에는 캔버스 2D 가 없다. 그리기 호출을 모두 받아 주는 대역을 둔다.
beforeAll(() => {
  const noop: unknown = new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => noop) as never;
});

describe('품질과 재질 맵 받기', () => {
  it('품질을 정하기 전이나 낮음일 때는 법선·ORM 맵을 받지 않고, 올리면 그때 받아 붙인다', async () => {
    const asked: string[] = [];
    vi.spyOn(TextureLoader.prototype, 'loadAsync').mockImplementation((url: string) => {
      asked.push(url);
      return Promise.resolve({ repeat: { setScalar() {} } } as unknown as Texture<HTMLImageElement>);
    });
    const detail = () => asked.filter((url) => /_(n|orm)\.webp$/.test(url));

    // 시작할 때 거리는 저장된 품질을 적용하기 전에 만들어진다.
    const material = mat('pavers', 0xffffff, { roughness: 0.9 }) as MeshStandardMaterial;
    expect(detail()).toEqual([]);
    setAssetQuality('low');
    expect(detail()).toEqual([]);

    setAssetQuality('medium');
    expect(detail().some((url) => url.endsWith('pavers_n.webp'))).toBe(true);
    expect(detail().some((url) => url.endsWith('pavers_orm.webp'))).toBe(true);
    await new Promise((done) => setTimeout(done, 0));
    expect(material.normalMap).not.toBeNull();
    expect(material.roughnessMap).not.toBeNull();

    setAssetQuality('low');
    expect(material.normalMap).toBeNull();
    expect(material.roughnessMap).toBeNull();
  });
});
