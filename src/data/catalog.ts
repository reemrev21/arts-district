import manifestJson from '../../data/manifest.json';
import translationsEn from '../../data/translations.en.json';
import translationsKo from '../../data/translations.ko.json';
import { lang, t } from '../i18n/lang';
import type { Artifact, License } from './types';

export interface Translations {
  holders: Record<string, string>;
  items: Record<string, { title?: string; description?: string }>;
}

/** 화면에 보여 줄 유물 정보: 매니페스트 원문 + 화면 언어의 번역 + 라이선스 표시 문구. */
export interface ExhibitInfo extends Artifact {
  /** 번역이 없으면 원문 제목 */
  titleLocal: string;
  /** 번역이 없으면 원문 소장처 */
  holderLocal: string;
  /** 번역이 없으면 '' */
  descriptionLocal: string;
  /** 전시실 이름. 번역이 없으면 room 원문 */
  roomLocal: string;
  licenseLabel: string;
  facts: [string, string][];
}

const LICENSE_LABELS: Record<License, string> = {
  CC0: t('CC0 (퍼블릭 도메인)', 'CC0 (public domain)'),
  'KOGL-1': t('공공누리 제1유형 (출처표시)', 'KOGL Type 1 (attribution)'),
};

export function buildCatalog(manifest: Artifact[], tr: Translations): ExhibitInfo[] {
  return manifest.map((artifact) => {
    const item = tr.items[artifact.id];
    return {
      ...artifact,
      facts: artifact.facts ?? [],
      titleLocal: item?.title || artifact.title,
      holderLocal: tr.holders[artifact.holder] || artifact.holder,
      descriptionLocal: item?.description || '',
      roomLocal: tr.holders[artifact.room] || artifact.room,
      licenseLabel: LICENSE_LABELS[artifact.license],
    };
  });
}

/**
 * 지금 화면 언어의 번역. 한국어 화면에는 영어 원문의 한국어 번역을, 영어 화면에는 한국어 원문(국가유산청 자료)의 영어 번역을 쓴다.
 * 번역은 이 사이트가 만든 것이고, 원문은 살펴보기 화면에서 함께 볼 수 있다.
 */
export const translations: Translations = lang === 'en' ? (translationsEn as Translations) : (translationsKo as Translations);

export const catalog: ExhibitInfo[] = buildCatalog(manifestJson as unknown as Artifact[], translations);
