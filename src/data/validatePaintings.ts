import { PAINTING_SOURCES } from './paintings';

const REQUIRED_TEXT = ['id', 'title', 'holder', 'attribution', 'place'] as const;
const PLAIN_TEXT = ['artist', 'date', 'description'] as const;
/** 작가를 모를 때, 이 해보다 먼저 만든 그림만 싣는다(수집 규칙과 같은 값). */
const UNKNOWN_ARTIST_BEFORE = 1880;
const IMAGES = [['image', ''], ['imageSmall', '_1k'], ['imageLarge', '_4k']] as const;

const isYear = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1000 && (value as number) <= 2100;

/** 수집기가 적는 날짜와 검사하는 곳의 시간대가 달라도 걸리지 않게 하루의 여유를 둔다. */
const tomorrow = (): string => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const realDate = (text: string): boolean => {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
};
/** 주소가 https 이고 호스트가 그 사이트(또는 그 아래)인가 */
const onSite = (url: string, site: string): boolean => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === site || hostname.endsWith(`.${site}`));
  } catch {
    return false;
  }
};

/**
 * @param today 검사하는 날(YYYY-MM-DD). 확인일이 이보다 늦으면 오류다.
 * 그림 매니페스트를 검증한다. 수집 스크립트의 판정(CC0, 사후 70년)을 여기서 한 번 더 본다.
 * @param artifactIds 유물 매니페스트의 id (겹치면 안 된다)
 * @returns 오류 메시지 목록. 빈 배열이면 통과.
 */
export function validatePaintings(items: unknown[], artifactIds: string[] = [], today: string = tomorrow()): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const taken = new Set(artifactIds);

  items.forEach((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      errors.push(`[${index}] 항목이 객체가 아닙니다`);
      return;
    }
    const item = raw as Record<string, unknown>;
    const name = typeof item.id === 'string' && item.id ? item.id : `[${index}]`;
    const fail = (message: string) => errors.push(`${name}: ${message}`);

    for (const key of REQUIRED_TEXT) {
      if (typeof item[key] !== 'string' || !(item[key] as string).trim()) fail(`${key} 가 비어 있습니다`);
    }
    for (const key of PLAIN_TEXT) {
      if (typeof item[key] !== 'string') fail(`${key} 는 문자열이어야 합니다`);
    }

    const source = PAINTING_SOURCES[item.source as keyof typeof PAINTING_SOURCES];
    if (!source) fail(`알 수 없는 source: ${String(item.source)}`);
    else {
      if (typeof item.id !== 'string' || !item.id.startsWith(source.prefix)) fail(`id 가 ${source.prefix} 로 시작해야 합니다`);
      if (item.licenseEvidenceUrl !== source.evidence) fail('licenseEvidenceUrl 이 출처의 이용조건 주소가 아닙니다');
    }
    if (item.license !== 'CC0') fail(`그림은 CC0 만 실을 수 있습니다: ${String(item.license)}`);
    if (typeof item.attribution !== 'string' || !item.attribution.includes('(CC0)')) fail('attribution 에 (CC0) 표기가 없습니다');
    if (typeof item.sourceUrl !== 'string' || !/^https:\/\/\S+$/.test(item.sourceUrl)) fail('sourceUrl 이 올바른 URL 이 아닙니다');
    if (typeof item.verifiedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.verifiedAt)) {
      fail('verifiedAt 은 YYYY-MM-DD 형식이어야 합니다');
    } else if (!realDate(item.verifiedAt)) fail('verifiedAt 이 달력에 없는 날짜입니다');
    else if (item.verifiedAt > today) fail('verifiedAt 이 검사하는 날보다 늦습니다');
    if (source && typeof item.sourceUrl === 'string' && !onSite(item.sourceUrl, source.site)) fail('sourceUrl 이 출처의 사이트가 아닙니다');
    if ('downloadUrl' in item) fail('수집용 주소(downloadUrl)는 매니페스트에 적지 않습니다');

    for (const [key, suffix] of IMAGES) {
      if (item[key] !== `/models/paintings/${String(item.id)}${suffix}.webp`) fail(`${key} 는 /models/paintings/<id>${suffix}.webp 여야 합니다`);
    }
    const pixels = item.pixels;
    if (!Array.isArray(pixels) || pixels.length !== 2 || !pixels.every((one) => Number.isInteger(one) && one > 0)) {
      fail('pixels 는 [너비, 높이] 여야 합니다');
    } else if (Math.max(...(pixels as number[])) > 2048) fail('전시용 그림의 긴 변은 2048 이하여야 합니다');

    for (const key of ['widthCm', 'heightCm']) {
      if (item[key] !== undefined && !(typeof item[key] === 'number' && (item[key] as number) > 0)) fail(`${key} 는 0 보다 커야 합니다`);
    }
    if (!Array.isArray(item.facts) || !item.facts.every((one) => Array.isArray(one) && one.length === 2 && one.every((part) => typeof part === 'string'))) {
      fail('facts 는 [항목, 값] 의 배열이어야 합니다');
    }
    if (!Array.isArray(item.topics) || !item.topics.every((one) => typeof one === 'string')) fail('topics 는 문자열 배열이어야 합니다');

    // 사후 70년: 작가 사망 연도 ≤ 확인한 해 − 71. 모르면 1880년 전 작품만.
    const { year, artistDeathYear: death } = item;
    if (year !== undefined && !isYear(year)) fail('year 는 연도(정수)여야 합니다');
    if (death !== undefined && !isYear(death)) fail('artistDeathYear 는 연도(정수)여야 합니다');
    const checked = typeof item.verifiedAt === 'string' ? Number(item.verifiedAt.slice(0, 4)) : NaN;
    if (isYear(death)) {
      if (!(death <= checked - 71)) fail(`작가가 죽은 지 70년이 지나지 않았습니다: ${death}`);
      if (isYear(year) && death < year) fail('사망 연도가 제작 연도보다 이릅니다');
    } else if (!isYear(year)) fail('작가의 사망 연도도 제작 연도도 없습니다');
    else if (year >= UNKNOWN_ARTIST_BEFORE) fail(`사망 연도를 모르는 그림은 ${UNKNOWN_ARTIST_BEFORE}년 전 것만 실을 수 있습니다: ${year}`);

    if (typeof item.id === 'string') {
      if (seen.has(item.id)) fail('id 가 중복됩니다');
      if (taken.has(item.id)) fail('유물 매니페스트의 id 와 겹칩니다');
      seen.add(item.id);
    }
  });

  return errors;
}
