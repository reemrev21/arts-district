// 예술의 거리의 걷는 계획: 배치 수치에서 충돌 상자, 앉는 자리, 출발 자리를 낸다 (순수 계산).
//
// 이 장소만의 좌표계를 쓴다. 통로를 나서면 큰길 A 가 +x 로 뻗고 그 가운데가 z = 0, 땅 높이는 y = 0.
// 큰길 A 끝의 광장에서 큰길 B 가 남쪽(+z)으로 미술관 앞마당까지, 골목이 북쪽(-z)으로 뻗는다 (types.ts 의 "+z 남쪽"과 같다).
// 건물은 길을 따라 걸을 때의 왼쪽(l)·오른쪽(r)과 길을 따라 잰 거리 s0~s1 로 적는다. 광장과 앞마당의 건물은 변(edge)과 그 변을 따라 잰 좌표로 적는다.
// 배치 수치는 data/artstreet-layout.json 한 곳에 있고 Blender 스크립트(scripts/blender/)도 같은 파일을 읽는다.
import raw from '../../data/artstreet-layout.json';
import { box, subtractRect, yawToward, type Box, type Interactable, type Rect, type Walkable } from './types';

export type Zone = 'a1' | 'a2' | 'sq' | 'b';
export interface Street {
  id: 'main-a' | 'main-b' | 'alley';
  origin: [number, number];
  dir: [number, number];
  length: number;
  /** 길 가운데에서 건물선까지(보도 포함) */
  half: number;
  /** 그 안쪽 보도의 너비 */
  kerb: number;
}
export interface Building {
  id: string;
  street: Street['id'] | 'square' | 'forecourt';
  /** 길의 방향으로 걸을 때 왼쪽·오른쪽 */
  side: 'l' | 'r';
  /** 광장·앞마당의 건물이 선 변. 이때 s0, s1 은 그 변을 따라 잰 거리 좌표(북·남 변은 x, 동·서 변은 z)다 */
  edge?: 'n' | 'e' | 's' | 'w';
  s0: number;
  s1: number;
  /** 건물선에서 뒤로 물러난 거리(통로의 문은 음수: 길 쪽으로 나온다) */
  setback: number;
  depth: number;
  floors: number;
  floorHeight: number;
  roof: 'mansard' | 'gable' | 'flat';
  wall: string;
  role?: 'cafe' | 'gallery' | 'museum' | 'gate';
  zone: Zone;
}
export interface Spot {
  x: number;
  z: number;
}
export interface Lamp extends Spot {
  id: string;
  height: number;
}
export interface ShopWindow {
  building: string;
  s0: number;
  s1: number;
  sill: number;
  top: number;
  /** 진열 공간에 걸린 액자. inset 은 뒷벽에서 앞으로 나온 거리 */
  frame: { width: number; height: number; centerY: number; inset: number };
}
export interface ArtStreetLayout {
  /** 박물관 지구에서 들어오는 통로. swapX 는 장소가 바뀌는 면 */
  passage: { x0: number; x1: number; half: number; height: number; swapX: number };
  streets: Street[];
  square: { rect: Rect; fountain: Spot & { r: number } };
  forecourt: Rect;
  buildings: Building[];
  lamps: Lamp[];
  windows: ShopWindow[];
  /** 길을 가로질러 건 줄조명: 왼쪽 건물의 l 에서 오른쪽 건물의 r 로(길을 따라 잰 거리), 양 끝의 높이는 height */
  strings: { street: Street['id']; l: number; r: number; height: number }[];
  /** 탁자(가운데 자리). 의자는 x 로 양옆에 놓인다 */
  tables: Spot[];
  /** 앉을 수 있는 의자와 바라보는 쪽 */
  seats: (Spot & { face: [number, number] })[];
  /** 화분. kind 가 없으면 돌 화분 */
  planters: (Spot & { kind?: string; plant?: string })[];
  /** 길에 세운 화가의 이젤. face 는 화면이 보는 쪽 */
  easels: (Spot & { face: [number, number] })[];
  /** 전시를 알리는 세움 안내판(글자 없음) */
  boards: Spot[];
  trees: (Spot & { height: number; crown: number })[];
  climbers: { building: string; s: number; direction: number; kind: string }[];
  /** 골목 끝, 음악이 나는 자리 */
  music: Spot;
  /** 길에 놓은 큰 소품: 벽에 기대 세운 자전거(길을 따라 놓임), 빈 종이가 붙은 광고 기둥, 꽃수레(손잡이가 서쪽) */
  extras: { bicycle: Spot; posterColumn: Spot; flowerCart: Spot };
  /** 미술관 문 앞의 기둥 넷(x 자리)과 기둥이 선 줄(z) */
  portico: { columns: number[]; z: number };
  signs: { text: '준비 중' | '06 SALON · 회화관'; x: number; y: number; z: number; face: [number, number] }[];
}
export interface SignBoard {
  text: ArtStreetLayout['signs'][number]['text'];
  position: [number, number, number];
  yaw: number;
  width: number;
  height: number;
}
export interface ArtStreetPlan {
  layout: ArtStreetLayout;
  walkable: Walkable;
  interactables: Interactable[];
  /** 통로를 걸어 들어왔을 때 서는 곳 */
  spawn: { position: [number, number, number]; yaw: number };
  /** 안내 바로 왔을 때 서는 곳 */
  arrival: { position: [number, number, number]; yaw: number };
  /** 지도에 그릴 걷는 바닥 */
  floors: Rect[];
  /** 표지의 글자를 쓰는 판(layout.signs 와 같은 순서). 판의 앞(+z)을 yaw 만큼 돌려 세운다. */
  signBoards: SignBoard[];
  /** 건물이 차지한 자리(layout.buildings 와 같은 순서) */
  footprints: Rect[];
}

const LAMP_SIZE = 0.4;
/** 탁자와 양옆 의자를 한 상자로 막는다: x 로 ±0.85, z 로 ±0.4 */
const TABLE_REACH = { x: 0.85, z: 0.4, height: 0.9 };
const PLANTER_SIZE = 0.6;
/** 이젤과 세움 안내판 */
const STAND_SIZE = 0.9;
const TREE_SIZE = 0.5;
/** 미술관 문 앞의 돌기둥 */
const COLUMN_SIZE = 1.0;
/** 골목 끝에 놓인 악기와 의자 */
const MUSIC_REACH = { x: 1.2, z: 1.2 };
/** 걷는 바닥 바깥을 이만큼 두르고 막는다 */
const RIM = 12;

/** -0 을 0 으로 */
const pair = (x: number, z: number): [number, number] => [x + 0, z + 0];

/** 건물 앞면의 두 끝과 길 쪽을 보는 방향(거리 좌표) */
export function frontOf(layout: ArtStreetLayout, building: Building): { a: [number, number]; b: [number, number]; out: [number, number] } {
  if (building.street === 'square' || building.street === 'forecourt') {
    const [x0, z0, x1, z1] = building.street === 'square' ? layout.square.rect : layout.forecourt;
    const { s0, s1, setback } = building;
    switch (building.edge) {
      case 'n':
        return { a: pair(s0, z0 - setback), b: pair(s1, z0 - setback), out: [0, 1] };
      case 's':
        return { a: pair(s0, z1 + setback), b: pair(s1, z1 + setback), out: [0, -1] };
      case 'e':
        return { a: pair(x1 + setback, s0), b: pair(x1 + setback, s1), out: [-1, 0] };
      case 'w':
        return { a: pair(x0 - setback, s0), b: pair(x0 - setback, s1), out: [1, 0] };
      default:
        throw new Error(`${building.id}: 광장·앞마당의 건물에는 edge 가 있어야 한다`);
    }
  }
  const street = layout.streets.find((one) => one.id === building.street);
  if (!street) throw new Error(`${building.id}: 길 ${building.street} 이 없다`);
  const [dx, dz] = street.dir;
  // 길의 방향으로 걸을 때 왼쪽: +x 로 걸으면 -z(북쪽)
  const sign = building.side === 'l' ? 1 : -1;
  const side: [number, number] = [dz * sign, -dx * sign];
  const reach = street.half + building.setback;
  const at = (s: number) => pair(street.origin[0] + dx * s + side[0] * reach, street.origin[1] + dz * s + side[1] * reach);
  return { a: at(building.s0), b: at(building.s1), out: pair(-side[0], -side[1]) };
}

const footprintOf = (layout: ArtStreetLayout, building: Building): Rect => {
  const { a, b, out } = frontOf(layout, building);
  const xs = [a[0], b[0], a[0] - out[0] * building.depth, b[0] - out[0] * building.depth];
  const zs = [a[1], b[1], a[1] - out[1] * building.depth, b[1] - out[1] * building.depth];
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
};

/** 길 한 줄의 걷는 바닥: 가장 많이 물러난 건물 앞까지 */
const floorOf = (layout: ArtStreetLayout, street: Street): Rect => {
  const setback = Math.max(0, ...layout.buildings.filter((one) => one.street === street.id).map((one) => one.setback));
  const reach = street.half + setback;
  const end = [street.origin[0] + street.dir[0] * street.length, street.origin[1] + street.dir[1] * street.length];
  const wide = [Math.abs(street.dir[1]) * reach, Math.abs(street.dir[0]) * reach];
  return [Math.min(street.origin[0], end[0]) - wide[0], Math.min(street.origin[1], end[1]) - wide[1], Math.max(street.origin[0], end[0]) + wide[0], Math.max(street.origin[1], end[1]) + wide[1]];
};

const square = (spot: Spot, size: number, height: number): Box => box(spot.x - size / 2, 0, spot.z - size / 2, spot.x + size / 2, height, spot.z + size / 2);

export function buildArtStreetPlan(layout: ArtStreetLayout = raw as unknown as ArtStreetLayout): ArtStreetPlan {
  const { passage } = layout;
  const street = (id: Street['id']) => layout.streets.find((one) => one.id === id)!;
  const floors: Rect[] = [
    [passage.x0, -passage.half, passage.x1, passage.half],
    floorOf(layout, street('main-a')),
    layout.square.rect,
    floorOf(layout, street('main-b')),
    layout.forecourt,
    floorOf(layout, street('alley')),
  ];
  const footprints = layout.buildings.map((one) => footprintOf(layout, one));
  const colliders: Box[] = [];

  // 걷는 바닥의 바깥: 전체를 두른 사각형에서 바닥을 하나씩 빼고 남은 곳을 모두 막는다.
  let outside: Rect[] = [[Math.min(...floors.map((one) => one[0])) - RIM, Math.min(...floors.map((one) => one[1])) - RIM, Math.max(...floors.map((one) => one[2])) + RIM, Math.max(...floors.map((one) => one[3])) + RIM]];
  for (const floor of floors) outside = outside.flatMap((one) => subtractRect(one, floor));
  for (const [x0, z0, x1, z1] of outside) colliders.push(box(x0, 0, z0, x1, 30, z1));

  layout.buildings.forEach((one, index) => {
    const [x0, z0, x1, z1] = footprints[index];
    colliders.push(box(x0, 0, z0, x1, one.floors * one.floorHeight, z1));
  });
  const { fountain } = layout.square;
  colliders.push(square(fountain, fountain.r * 2, 1.2));
  for (const lamp of layout.lamps) colliders.push(square(lamp, LAMP_SIZE, lamp.height));
  for (const t of layout.tables) colliders.push(box(t.x - TABLE_REACH.x, 0, t.z - TABLE_REACH.z, t.x + TABLE_REACH.x, TABLE_REACH.height, t.z + TABLE_REACH.z));
  for (const one of layout.planters) colliders.push(square(one, PLANTER_SIZE, 1));
  for (const one of [...layout.easels, ...layout.boards]) colliders.push(square(one, STAND_SIZE, 1.8));
  for (const one of layout.trees) colliders.push(square(one, TREE_SIZE, one.height));
  colliders.push(box(layout.music.x - MUSIC_REACH.x, 0, layout.music.z - MUSIC_REACH.z, layout.music.x + MUSIC_REACH.x, 1.4, layout.music.z + MUSIC_REACH.z));

  const { bicycle, posterColumn, flowerCart } = layout.extras;
  colliders.push(box(bicycle.x - 0.9, 0, bicycle.z - 0.3, bicycle.x + 0.9, 1.1, bicycle.z + 0.3));
  colliders.push(square(posterColumn, 1.3, 3.8));
  colliders.push(box(flowerCart.x - 1.4, 0, flowerCart.z - 0.55, flowerCart.x + 0.9, 1.3, flowerCart.z + 0.55));
  for (const x of layout.portico.columns) colliders.push(square({ x, z: layout.portico.z }, COLUMN_SIZE, 8.5));

  const interactables: Interactable[] = layout.seats.map((seat, index) => ({
    id: `artstreet-seat-${index}`,
    kind: 'bench',
    position: [seat.x, 0.6, seat.z],
    radius: 1.6,
    label: '앉기',
    seat: { position: [seat.x, 0, seat.z], yaw: yawToward(seat.face[0], seat.face[1]) },
  }));

  return {
    layout,
    walkable: { colliders, groundHeightAt: () => 0 },
    interactables,
    spawn: { position: [passage.swapX + 0.5, 0, 0], yaw: yawToward(1, 0) },
    arrival: { position: [2, 0, 0], yaw: yawToward(1, 0) },
    floors,
    // 굽는 스크립트(sign_plates)가 만든 바탕판과 같은 크기다. 바탕판의 앞면은 표지 자리에서 6mm 뒤에 있다.
    signBoards: layout.signs.map((sign) => ({
      text: sign.text,
      position: [sign.x - sign.face[0] * 0.004, sign.y, sign.z - sign.face[1] * 0.004],
      yaw: Math.atan2(sign.face[0], sign.face[1]),
      width: sign.text === '준비 중' ? 0.9 : 3.6,
      height: sign.text === '준비 중' ? 0.34 : 0.56,
    })),
    footprints,
  };
}
