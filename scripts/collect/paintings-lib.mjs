// 그림 수집의 순수 함수들. 네트워크·파일 접근 없음.
// 싣는 기준(설계 7.6): 기관이 기계로 읽을 수 있게 CC0·공개 도메인이라고 표시한 그림만,
// 그리고 작가가 죽은 지 70년이 지난 그림만 싣는다. 읽을 수 없는 값은 "모름"으로 보고 거절 쪽으로 판단한다.
import { cleanText, descriptionOf, factsOf, rightsProblem, safeRecordId, sourceUrlOn } from './lib.mjs';

/** 작가를 모를 때, 이 해보다 먼저 만든 그림만 싣는다. */
export const UNKNOWN_ARTIST_BEFORE = 1880;
const SI_IMAGE_HOST = 'https://ids.si.edu/';
const MET_IMAGE_HOST = 'https://images.metmuseum.org/';
const MET_PAGE_HOST = 'https://www.metmuseum.org/';

const UNSURE = /\b(after|before|ca|c|circa|about|around|or|possibly|probably)\b|\?/i;
const UNSURE_AFTER = /^\s*(\/|\?|or\b)/i;
const plausible = (year) => Number.isInteger(year) && year >= 1000 && year <= 2100;

/**
 * 작가 설명 글에서 사망 연도를 읽는다. "… -died … 1941", "(1760-1849)" 꼴만 읽는다.
 * 활동 시기("active 1850-1870")나 태어난 해만 있으면 null.
 * @returns {number | null}
 */
export function deathYearOf(text) {
  if (typeof text !== 'string') return null;
  if (/\b(active|flourished|fl\.)/i.test(text)) return null;
  // "died ca. 1950", "died after 1922", "1935/36", "1935?" 처럼 확실하지 않은 해는 읽지 않는다(1880년 규칙으로 넘어간다).
  const died = /\bdied\b([^0-9]*)(\d{4})\b(.{0,4})/i.exec(text);
  if (died) {
    if (UNSURE.test(died[1]) || UNSURE_AFTER.test(died[3])) return null;
    return plausible(Number(died[2])) ? Number(died[2]) : null;
  }
  if (/\bdied\b/i.test(text)) return null;
  const range = /\b(\d{4})\s*[-–—]\s*(\d{4})\b(.{0,4})/.exec(text);
  if (!range || UNSURE_AFTER.test(range[3])) return null;
  const [born, dead] = [Number(range[1]), Number(range[2])];
  return plausible(dead) && dead > born ? dead : null;
}

/**
 * 제작 연도 글에서 끝 해를 읽는다. "1875", "1870-1875", "ca. 1875", "1870s" 꼴만 읽는다.
 * @returns {number | null}
 */
export function madeYearOf(text) {
  if (typeof text !== 'string') return null;
  const body = text.trim().replace(/^(ca\.|circa|about|c\.)\s*/i, '');
  const match = /^(\d{4})(s)?(?:\s*[-–—]\s*(?:ca\.\s*)?(\d{4})(s)?)?$/.exec(body);
  if (!match) return null;
  const end = match[3] ? Number(match[3]) + (match[4] ? 9 : 0) : Number(match[1]) + (match[2] ? 9 : 0);
  return plausible(end) && end >= Number(match[1]) ? end : null;
}

/**
 * 사후 70년 규칙. deaths 는 만든 이마다의 사망 연도(모르면 null), made 는 제작 연도의 끝 해(모르면 null).
 * @returns {string | null} 실을 수 없으면 사유, 실을 수 있으면 null
 */
export function ageProblem({ deaths, made }, collectYear) {
  const limit = collectYear - 71;
  const known = deaths.filter((year) => year !== null);
  const late = known.filter((year) => !(year <= limit));
  if (late.length) return `작가 사망 ${Math.max(...late)}년 (${limit}년까지만)`;
  if (made !== null && known.some((year) => year < made)) return `사망 연도가 제작 연도(${made})보다 이르다`;
  if (deaths.length && known.length === deaths.length) return null;
  if (made === null) return '작가의 사망 연도도 제작 연도도 알 수 없다';
  if (made >= UNKNOWN_ARTIST_BEFORE) return `사망 연도를 모르는 ${made}년 작품 (${UNKNOWN_ARTIST_BEFORE}년 전 것만)`;
  return null;
}

const nonRepeating = (record) => record?.content?.descriptiveNonRepeating ?? {};

/**
 * 레코드의 대표 이미지(첫 미디어)가 CC0 이면 고해상도 JPEG 을 돌려준다.
 * @returns {{url: string, width: number, height: number} | null}
 */
export function pickCc0Image(record) {
  const first = (nonRepeating(record).online_media?.media ?? [])[0];
  if (first?.type !== 'Images' || first?.usage?.access !== 'CC0') return null;
  const jpeg = (first.resources ?? []).find((one) => one?.label === 'High-resolution JPEG');
  if (typeof jpeg?.url !== 'string' || !jpeg.url.startsWith(SI_IMAGE_HOST)) return null;
  if (!(jpeg.width > 0) || !(jpeg.height > 0)) return null;
  return { url: jpeg.url, width: jpeg.width, height: jpeg.height };
}

/** "36 1/8 x 28 1/4 in. (91.7 x 71.6 cm)" → 높이 × 너비 (cm). 읽을 수 없으면 null. */
export function sizeCm(text) {
  if (typeof text !== 'string') return null;
  const match = /\(\s*([\d.]+)\s*[x×]\s*([\d.]+)\s*cm\.?\s*\)/i.exec(text);
  if (!match) return null;
  const [heightCm, widthCm] = [Number(match[1]), Number(match[2])];
  return heightCm > 0 && widthCm > 0 ? { heightCm, widthCm } : null;
}

const paths = (id) => ({
  image: `/models/paintings/${id}.webp`,
  imageSmall: `/models/paintings/${id}_1k.webp`,
  imageLarge: `/models/paintings/${id}_4k.webp`,
});

/**
 * 스미스소니언 Open Access 레코드를 그림 항목으로 바꾼다. 실을 수 없으면 null.
 * downloadUrl 은 수집용이며 매니페스트에는 적지 않는다.
 */
export function siPainting(record, today, collectYear) {
  const meta = nonRepeating(record);
  const picked = pickCc0Image(record);
  if (!picked || !safeRecordId(meta.record_ID) || !meta.data_source || rightsProblem(record)) return null;
  // 원본 링크는 스미스소니언 사이트의 주소만 적는다(src/data/paintings.ts 의 PAINTING_SOURCES.smithsonian.site 와 같다).
  const sourceUrl = sourceUrlOn(['si.edu'], meta.record_link, meta.guid);
  if (!sourceUrl) return null;

  const freetext = record.content?.freetext ?? {};
  // 모델(Sitter)이 아닌 이름은 모두 만든 이로 본다(원작자, 공동 작가 등).
  const makers = (freetext.name ?? []).filter((entry) => entry?.label !== 'Sitter');
  const deaths = makers.map((entry) => deathYearOf(entry.content));
  const date = cleanText((freetext.date ?? []).find((entry) => entry?.label === 'Date')?.content ?? '');
  const made = madeYearOf(date);
  if (ageProblem({ deaths, made }, collectYear)) return null;

  const id = `si-p-${meta.record_ID}`;
  const size = sizeCm((freetext.physicalDescription ?? []).find((entry) => entry?.label === 'Dimensions')?.content);
  const allKnown = deaths.length > 0 && deaths.every((year) => year !== null);
  return {
    id,
    source: 'smithsonian',
    title: cleanText(meta.title?.content ?? record.title),
    artist: makers.map((entry) => (entry.label === 'Artist' ? cleanText(entry.content) : `${entry.label}: ${cleanText(entry.content)}`)).join('; '),
    date,
    ...(made !== null ? { year: made } : {}),
    ...(allKnown ? { artistDeathYear: Math.max(...deaths) } : {}),
    ...(size ?? {}),
    holder: meta.data_source,
    description: descriptionOf(freetext),
    facts: factsOf(freetext),
    topics: (freetext.topic ?? []).map((entry) => cleanText(entry.content)).filter(Boolean),
    ...paths(id),
    license: 'CC0',
    attribution: `${meta.data_source}, Smithsonian Open Access (CC0)`,
    sourceUrl,
    licenseEvidenceUrl: 'https://www.si.edu/openaccess',
    verifiedAt: today,
    downloadUrl: picked.url,
  };
}

/** 메트로폴리탄의 연도 칸. 네 자리 숫자만 읽고, 9999(생존 표기)는 무한대로 돌려 거절되게 한다. */
function metYear(value) {
  const text = String(value ?? '').trim();
  if (!/^\d{4}$/.test(text)) return null;
  return text === '9999' ? Infinity : Number(text);
}

/**
 * 메트로폴리탄 미술관 Open Access 의 object 를 그림 항목으로 바꾼다. 실을 수 없으면 null.
 * isPublicDomain 이 true 인 것만 CC0 로 공개된 이미지다.
 */
export function metPainting(object, today, collectYear) {
  if (object?.isPublicDomain !== true || !Number.isInteger(object.objectID)) return null;
  if (object.classification !== 'Paintings') return null;
  if (typeof object.primaryImage !== 'string' || !object.primaryImage.startsWith(MET_IMAGE_HOST)) return null;
  if (typeof object.objectURL !== 'string' || !object.objectURL.startsWith(MET_PAGE_HOST)) return null;

  // 사망 연도 칸은 대표 작가 한 사람의 것이다. 만든 이가 더 있으면 나머지는 모르는 것으로 본다.
  const count = Array.isArray(object.constituents) ? object.constituents.length : (object.artistDisplayName ? 1 : 0);
  const deaths = count === 0 ? [] : [metYear(object.artistEndDate), ...Array(count - 1).fill(null)];
  const made = Number.isInteger(object.objectEndDate) && plausible(object.objectEndDate) ? object.objectEndDate : null;
  if (ageProblem({ deaths, made }, collectYear)) return null;

  const id = `met-${object.objectID}`;
  const overall = (object.measurements ?? []).find((one) => one?.elementName === 'Overall')?.elementMeasurements;
  const size = overall?.Height > 0 && overall?.Width > 0 ? { heightCm: overall.Height, widthCm: overall.Width } : {};
  const artist = [object.artistPrefix, object.artistDisplayName, object.artistSuffix].map((part) => cleanText(part ?? '')).filter(Boolean).join(' ');
  const facts = [
    ['작가', [artist, cleanText(object.artistDisplayBio ?? '')].filter(Boolean).join(', ')],
    ['연대', cleanText(object.objectDate ?? '')],
    ['재료', cleanText(object.medium ?? '')],
    ['크기', cleanText(object.dimensions ?? '')],
    ['기증·제공', cleanText(object.creditLine ?? '')],
  ].filter(([, value]) => value);
  return {
    id,
    source: 'met',
    title: cleanText(object.title ?? ''),
    artist,
    date: cleanText(object.objectDate ?? ''),
    ...(made !== null ? { year: made } : {}),
    ...(count === 1 && deaths[0] !== null ? { artistDeathYear: deaths[0] } : {}),
    ...size,
    holder: 'The Metropolitan Museum of Art',
    description: '',
    facts,
    topics: (object.tags ?? []).map((tag) => cleanText(tag?.term ?? '')).filter(Boolean),
    ...paths(id),
    license: 'CC0',
    attribution: 'The Metropolitan Museum of Art, Open Access (CC0)',
    sourceUrl: object.objectURL,
    licenseEvidenceUrl: 'https://www.metmuseum.org/policies/image-resources',
    verifiedAt: today,
    downloadUrl: object.primaryImage,
  };
}

/** 사람이 나오는 그림으로 볼 주제. 8.3 에서는 이런 그림을 고르지 않는다(거리에 사람의 얼굴을 두지 않는다). */
const PEOPLE = /\b(portrait|figures?|nude|religion|mythology|allegory|history|literature|ethnic|occupation|recreation|performing arts|state of being|indian|ceremony|children|equestrian)\b/i;

/** 주제에 사람이 나오거나, 주제가 없어 확인할 수 없으면 true. */
export function hasPeople(painting) {
  const topics = painting.topics ?? [];
  return topics.length === 0 || topics.some((topic) => PEOPLE.test(topic));
}

/**
 * 작은 방의 벽에 걸 만한 그림인지 본다(고르는 기준이며 권리 판정이 아니다).
 * 크기를 아는 유화, 긴 변 30~250cm, 가로세로 비 0.55~1.9.
 */
export function fitsWall(painting) {
  const { widthCm, heightCm } = painting;
  if (!(widthCm > 0) || !(heightCm > 0)) return false;
  const medium = (painting.facts ?? []).find(([label]) => label === '재료')?.[1] ?? '';
  if (!/\boil\b/i.test(medium)) return false;
  const long = Math.max(widthCm, heightCm);
  const ratio = widthCm / heightCm;
  return long >= 30 && long <= 250 && ratio >= 0.55 && ratio <= 1.9;
}

/** @returns {'still' | 'water' | 'landscape' | null} */
export function themeOf(painting) {
  const heads = new Set((painting.topics ?? []).map((topic) => topic.split('\\')[0].trim().toLowerCase()));
  if (heads.has('still life')) return 'still';
  if (heads.has('waterscape')) return 'water';
  if (heads.has('landscape')) return 'landscape';
  return null;
}

/**
 * 자리(rooms)마다 갈래가 맞는 그림을 정한 수만큼 고른다. 사람이 나오는 그림과 벽에 걸기 어려운 그림은 고르지 않고,
 * 한 작가의 그림은 한 점을 먼저 고른다. 결과는 넣는 순서와 무관하게 같다.
 * 방에 perArtist 가 있으면 그 방에서 한 작가의 그림을 그 수까지만 고른다.
 * 방에 from·to(제작 연도, 양끝 포함)가 있으면 그 연대의 그림만 고르고, 연도를 읽을 수 없는 그림은 고르지 않는다.
 * @param rooms {{place: string, theme?: string, themes?: string[], from?: number, to?: number, perArtist?: number, count: number}[]}
 */
export function chooseForRooms(candidates, rooms) {
  const pool = candidates.filter((one) => !hasPeople(one) && fitsWall(one)).sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const used = new Set();
  const artists = new Set();
  const chosen = [];
  for (const room of rooms) {
    const themes = room.themes ?? [room.theme];
    const dated = room.from !== undefined || room.to !== undefined;
    const fits = pool.filter((one) => {
      if (!themes.includes(themeOf(one))) return false;
      if (!dated) return true;
      return Number.isInteger(one.year) && one.year >= (room.from ?? -Infinity) && one.year <= (room.to ?? Infinity);
    });
    let left = room.count;
    const here = new Map();
    for (const fresh of [true, false]) {
      for (const one of fits) {
        if (left === 0) break;
        if (used.has(one.id) || (fresh && artists.has(one.artist))) continue;
        if (room.perArtist !== undefined && (here.get(one.artist) ?? 0) >= room.perArtist) continue;
        here.set(one.artist, (here.get(one.artist) ?? 0) + 1);
        used.add(one.id);
        artists.add(one.artist);
        chosen.push({ ...one, place: room.place });
        left -= 1;
      }
    }
  }
  return chosen;
}
