import manifestJson from '../../data/manifest.json';
import translationsJson from '../../data/translations.ko.json';
import type { Artifact, License } from './types';

export interface Translations {
  holders: Record<string, string>;
  items: Record<string, { title?: string; description?: string }>;
}

/** 화면에 보여 줄 유물 정보: 매니페스트 원문 + 한국어 번역 + 라이선스 표시 문구. */
export interface ExhibitInfo extends Artifact {
  /** 번역이 없으면 원문 제목 */
  titleKo: string;
  /** 번역이 없으면 원문 소장처 */
  holderKo: string;
  /** 번역이 없으면 '' */
  descriptionKo: string;
  /** 전시실 이름. 번역이 없으면 room 원문 */
  roomKo: string;
  licenseLabel: string;
  facts: [string, string][];
}

const LICENSE_LABELS: Record<License, string> = {
  CC0: 'CC0 (퍼블릭 도메인)',
  'KOGL-1': '공공누리 제1유형 (출처표시)',
};

export function buildCatalog(manifest: Artifact[], tr: Translations): ExhibitInfo[] {
  return manifest.map((artifact) => {
    const item = tr.items[artifact.id];
    return {
      ...artifact,
      facts: artifact.facts ?? [],
      titleKo: item?.title || artifact.title,
      holderKo: tr.holders[artifact.holder] || artifact.holder,
      descriptionKo: item?.description || '',
      roomKo: tr.holders[artifact.room] || artifact.room,
      licenseLabel: LICENSE_LABELS[artifact.license],
    };
  });
}

export const catalog: ExhibitInfo[] = buildCatalog(manifestJson as unknown as Artifact[], translationsJson as Translations);
