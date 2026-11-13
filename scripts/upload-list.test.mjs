import { describe, expect, it } from 'vitest';
import { uploadList } from './upload-list.mjs';

const artifact = { id: 'si-a', model: '/models/si/a.glb' };
const painting = {
  id: 'si-p-a',
  image: '/models/paintings/si-p-a.webp',
  imageSmall: '/models/paintings/si-p-a_1k.webp',
  imageLarge: '/models/paintings/si-p-a_4k.webp',
};

describe('uploadList', () => {
  it('유물 모델은 저장소 경로(앞의 / 없음)와 glb 형식으로 낸다', () => {
    expect(uploadList([artifact], [])).toEqual([{ pathname: 'models/si/a.glb', file: 'public/models/si/a.glb', contentType: 'model/gltf-binary' }]);
  });

  it('그림은 한 점에 세 파일을 image/webp 로 낸다', () => {
    const list = uploadList([], [painting]);
    expect(list.map((one) => one.pathname)).toEqual(['models/paintings/si-p-a.webp', 'models/paintings/si-p-a_1k.webp', 'models/paintings/si-p-a_4k.webp']);
    expect(list.every((one) => one.contentType === 'image/webp')).toBe(true);
    expect(list[2].file).toBe('public/models/paintings/si-p-a_4k.webp');
  });

  it('목록에 적힌 파일만 올린다(유물과 그림을 합친 수)', () => {
    expect(uploadList([artifact, { id: 'si-b', model: '/models/si/b.glb' }], [painting])).toHaveLength(5);
  });

  it('models/ 밖을 가리키는 경로가 있으면 멈춘다', () => {
    expect(() => uploadList([{ id: 'x', model: '/../secret.glb' }], [])).toThrow(/models/);
    expect(() => uploadList([], [{ ...painting, image: '/models/../.env.local' }])).toThrow(/models/);
    expect(() => uploadList([], [{ ...painting, imageSmall: 'https://example.org/a.webp' }])).toThrow(/models/);
  });
});
