// 층 미니맵: 박물관 안에서 거리 미니맵 자리에 보이는 지금 층의 평면도.
// 전시실과 벽·문, 계단, 엘리베이터, 출구, 유물 자리, 내 자리와 보는 쪽을 보여 주고, 누른 곳으로 옮겨 준다.
// 지도 위의 층 버튼으로 다른 층에 간다.
import { floorLabel, itemCount } from '../data/museums';
import { t } from '../i18n/lang';
import { MUSEUM_TINT } from '../world/emblem';
import { FLOOR_H, TEMPLATES, type InteriorPlan, type PlanRoom } from '../world/plan';
import { inRect, type Rect } from '../world/types';
import { MAP_HINT, pointOnMap, rectAttrs, round, svg } from './minimap';

/** 평면 둘레의 여백. 아래쪽은 출구 글자가 들어갈 만큼 더 둔다 */
const PAD = 1.5;
const PAD_EXIT = 4.5;
/** 지도가 너무 길쭉해지지 않도록 지키는 가로:세로 비 */
const MIN_ASPECT = 0.9;
/** 전시실 이름의 글자 크기 (평면 좌표, m) */
const NAME_SIZE = 2.5;
/** 거리 미니맵의 가로 (m). 내 표시를 화면에서 같은 크기로 그리려고 쓴다 */
const STREET_WIDTH = 184;

/** 평면이 지도에 놓이는 범위: 여백을 두고, 좁은 건물은 좌우를 넓혀 비율을 맞춘다 */
export function floorView(bounds: Rect): Rect {
  const z0 = bounds[1] - PAD;
  const z1 = bounds[3] + PAD_EXIT;
  const width = Math.max(bounds[2] - bounds[0] + PAD * 2, (z1 - z0) * MIN_ASPECT);
  const mid = (bounds[0] + bounds[2]) / 2;
  return [mid - width / 2, z0, mid + width / 2, z1];
}

/** 이름이 그 방 안에 들어가는지 (한글은 한 글자가 글자 크기만큼, 그 밖은 절반 남짓 차지한다) */
export function nameFits(title: string, rect: Rect): boolean {
  const width = [...title].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e7f ? NAME_SIZE : NAME_SIZE * 0.58), 0);
  return width <= rect[2] - rect[0] - 1.6 && rect[3] - rect[1] >= NAME_SIZE * 2;
}

export interface FloorMap {
  readonly element: HTMLElement;
  /** 들어간 박물관의 평면. null 이면(거리) 숨긴다 */
  setPlan(plan: InteriorPlan | null): void;
  /** 내 자리와 보는 쪽(yaw), 지금 층(0부터)과 전시실 */
  update(x: number, z: number, yaw: number, floor: number, roomId: string | null): void;
}

export function createFloorMap(options: {
  /** 지도에서 방 안의 한 자리를 눌렀다 (건물 좌표) */
  onSpot: (x: number, z: number, roomId: string) => void;
  /** 층 버튼에서 다른 층을 골랐다 (0부터) */
  onFloor: (floor: number) => void;
}): FloorMap {
  const element = document.createElement('div');
  element.className = 'hud-minimap hud-floormap';
  element.hidden = true;

  const chart = svg('svg', { role: 'img' });
  const caption = document.createElement('p');
  caption.className = 'floormap-caption';
  // 지도 위: 층 버튼과 지금 층의 이름
  const floors = document.createElement('nav');
  floors.className = 'floormap-floors';
  floors.setAttribute('aria-label', t('층 이동', 'Change floor'));
  const floorTitle = document.createElement('span');
  floorTitle.className = 'floormap-floor-title';
  let floorButtons: HTMLButtonElement[] = [];
  const captionRoom = document.createElement('span');
  captionRoom.className = 'floormap-caption-room';
  // 눌러서 옮겨 갈 수 있다는 것을 늘 적어 둔다.
  const captionHint = document.createElement('span');
  captionHint.className = 'floormap-caption-hint';
  captionHint.textContent = MAP_HINT;
  caption.append(captionRoom, captionHint);
  element.append(floors, chart, caption);

  let plan: InteriorPlan | null = null;
  let view: Rect = [0, 0, 1, 1];
  let floor = -1;
  let roomId: string | null = null;
  let me: Element | null = null;
  let shown = '';
  let roomRects = new Map<string, Element>();
  const roomsHere = (): PlanRoom[] => (plan ? plan.rooms.filter((room) => room.floor === floor) : []);

  /** 그 박물관의 층만큼 버튼을 만든다. 층이 하나뿐이면 이름만 적는다 */
  const buildFloors = () => {
    floorButtons = [];
    if (plan && plan.floors > 1) {
      for (let index = 0; index < plan.floors; index++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = floorLabel(index);
        const title = plan.museum.floors[index]?.title ?? '';
        button.title = title;
        button.setAttribute('aria-label', `${floorLabel(index)} ${title}`);
        button.addEventListener('click', () => {
          if (index !== floor) options.onFloor(index);
        });
        floorButtons.push(button);
      }
    }
    floors.replaceChildren(...floorButtons, floorTitle);
  };
  const showFloor = () => {
    floorButtons.forEach((button, index) => {
      if (index === floor) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    const title = plan?.museum.floors[floor]?.title ?? '';
    floorTitle.textContent = floorButtons.length ? title : `${floorLabel(floor)} · ${title}`;
  };

  /** 지금 층의 평면을 새로 그린다 */
  const draw = () => {
    chart.replaceChildren();
    roomRects = new Map();
    me = null;
    shown = '';
    if (!plan) return;
    const { museum } = plan;
    const tint = MUSEUM_TINT[museum.id];
    const y = floor * FLOOR_H;
    view = floorView(plan.bounds);
    chart.setAttribute('viewBox', `${view[0]} ${view[1]} ${view[2] - view[0]} ${view[3] - view[1]}`);
    chart.setAttribute('aria-label', t(`${museum.name} ${floorLabel(floor)} 평면도: 누른 곳으로 이동합니다. 키보드로는 전시 안내(G)의 전시실 목록을 씁니다`, `${museum.name} ${floorLabel(floor)} floor plan: click to move there. With a keyboard, use the gallery list in the exhibition guide (G)`));

    // 보는 쪽 부채꼴은 멀어질수록 옅어진다.
    const cone = svg('radialGradient', { id: 'floormap-cone', gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 30 });
    cone.append(svg('stop', { offset: 0, class: 'minimap-cone-near' }), svg('stop', { offset: 1, class: 'minimap-cone-far' }));
    const defs = svg('defs', {});
    defs.append(cone);
    chart.append(defs);

    // 아래층에서 뚫려 올라온 자리: 바닥이 없어 갈 수 없다.
    for (const slot of museum.floors[floor]?.voids ?? []) {
      const hole = TEMPLATES[museum.id].rooms[slot];
      if (hole) chart.append(svg('rect', { ...rectAttrs(hole.rect), class: 'floormap-void' }));
    }

    const rooms = roomsHere();
    for (const room of rooms) {
      const rect = svg('rect', { ...rectAttrs(room.rect), class: `floormap-room is-${room.kind}`, ...(room.kind === 'gallery' ? { fill: tint } : {}) });
      const count = room.artifactIds.length;
      rect.append(svg('title', {}, [room.title, room.subtitle, count ? itemCount(count) : ''].filter(Boolean).join(' · ')));
      roomRects.set(room.id, rect);
      chart.append(rect);
    }

    // 계단: 이 층에서 오르거나 내려가는 줄에 디딤판을 긋는다.
    for (const run of plan.stairs) {
      if (run.from !== floor && run.from !== floor - 1) continue;
      const [x0, z0, x1, z1] = run.rect;
      let d = '';
      for (let z = z0 + 0.6; z < z1; z += 1.2) d += `M${round(x0 + 0.3)} ${round(z)}H${round(x1 - 0.3)}`;
      chart.append(svg('path', { d, class: 'floormap-stairs' }));
    }

    // 벽·유리벽·난간: 문이 난 곳은 비어 있다.
    for (const kind of ['rail', 'glass', 'wall'] as const) {
      let d = '';
      for (const wall of plan.walls) {
        if (wall.kind !== kind || wall.y0 !== y) continue;
        d += wall.line === 'z' ? `M${round(wall.from)} ${round(wall.at)}H${round(wall.to)}` : `M${round(wall.at)} ${round(wall.from)}V${round(wall.to)}`;
      }
      if (d) chart.append(svg('path', { d, class: `floormap-${kind}` }));
    }

    // 유물 자리
    for (const slot of plan.slots) {
      if (slot.position[1] !== y) continue;
      chart.append(svg('circle', { cx: round(slot.position[0]), cy: round(slot.position[2]), r: slot.display === 'large' ? 1.1 : 0.55, class: 'floormap-item' }));
    }

    // 엘리베이터와 출구
    for (const thing of plan.furniture) {
      if (thing.floor !== floor) continue;
      const [x, , z] = thing.position;
      if (thing.kind === 'elevator') {
        const lift = svg('g', { class: 'floormap-lift', transform: `translate(${round(x + 1.3)} ${round(z)})` });
        lift.append(svg('rect', { x: -1.1, y: -1.1, width: 2.2, height: 2.2 }), svg('path', { d: 'M0 -0.75L0.55 -0.15H-0.55ZM0 0.75L0.55 0.15H-0.55Z' }), svg('title', {}, t('엘리베이터', 'Elevator')));
        chart.append(lift);
      } else if (thing.kind === 'exit') {
        chart.append(
          svg('line', { x1: x - thing.size[0] / 2, y1: 0, x2: x + thing.size[0] / 2, y2: 0, class: 'floormap-exit', stroke: tint }),
          svg('text', { x, y: 3.1, class: 'floormap-exit-name' }, t('출구', 'Exit')),
        );
      }
    }

    for (const room of rooms) {
      if (room.kind === 'core' || !room.title || !nameFits(room.title, room.rect)) continue;
      chart.append(svg('text', { x: (room.rect[0] + room.rect[2]) / 2, y: (room.rect[1] + room.rect[3]) / 2 + NAME_SIZE * 0.36, class: 'floormap-name' }, room.title));
    }

    me = svg('g', { class: 'minimap-me' });
    // 거리 미니맵과 같은 표시를, 화면에서 같은 크기가 되도록 줄여 그린다.
    const mark = svg('g', { transform: `scale(${round(((view[2] - view[0]) / STREET_WIDTH) * 100) / 100})` });
    mark.append(svg('path', { class: 'minimap-view', d: 'M0 0L-16 -25.4A30 30 0 0 1 16 -25.4Z', fill: 'url(#floormap-cone)' }), svg('path', { class: 'minimap-arrow', d: 'M0 -7.5L5.4 5.6L0 2.8L-5.4 5.6Z' }));
    me.append(mark);
    chart.append(me);
  };

  /** 지금 있는 전시실을 밝히고 아래에 이름을 적는다. 계단처럼 이름 없는 곳에서는 앞의 것을 둔다 */
  const showRoom = () => {
    for (const [id, rect] of roomRects) rect.classList.toggle('is-here', id === roomId);
    const room = roomsHere().find((one) => one.id === roomId);
    if (!room) captionRoom.textContent = '';
    else captionRoom.textContent = room.artifactIds.length ? `${room.title} · ${itemCount(room.artifactIds.length)}` : room.title;
  };

  chart.addEventListener('click', (event) => {
    if (!plan) return;
    const [x, z] = pointOnMap(view, chart.getBoundingClientRect(), event.clientX, event.clientY);
    const room = roomsHere().find((one) => inRect(one.rect, x, z));
    if (room) options.onSpot(round(x), round(z), room.id);
  });

  return {
    element,
    setPlan(next) {
      element.hidden = !next;
      if (next === plan) return;
      plan = next;
      floor = -1;
      roomId = null;
      buildFloors();
      if (!next) chart.replaceChildren();
    },
    update(x, z, yaw, nextFloor, nextRoom) {
      if (!plan) return;
      if (nextFloor !== floor) {
        floor = nextFloor;
        roomId = null;
        draw();
        showFloor();
        showRoom();
      }
      // 계단실에 들어서도 방금 있던 전시실 표시는 그대로 둔다.
      if (nextRoom && nextRoom !== roomId && roomRects.has(nextRoom)) {
        roomId = nextRoom;
        showRoom();
      }
      const transform = `translate(${round(x)} ${round(z)}) rotate(${Math.round((-yaw * 180) / Math.PI)})`;
      if (transform !== shown) {
        shown = transform;
        me?.setAttribute('transform', transform);
      }
    },
  };
}
