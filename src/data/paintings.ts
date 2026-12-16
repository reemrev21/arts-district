import { t } from '../i18n/lang';

/** data/paintings.json 의 한 항목. 그림 수집 스크립트(scripts/collect/paintings-*.mjs)만 쓴다. */
export interface Painting {
  /** 'si-p-<record_ID>' | 'met-<objectID>' */
  id: string;
  source: 'smithsonian' | 'met';
  /** 원문 제목 */
  title: string;
  /** 작가 원문(귀속 한정어 포함). 모르면 '' */
  artist: string;
  /** 제작 연도 원문 */
  date: string;
  /** 제작 연도의 끝 해. 읽을 수 없으면 생략 */
  year?: number;
  /** 작가의 사망 연도. 모르면 생략(그때는 1880년 전 작품만 실린다) */
  artistDeathYear?: number;
  /** 실제 크기(cm). 모르면 생략 */
  widthCm?: number;
  heightCm?: number;
  /** 소장처 원문 */
  holder: string;
  description: string;
  facts: [string, string][];
  /** 출처가 붙인 주제 */
  topics: string[];
  /** 걸리는 자리: 'street' | 갤러리 id */
  place: string;
  /** 전시용(긴 변 2048 이하) */
  image: string;
  /** 낮음 품질용(긴 변 1024 이하) */
  imageSmall: string;
  /** 살펴보기용(긴 변 4096 이하) */
  imageLarge: string;
  /** 전시용 그림의 [너비, 높이] 픽셀 */
  pixels: [number, number];
  license: 'CC0';
  attribution: string;
  sourceUrl: string;
  licenseEvidenceUrl: string;
  /** 'YYYY-MM-DD' */
  verifiedAt: string;
}

/** 출처마다의 이용조건 근거 주소와 id 머리말. */
export const PAINTING_SOURCES = {
  smithsonian: { prefix: 'si-p-', evidence: 'https://www.si.edu/openaccess', site: 'si.edu' },
  met: { prefix: 'met-', evidence: 'https://www.metmuseum.org/policies/image-resources', site: 'metmuseum.org' },
} as const;

/** 화면에 보여 줄 그림 정보: 원문 + 화면 언어의 제목·소장처 + 라이선스 표시 문구. */
export interface PaintingInfo extends Painting {
  /** 번역이 없으면 원문 제목 */
  titleLocal: string;
  /** 번역이 없으면 원문 소장처 */
  holderLocal: string;
  licenseLabel: string;
}

interface PaintingTranslations {
  holders: Record<string, string>;
  items: Record<string, { title?: string }>;
}

/** 이 파일은 data/paintings.json 을 끌어오지 않는다. 실제 목록은 src/data/paintingCatalog.ts 가 필요할 때 읽는다. */
export function buildPaintingCatalog(items: Painting[], tr: PaintingTranslations): PaintingInfo[] {
  return items.map((one) => ({
    ...one,
    titleLocal: tr.items[one.id]?.title || one.title,
    holderLocal: tr.holders[one.holder] || one.holder,
    licenseLabel: t('CC0 (퍼블릭 도메인)', 'CC0 (public domain)'),
  }));
}
