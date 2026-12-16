import { describe, expect, it } from 'vitest';
import manifest from '../../data/manifest.json';
import realTranslations from '../../data/translations.ko.json';
import { buildCatalog } from './catalog';
import type { Artifact } from './types';

const base: Artifact = {
  id: 'si-a',
  source: 'smithsonian',
  title: 'Apollo 11 Command Module',
  holder: 'National Air and Space Museum',
  description: 'Carried three astronauts.',
  floor: 5,
  room: 'National Air and Space Museum',
  model: '/models/si/a.glb',
  license: 'CC0',
  attribution: 'National Air and Space Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://example.org/a',
  licenseEvidenceUrl: 'https://www.si.edu/openaccess',
  verifiedAt: '2026-11-10',
};

const translations = {
  holders: { 'National Air and Space Museum': '국립항공우주박물관' },
  items: { 'si-a': { title: '아폴로 11호 사령선', description: '우주비행사 세 명을 태웠다.' } },
};

describe('buildCatalog', () => {
  it('번역이 있으면 한국어 제목·소장처·설명을 붙인다', () => {
    const [info] = buildCatalog([base], translations);
    expect(info.titleLocal).toBe('아폴로 11호 사령선');
    expect(info.holderLocal).toBe('국립항공우주박물관');
    expect(info.descriptionLocal).toBe('우주비행사 세 명을 태웠다.');
    expect(info.title).toBe('Apollo 11 Command Module');
  });

  it('번역이 없으면 원문 제목·소장처를 쓰고 한국어 설명은 비운다', () => {
    const [info] = buildCatalog([{ ...base, id: 'si-b', holder: 'Unknown Museum' }], translations);
    expect(info.titleLocal).toBe(base.title);
    expect(info.holderLocal).toBe('Unknown Museum');
    expect(info.descriptionLocal).toBe('');
  });

  it('제목만 번역된 항목은 설명을 비운다', () => {
    const [info] = buildCatalog([base], { holders: {}, items: { 'si-a': { title: '제목' } } });
    expect(info.titleLocal).toBe('제목');
    expect(info.descriptionLocal).toBe('');
  });

  it('라이선스 표시 문구를 붙인다', () => {
    const [cc0, kogl] = buildCatalog([base, { ...base, id: 'khs-1', source: 'khs', license: 'KOGL-1' }], translations);
    expect(cc0.licenseLabel).toBe('CC0 (퍼블릭 도메인)');
    expect(kogl.licenseLabel).toBe('공공누리 제1유형 (출처표시)');
  });

  it('전시실 이름도 번역하고, 번역이 없으면 원문을 쓴다', () => {
    const [known, unknown] = buildCatalog([base, { ...base, id: 'si-c', room: 'NMNH - Somewhere' }], translations);
    expect(known.roomLocal).toBe('국립항공우주박물관');
    expect(unknown.roomLocal).toBe('NMNH - Somewhere');
  });

  it('facts 가 없으면 빈 배열로 채운다', () => {
    const [info] = buildCatalog([base], translations);
    expect(info.facts).toEqual([]);
  });
});

describe('실제 데이터', () => {
  it('모든 소장처와 전시실 이름에 한국어 번역이 있다', () => {
    const holders = realTranslations.holders as Record<string, string>;
    const names = new Set((manifest as unknown as Artifact[]).flatMap((item) => [item.holder, item.room]));
    const missing = [...names].filter((name) => !holders[name]);
    expect(missing).toEqual([]);
  });
});
