// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ExhibitInfo } from '../data/catalog';
import type { PaintingInfo } from '../data/paintings';
import { breakBeforeEmoji, renderInfoPanel, renderPaintingPanel } from './infoPanel';

const info: ExhibitInfo = {
  id: 'si-a',
  source: 'smithsonian',
  title: 'Apollo 11 Command Module',
  titleLocal: '아폴로 11호 사령선',
  holder: 'National Air and Space Museum',
  holderLocal: '국립항공우주박물관',
  description: 'Carried three astronauts.',
  descriptionLocal: '우주비행사 세 명을 태웠다.',
  facts: [['제작 시기', '1969']],
  floor: 5,
  room: 'National Air and Space Museum',
  roomLocal: '국립항공우주박물관',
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
    for (const expected of [info.titleLocal, info.title, info.holderLocal, info.holder, info.licenseLabel, info.attribution, info.verifiedAt, '1969']) {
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
    expect(panel.textContent).toContain(info.descriptionLocal);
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
    const panel = renderInfoPanel({ ...info, titleLocal: '<img src=x onerror=alert(1)>', description: '<script>alert(1)</script>' });
    expect(panel.querySelector('img')).toBeNull();
    expect(panel.querySelector('script')).toBeNull();
    expect(panel.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('설명이 없으면 설명 영역을 만들지 않는다', () => {
    const panel = renderInfoPanel({ ...info, description: '', descriptionLocal: '' });
    expect(panel.querySelector('.info-description')).toBeNull();
    expect(panel.querySelector('details')).toBeNull();
  });

  it('번역이 없으면 원문 설명을 바로 보여 준다', () => {
    const panel = renderInfoPanel({ ...info, descriptionLocal: '' });
    expect(panel.querySelector('.info-description')!.textContent).toContain(info.description);
    expect(panel.querySelector('details')).toBeNull();
  });

  it('http(s) 가 아닌 주소는 링크로 만들지 않는다', () => {
    const panel = renderInfoPanel({ ...info, sourceUrl: 'javascript:alert(1)' });
    expect(panel.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it.each(['  javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'https://www.si.edu@evil.test/'])('꾸민 주소(%s)도 링크로 만들지 않는다', (sourceUrl) => {
    const panel = renderInfoPanel({ ...info, sourceUrl });
    // 남는 링크는 이용조건 근거뿐이다
    expect([...panel.querySelectorAll('a')].map((one) => one.getAttribute('href'))).toEqual([info.licenseEvidenceUrl]);
  });

  it('http 로 적힌 원본 주소는 https 로 열고, 연 쪽에 이 창과 온 곳을 넘기지 않는다', () => {
    const panel = renderInfoPanel({ ...info, sourceUrl: 'http://n2t.net/ark:/65665/ys7e9eeb878' });
    const link = panel.querySelector<HTMLAnchorElement>('a[href^="https://n2t.net/"]')!;
    expect(link.getAttribute('href')).toBe('https://n2t.net/ark:/65665/ys7e9eeb878');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(panel.querySelector('a[href^="http://"]')).toBeNull();
  });

  it('번역 제목이 원제와 같으면 원제를 되풀이하지 않는다', () => {
    const panel = renderInfoPanel({ ...info, titleLocal: info.title });
    expect(panel.querySelector('.info-original')).toBeNull();
  });

  it('<br> 태그와 줄바꿈 표시는 실제 줄바꿈으로 보여 준다', () => {
    const panel = renderInfoPanel({
      ...info,
      descriptionLocal: '첫 줄<br>둘째 줄<BR />셋째 줄&lt;br&gt;넷째 줄\r\n다섯째 줄<br><br>새 문단',
      description: 'Line one<br/>line two',
    });
    const description = panel.querySelector('.info-description')!;
    expect(description.textContent).not.toMatch(/<br|&lt;/i);
    const paragraphs = description.querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].querySelectorAll('br')).toHaveLength(4);
    expect(paragraphs[0].textContent).toBe('첫 줄둘째 줄셋째 줄넷째 줄다섯째 줄');
    expect(paragraphs[1].textContent).toBe('새 문단');
    expect(panel.querySelector('details')!.querySelectorAll('br')).toHaveLength(1);
  });

  it('설명 중간의 이모지 앞에서 줄을 바꾼다', () => {
    const panel = renderInfoPanel({
      ...info,
      descriptionLocal: '📌 개요입니다. 🏛️ 역사 이야기 ✨🌙 밤의 모습 👨‍👩‍👧 가족\n🎨 이미 새 줄',
    });
    const p = panel.querySelector('.info-description p')!;
    const lines = [...p.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent);
    expect(lines).toEqual(['📌 개요입니다.', '🏛️ 역사 이야기', '✨🌙 밤의 모습', '👨‍👩‍👧 가족', '🎨 이미 새 줄']);
  });

  it('글자 모양이 기본인 그림 이모지(🛠·🏛) 앞에서도 줄을 바꾼다', () => {
    expect(breakBeforeEmoji('반영합니다.\u{1F4CC} 기본 정보\u{1F6E0} 모델링 구성\u{1F3DB} 건축\u{1F3AF} 활용')).toBe(
      '반영합니다.\n\u{1F4CC} 기본 정보\n\u{1F6E0} 모델링 구성\n\u{1F3DB} 건축\n\u{1F3AF} 활용',
    );
  });

  it('이모지가 없는 설명과 ©·숫자 같은 글자는 그대로 둔다', () => {
    expect(breakBeforeEmoji('높이 41cm © 2024 박물관 ™')).toBe('높이 41cm © 2024 박물관 ™');
  });

  it('제목과 항목 값의 <br> 은 글자로 남기지 않는다', () => {
    const panel = renderInfoPanel({ ...info, titleLocal: '백자<br>달항아리', facts: [['크기', '높이 41cm<br>지름 40cm']] });
    expect(panel.querySelector('.info-title')!.textContent).toBe('백자 달항아리');
    expect(panel.querySelector('.info-facts dd')!.textContent).toBe('높이 41cm · 지름 40cm');
  });
});

describe('renderPaintingPanel', () => {
  const painting: PaintingInfo = {
    id: 'si-p-a',
    source: 'smithsonian',
    title: 'Roses',
    titleLocal: '장미',
    artist: 'Walter Shirlaw, born Paisley, Scotland 1838-died Madrid, Spain 1909',
    date: 'before 1888',
    heightCm: 61.8,
    widthCm: 49.5,
    holder: 'Smithsonian American Art Museum',
    holderLocal: '스미스소니언 미국미술관',
    description: '',
    facts: [['재료', 'oil on canvas']],
    topics: [],
    image: '/models/paintings/si-p-a.webp',
    imageSmall: '/models/paintings/si-p-a_1k.webp',
    imageLarge: '/models/paintings/si-p-a_4k.webp',
    license: 'CC0',
    licenseLabel: 'CC0 (퍼블릭 도메인)',
    attribution: 'Smithsonian American Art Museum, Smithsonian Open Access (CC0)',
    sourceUrl: 'https://example.org/p/a',
    licenseEvidenceUrl: 'https://www.si.edu/openaccess',
    verifiedAt: '2026-11-13',
    place: 'g2',
    pixels: [1616, 2048],
  };

  it('제목·원제·작가·연도·크기·소장처와 출처·이용조건·출처표시·원본 링크·확인일을 모두 보여 준다', () => {
    const panel = renderPaintingPanel(painting);
    const text = panel.textContent ?? '';
    for (const expected of ['장미', 'Roses', 'Walter Shirlaw', 'before 1888', '61.8 × 49.5 cm', '스미스소니언 미국미술관', 'oil on canvas', 'Smithsonian Open Access', 'CC0 (퍼블릭 도메인)', painting.attribution, '2026-11-13']) {
      expect(text).toContain(expected);
    }
    const link = panel.querySelector<HTMLAnchorElement>(`a[href="${painting.sourceUrl}"]`)!;
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(panel.querySelector(`a[href="${painting.licenseEvidenceUrl}"]`)).not.toBeNull();
  });

  it('작가를 모르면 "작가 미상"이라고 적고, 크기를 모르면 크기 줄이 없다', () => {
    const panel = renderPaintingPanel({ ...painting, artist: '', heightCm: undefined, widthCm: undefined });
    expect(panel.querySelector('.info-artist')!.textContent).toContain('작가 미상');
    expect(panel.textContent).not.toContain('cm');
  });

  it('메트로폴리탄 자료는 출처 이름을 그 기관의 공개 자료로 적는다', () => {
    const panel = renderPaintingPanel({ ...painting, id: 'met-1', source: 'met' });
    expect(panel.querySelector('.info-rights')!.textContent).toContain('The Metropolitan Museum of Art Open Access');
  });

  it('출처에 든 HTML 은 글자로만 보이고, http(s) 가 아닌 원본 주소에는 링크를 걸지 않는다', () => {
    const panel = renderPaintingPanel({ ...painting, titleLocal: '<img src=x onerror=1>', artist: '<b>x</b>', sourceUrl: 'javascript:alert(1)' });
    expect(panel.querySelector('img')).toBeNull();
    expect(panel.querySelector('b')).toBeNull();
    expect([...panel.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([painting.licenseEvidenceUrl]);
  });
});
