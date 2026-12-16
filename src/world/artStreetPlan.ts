// 예술의 거리의 걷는 계획: 배치 수치에서 충돌 상자, 앉는 자리, 출발 자리를 낸다 (순수 계산).
//
// 이 장소만의 좌표계를 쓴다. 통로를 나서면 큰길 A 가 +x 로 뻗고 그 가운데가 z = 0, 땅 높이는 y = 0.
// 큰길 A 끝의 광장에서 큰길 B 가 남쪽(+z)으로 미술관 앞마당까지, 골목이 북쪽(-z)으로 뻗는다 (types.ts 의 "+z 남쪽"과 같다).
// 건물은 길을 따라 걸을 때의 왼쪽(l)·오른쪽(r)과 길을 따라 잰 거리 s0~s1 로 적는다. 광장과 앞마당의 건물은 변(edge)과 그 변을 따라 잰 좌표로 적는다.
// 배치 수치는 data/artstreet-layout.json 한 곳에 있고 Blender 스크립트(scripts/blender/)도 같은 파일을 읽는다.
import raw from '../../data/artstreet-layout.json';
import { buildGalleryRooms, type GalleryRoom } from './galleryPlan';
import { enterLabel, EXIT_TO_STREET, SIT_LABEL, streetText } from '../i18n/words';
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
  /** 표지의 글자: 갤러리의 이름(가상의 이름), 미술관 문 옆의 "입구"와 미술관의 이름 */
  signs: { text: string; x: number; y: number; z: number; face: [number, number] }[];
  /**
   * 작은 갤러리 셋. id 는 그림 목록(data/paintings.json)의 place 와 같다. name 은 가상의 이름이고 about 은 걸린 그림의 갈래다.
   * sign 은 이름을 쓰는 표지(signs 의 순서), door 는 구운 건물의 문 자리, face 는 문이 보는 쪽, wall 은 방의 벽 색이다.
   */
  galleries: { id: 'g1' | 'g2' | 'g3'; building: string; name: string; about: string; sign: number; door: Spot; face: [number, number]; wall: string }[];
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
  /** 작은 갤러리의 방(거리에서 멀리 떨어진 자리에 있고 문으로 드나든다) */
  galleries: GalleryRoom[];
  /** 미술관(회화관) 앞: 나왔을 때와 지도에서 골랐을 때 서는 곳 (문을 등진다) */
  museum: { front: { position: [number, number, number]; yaw: number } };
}

/** 미술관의 이름을 쓰는 큰 표지 */
export const MUSEUM_SIGN = '06 SALON · 회화관';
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

/** 그림을 거는 자리 하나: 구운 장면의 액자·화폭 앞에 사이트가 바탕지와 그림 면을 덧댄다 */
export interface PictureSlot {
  id: string;
  kind: 'window' | 'easel' | 'wall';
  /** 바탕지의 가운데 */
  position: [number, number, number];
  /** 그림이 보는 쪽 */
  face: [number, number];
  yaw: number;
  /** 바탕지의 크기(구운 습작을 꼭 덮는다) */
  width: number;
  height: number;
  /** 가로 그림에 맞춰 바탕을 넓힐 수 있는 폭. 액자는 width 와 같다(넓히지 못한다) */
  widest: number;
  /** "살펴보기" 를 쓸 수 있는 기준 자리와 거리 */
  reach: [number, number, number];
  radius: number;
}

/** 쇼윈도의 액자는 건물 앞면에서 이만큼(1.2 − inset) 안쪽에 선다. scripts/blender/artstreet.py 의 easel_and_frame 과 같은 수치다. */
const WINDOW_DEPTH = 1.2;
/** 금빛 테두리의 폭 */
const FRAME_BORDER = 0.09;
/** 액자 면에서 습작(0.02 + 둥근 면 0.004) 바로 앞 */
const WINDOW_LIFT = 0.027;
/** 길에 선 이젤의 화폭: 습작 0.58 × 0.76, 가운데 높이 1.15, 화폭 자리에서 습작(0.03 + 0.004) 바로 앞 */
/** 이젤에는 구운 화폭보다 넓은 가로 화폭을 덧대어 올릴 수 있다(widest). */
const EASEL = { width: 0.58, height: 0.76, widest: 0.95, centerY: 1.15, lift: 0.037 };

/** 그림을 거는 자리: 쇼윈도의 액자 셋과 길의 이젤 여섯 */
export function pictureSlots(layout: ArtStreetLayout): PictureSlot[] {
  const slots: PictureSlot[] = [];
  for (const one of layout.windows) {
    const building = layout.buildings.find((b) => b.id === one.building);
    if (!building) throw new Error(`쇼윈도의 건물 ${one.building} 이 없다`);
    const { a, b, out } = frontOf(layout, building);
    const span = building.s1 - building.s0;
    const t = ((one.s0 + one.s1) / 2 - building.s0) / span;
    const front = pair(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    const back = -(WINDOW_DEPTH - one.frame.inset) + WINDOW_LIFT;
    slots.push({
      id: `window-${one.building}`,
      kind: 'window',
      position: [front[0] + out[0] * back, one.frame.centerY, front[1] + out[1] * back],
      face: out,
      yaw: Math.atan2(out[0], out[1]),
      width: one.frame.width - FRAME_BORDER * 2,
      height: one.frame.height - FRAME_BORDER * 2,
      widest: one.frame.width - FRAME_BORDER * 2,
      reach: [front[0], 1.5, front[1]],
      radius: 3,
    });
  }
  layout.easels.forEach((one, index) => {
    slots.push({
      id: `easel-${index}`,
      kind: 'easel',
      position: [one.x + one.face[0] * EASEL.lift, EASEL.centerY, one.z + one.face[1] * EASEL.lift],
      face: one.face,
      yaw: Math.atan2(one.face[0], one.face[1]),
      width: EASEL.width,
      height: EASEL.height,
      widest: EASEL.widest,
      reach: [one.x + one.face[0] * 0.5, 1.5, one.z + one.face[1] * 0.5],
      radius: 2.4,
    });
  });
  return slots;
}

/**
 * 자리마다 그림을 하나씩 나눈다. 자리와 그림을 비율 순으로 세워, 비율 차이의 합이 가장 작게 짝짓는다
 * (세로 액자에는 가장 덜 넓적한 그림이, 넓은 액자에는 가장 넓적한 그림이 간다).
 * 비율이 같으면 앞선 자리, id 가 앞선 그림이 먼저이므로 같은 입력이면 늘 같은 결과다. 자리나 그림이 모자라면 있는 만큼만 건다.
 */
export function assignPictures<T extends { id: string; pixels: [number, number] }>(slots: PictureSlot[], pictures: T[]): { slot: PictureSlot; picture: T }[] {
  const s = slots.map((slot, order) => ({ slot, order, shape: Math.log(slot.widest / slot.height) })).sort((a, b) => a.shape - b.shape || a.order - b.order);
  const p = pictures.map((picture) => ({ picture, shape: Math.log(picture.pixels[0] / picture.pixels[1]) })).sort((a, b) => a.shape - b.shape || (a.picture.id < b.picture.id ? -1 : a.picture.id > b.picture.id ? 1 : 0));
  // 적은 쪽(few)의 모두를 많은 쪽(many)에 순서를 지켜 짝짓는다: cost[i][j] = few 의 앞 i 개를 many 의 앞 j 개 안에 짝지은 가장 작은 합
  const swap = p.length > s.length;
  const few: { shape: number }[] = swap ? s : p;
  const many: { shape: number }[] = swap ? p : s;
  const cost = Array.from({ length: few.length + 1 }, (_, i) => Array.from({ length: many.length + 1 }, () => (i === 0 ? 0 : Infinity)));
  for (let i = 1; i <= few.length; i++)
    for (let j = i; j <= many.length; j++) cost[i][j] = Math.min(cost[i][j - 1], cost[i - 1][j - 1] + Math.abs(few[i - 1].shape - many[j - 1].shape));
  const pairs: [number, number][] = [];
  for (let i = few.length, j = many.length; i > 0; j--) {
    if (cost[i][j] === cost[i][j - 1]) continue;
    pairs.push([i - 1, j - 1]);
    i--;
  }
  return pairs
    .map(([f, m]) => ({ slot: s[swap ? f : m], picture: p[swap ? m : f].picture }))
    .sort((a, b) => a.slot.order - b.slot.order)
    .map(({ slot, picture }) => ({ slot: slot.slot, picture }));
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
    label: SIT_LABEL,
    seat: { position: [seat.x, 0, seat.z], yaw: yawToward(seat.face[0], seat.face[1]) },
  }));

  // 작은 갤러리: 방은 거리에서 멀리 떨어진 자리에 있어 벽만 더하면 된다. 문으로만 드나든다.
  const galleries = buildGalleryRooms(layout);
  for (const room of galleries) {
    colliders.push(...room.colliders);
    interactables.push(
      { id: `artstreet-gallery-${room.id}`, kind: 'gallery', position: room.door.position, radius: room.door.radius, label: enterLabel(streetText(room.name)), gallery: room.id },
      { id: `artstreet-leave-${room.id}`, kind: 'leave', position: room.exit.position, radius: room.exit.radius, label: EXIT_TO_STREET, gallery: room.id },
      { id: `artstreet-gallery-seat-${room.id}`, kind: 'bench', position: [room.bench.position[0], 0.6, room.bench.position[2]], radius: 1.4, label: SIT_LABEL, seat: room.bench },
    );
  }

  // 미술관(회화관)의 문: 가운데 두 기둥 사이, 건물 앞면 바로 앞. 실내는 따로 짓고 문으로만 드나든다.
  const doorX = (layout.portico.columns[1] + layout.portico.columns[2]) / 2;
  const frontZ = layout.forecourt[3];
  interactables.push({ id: 'artstreet-museum', kind: 'enter', position: [doorX, 1.4, frontZ - 0.5], radius: 2.6, label: enterLabel('06 SALON'), museum: 'salon' });

  return {
    layout,
    galleries,
    museum: { front: { position: [doorX, 0, frontZ - 4.5], yaw: yawToward(0, -1) } },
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
      width: sign.text === MUSEUM_SIGN ? 3.6 : 0.9,
      height: sign.text === MUSEUM_SIGN ? 0.56 : 0.34,
    })),
    footprints,
  };
}
