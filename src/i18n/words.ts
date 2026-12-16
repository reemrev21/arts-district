// 자료에 한국어로 적혀 있는 이름을 영어 화면에서 바꿔 보이는 표.
// 자료 파일(data/*.json)은 수집 스크립트만 쓰므로 고치지 않고, 화면에 보일 때만 바꾼다. 원문 값(작가·연도·크기 등)은 건드리지 않는다.
import { lang, t } from './lang';

/** 유물·그림 정보의 항목 이름 (수집 스크립트가 출처의 항목 이름에 붙인 한국어 이름 → 영어 이름) */
export const FACT_LABELS_EN: Record<string, string> = {
  종류: 'Type',
  제작자: 'Maker',
  작가: 'Artist',
  모델: 'Sitter',
  제조사: 'Manufacturer',
  '제작 시기': 'Date made',
  연대: 'Date',
  채집일: 'Collection date',
  분류: 'Taxonomy',
  '지질 시대': 'Geologic age',
  장소: 'Place',
  제작지: 'Place made',
  재료: 'Medium',
  재질: 'Physical description',
  크기: 'Dimensions',
  '기증·제공': 'Credit line',
};

/** 항목 이름을 지금 언어로. 표에 없는 이름은 그대로 보인다(지우지 않는다) */
export const factLabel = (label: string): string => (lang === 'en' ? (FACT_LABELS_EN[label] ?? label) : label);

/**
 * 예술의 거리 배치(data/artstreet-layout.json)에 적힌 간판과 갤러리의 글.
 * 갤러리 이름은 이 거리를 위해 지은 가상의 이름이라, 영어 화면에서도 뜻을 옮기지 않고 소리대로 적는다.
 */
export const STREET_TEXT_EN: Record<string, string> = {
  '들녘 화랑': 'Deulnyeok Gallery',
  '식탁 화랑': 'Siktak Gallery',
  '물결 화랑': 'Mulgyeol Gallery',
  입구: 'Entrance',
  '06 SALON · 회화관': '06 SALON · Paintings',
  '들과 숲의 풍경': 'Landscapes of fields and woods',
  '꽃과 과일의 정물': 'Still lifes of flowers and fruit',
  '바다와 강의 풍경': 'Seascapes and river views',
};

/** 거리 배치에 적힌 글을 지금 언어로. 표에 없는 글은 그대로 보인다 */
export const streetText = (text: string): string => (lang === 'en' ? (STREET_TEXT_EN[text] ?? text) : text);

// ── 3D 화면의 안내 글(가까이 가면 뜨는 버튼 글과 표지판) ──

/** "○○ 살펴보기". 이름이 없으면 "살펴보기"만 */
export const inspectLabel = (title?: string): string => (title ? t(`${title} 살펴보기`, `Inspect ${title}`) : t('살펴보기', 'Inspect'));
/** "○○ 들어가기" */
export const enterLabel = (name: string): string => t(`${name} 들어가기`, `Enter ${name}`);
export const SIT_LABEL = t('앉기', 'Sit');
export const EXIT_TO_STREET = t('거리로 나가기', 'Exit to the street');
export const GUIDE_LABEL = t('안내', 'Guide');
export const ART_STREET_LABEL = t('예술의 거리', 'Art Street');
/** "3층" / "Floor 3" (index 는 0 부터) */
export const floorName = (index: number): string => t(`${index + 1}층`, `Floor ${index + 1}`);
