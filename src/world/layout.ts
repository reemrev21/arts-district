// 건물의 치수와 전시대 배치를 계산한다. three.js 에 의존하지 않는 순수 계산.
//
// 좌표: 건물 중심이 원점, +x 동쪽, +z 남쪽(입구), y 위. 층 바닥은 y = (층 - 1) * FLOOR_HEIGHT.
// 각 층은 가운데 아트리움과 그것을 둘러싼 4개 날개(북·남: 72×24m, 동·서: 24×24m)로 이뤄진다.
// 위층의 아트리움은 가운데(±INNER)가 뚫려 있고 가장자리 3m 는 발코니 겸 계단 자리다.
import type { FloorNo } from '../data/types';

export const FLOOR_HEIGHT = 9;
export const FOOTPRINT = 72;
export const ATRIUM = 24;
export const PEDESTAL_SPACING = 4;
export const FLOOR_COUNT = 5;

export const HALF = FOOTPRINT / 2;
/** 아트리움 반폭 */
export const A = ATRIUM / 2;
/** 위층에서 뚫려 있는 가운데 공간의 반폭 */
export const INNER = 9;
export const PEDESTAL_SIZE = 1.5;
export const PEDESTAL_HEIGHT = 1;
/** 날개 사이 벽의 출입구 (|x| 기준 중심과 폭) */
export const DOOR_CENTER = 26;
export const DOOR_WIDTH = 3;
export const RAIL_HEIGHT = 1.1;
export const COLUMN_RADIUS = 0.6;
/** 걸어서 올라설 수 있는 턱 높이 */
const STEP_UP = 0.6;
const WALL_MARGIN = 3;

export const FLOOR_NAMES: Record<FloorNo, string> = {
  1: '한국 국가유산',
  2: '미국의 역사',
  3: '세계의 예술',
  4: '자연사',
  5: '우주와 과학',
};

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}
export interface Slot {
  artifactId: string;
  /** 전시대 바닥 중심 */
  position: [number, number, number];
  roomId: string;
}
export interface Room {
  id: string;
  floor: FloorNo;
  /** 이 전시실에 든 room 키들 (' · ' 로 이음). 비어 있으면 '' */
  label: string;
  bounds: Box;
  slots: Slot[];
}
export interface Layout {
  rooms: Room[];
  colliders: Box[];
}

export type WingKey = 'N' | 'S' | 'E' | 'W';
export interface Wing {
  key: WingKey;
  name: string;
  /** [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  /** 이 점에서 가까운 자리부터 채운다 */
  anchor: [number, number];
}

export const WINGS: Wing[] = [
  { key: 'N', name: '북관', rect: [-HALF, -HALF, HALF, -A], anchor: [0, -A] },
  { key: 'S', name: '남관', rect: [-HALF, A, HALF, HALF], anchor: [0, A] },
  { key: 'E', name: '동관', rect: [A, -A, HALF, A], anchor: [A, 0] },
  { key: 'W', name: '서관', rect: [-HALF, -A, -A, A], anchor: [-A, 0] },
];

export interface Stair {
  /** 출발 층 */
  from: FloorNo;
  baseY: number;
  /** 계단이 놓인 띠의 z 범위 */
  z0: number;
  z1: number;
  /** 아래 끝과 위 끝의 x */
  xBottom: number;
  xTop: number;
}

/** 홀수 층에서 올라가는 계단은 아트리움 북쪽 가장자리(서→동), 짝수 층은 남쪽 가장자리(동→서). */
export const STAIRS: Stair[] = [1, 2, 3, 4].map((from) => {
  const north = from % 2 === 1;
  return {
    from: from as FloorNo,
    baseY: (from - 1) * FLOOR_HEIGHT,
    z0: north ? -A : INNER,
    z1: north ? -INNER : A,
    xBottom: north ? -INNER : INNER,
    xTop: north ? INNER : -INNER,
  };
});

/** 아트리움 둘레의 기둥 위치 [x, z] */
export const COLUMNS: [number, number][] = (() => {
  const points: [number, number][] = [];
  for (let v = -A; v <= A; v += 6) {
    points.push([v, -A], [v, A]);
    if (Math.abs(v) < A) points.push([-A, v], [A, v]);
  }
  return points;
})();

const floorY = (floor: number) => (floor - 1) * FLOOR_HEIGHT;
const inStairStrip = (stair: Stair, x: number, z: number) => z >= stair.z0 && z <= stair.z1 && Math.abs(x) <= INNER;

function stairHeight(stair: Stair, x: number): number {
  const t = (x - stair.xBottom) / (stair.xTop - stair.xBottom);
  return stair.baseY + FLOOR_HEIGHT * Math.min(1, Math.max(0, t));
}

/** 그 층의 (x, z) 에 바닥판이 있는가 */
function slabAt(floor: number, x: number, z: number): boolean {
  if (Math.abs(x) > HALF || Math.abs(z) > HALF) return false;
  if (floor === 1) return true;
  if (Math.abs(x) < INNER && Math.abs(z) < INNER) return false;
  // 아래층에서 올라오는 계단 위는 뚫려 있다.
  const arriving = STAIRS[floor - 2];
  if (Math.abs(x) < INNER && z >= arriving.z0 && z <= arriving.z1) return false;
  return true;
}

/** 층 선택으로 옮겨 갈 때 서는 자리: 남관 가운데 통로에서 아트리움(북쪽)을 바라본다. */
export function arrivalPoint(floor: FloorNo): { position: [number, number, number]; yaw: number } {
  return { position: [0, floorY(floor), HALF - 7], yaw: 0 };
}

/** 발 높이 y 에서 (x, z) 로 갔을 때 설 수 있는 바닥 높이. 계단은 매끄러운 경사로 취급한다. */
export function groundHeightAt(x: number, z: number, y: number): number {
  const limit = y + STEP_UP;
  let best = 0;
  for (let floor = 2; floor <= FLOOR_COUNT; floor++) {
    const level = floorY(floor);
    if (level <= limit && level > best && slabAt(floor, x, z)) best = level;
  }
  for (const stair of STAIRS) {
    if (!inStairStrip(stair, x, z)) continue;
    const height = stairHeight(stair, x);
    if (height <= limit && height > best) best = height;
  }
  return best;
}

/** 한 날개의 전시대 자리 [x, z]. 가운데 통로를 비우고, 기준점에서 가까운 순서로 돌려준다. */
function wingSlots(wing: Wing): [number, number][] {
  const [minX, minZ, maxX, maxZ] = wing.rect;
  const points: [number, number][] = [];
  const horizontal = wing.key === 'N' || wing.key === 'S';
  for (let x = Math.ceil((minX + WALL_MARGIN) / PEDESTAL_SPACING) * PEDESTAL_SPACING; x <= maxX - WALL_MARGIN; x += PEDESTAL_SPACING) {
    for (let z = Math.ceil((minZ + WALL_MARGIN) / PEDESTAL_SPACING) * PEDESTAL_SPACING; z <= maxZ - WALL_MARGIN; z += PEDESTAL_SPACING) {
      if (Math.max(Math.abs(x), Math.abs(z)) < A + PEDESTAL_SPACING) continue; // 아트리움 가장자리와 띄운다
      if (horizontal ? x === 0 : z === 0) continue; // 가운데 통로
      points.push([x, z]);
    }
  }
  const distance = ([x, z]: [number, number]) => Math.hypot(x - wing.anchor[0], z - wing.anchor[1]);
  return points.sort((a, b) => distance(a) - distance(b) || a[0] - b[0] || a[1] - b[1]);
}

const box = (minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): Box => ({
  min: [minX, minY, minZ],
  max: [maxX, maxY, maxZ],
});

/** 유물과 무관한 건물 자체의 충돌 상자 */
function staticColliders(): Box[] {
  const top = FLOOR_COUNT * FLOOR_HEIGHT;
  const out: Box[] = [
    box(-HALF - 1, 0, -HALF - 1, HALF + 1, top, -HALF),
    box(-HALF - 1, 0, HALF, HALF + 1, top, HALF + 1),
    box(-HALF - 1, 0, -HALF, -HALF, top, HALF),
    box(HALF, 0, -HALF, HALF + 1, top, HALF),
  ];
  // 날개 사이 벽 (출입구 제외)
  const doorMin = DOOR_CENTER - DOOR_WIDTH / 2;
  const doorMax = DOOR_CENTER + DOOR_WIDTH / 2;
  for (const z of [-A, A]) {
    for (const side of [-1, 1]) {
      for (const [from, to] of [
        [A, doorMin],
        [doorMax, HALF],
      ]) {
        out.push(box(Math.min(side * from, side * to), 0, z - 0.3, Math.max(side * from, side * to), top, z + 0.3));
      }
    }
  }
  for (const [x, z] of COLUMNS) out.push(box(x - COLUMN_RADIUS, 0, z - COLUMN_RADIUS, x + COLUMN_RADIUS, top, z + COLUMN_RADIUS));

  for (const stair of STAIRS) {
    const upper = stair.baseY + FLOOR_HEIGHT;
    // 양옆 벽: 아래층에서는 계단 옆면, 위층에서는 뚫린 자리의 난간
    out.push(box(-INNER, stair.baseY, stair.z0, INNER, upper + RAIL_HEIGHT, stair.z0 + 0.2));
    out.push(box(-INNER, stair.baseY, stair.z1 - 0.2, INNER, upper + RAIL_HEIGHT, stair.z1));
    // 높은 쪽 끝의 뒷면 (계단 밑으로 못 들어가게)
    const back = stair.xTop > 0 ? stair.xTop - 0.2 : stair.xTop;
    out.push(box(back, stair.baseY, stair.z0, back + 0.2, upper - 0.6, stair.z1));
    // 위층에서 뚫린 자리의 낮은 쪽 끝 난간
    const low = stair.xBottom > 0 ? stair.xBottom : stair.xBottom - 0.2;
    out.push(box(low, upper, stair.z0, low + 0.2, upper + RAIL_HEIGHT, stair.z1));
  }

  // 위층 가운데 뚫린 공간의 난간
  for (let floor = 2; floor <= FLOOR_COUNT; floor++) {
    const y = floorY(floor);
    out.push(box(-INNER - 0.1, y, -INNER, -INNER + 0.1, y + RAIL_HEIGHT, INNER));
    out.push(box(INNER - 0.1, y, -INNER, INNER + 0.1, y + RAIL_HEIGHT, INNER));
    for (const z of [-INNER, INNER]) {
      const used = STAIRS.some((stair) => (stair.from === floor || stair.from === floor - 1) && (z < 0 ? stair.z0 < 0 : stair.z0 > 0));
      if (!used) out.push(box(-INNER, y, z - 0.1, INNER, y + RAIL_HEIGHT, z + 0.1));
    }
  }
  return out;
}

export function buildLayout(items: { id: string; floor: FloorNo; room: string }[]): Layout {
  const rooms: Room[] = [];
  const colliders = staticColliders();

  for (let floor = 1; floor <= FLOOR_COUNT; floor++) {
    const y = floorY(floor);
    const wings = WINGS.map((wing) => {
      const points = wingSlots(wing);
      const room: Room = {
        id: `f${floor}-${wing.key}`,
        floor: floor as FloorNo,
        label: '',
        bounds: box(wing.rect[0], y, wing.rect[1], wing.rect[2], y + FLOOR_HEIGHT, wing.rect[3]),
        slots: [],
      };
      return { room, free: points, capacity: points.length, keys: [] as string[] };
    });

    const groups = new Map<string, string[]>();
    for (const item of items) {
      if (item.floor !== floor) continue;
      if (!groups.has(item.room)) groups.set(item.room, []);
      groups.get(item.room)!.push(item.id);
    }
    const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    const overflow: string[] = [];

    const place = (wing: (typeof wings)[number], key: string, ids: string[]) => {
      if (!ids.length) return;
      if (!wing.keys.includes(key)) wing.keys.push(key);
      for (const id of ids) {
        const [x, z] = wing.free.shift()!;
        wing.room.slots.push({ artifactId: id, position: [x, y, z], roomId: wing.room.id });
        colliders.push(box(x - PEDESTAL_SIZE / 2, y, z - PEDESTAL_SIZE / 2, x + PEDESTAL_SIZE / 2, y + 2.6, z + PEDESTAL_SIZE / 2));
      }
    };

    for (const [key, ids] of ordered) {
      // 통째로 들어가는 날개 중 가장 덜 찬 곳에 넣는다.
      const fits = wings
        .filter((wing) => wing.free.length >= ids.length)
        .sort((a, b) => (a.capacity - a.free.length) / a.capacity - (b.capacity - b.free.length) / b.capacity);
      if (fits.length) {
        place(fits[0], key, ids);
        continue;
      }
      // 안 들어가면 빈자리가 많은 날개부터 나눠 넣는다.
      const rest = [...ids];
      for (const wing of [...wings].sort((a, b) => b.free.length - a.free.length)) {
        place(wing, key, rest.splice(0, wing.free.length));
      }
      overflow.push(...rest);
    }
    if (overflow.length) {
      console.warn(`${floor}층 정원 초과로 배치하지 못한 유물 ${overflow.length}건: ${overflow.join(', ')}`);
    }
    for (const wing of wings) {
      wing.room.label = wing.keys.join(' · ');
      rooms.push(wing.room);
    }
  }
  return { rooms, colliders };
}

/** 플레이어가 있는 층에서, 수평 거리 radius 안에 있는 전시실 id */
export function roomsNear(layout: Layout, pos: [number, number, number], radius: number): string[] {
  const floor = Math.min(FLOOR_COUNT, Math.max(1, Math.round(pos[1] / FLOOR_HEIGHT) + 1));
  return layout.rooms
    .filter((room) => {
      if (room.floor !== floor) return false;
      const dx = Math.max(room.bounds.min[0] - pos[0], 0, pos[0] - room.bounds.max[0]);
      const dz = Math.max(room.bounds.min[2] - pos[2], 0, pos[2] - room.bounds.max[2]);
      return Math.hypot(dx, dz) <= radius;
    })
    .map((room) => room.id);
}
