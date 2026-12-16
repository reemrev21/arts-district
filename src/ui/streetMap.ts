// 예술의 거리의 지도: 걷는 바닥과 건물 자리, 분수, 다섯 곳의 이름, 내 자리. 미니맵 자리와 메뉴의 지도에 같은 그림을 크기만 달리해 쓴다.
import type { ArtStreetPlan } from '../world/artStreetPlan';
import { t } from '../i18n/lang';
import type { Rect } from '../world/types';
import { pointOnMap, rectAttrs, round, svg } from './minimap';

export interface StreetMapData {
  floors: Rect[];
  footprints: Rect[];
  fountain: { x: number; z: number; r: number };
  labels: { text: string; x: number; z: number }[];
  /** 작은 갤러리의 문 앞. 지도가 좁아 이름은 적지 않고 표시만 한다(이름은 풀이 글로 단다) */
  galleries: { name: string; x: number; z: number }[];
}
/** 지도 둘레에 두는 여백 */
export const STREET_MAP_PAD = 2;

const mid = (values: number[]) => values.reduce((sum, one) => sum + one, 0) / values.length;

export function streetMapData(plan: ArtStreetPlan): StreetMapData {
  const { layout } = plan;
  const { passage, square, forecourt, tables, music } = layout;
  const { fountain } = square;
  return {
    floors: plan.floors,
    footprints: plan.footprints,
    fountain: { x: fountain.x, z: fountain.z, r: fountain.r },
    labels: [
      // 분수에 가리지 않게 광장의 북쪽 절반에 적는다.
      { text: t('광장', 'Square'), x: fountain.x, z: (square.rect[1] + fountain.z - fountain.r) / 2 },
      { text: t('카페', 'Café'), x: mid(tables.map((one) => one.x)), z: mid(tables.map((one) => one.z)) },
      { text: t('음악 골목', 'Music Lane'), x: music.x, z: music.z },
      { text: t('회화관', 'Paintings'), x: (forecourt[0] + forecourt[2]) / 2, z: (forecourt[1] + forecourt[3]) / 2 },
      { text: t('박물관 지구 ←', 'Museum District ←'), x: (passage.x0 + passage.x1) / 2, z: 0 },
    ],
    galleries: plan.galleries.map((one) => ({ name: one.name, x: one.door.stand.position[0], z: one.door.stand.position[2] })),
  };
}

/** size: 화면에 놓이는 너비(px). 글자가 화면에서 읽히는 크기가 되게 맞춘다. onSpot: 누른 자리(거리 좌표) */
export function createStreetMap(data: StreetMapData, options: { size: number; onSpot?(x: number, z: number): void }): { element: SVGSVGElement; update(x: number, z: number, yaw: number): void } {
  const all = [...data.floors, ...data.footprints];
  const view: Rect = [
    Math.min(...all.map((one) => one[0])) - STREET_MAP_PAD,
    Math.min(...all.map((one) => one[1])) - STREET_MAP_PAD,
    Math.max(...all.map((one) => one[2])) + STREET_MAP_PAD,
    Math.max(...all.map((one) => one[3])) + STREET_MAP_PAD,
  ];
  const width = view[2] - view[0];
  const element = svg('svg', { viewBox: `${view[0]} ${view[1]} ${width} ${view[3] - view[1]}`, class: 'streetmap', role: 'img', 'aria-label': t('예술의 거리 지도', 'Map of Art Street') }) as SVGSVGElement;
  // 화면에서 11~13px 쯤으로 읽히는 글자 크기 (지도 좌표). 미니맵 자리는 size 보다 좁게 놓여서 넉넉히 잡는다.
  const font = round((13 * width) / options.size);
  const me = svg('g', { class: 'streetmap-me' });
  me.append(svg('path', { class: 'streetmap-arrow', d: 'M0 -4.6L3.3 3.4L0 1.7L-3.3 3.4Z' }));
  element.append(
    ...data.footprints.map((one) => svg('rect', { ...rectAttrs(one), class: 'streetmap-building' })),
    ...data.floors.map((one) => svg('rect', { ...rectAttrs(one), class: 'streetmap-floor' })),
    svg('circle', { cx: data.fountain.x, cy: data.fountain.z, r: data.fountain.r, class: 'streetmap-fountain' }),
    ...data.galleries.map((one) => {
      const mark = svg('circle', { cx: one.x, cy: one.z, r: 1.5, class: 'streetmap-gallery' });
      mark.append(svg('title', {}, one.name));
      return mark;
    }),
    ...data.labels.map((one) => svg('text', { x: one.x, y: round(one.z + font * 0.35), 'font-size': font, class: 'streetmap-label' }, one.text)),
    me,
  );
  element.addEventListener('click', (event) => {
    const [x, z] = pointOnMap(view, element.getBoundingClientRect(), event.clientX, event.clientY);
    options.onSpot?.(round(x), round(z));
  });
  let shown = '';
  return {
    element,
    update(x, z, yaw) {
      const transform = `translate(${round(x)} ${round(z)}) rotate(${Math.round((-yaw * 180) / Math.PI)})`;
      if (transform === shown) return;
      shown = transform;
      me.setAttribute('transform', transform);
    },
  };
}
