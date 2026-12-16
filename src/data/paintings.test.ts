import { describe, expect, it } from 'vitest';
import paintingsJson from '../../data/paintings.json';
import realTranslations from '../../data/translations.ko.json';
import { buildPaintingCatalog, type Painting } from './paintings';

const base: Painting = {
  id: 'si-p-a',
  source: 'smithsonian',
  title: 'Roses',
  artist: 'Walter Shirlaw, born Paisley, Scotland 1838-died Madrid, Spain 1909',
  date: 'before 1888',
  holder: 'Smithsonian American Art Museum',
  description: '',
  facts: [],
  topics: [],
  place: 'g2',
  image: '/models/paintings/si-p-a.webp',
  imageSmall: '/models/paintings/si-p-a_1k.webp',
  imageLarge: '/models/paintings/si-p-a_4k.webp',
  pixels: [1616, 2048],
  license: 'CC0',
  attribution: 'Smithsonian American Art Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://example.org/p/a',
  licenseEvidenceUrl: 'https://www.si.edu/openaccess',
  verifiedAt: '2026-11-13',
};
const translations = { holders: { 'Smithsonian American Art Museum': '스미스소니언 미국미술관' }, items: { 'si-p-a': { title: '장미' } } };

describe('buildPaintingCatalog', () => {
  it('제목과 소장처의 번역, 라이선스 표시 문구를 붙이고 원문은 그대로 둔다', () => {
    const [info] = buildPaintingCatalog([base], translations);
    expect(info.titleLocal).toBe('장미');
    expect(info.title).toBe('Roses');
    expect(info.holderLocal).toBe('스미스소니언 미국미술관');
    expect(info.licenseLabel).toBe('CC0 (퍼블릭 도메인)');
    expect(info.attribution).toBe(base.attribution);
    expect(info.sourceUrl).toBe(base.sourceUrl);
  });

  it('번역이 없으면 원문 제목과 원문 소장처를 쓴다', () => {
    const [info] = buildPaintingCatalog([{ ...base, id: 'si-p-z', holder: 'Unknown Museum' }], translations);
    expect(info.titleLocal).toBe('Roses');
    expect(info.holderLocal).toBe('Unknown Museum');
  });
});

describe('실제 그림 데이터', () => {
  it('모든 그림의 소장처에 한국어 번역이 있다', () => {
    const holders = realTranslations.holders as Record<string, string>;
    const missing = [...new Set((paintingsJson as unknown as Painting[]).map((one) => one.holder))].filter((name) => !holders[name]);
    expect(missing).toEqual([]);
  });
});
