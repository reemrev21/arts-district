export type License = 'CC0' | 'KOGL-1';
export type FloorNo = 1 | 2 | 3 | 4 | 5;

/** data/manifest.json 의 한 항목. 수집 스크립트가 만든다. */
export interface Artifact {
  /** 'si-<record_ID>' | 'khs-<slug>' */
  id: string;
  source: 'smithsonian' | 'khs';
  /** 원문 제목 */
  title: string;
  /** 소장처 원문 */
  holder: string;
  /** 원문 설명. 없으면 '' */
  description: string;
  /** 구조화된 부가 정보 [한국어 항목명, 원문 값]. 없으면 생략 */
  facts?: [string, string][];
  floor: FloorNo;
  /** 전시실 키 (소장처 또는 분류) */
  room: string;
  /** '/models/...glb' */
  model: string;
  license: License;
  /** 화면에 그대로 보여 줄 출처표시 문구 */
  attribution: string;
  /** 원본 유물 페이지 */
  sourceUrl: string;
  /** 라이선스 근거 URL */
  licenseEvidenceUrl: string;
  /** 'YYYY-MM-DD' */
  verifiedAt: string;
}
