import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validatePaintings } from '../../src/data/validatePaintings.ts';
import {
  ageProblem, chooseForRooms, deathYearOf, fitsWall, hasPeople, madeYearOf, metPainting, pickCc0Image, siPainting, sizeCm, themeOf,
} from './paintings-lib.mjs';

const load = () => JSON.parse(readFileSync(new URL('./fixtures/painting.json', import.meta.url), 'utf8'));
const media = (record) => record.content.descriptiveNonRepeating.online_media.media;
const YEAR = 2026;

describe('deathYearOf', () => {
  it.each([
    'Fugi Nakamizo, born Fukuiken, Japan 1895-died ca. 1950',
    'George E. Raum, born 1846-died after 1922',
    'Emil Rau, born Dresden, Germany 1858-died Munich, Germany ca. 1937',
    'Someone, born Paris 1858-died Paris 1935/36',
    'Someone, born 1858-died before 1940',
    'Someone, born 1858-died 1935 or 1936',
    'Someone, born 1858-died 1935?',
    'Someone, born 1858-died circa 1935',
    'Someone (1858-1935/36)',
    'Someone (1858-ca. 1935)',
    'Someone (1858-1935?)',
  ])('확실하지 않은 사망 연도는 읽지 않는다: %s', (text) => {
    expect(deathYearOf(text)).toBeNull();
  });
  it('"born … -died … 1941" 에서 사망 연도를 읽는다', () => {
    expect(deathYearOf('Louis M. Eilshemius, born Arlington, NJ 1864-died New York City 1941')).toBe(1941);
  });

  it('"(1760-1849)" 와 ", 1850–1920" 꼴을 읽는다', () => {
    expect(deathYearOf('Katsushika Hokusai (1760-1849)')).toBe(1849);
    expect(deathYearOf('Someone, 1850–1920')).toBe(1920);
  });

  it('태어난 해만 있으면 null', () => {
    expect(deathYearOf('Jane Doe, born Chicago, IL 1900')).toBeNull();
  });

  it('활동 시기만 있으면 null', () => {
    expect(deathYearOf('Unidentified, active 1850-1870')).toBeNull();
    expect(deathYearOf('John Roe, active Boston, MA 1840s')).toBeNull();
  });

  it('"died" 뒤에 연도가 없으면 null', () => {
    expect(deathYearOf('John Roe, born 1850-died New York City')).toBeNull();
  });

  it('이름만 있거나 글이 아니면 null', () => {
    expect(deathYearOf('Unidentified')).toBeNull();
    expect(deathYearOf(undefined)).toBeNull();
  });
});

describe('madeYearOf', () => {
  it('한 해, 범위, ca. 를 읽고 범위는 끝 해를 쓴다', () => {
    expect(madeYearOf('1875')).toBe(1875);
    expect(madeYearOf('1870-1875')).toBe(1875);
    expect(madeYearOf('ca. 1919')).toBe(1919);
  });

  it('"1870s" 는 그 십 년의 끝 해로 본다', () => {
    expect(madeYearOf('1870s')).toBe(1879);
  });

  it('두 자리로 줄인 범위("1870-75")는 읽지 않는다', () => {
    expect(madeYearOf('1870-75')).toBeNull();
  });

  it('n.d., 세기 표기, 빈 값은 null', () => {
    expect(madeYearOf('n.d.')).toBeNull();
    expect(madeYearOf('19th century')).toBeNull();
    expect(madeYearOf('')).toBeNull();
    expect(madeYearOf(undefined)).toBeNull();
  });

  it('"after 1870", "before 1900" 처럼 한쪽이 열린 표기는 null', () => {
    expect(madeYearOf('after 1870')).toBeNull();
    expect(madeYearOf('before 1900')).toBeNull();
  });
});

describe('ageProblem', () => {
  it('작가가 71년 전(1955)까지 죽었으면 통과', () => {
    expect(ageProblem({ deaths: [1955], made: 1930 }, YEAR)).toBeNull();
  });

  it('1956년에 죽었으면 거절', () => {
    expect(ageProblem({ deaths: [1956], made: 1930 }, YEAR)).toMatch(/1956/);
  });

  it('만든 이가 둘이면 늦게 죽은 쪽으로 본다', () => {
    expect(ageProblem({ deaths: [1900, 1960], made: 1890 }, YEAR)).toMatch(/1960/);
  });

  // Review Focus 1
  it('사망 연도를 모르고 1880년 이후에 만들었으면 거절', () => {
    expect(ageProblem({ deaths: [null], made: 1880 }, YEAR)).not.toBeNull();
    expect(ageProblem({ deaths: [1900, null], made: 1895 }, YEAR)).not.toBeNull();
  });

  it('사망 연도를 모르고 1880년 전에 만들었으면 통과', () => {
    expect(ageProblem({ deaths: [null], made: 1879 }, YEAR)).toBeNull();
  });

  it('작가가 아예 없으면 제작 연도로 본다', () => {
    expect(ageProblem({ deaths: [], made: 1850 }, YEAR)).toBeNull();
    expect(ageProblem({ deaths: [], made: 1900 }, YEAR)).not.toBeNull();
  });

  it('사망 연도도 제작 연도도 모르면 거절', () => {
    expect(ageProblem({ deaths: [null], made: null }, YEAR)).not.toBeNull();
    expect(ageProblem({ deaths: [], made: null }, YEAR)).not.toBeNull();
  });

  it('사망 연도가 제작 연도보다 이르면(잘못 읽은 값) 거절', () => {
    expect(ageProblem({ deaths: [1850], made: 1900 }, YEAR)).not.toBeNull();
  });
});

describe('pickCc0Image', () => {
  it('CC0 이미지의 고해상도 JPEG 을 고른다', () => {
    expect(pickCc0Image(load())).toEqual({
      url: 'https://ids.si.edu/ids/download?id=SAAM-1967.56.28_1.jpg', width: 3000, height: 2263,
    });
  });

  // Review Focus 2
  it('이미지의 이용조건이 CC0 가 아니면 null', () => {
    const record = load();
    media(record)[0].usage.access = 'Usage conditions apply';
    expect(pickCc0Image(record)).toBeNull();
  });

  it('usage 가 없으면 null', () => {
    const record = load();
    delete media(record)[0].usage;
    expect(pickCc0Image(record)).toBeNull();
  });

  it('주소가 ids.si.edu 가 아니면 null', () => {
    const record = load();
    for (const one of media(record)[0].resources) one.url = one.url.replace('https://ids.si.edu/', 'https://example.com/');
    expect(pickCc0Image(record)).toBeNull();
  });

  it('이미지가 아닌 미디어는 건너뛴다', () => {
    const record = load();
    media(record)[0].type = '3d_voyager';
    expect(pickCc0Image(record)).toBeNull();
  });

  it('크기가 적혀 있지 않으면 null', () => {
    const record = load();
    for (const one of media(record)[0].resources) delete one.width;
    expect(pickCc0Image(record)).toBeNull();
  });
});

describe('sizeCm', () => {
  it('괄호 안의 cm 값을 높이 × 너비로 읽는다', () => {
    expect(sizeCm('36 1/8 x 28 1/4 in. (91.7 x 71.6 cm)')).toEqual({ heightCm: 91.7, widthCm: 71.6 });
    expect(sizeCm('9 5/8 x 12 5/8 in. (24.5 x 32.1 cm.)')).toEqual({ heightCm: 24.5, widthCm: 32.1 });
  });

  it('cm 값이 없으면 null', () => {
    expect(sizeCm('9 x 12 in.')).toBeNull();
    expect(sizeCm(undefined)).toBeNull();
  });
});

describe('siPainting', () => {
  it('레코드를 그림 항목으로 바꾼다', () => {
    expect(siPainting(load(), '2026-11-13', YEAR)).toEqual({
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
      facts: [
        ['종류', 'Painting'],
        ['작가', 'Louis M. Eilshemius, born Arlington, NJ 1864-died New York City 1941'],
        ['연대', 'ca. 1919'],
        ['재료', 'oil on paperboard'],
        ['크기', '9 5/8 x 12 5/8 in. (24.5 x 32.1 cm.)'],
        ['기증·제공', 'Smithsonian American Art Museum, Gift of Emil J. Arnold'],
      ],
      topics: ['Landscape\\river', 'Landscape\\forest', 'Landscape\\season\\autumn', 'Landscape\\waterfall'],
      image: '/models/paintings/si-p-saam_1967.56.28.webp',
      imageSmall: '/models/paintings/si-p-saam_1967.56.28_1k.webp',
      imageLarge: '/models/paintings/si-p-saam_1967.56.28_4k.webp',
      license: 'CC0',
      attribution: 'Smithsonian American Art Museum, Smithsonian Open Access (CC0)',
      sourceUrl: 'https://americanart.si.edu/collections/search/artwork/?id=7970',
      licenseEvidenceUrl: 'https://www.si.edu/openaccess',
      verifiedAt: '2026-11-13',
      downloadUrl: 'https://ids.si.edu/ids/download?id=SAAM-1967.56.28_1.jpg',
    });
  });

  it('메타데이터가 CC0 가 아니면 null', () => {
    const record = load();
    record.content.descriptiveNonRepeating.metadata_usage.access = 'Usage conditions apply';
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('이미지가 CC0 가 아니면 null', () => {
    const record = load();
    media(record)[0].usage.access = 'Usage conditions apply';
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('작가가 1956년 이후에 죽었으면 null', () => {
    const record = load();
    record.content.freetext.name[0].content = 'Jane Doe, born Chicago, IL 1880-died New York City 1956';
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('사망 연도를 못 읽고 1880년 이후 작품이면 null', () => {
    const record = load();
    record.content.freetext.name[0].content = 'Jane Doe, born Chicago, IL 1880';
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('Sitter 가 아닌 이름은 모두 만든 이로 본다', () => {
    const record = load();
    record.content.freetext.name.push({ label: 'Copy after', content: 'Jane Doe, born 1900-died 1980' });
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('Sitter 는 만든 이로 보지 않는다', () => {
    const record = load();
    record.content.freetext.name.push({ label: 'Sitter', content: 'Jane Doe, born 1900-died 1980' });
    expect(siPainting(record, '2026-11-13', YEAR)?.artistDeathYear).toBe(1941);
  });

  it('작가를 모르는 1880년 전 작품은 사망 연도 없이 싣는다', () => {
    const record = load();
    record.content.freetext.name = [{ label: 'Artist', content: 'Unidentified' }];
    record.content.freetext.date[0].content = '1850';
    const painting = siPainting(record, '2026-11-13', YEAR);
    expect(painting.year).toBe(1850);
    expect(painting).not.toHaveProperty('artistDeathYear');
  });

  it('원본 링크가 없으면 null', () => {
    const record = load();
    delete record.content.descriptiveNonRepeating.record_link;
    delete record.content.descriptiveNonRepeating.guid;
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it.each(['javascript:alert(1)', 'https://example.com/artwork', 'https://americanart.si.edu.example.com/x', 'https://americanart.si.edu@example.com/x'])('원본 링크가 스미스소니언 사이트의 주소가 아니면(%s) null', (link) => {
    const record = load();
    record.content.descriptiveNonRepeating.record_link = link;
    delete record.content.descriptiveNonRepeating.guid;
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it.each(['../../x', 'a/b', '..', '.env', 'a b', ''])('record_ID 가 파일 이름으로 쓸 수 없는 값(%j)이면 null', (id) => {
    const record = load();
    record.content.descriptiveNonRepeating.record_ID = id;
    expect(siPainting(record, '2026-11-13', YEAR)).toBeNull();
  });

  it('만든 항목은 그림 검사를 통과한다', () => {
    const { downloadUrl, ...painting } = siPainting(load(), '2026-11-13', YEAR);
    expect(downloadUrl).toBeTruthy();
    expect(validatePaintings([{ ...painting, place: 'g1', pixels: [2048, 1545] }], [], '2026-11-13')).toEqual([]);
  });
});

const metObject = () => ({
  objectID: 436535,
  isPublicDomain: true,
  primaryImage: 'https://images.metmuseum.org/CRDImages/ep/original/DT1567.jpg',
  title: 'Wheat Field with Cypresses',
  artistDisplayName: 'Vincent van Gogh',
  artistDisplayBio: 'Dutch, Zundert 1853–1890 Auvers-sur-Oise',
  artistPrefix: '',
  artistBeginDate: '1853',
  artistEndDate: '1890',
  objectDate: '1889',
  objectBeginDate: 1889,
  objectEndDate: 1889,
  medium: 'Oil on canvas',
  dimensions: '28 7/8 × 36 3/4 in. (73.2 × 93.4 cm)',
  measurements: [{ elementName: 'Overall', elementMeasurements: { Height: 73.2, Width: 93.4 } }],
  classification: 'Paintings',
  creditLine: 'Purchase, The Annenberg Foundation Gift, 1993',
  objectURL: 'https://www.metmuseum.org/art/collection/search/436535',
  repository: 'Metropolitan Museum of Art, New York, NY',
  constituents: [{ role: 'Artist', name: 'Vincent van Gogh' }],
});

describe('metPainting', () => {
  it('공개 도메인 회화를 그림 항목으로 바꾼다', () => {
    const painting = metPainting(metObject(), '2026-11-13', YEAR);
    expect(painting).toMatchObject({
      id: 'met-436535',
      source: 'met',
      title: 'Wheat Field with Cypresses',
      artist: 'Vincent van Gogh',
      date: '1889',
      year: 1889,
      artistDeathYear: 1890,
      heightCm: 73.2,
      widthCm: 93.4,
      holder: 'The Metropolitan Museum of Art',
      license: 'CC0',
      attribution: 'The Metropolitan Museum of Art, Open Access (CC0)',
      sourceUrl: 'https://www.metmuseum.org/art/collection/search/436535',
      licenseEvidenceUrl: 'https://www.metmuseum.org/policies/image-resources',
      image: '/models/paintings/met-436535.webp',
      downloadUrl: 'https://images.metmuseum.org/CRDImages/ep/original/DT1567.jpg',
    });
    expect(painting.facts).toContainEqual(['재료', 'Oil on canvas']);
  });

  it('isPublicDomain 이 true 가 아니면 null', () => {
    expect(metPainting({ ...metObject(), isPublicDomain: false }, '2026-11-13', YEAR)).toBeNull();
    expect(metPainting({ ...metObject(), isPublicDomain: 'true' }, '2026-11-13', YEAR)).toBeNull();
  });

  it('이미지가 없거나 기관 주소가 아니면 null', () => {
    expect(metPainting({ ...metObject(), primaryImage: '' }, '2026-11-13', YEAR)).toBeNull();
    expect(metPainting({ ...metObject(), primaryImage: 'https://example.com/a.jpg' }, '2026-11-13', YEAR)).toBeNull();
  });

  it('사망 연도가 9999(생존 표기)면 null', () => {
    expect(metPainting({ ...metObject(), artistEndDate: '9999' }, '2026-11-13', YEAR)).toBeNull();
  });

  it('작가가 1956년 이후에 죽었으면 null', () => {
    expect(metPainting({ ...metObject(), artistEndDate: '1956' }, '2026-11-13', YEAR)).toBeNull();
  });

  it('만든 이가 둘이면 대표 작가의 연도만으로 판단하지 않는다', () => {
    const object = { ...metObject(), constituents: [{ role: 'Artist', name: 'A' }, { role: 'Artist', name: 'B' }] };
    expect(metPainting(object, '2026-11-13', YEAR)).toBeNull();
    expect(metPainting({ ...object, objectEndDate: 1850, objectDate: '1850' }, '2026-11-13', YEAR)?.year).toBe(1850);
  });

  it('작가가 없고 1880년 전 작품이면 싣는다', () => {
    const object = { ...metObject(), artistDisplayName: '', artistEndDate: '', constituents: null, objectEndDate: 1700, objectDate: 'ca. 1700' };
    const painting = metPainting(object, '2026-11-13', YEAR);
    expect(painting.year).toBe(1700);
    expect(painting.artist).toBe('');
  });

  it('작가 앞뒤의 한정어를 그대로 붙인다', () => {
    const painting = metPainting({ ...metObject(), artistPrefix: 'Attributed to' }, '2026-11-13', YEAR);
    expect(painting.artist).toBe('Attributed to Vincent van Gogh');
  });
});

const fake = (id, artist, topics, extra = {}) => ({ id, artist, topics, title: id, widthCm: 60, heightCm: 40, facts: [['재료', 'oil on canvas']], ...extra });

describe('hasPeople', () => {
  it('주제에 Portrait·Figure 가 있으면 true', () => {
    expect(hasPeople(fake('a', 'A', ['Portrait male\\waist length']))).toBe(true);
    expect(hasPeople(fake('a', 'A', ['Landscape\\river', 'Figure group']))).toBe(true);
  });

  it.each(['Indian\\Mandan', 'Ceremony\\dance\\Eagle Dance', 'Children', 'Equestrian'])('사람이 나오는 주제 %s 가 있으면 true', (topic) => {
    expect(hasPeople(fake('a', 'A', ['Landscape\\plain', topic]))).toBe(true);
  });

  it('주제가 비어 있으면(확인할 수 없음) true', () => {
    expect(hasPeople(fake('a', 'A', []))).toBe(true);
  });

  it('풍경·정물만 있으면 false', () => {
    expect(hasPeople(fake('a', 'A', ['Landscape\\river', 'Still life\\flower']))).toBe(false);
  });
});

describe('fitsWall', () => {
  const oil = { facts: [['재료', 'oil on canvas']], widthCm: 60, heightCm: 40 };

  it('크기를 아는 유화이고 벽에 걸 만한 크기·비율이면 true', () => {
    expect(fitsWall(oil)).toBe(true);
  });

  it('크기를 모르면 false', () => {
    expect(fitsWall({ facts: oil.facts })).toBe(false);
  });

  it('유화가 아니면 false', () => {
    expect(fitsWall({ ...oil, facts: [['재료', 'watercolor and pencil on paper']] })).toBe(false);
  });

  it('너무 작거나(긴 변 30cm 미만) 너무 크면(250cm 초과) false', () => {
    expect(fitsWall({ ...oil, widthCm: 20, heightCm: 15 })).toBe(false);
    expect(fitsWall({ ...oil, widthCm: 400, heightCm: 250 })).toBe(false);
  });

  it('너무 길쭉하면(가로세로 비 0.55 ~ 1.9 밖) false', () => {
    expect(fitsWall({ ...oil, widthCm: 120, heightCm: 40 })).toBe(false);
    expect(fitsWall({ ...oil, widthCm: 30, heightCm: 80 })).toBe(false);
  });
});

describe('themeOf', () => {
  it('주제 첫 마디로 갈래를 정한다', () => {
    expect(themeOf(fake('a', 'A', ['Still life\\flower\\rose']))).toBe('still');
    expect(themeOf(fake('a', 'A', ['Waterscape\\sea', 'Landscape\\coast']))).toBe('water');
    expect(themeOf(fake('a', 'A', ['Landscape\\mountain']))).toBe('landscape');
    expect(themeOf(fake('a', 'A', ['Abstract']))).toBeNull();
  });
});

describe('chooseForRooms', () => {
  const pool = [
    fake('l1', 'A', ['Landscape\\river']), fake('l2', 'A', ['Landscape\\tree']), fake('l3', 'B', ['Landscape\\tree']),
    fake('s1', 'C', ['Still life\\fruit']), fake('s2', 'D', ['Still life\\flower']),
    fake('p1', 'E', ['Portrait female']), fake('x1', 'F', ['Abstract']),
  ];
  const rooms = [{ place: 'g1', theme: 'landscape', count: 2 }, { place: 'g2', theme: 'still', count: 2 }];

  it('방마다 갈래가 맞는 그림을 정한 수만큼 고르고 자리를 적는다', () => {
    const chosen = chooseForRooms(pool, rooms);
    expect(chosen.map((one) => [one.id, one.place])).toEqual([['l1', 'g1'], ['l3', 'g1'], ['s1', 'g2'], ['s2', 'g2']]);
  });

  it('한 작가의 그림은 한 점을 먼저 고르고, 모자랄 때만 더 고른다', () => {
    const chosen = chooseForRooms(pool, [{ place: 'g1', theme: 'landscape', count: 3 }]);
    expect(chosen.map((one) => one.id)).toEqual(['l1', 'l3', 'l2']);
  });

  it('사람이 나오는 그림은 고르지 않는다', () => {
    const chosen = chooseForRooms(pool, [{ place: 'g1', theme: 'landscape', count: 10 }, { place: 'g2', theme: 'still', count: 10 }]);
    expect(chosen.map((one) => one.id)).not.toContain('p1');
  });

  it('벽에 걸기 어려운 그림은 고르지 않는다', () => {
    const tiny = fake('l0', 'Z', ['Landscape\\tree'], { widthCm: 10, heightCm: 8 });
    expect(chooseForRooms([tiny, ...pool], rooms).map((one) => one.id)).not.toContain('l0');
  });

  it('넣는 순서가 달라도 결과가 같다', () => {
    expect(chooseForRooms([...pool].reverse(), rooms)).toEqual(chooseForRooms(pool, rooms));
  });

  it('방에 연대가 있으면 그 연대에 만든 그림만 고른다 (양끝 포함)', () => {
    const dated = [
      fake('d1', 'A', ['Landscape\\tree'], { year: 1849 }), fake('d2', 'B', ['Landscape\\tree'], { year: 1850 }),
      fake('d3', 'C', ['Landscape\\tree'], { year: 1879 }), fake('d4', 'D', ['Landscape\\tree'], { year: 1880 }),
    ];
    const chosen = chooseForRooms(dated, [{ place: 'm2', theme: 'landscape', from: 1850, to: 1879, count: 5 }, { place: 'm1', theme: 'landscape', to: 1849, count: 5 }, { place: 'm3', theme: 'landscape', from: 1880, count: 5 }]);
    expect(chosen.map((one) => [one.id, one.place])).toEqual([['d2', 'm2'], ['d3', 'm2'], ['d1', 'm1'], ['d4', 'm3']]);
  });

  it('연대가 있는 방은 제작 연도를 읽을 수 없는 그림을 고르지 않는다', () => {
    const undated = fake('u1', 'U', ['Landscape\\tree']);
    expect(chooseForRooms([undated], [{ place: 'm1', theme: 'landscape', to: 1849, count: 5 }])).toEqual([]);
    expect(chooseForRooms([undated], [{ place: 'g1', theme: 'landscape', count: 5 }]).map((one) => one.id)).toEqual(['u1']);
  });

  it('방에 갈래를 여럿 적으면 그 가운데 하나에 맞는 그림을 고른다', () => {
    const chosen = chooseForRooms(pool, [{ place: 'm6', themes: ['still', 'landscape'], count: 10 }]);
    expect(chosen.map((one) => one.id)).toEqual(['l1', 'l3', 's1', 's2', 'l2']);
  });

  it('방에 perArtist 가 있으면 한 작가의 그림을 그 수까지만 고른다 (모자라도 더 고르지 않는다)', () => {
    const many = [fake('a1', 'A', ['Landscape']), fake('a2', 'A', ['Landscape']), fake('a3', 'A', ['Landscape']), fake('b1', 'B', ['Landscape'])];
    const chosen = chooseForRooms(many, [{ place: 'm1', theme: 'landscape', perArtist: 2, count: 4 }]);
    expect(chosen.map((one) => one.id)).toEqual(['a1', 'b1', 'a2']);
  });

  it('뒤에 더한 방은 앞 방이 고른 결과를 바꾸지 않는다', () => {
    const more = [...rooms, { place: 'm1', theme: 'landscape', count: 5 }];
    expect(chooseForRooms(pool, more).slice(0, 4)).toEqual(chooseForRooms(pool, rooms));
  });

  it('한 그림은 한 자리에만 간다', () => {
    const chosen = chooseForRooms(pool, [{ place: 'street', theme: 'landscape', count: 2 }, { place: 'g1', theme: 'landscape', count: 2 }]);
    expect(new Set(chosen.map((one) => one.id)).size).toBe(chosen.length);
    expect(chosen.length).toBe(3);
  });
});
