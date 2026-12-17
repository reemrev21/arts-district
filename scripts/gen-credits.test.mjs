import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { creditsMarkdown } from './gen-credits-lib.mjs';

const item = (over) => ({
  id: 'si-a', source: 'smithsonian', title: 'Apollo 11 Command Module', holder: 'National Air and Space Museum',
  floor: 5, license: 'CC0', attribution: 'National Air and Space Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://example.org/a', licenseEvidenceUrl: 'https://www.si.edu/openaccess', verifiedAt: '2026-11-10', ...over,
});

describe('creditsMarkdown', () => {
  const khs = item({ id: 'khs-1', source: 'khs', title: '경복궁 근정전', floor: 1, license: 'KOGL-1', attribution: '국가유산청, 「경복궁 근정전」, 공공데이터포털, 공공누리 제1유형(출처표시)' });
  const text = creditsMarkdown([item({}), khs, item({ id: 'si-b', title: 'A | B [x]' })]);

  it('유물마다 "- " 로 시작하는 줄이 정확히 하나 있다', () => {
    expect(text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(3);
  });

  it('출처표시 문구와 원본 주소, 확인일을 싣는다', () => {
    const line = text.split('\n').find((one) => one.includes('경복궁 근정전'));
    expect(line).toContain(khs.attribution);
    expect(line).toContain('https://example.org/a');
    expect(line).toContain('2026-11-10');
  });

  it('비공식 사이트 고지와 두 라이선스 안내가 두 언어로 있다', () => {
    expect(text).toContain('비공식');
    expect(text).toContain('It is not an official service of the Smithsonian Institution or the Korea Heritage Service.');
    expect(text).toContain('KOGL Type 1');
    expect(text).toContain('CC0');
    expect(text).toContain('공공누리 제1유형');
  });

  it('도슨트 해설이 고쳐 쓴 비공식 해설이며 내장 음성 합성으로 재생됨을 밝힌다', () => {
    expect(text).toContain('## Docent commentary · 도슨트 해설');
    expect(text).toContain('도슨트 해설은 각 유물의 출처 설명을 이 사이트가 간추려 고쳐 쓴 것이며, 소장 기관의 공식 해설이 아닙니다.');
    expect(text).toContain('방문자 기기의 내장 음성 합성');
    expect(text).toContain('speech synthesis built into the visitor’s device');
    expect(text.indexOf('도슨트 해설')).toBeLessThan(text.indexOf('건물과 거리, 소리'));
  });

  it('생성기의 해설 문구는 화면의 UNOFFICIAL_NOTE 두 언어와 글자까지 같다', () => {
    const ui = readFileSync(new URL('../src/docent/ui.ts', import.meta.url), 'utf8');
    // 화면 문구는 t('한국어', "영어") 로 적혀 있다.
    const [, ko, en] = /UNOFFICIAL_NOTE = t\(\s*'([^']+)',\s*"([^"]+)"/.exec(ui) ?? [];
    expect(ko).toBeTruthy();
    expect(en).toBeTruthy();
    expect(text).toContain(ko);
    expect(text).toContain(en);
  });

  it('영어 문단 바로 아래에 한국어 문단이 온다', () => {
    const lines = text.split('\n');
    const en = lines.indexOf('This site is an unofficial virtual museum built with open 3D data. It is not an official service of the Smithsonian Institution or the Korea Heritage Service.');
    expect(en).toBeGreaterThan(0);
    expect(lines[en + 2]).toBe('이 사이트는 공개 3D 데이터를 활용한 비공식 가상 박물관이며, 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.');
  });

  it('박물관 번호와 이름은 사이트와 같다', () => {
    expect(text).toContain('### 01 HERITAGE · Korean Heritage · 한국 국가유산관 (1)');
    expect(text).toContain('### 05 COSMOS · Space & Science · 우주·과학관 (2)');
    expect(text.indexOf('01 HERITAGE')).toBeLessThan(text.indexOf('05 COSMOS'));
  });

  it('제목의 마크다운 기호는 글자로 남긴다', () => {
    expect(text).toContain('A \\| B \\[x\\]');
  });

  describe('원본 주소', () => {
    const lineOf = (sourceUrl) => creditsMarkdown([item({ sourceUrl })]).split('\n').find((line) => line.startsWith('- '));

    it('https 주소는 그대로 링크로 적는다', () => {
      expect(lineOf('https://n2t.net/ark:/65665/ng49ca746a5')).toContain('/ <https://n2t.net/ark:/65665/ng49ca746a5> /');
    });

    it('http 주소는 https 로 적는다', () => {
      expect(lineOf('http://n2t.net/ark:/65665/ys7e9eeb878')).toContain('/ <https://n2t.net/ark:/65665/ys7e9eeb878> /');
    });

    it.each([
      ['javascript 주소', 'javascript:alert(1)'],
      ['data 주소', 'data:text/html,x'],
      ['계정 정보로 꾸민 주소', 'https://www.si.edu@example.com/'],
      ['주소가 아닌 글', 'not a url'],
    ])('%s 는 링크로 적지 않는다', (_label, sourceUrl) => {
      const line = lineOf(sourceUrl);
      expect(line).not.toMatch(/<[a-z]+:/i);
      expect(line).toMatch(/ \/ 2026-11-10$/);
    });

    it('링크 밖으로 새는 글자가 든 주소는 링크로 적지 않고, 다른 링크나 태그를 만들지 못한다', () => {
      const line = lineOf('https://example.org/a> [여기](https://evil.test) <script>alert(1)</script> <https://evil.test');
      expect(line).not.toMatch(/(^|[^\\])<(https?:|script)/i);
      expect(line).not.toMatch(/(^|[^\\])\[여기\\?\]\(/);
      expect(line).toContain('\\<script\\>');
    });

    it('줄바꿈이 든 주소로 줄을 늘리지 못한다', () => {
      const text = creditsMarkdown([item({ sourceUrl: 'https://example.org/a\n- **가짜 유물** / 가짜 출처' })]);
      expect(text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
    });

    it('줄바꿈이 든 확인일로 줄을 늘리지 못한다', () => {
      const text = creditsMarkdown([item({ verifiedAt: '2026-11-10\n- **가짜 유물**' })]);
      expect(text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
    });
  });

  describe('거리에 쓴 공개 자료', () => {
    const street = [
      { id: 'cobble_a', name: 'Cobble A', pageUrl: 'https://example.org/cobble_a', license: 'CC0', licenseEvidenceUrl: 'https://example.org/license', verifiedAt: '2026-11-12' },
      { id: 'wall_b', name: 'Wall [B]', pageUrl: 'https://example.org/wall_b', license: 'CC0', licenseEvidenceUrl: 'https://example.org/license', verifiedAt: '2026-11-12' },
    ];
    const withStreet = creditsMarkdown([item({})], street);

    it('거리의 외부 자료가 있으면 "거리에 쓴 공개 자료" 항목에 자료마다 이름·페이지 링크·CC0·확인한 날짜가 실린다', () => {
      expect(withStreet).toContain('## Open materials used on the street · 거리에 쓴 공개 자료');
      const lines = withStreet.split('\n').filter((line) => line.startsWith('* '));
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain('Cobble A');
      expect(lines[0]).toContain('<https://example.org/cobble_a>');
      expect(lines[0]).toContain('CC0 (public domain · 퍼블릭 도메인)');
      expect(lines[0]).toMatch(/ \/ 2026-11-12$/);
      expect(lines[1]).toContain('Wall \\[B\\]');
      expect(withStreet).toContain('<https://example.org/license>');
    });

    it('거리 자료의 줄은 유물의 "- " 줄 수를 바꾸지 않는다', () => {
      expect(withStreet.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
    });

    it('거리의 외부 자료가 없으면 그 항목을 쓰지 않는다', () => {
      expect(text).not.toContain('거리에 쓴 공개 자료');
      expect(creditsMarkdown([item({})], [])).not.toContain('거리에 쓴 공개 자료');
    });

    it('안내 문구는 박물관 지구는 직접 만들었고 예술의 거리는 CC0 공개 자료를 함께 썼다고 말한다', () => {
      expect(withStreet).toContain('박물관 지구의 거리와 다섯 박물관과 회화관의 건물, 바닥·벽의 질감, 박물관 상징 무늬, 환경음은 모두 이 저장소의 코드로 직접 만들었습니다.');
      expect(withStreet).toContain("예술의 거리는 직접 만든 모델에 CC0 로 공개된 재질을 함께 썼고, 쓴 자료는 아래 '거리에 쓴 공개 자료'에 적었습니다.");
      expect(withStreet).not.toContain('외부 이미지·음원·건축 모델은 쓰지 않았고');
      expect(withStreet).toContain('실제 기관과 관계가 없습니다');
    });

    it('거리 자료가 없을 때는 예술의 거리를 말하지 않는다', () => {
      expect(text).not.toContain('예술의 거리');
      expect(text).toContain('외부 이미지·음원·건축 모델은 쓰지 않았고');
    });

    it('스미스소니언·국가유산청의 공식 서비스가 아니라는 문구가 그대로 있다', () => {
      expect(withStreet).toContain('스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.');
    });
  });

  describe('전시 그림', () => {
    const painting = (over) => ({
      id: 'si-p-a', source: 'smithsonian', title: 'Roses [study]', artist: 'Walter Shirlaw, born Paisley, Scotland 1838-died Madrid, Spain 1909',
      date: 'before 1888', holder: 'Smithsonian American Art Museum', license: 'CC0',
      attribution: 'Smithsonian American Art Museum, Smithsonian Open Access (CC0)',
      sourceUrl: 'https://example.org/p/a', licenseEvidenceUrl: 'https://www.si.edu/openaccess', verifiedAt: '2026-11-13', ...over,
    });
    const paintings = [painting({}), painting({ id: 'si-p-b', title: 'Moonlight', sourceUrl: 'https://example.org/p/b' })];
    const withPaintings = creditsMarkdown([item({})], [], paintings);

    it('그림마다 "+ " 로 시작하는 줄이 하나씩 있고 작가·출처표시·라이선스·원본·확인일을 싣는다', () => {
      expect(withPaintings).toContain('## Paintings on display (2) · 전시 그림 2점');
      const lines = withPaintings.split('\n').filter((line) => line.startsWith('+ '));
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain('Roses \\[study\\]');
      expect(lines[0]).toContain('Walter Shirlaw, born Paisley, Scotland 1838-died Madrid, Spain 1909');
      expect(lines[0]).toContain('before 1888');
      expect(lines[0]).toContain('Smithsonian American Art Museum, Smithsonian Open Access (CC0)');
      expect(lines[0]).toContain('CC0 (public domain · 퍼블릭 도메인)');
      expect(lines[0]).toContain('/ <https://example.org/p/a> /');
      expect(lines[0]).toMatch(/ \/ 2026-11-13$/);
    });

    it('그림의 줄은 유물의 "- " 줄 수와 유물 건수 제목을 바꾸지 않는다', () => {
      expect(withPaintings.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
      expect(withPaintings).toContain('## Artifacts on display (1) · 전시 유물 1건');
    });

    it('그림을 어떻게 골랐고 무엇을 바꿨는지 밝힌다', () => {
      expect(withPaintings).toContain('이미지의 이용조건이 CC0 로 표시된 것');
      expect(withPaintings).toContain('크기를 줄이고 WebP 로 바꿨을 뿐');
    });

    it('회화관(SALON)의 이름도 지은 이름으로 밝히고, 그림이 회화관에도 걸렸다고 적는다', () => {
      expect(withPaintings).toContain('박물관 이름(COSMOS, NATURA, ATELIER, ARCHIVE, HERITAGE, SALON)은 이 가상 지구를 위해 지은 이름으로 실제 기관과 관계가 없습니다.');
      expect(withPaintings).toContain('예술의 거리와 회화관(06 SALON)에 건 그림입니다.');
    });

    it('갤러리 이름이 지어낸 이름이라고 밝힌다', () => {
      expect(withPaintings).toContain('갤러리 이름(들녘 화랑, 식탁 화랑, 물결 화랑)은 이 거리를 위해 지은 이름으로 실제 화랑이나 기관과 관계가 없습니다.');
    });

    it('그림이 없으면 그 항목을 쓰지 않는다', () => {
      expect(text).not.toContain('전시 그림');
      expect(creditsMarkdown([item({})], [], [])).not.toContain('전시 그림');
    });

    it('스미스소니언·국가유산청의 공식 서비스가 아니라는 문구가 그대로 있다', () => {
      expect(withPaintings).toContain('스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.');
    });
  });
});
