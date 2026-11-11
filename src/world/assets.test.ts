import { describe, expect, it } from 'vitest';
import { pbrMaps } from './assets';

describe('품질별 재질 맵', () => {
  it('낮음 품질은 색 맵만 받는다', () => expect(pbrMaps('low')).toEqual(['c']));
  it('보통·높음은 법선과 ORM 도 받는다', () => {
    expect(pbrMaps('medium')).toEqual(['c', 'n', 'orm']);
    expect(pbrMaps('high')).toEqual(['c', 'n', 'orm']);
  });
});
