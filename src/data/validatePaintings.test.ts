import { describe, expect, it } from 'vitest';
import { validatePaintings } from './validatePaintings';

const good = {
  id: 'si-p-saam_1967.56.28',
  source: 'smithsonian',
  title: 'Autumn Landscape',
  artist: 'Louis M. Eilshemius, born Arlington, NJ 1864-died New York City 1941',
  date: 'ca. 1919',
  year: 1919,
  artistDeathYear: 1941,
  heightCm: 24.5,
  widthCm: 32.1,
  holder: 'Smithsonian American Art Museum',
  description: '',
  facts: [['재료', 'oil on paperboard']],
  topics: ['Landscape\\river'],
  place: 'g1',
  image: '/models/paintings/si-p-saam_1967.56.28.webp',
  imageSmall: '/models/paintings/si-p-saam_1967.56.28_1k.webp',
  imageLarge: '/models/paintings/si-p-saam_1967.56.28_4k.webp',
  pixels: [2048, 1545],
  license: 'CC0',
  attribution: 'Smithsonian American Art Museum, Smithsonian Open Access (CC0)',
  sourceUrl: 'https://americanart.si.edu/collections/search/artwork/?id=7970',
  licenseEvidenceUrl: 'https://www.si.edu/openaccess',
  verifiedAt: '2026-11-13',
};
const met = {
  ...good,
  id: 'met-436535',
  source: 'met',
  holder: 'The Metropolitan Museum of Art',
  image: '/models/paintings/met-436535.webp',
  imageSmall: '/models/paintings/met-436535_1k.webp',
  imageLarge: '/models/paintings/met-436535_4k.webp',
  attribution: 'The Metropolitan Museum of Art, Open Access (CC0)',
  sourceUrl: 'https://www.metmuseum.org/art/collection/search/436535',
  licenseEvidenceUrl: 'https://www.metmuseum.org/policies/image-resources',
};

describe('validatePaintings', () => {
  it('확인일이 검사하는 날보다 늦으면 오류다 (사후 70년 검사를 미래 날짜로 넘기지 못한다)', () => {
    const errors = validatePaintings([{ ...good, artistDeathYear: 1990, year: 1950, verifiedAt: '2099-01-01' }], [], '2026-11-13');
    expect(errors.some((one) => one.includes('verifiedAt 이 검사하는 날보다 늦습니다'))).toBe(true);
  });
  it('달력에 없는 확인일은 오류다', () => {
    const errors = validatePaintings([{ ...good, verifiedAt: '2026-13-45' }], [], '2026-11-13');
    expect(errors.some((one) => one.includes('verifiedAt 이 달력에 없는 날짜입니다'))).toBe(true);
  });
  it('확인일이 검사하는 날과 같으면 통과한다', () => {
    expect(validatePaintings([good], [], good.verifiedAt as string)).toEqual([]);
  });
  it('원본 URL 이 그 출처의 사이트가 아니면 오류다', () => {
    const errors = validatePaintings([{ ...good, sourceUrl: 'https://example.com/x' }]);
    expect(errors.some((one) => one.includes('sourceUrl 이 출처의 사이트가 아닙니다'))).toBe(true);
    expect(validatePaintings([{ ...good, sourceUrl: 'https://si.edu.example.com/x' }]).length).toBeGreaterThan(0);
  });
  it('정상 항목은 오류가 없다', () => {
    expect(validatePaintings([good, met])).toEqual([]);
  });

  it.each([
    ['CC0 가 아닌 라이선스', { license: 'KOGL-1' }],
    ['빈 출처표시 문구', { attribution: '' }],
    ['CC0 를 밝히지 않은 출처표시 문구', { attribution: 'Smithsonian American Art Museum' }],
    ['원본 URL 누락', { sourceUrl: undefined }],
    ['https 가 아닌 원본 URL', { sourceUrl: 'http://americanart.si.edu/x' }],
    ['출처와 맞지 않는 근거 URL', { licenseEvidenceUrl: 'https://example.com/license' }],
    ['잘못된 날짜 형식', { verifiedAt: '2026/11/13' }],
    ['알 수 없는 출처', { source: 'wikimedia' }],
    ['출처와 맞지 않는 id', { id: 'met-1' }],
    ['객체에 원래 있는 이름을 쓴 출처', { source: 'constructor' }],
    ['폴더를 벗어나는 id', { id: 'si-p-../../x', image: '/models/paintings/si-p-../../x.webp', imageSmall: '/models/paintings/si-p-../../x_1k.webp', imageLarge: '/models/paintings/si-p-../../x_4k.webp' }],
    ['빗금이 든 id', { id: 'si-p-a/b', image: '/models/paintings/si-p-a/b.webp', imageSmall: '/models/paintings/si-p-a/b_1k.webp', imageLarge: '/models/paintings/si-p-a/b_4k.webp' }],
    ['물음표가 든 id', { id: 'si-p-a?b', image: '/models/paintings/si-p-a?b.webp', imageSmall: '/models/paintings/si-p-a?b_1k.webp', imageLarge: '/models/paintings/si-p-a?b_4k.webp' }],
    ['javascript 주소인 원본 URL', { sourceUrl: 'javascript:alert(1)//https://americanart.si.edu/' }],
    ['계정 정보로 꾸민 원본 URL', { sourceUrl: 'https://americanart.si.edu@example.com/x' }],
    ['포트를 적은 원본 URL', { sourceUrl: 'https://americanart.si.edu:8443/x' }],
    ['꺾쇠가 든 원본 URL', { sourceUrl: 'https://americanart.si.edu/x><script>alert(1)</script>' }],
    ['큰따옴표가 든 원본 URL', { sourceUrl: 'https://americanart.si.edu/x"onmouseover="alert(1)' }],
    ['빈 제목', { title: ' ' }],
    ['빈 소장처', { holder: '' }],
    ['작가 칸 누락', { artist: undefined }],
    ['자리 누락', { place: '' }],
    ['id 와 다른 그림 경로', { image: '/models/paintings/other.webp' }],
    ['webp 가 아닌 작은 그림', { imageSmall: '/models/paintings/si-p-saam_1967.56.28_1k.jpg' }],
    ['큰 그림 경로 누락', { imageLarge: undefined }],
    ['픽셀 크기 누락', { pixels: undefined }],
    ['2048 보다 큰 전시용 그림', { pixels: [4096, 3000] }],
    ['1955 년보다 늦은 사망 연도', { artistDeathYear: 1956 }],
    ['제작 연도보다 이른 사망 연도', { artistDeathYear: 1900 }],
    ['사망 연도 없는 1880년 이후 작품', { artistDeathYear: undefined }],
    ['사망 연도도 제작 연도도 없음', { artistDeathYear: undefined, year: undefined }],
    ['숫자가 아닌 제작 연도', { year: '1919' }],
    ['0 인 크기', { widthCm: 0 }],
    ['수집용 주소가 남아 있음', { downloadUrl: 'https://ids.si.edu/ids/download?id=x.jpg' }],
    ['facts 모양이 다름', { facts: [['재료']] }],
    ['topics 가 배열이 아님', { topics: 'Landscape' }],
  ])('%s → 오류', (_label, patch) => {
    expect(validatePaintings([{ ...good, ...patch }]).length).toBeGreaterThan(0);
  });

  it('사망 연도가 없어도 1880년 전 작품이면 통과', () => {
    expect(validatePaintings([{ ...good, artistDeathYear: undefined, year: 1879 }])).toEqual([]);
  });

  it('사망 연도가 있으면 제작 연도가 없어도 통과', () => {
    expect(validatePaintings([{ ...good, year: undefined }])).toEqual([]);
  });

  it('사후 70년은 확인한 해를 기준으로 본다', () => {
    expect(validatePaintings([{ ...good, artistDeathYear: 1956, verifiedAt: '2027-01-02' }], [], '2027-01-02')).toEqual([]);
  });

  it('id 가 겹치면 오류', () => {
    expect(validatePaintings([good, good]).join('\n')).toContain('중복');
  });

  it('유물 매니페스트의 id 와 겹치면 오류', () => {
    expect(validatePaintings([good], ['si-p-saam_1967.56.28']).join('\n')).toContain('유물');
  });

  it('객체가 아닌 항목은 오류', () => {
    expect(validatePaintings([null]).length).toBe(1);
  });
});
