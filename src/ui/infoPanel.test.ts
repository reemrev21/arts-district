// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ExhibitInfo } from '../data/catalog';
import { renderInfoPanel } from './infoPanel';

const info: ExhibitInfo = {
  id: 'si-a',
  source: 'smithsonian',
  title: 'Apollo 11 Command Module',
  titleKo: '아폴로 11호 사령선',
  holder: 'National Air and Space Museum',
  holderKo: '국립항공우주박물관',
  description: 'Carried three astronauts.',
  descriptionKo: '우주비행사 세 명을 태웠다.',
  facts: [['제작 시기', '1969']],
  floor: 5,
  room: 'National Air and Space Museum',
  roomKo: '국립항공우주박물관',
  model: '/models/si/a.glb',
  license: 'CC0',
  licenseLabel: 'CC0 (퍼블릭 도메인)',
  attribution: 'National Air and Space Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://example.org/a',
  licenseEvidenceUrl: 'https://www.si.edu/openaccess',
  verifiedAt: '2026-11-10',
};

describe('renderInfoPanel', () => {
  it('제목·원제·소장처·라이선스·출처표시·원본 링크를 모두 보여 준다', () => {
    const panel = renderInfoPanel(info);
    const text = panel.textContent ?? '';
    for (const expected of [info.titleKo, info.title, info.holderKo, info.holder, info.licenseLabel, info.attribution, info.verifiedAt, '1969']) {
      expect(text).toContain(expected);
    }
    const link = panel.querySelector<HTMLAnchorElement>(`a[href="${info.sourceUrl}"]`)!;
    expect(link).not.toBeNull();
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.rel).toContain('noreferrer');
    expect(panel.querySelector(`a[href="${info.licenseEvidenceUrl}"]`)).not.toBeNull();
  });

  it('한국어 설명을 보여 주고 원문은 접어 둔다', () => {
    const panel = renderInfoPanel(info);
    expect(panel.textContent).toContain(info.descriptionKo);
    const details = panel.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain(info.description);
  });

  it('공공누리 유물은 제1유형과 출처표시 문구가 보인다', () => {
    const panel = renderInfoPanel({
      ...info,
      source: 'khs',
      license: 'KOGL-1',
      licenseLabel: '공공누리 제1유형 (출처표시)',
      attribution: '국가유산청, 「다보탑」, 공공데이터포털, 공공누리 제1유형(출처표시)',
    });
    expect(panel.textContent).toContain('공공누리 제1유형');
    expect(panel.textContent).toContain('국가유산청, 「다보탑」');
  });

  it('제목에 HTML 이 들어 있어도 요소로 만들지 않는다', () => {
    const panel = renderInfoPanel({ ...info, titleKo: '<img src=x onerror=alert(1)>', description: '<script>alert(1)</script>' });
    expect(panel.querySelector('img')).toBeNull();
    expect(panel.querySelector('script')).toBeNull();
    expect(panel.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('설명이 없으면 설명 영역을 만들지 않는다', () => {
    const panel = renderInfoPanel({ ...info, description: '', descriptionKo: '' });
    expect(panel.querySelector('.info-description')).toBeNull();
    expect(panel.querySelector('details')).toBeNull();
  });

  it('번역이 없으면 원문 설명을 바로 보여 준다', () => {
    const panel = renderInfoPanel({ ...info, descriptionKo: '' });
    expect(panel.querySelector('.info-description')!.textContent).toContain(info.description);
    expect(panel.querySelector('details')).toBeNull();
  });

  it('http(s) 가 아닌 주소는 링크로 만들지 않는다', () => {
    const panel = renderInfoPanel({ ...info, sourceUrl: 'javascript:alert(1)' });
    expect(panel.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('번역 제목이 원제와 같으면 원제를 되풀이하지 않는다', () => {
    const panel = renderInfoPanel({ ...info, titleKo: info.title });
    expect(panel.querySelector('.info-original')).toBeNull();
  });
});
