import { describe, expect, it } from 'vitest';
import { modelUrl } from './modelUrl';

describe('modelUrl', () => {
  it('저장소 주소가 없으면 사이트 안의 경로를 그대로 쓴다', () => {
    expect(modelUrl('/models/si/a.glb', undefined)).toBe('/models/si/a.glb');
    expect(modelUrl('/models/si/a.glb', '  ')).toBe('/models/si/a.glb');
  });

  it('저장소 주소가 있으면 그 뒤에 경로를 붙인다', () => {
    expect(modelUrl('/models/khs/1.glb', 'https://store.example.com')).toBe('https://store.example.com/models/khs/1.glb');
  });

  it('저장소 주소 끝의 / 는 겹치지 않게 한다', () => {
    expect(modelUrl('/models/si/a.glb', 'https://store.example.com//')).toBe('https://store.example.com/models/si/a.glb');
  });
});
