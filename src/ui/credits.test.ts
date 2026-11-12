// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ExhibitInfo } from '../data/catalog';
import { UNOFFICIAL_NOTE } from '../docent/ui';
import { CREDITS_TITLE, DOCENT_NOTE, DISCLAIMER, renderCredits, renderCreditsPage } from './credits';

const item = (over: Partial<ExhibitInfo>): ExhibitInfo => ({
  id: 'si-a',
  source: 'smithsonian',
  title: 'Apollo 11 Command Module',
  titleKo: '아폴로 11호 사령선',
  holder: 'National Air and Space Museum',
  holderKo: '국립항공우주박물관',
  description: '',
  descriptionKo: '',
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
  facts: [],
  ...over,
});

const khs = item({
  id: 'khs-1',
  source: 'khs',
  title: '경복궁 근정전',
  titleKo: '경복궁 근정전',
  floor: 1,
  license: 'KOGL-1',
  licenseLabel: '공공누리 제1유형 (출처표시)',
  attribution: '국가유산청, 「경복궁 근정전」, 공공데이터포털, 공공누리 제1유형(출처표시)',
  sourceUrl: 'https://www.data.go.kr/data/1/fileData.do',
});

describe('renderCredits', () => {
  it('비공식 사이트임을 밝힌다', () => {
    const el = renderCredits([item({})]);
    expect(DISCLAIMER).toContain('비공식');
    expect(el.querySelector('.credits-disclaimer')!.textContent).toBe(DISCLAIMER);
  });

  it('도슨트 해설이 고쳐 쓴 비공식 해설이며 내장 음성 합성으로 재생됨을 밝힌다', () => {
    const text = renderCredits([item({})]).textContent!;
    expect(text).toContain(UNOFFICIAL_NOTE);
    expect(DOCENT_NOTE).toBe(UNOFFICIAL_NOTE);
    expect(text).toContain('방문자 기기의 내장 음성 합성');
  });

  it('모든 유물을 출처표시 문구와 함께 한 줄씩 싣는다', () => {
    const el = renderCredits([item({}), khs, item({ id: 'si-b', titleKo: '다른 유물', floor: 3 })]);
    const rows = [...el.querySelectorAll('.credits-item')];
    expect(rows).toHaveLength(3);
    const row = rows.find((one) => one.textContent!.includes('경복궁 근정전'))!;
    expect(row.textContent).toContain(khs.attribution);
    expect(row.textContent).toContain('공공누리 제1유형 (출처표시)');
  });

  it('박물관 순서대로 묶고 박물관마다 건수를 적는다', () => {
    const el = renderCredits([item({}), khs]);
    const heads = [...el.querySelectorAll('.credits-museum h3')].map((one) => one.textContent);
    expect(heads).toEqual(['01 HERITAGE 한국 국가유산관 (1건)', '05 COSMOS 우주·과학관 (1건)']);
  });

  it('원본 링크는 http(s) 주소일 때만 건다', () => {
    const el = renderCredits([item({}), item({ id: 'si-x', sourceUrl: 'javascript:alert(1)' })]);
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.credits-item a')];
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://example.org/a');
    expect(links[0].rel).toContain('noopener');
  });

  it('두 라이선스의 설명과 근거 링크, three.js 라이선스를 싣는다', () => {
    const text = renderCredits([item({}), khs]).textContent!;
    expect(text).toContain('Smithsonian Open Access');
    expect(text).toContain('공공누리 제1유형');
    expect(text).toContain('three.js');
    const hrefs = [...renderCredits([khs]).querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://www.si.edu/openaccess');
    expect(hrefs).toContain('https://www.kogl.or.kr/info/license.do');
  });

  it('건물·거리·소리는 직접 만든 것이고 박물관 이름이 지은 이름임을 밝힌다', () => {
    const text = renderCredits([khs], []).textContent!;
    expect(text).toContain('외부 이미지·음원·건축 모델은 쓰지 않았고');
    expect(text).toContain('실제 기관과 관계가 없습니다');
  });

  it('거리에 쓴 공개 자료가 있으면 자료마다 이름과 자료 페이지 링크, CC0, 확인한 날짜를 싣고 안내 문구를 바꾼다', () => {
    const street = [{ id: 'cobble_a', name: 'Cobble A', pageUrl: 'https://example.org/cobble_a', license: 'CC0', licenseEvidenceUrl: 'https://example.org/license', verifiedAt: '2026-11-12' }];
    const el = renderCredits([khs], street);
    const section = [...el.querySelectorAll('.credits-source')].find((one) => one.querySelector('h3')!.textContent === '거리에 쓴 공개 자료')!;
    expect(section).toBeTruthy();
    expect(section.textContent).toContain('Cobble A');
    expect(section.textContent).toContain('CC0');
    expect(section.textContent).toContain('2026-11-12');
    const hrefs = [...section.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['https://example.org/cobble_a', 'https://example.org/license']));
    expect(el.textContent).toContain('예술의 거리는 직접 만든 모델에 CC0 로 공개된 재질을 함께 썼고');
    expect(el.textContent).not.toContain('외부 이미지·음원·건축 모델은 쓰지 않았고');
    expect(el.textContent).toContain('실제 기관과 관계가 없습니다');
  });

  it('거리에 쓴 공개 자료가 없으면 그 항목이 없다', () => {
    const heads = [...renderCredits([khs], []).querySelectorAll('.credits-source h3')].map((one) => one.textContent);
    expect(heads).not.toContain('거리에 쓴 공개 자료');
  });

  it('페이지에는 제목과 사이트로 돌아가는 링크, 출처 목록이 함께 있다', () => {
    const page = renderCreditsPage([item({}), khs]);
    expect(page.querySelector('h1')!.textContent).toBe(CREDITS_TITLE);
    expect(page.querySelector('.credits-home')!.getAttribute('href')).toBe('/');
    expect(page.querySelector('.credits-disclaimer')!.textContent).toBe(DISCLAIMER);
    expect(page.querySelectorAll('.credits-item')).toHaveLength(2);
  });

  it('제목에 든 HTML 은 글자로만 보인다', () => {
    const el = renderCredits([item({ titleKo: '<img src=x onerror=1>' })]);
    expect(el.querySelector('img')).toBeNull();
  });
});
