// 미니맵: 거리를 걷는 동안 늘 보이는 작은 지구 지도. 내 자리와 보는 쪽, 걸어온 길을 보여 주고, 누른 곳으로 옮겨 준다.
// 눌러서 옮겨 갈 수 있다는 것은 지도 아래의 글로 늘 알리고, 마우스를 올린 곳이 어디로 가는지도 그 글에 적는다.
import { MUSEUMS, type MuseumId } from '../data/museums';
import { t } from '../i18n/lang';
import { MUSEUM_TINT } from '../world/emblem';
import { inRect, type Rect } from '../world/types';
import type { MapData } from './menu';

/** 걸어온 길: 이어진 구간들. 순간이동하면 구간이 끊긴다. 점은 [x, z] */
export type Trail = [number, number][][];
/** 이만큼 걸을 때마다 점 하나를 남긴다 */
export const TRAIL_STEP = 1.5;
/** 한 번에 이보다 멀리 갔으면 걸은 것이 아니라 옮겨진 것이다 */
export const TRAIL_JUMP = 6;
/** 남겨 두는 점의 수 (넘으면 오래된 것부터 지운다) */
export const TRAIL_MAX = 400;

/** 화면에서 누른 점을 거리 좌표로 바꾼다. box 는 지도가 화면에 놓인 자리 */
export function pointOnMap(bounds: Rect, box: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): [number, number] {
  return [
    bounds[0] + ((clientX - box.left) / box.width) * (bounds[2] - bounds[0]),
    bounds[1] + ((clientY - box.top) / box.height) * (bounds[3] - bounds[1]),
  ];
}

/** 지도 둘레에 두는 여백 (테두리 선이 잘리지 않게) */
export const MAP_PAD = 1.5;
/** 지도에 보이는 범위: 걸어 다닐 수 있는 범위에 건물 자리를 모두 넣고 여백을 둔다. 건물은 그 범위 밖으로 조금 나가기도 한다 */
export function mapView(map: Pick<MapData, 'bounds' | 'sites'>): Rect {
  const rects = [map.bounds, ...map.sites.map((site) => site.rect)];
  return [
    Math.min(...rects.map((rect) => rect[0])) - MAP_PAD,
    Math.min(...rects.map((rect) => rect[1])) - MAP_PAD,
    Math.max(...rects.map((rect) => rect[2])) + MAP_PAD,
    Math.max(...rects.map((rect) => rect[3])) + MAP_PAD,
  ];
}

export type Destination = { kind: 'museum'; id: MuseumId } | { kind: 'spot'; x: number; z: number } | { kind: 'artstreet' };
/** 지도에 적는 예술의 거리 표시 */
export const ART_STREET_MARK = t('예술의 거리 →', 'Art Street →');
/** 지도에서 고른 곳: 예술의 거리 표시면 그곳, 박물관 자리면 그 박물관, 아니면 그 자리 */
export function pickDestination(map: MapData, x: number, z: number): Destination {
  if (map.artStreet && inRect(map.artStreet, x, z)) return { kind: 'artstreet' };
  const site = map.sites.find((one) => inRect(one.rect, x, z));
  return site ? { kind: 'museum', id: site.id } : { kind: 'spot', x, z };
}

/** 지금 자리를 걸어온 길에 보탠다. 길이 바뀌었으면 true */
export function extendTrail(trail: Trail, x: number, z: number): boolean {
  // Array.prototype.at 은 Safari 15.4 부터라 쓰지 않는다.
  const part = trail[trail.length - 1];
  const last = part?.[part.length - 1];
  const moved = last ? Math.hypot(x - last[0], z - last[1]) : Infinity;
  if (moved < TRAIL_STEP) return false;
  if (moved > TRAIL_JUMP) trail.push([[x, z]]);
  else part!.push([x, z]);
  let extra = trail.reduce((sum, part) => sum + part.length, 0) - TRAIL_MAX;
  while (extra > 0) {
    trail[0].shift();
    if (!trail[0].length) trail.shift();
    extra--;
  }
  return true;
}

/** 지도 아래에 늘 적어 두는 글 */
export const MAP_HINT = t('지도를 눌러 바로 이동', 'Click the map to jump there');
/** 계속 걷기만 하는 사람에게 띄우는 알림 */
export const MAP_NUDGE = t('멀리 가시나요? 지도에서 박물관을 누르면 바로 갑니다', 'Going far? Click a museum on the map to go straight there');
/** 알림을 띄워 두는 시간 (ms) */
export const NUDGE_MS = 9000;

export interface Minimap {
  readonly element: HTMLElement;
  setVisible(visible: boolean): void;
  /** 지도를 눌러 옮겨 갈 수 있다고 잠깐 알린다 (테두리를 밝히고 말풍선을 띄운다) */
  nudge(): void;
  /** 내 자리(거리 좌표)와 보는 쪽(yaw, 0 이면 북쪽) */
  update(x: number, z: number, yaw: number): void;
}

const SVG = 'http://www.w3.org/2000/svg';
export const svg = (tag: string, attrs: Record<string, string | number>, text = '') => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
};
export const rectAttrs = (rect: Rect) => ({ x: rect[0], y: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] });
export const round = (value: number) => Math.round(value * 10) / 10;

export function createMinimap(options: {
  map: MapData;
  /** 박물관을 눌렀다 */
  onMuseum: (id: MuseumId) => void;
  /** 박물관이 아닌 자리를 눌렀다 (거리 좌표) */
  onSpot: (x: number, z: number) => void;
  /** 예술의 거리 표시를 눌렀다 */
  onArtStreet?: () => void;
  /** 그 자리에 설 수 있는지. 설 수 없는 자리에는 갈 곳 표시를 하지 않는다 (주지 않으면 어디든 설 수 있다고 본다) */
  canStand?: (x: number, z: number) => boolean;
}): Minimap {
  const { map } = options;
  const bounds = mapView(map);
  const element = document.createElement('div');
  element.className = 'hud-minimap';

  const chart = svg('svg', { viewBox: `${bounds[0]} ${bounds[1]} ${bounds[2] - bounds[0]} ${bounds[3] - bounds[1]}`, role: 'img', 'aria-label': t('미니맵: 누른 곳으로 이동합니다. 키보드로는 위쪽 박물관 바로가기나 메뉴(M)의 지도를 씁니다', 'Minimap: click to move there. With a keyboard, use the museum shortcuts above or the map in the menu (M)') });
  // 보는 쪽 부채꼴은 멀어질수록 옅어진다.
  const cone = svg('radialGradient', { id: 'minimap-cone', gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 30 });
  cone.append(svg('stop', { offset: 0, class: 'minimap-cone-near' }), svg('stop', { offset: 1, class: 'minimap-cone-far' }));
  const defs = svg('defs', {});
  defs.append(cone);
  const roadMid = (map.road[1] + map.road[3]) / 2;
  chart.append(
    defs,
    ...(map.lawns ?? []).map((lawn) => svg('rect', { ...rectAttrs(lawn), rx: 2, class: 'minimap-lawn' })),
    svg('rect', { ...rectAttrs([bounds[0], map.road[1], bounds[2], map.road[3]]), class: 'minimap-road' }),
    svg('line', { x1: bounds[0], y1: roadMid, x2: bounds[2], y2: roadMid, class: 'minimap-lane' }),
    svg('rect', { ...rectAttrs(map.plaza), rx: 1, class: 'minimap-plaza' }),
    svg('rect', { ...rectAttrs(map.pool), rx: 1.5, class: 'minimap-pool' }),
  );
  for (const site of map.sites) {
    const museum = MUSEUMS.find((one) => one.id === site.id)!;
    const { x, y, width, height } = rectAttrs(site.rect);
    const tint = MUSEUM_TINT[site.id];
    chart.append(svg('rect', { x, y, width, height, rx: site.round ? Math.min(width, height) / 2 : 2, class: 'minimap-site', fill: tint, stroke: tint }));
    // 문이 난 쪽에 짧은 금을 긋는다.
    if (site.door) chart.append(svg('line', { x1: site.door[0] - 5, y1: site.door[1], x2: site.door[0] + 5, y2: site.door[1], class: 'minimap-door', stroke: tint }));
    chart.append(svg('text', { x: x + width / 2, y: y + height / 2 + 2.2, class: 'minimap-name' }, museum.name));
  }
  // 차도 동쪽 끝: 예술의 거리로 가는 표시
  if (map.artStreet) chart.append(svg('text', { x: map.artStreet[2] - 2, y: (map.artStreet[1] + map.artStreet[3]) / 2 + 2.4, class: 'minimap-art' }, ART_STREET_MARK));
  const trailPath = svg('path', { class: 'minimap-trail', d: '' });
  const me = svg('g', { class: 'minimap-me' });
  me.append(
    // 보는 쪽으로 펼친 부채꼴과 화살표 (위가 앞)
    svg('path', { class: 'minimap-view', d: 'M0 0L-16 -25.4A30 30 0 0 1 16 -25.4Z', fill: 'url(#minimap-cone)' }),
    svg('path', { class: 'minimap-arrow', d: 'M0 -7.5L5.4 5.6L0 2.8L-5.4 5.6Z' }),
  );
  // 마우스를 올린 자리에 찍는 갈 곳 표시
  const pin = svg('g', { class: 'minimap-pin' });
  pin.append(svg('circle', { r: 5.5, class: 'minimap-pin-ring' }), svg('circle', { r: 2, class: 'minimap-pin-dot' }));
  chart.append(trailPath, pin, me);
  const caption = document.createElement('p');
  caption.className = 'minimap-caption';
  caption.textContent = MAP_HINT;
  const bubble = document.createElement('p');
  bubble.className = 'minimap-nudge';
  bubble.setAttribute('role', 'status');
  element.append(chart, caption, bubble);

  const goalAt = (event: MouseEvent): Destination => {
    const [x, z] = pointOnMap(bounds, chart.getBoundingClientRect(), event.clientX, event.clientY);
    return pickDestination(map, round(x), round(z));
  };
  /** 올린 곳이 어디로 가는지 글과 표시로 보여 준다. null 이면 처음 글로 돌아간다 */
  const preview = (goal: Destination | null) => {
    const spot = goal?.kind === 'spot' && (options.canStand?.(goal.x, goal.z) ?? true) ? goal : null;
    const museum = goal?.kind === 'museum' ? MUSEUMS.find((one) => one.id === goal.id) : null;
    const art = goal?.kind === 'artstreet';
    caption.textContent = art ? t('예술의 거리로 이동', 'Go to Art Street') : museum ? t(`${museum.name} 앞으로 이동`, `Go to ${museum.name}`) : spot ? t('이 자리로 이동', 'Go to this spot') : MAP_HINT;
    caption.classList.toggle('is-live', Boolean(art || museum || spot));
    pin.classList.toggle('is-shown', Boolean(spot));
    if (spot) pin.setAttribute('transform', `translate(${spot.x} ${spot.z})`);
  };
  chart.addEventListener('pointermove', (event) => {
    // 터치는 올려 둘 수 없다: 누르고 나면 표시가 남으므로 보여 주지 않는다.
    if (event.pointerType !== 'touch') preview(goalAt(event));
  });
  chart.addEventListener('pointerleave', () => preview(null));

  let nudgeTimer = 0;
  const endNudge = () => {
    window.clearTimeout(nudgeTimer);
    element.classList.remove('is-nudged');
  };

  chart.addEventListener('click', (event) => {
    endNudge();
    const goal = goalAt(event);
    if (goal.kind === 'artstreet') options.onArtStreet?.();
    else if (goal.kind === 'museum') options.onMuseum(goal.id);
    else options.onSpot(goal.x, goal.z);
  });

  const trail: Trail = [];
  let shown = '';
  return {
    element,
    setVisible(visible) {
      element.hidden = !visible;
      if (!visible) endNudge();
    },
    nudge() {
      if (element.hidden) return;
      bubble.textContent = MAP_NUDGE;
      element.classList.add('is-nudged');
      window.clearTimeout(nudgeTimer);
      nudgeTimer = window.setTimeout(endNudge, NUDGE_MS);
    },
    update(x, z, yaw) {
      const transform = `translate(${round(x)} ${round(z)}) rotate(${Math.round((-yaw * 180) / Math.PI)})`;
      if (transform !== shown) {
        shown = transform;
        me.setAttribute('transform', transform);
      }
      if (!extendTrail(trail, x, z)) return;
      trailPath.setAttribute('d', trail.map((part) => `M${part.map(([px, pz]) => `${round(px)} ${round(pz)}`).join('L')}`).join(''));
    },
  };
}
