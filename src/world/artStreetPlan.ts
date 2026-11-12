// 예술의 거리 시험 토막의 걷는 계획: 배치 수치에서 충돌 상자와 출발 자리를 낸다 (순수 계산).
//
// 이 장소만의 좌표계를 쓴다. 길은 +x 로 뻗고 길 가운데가 z = 0, 땅 높이는 y = 0.
// 북쪽(n) 건물은 -z 쪽, 남쪽(s) 건물은 +z 쪽에 선다 (types.ts 의 "+z 남쪽"과 같다).
// 배치 수치는 data/artstreet-layout.json 한 곳에 있고 Blender 스크립트(scripts/blender/artstreet_slice.py)도 같은 파일을 읽는다.
import raw from '../../data/artstreet-layout.json';
import { box, yawToward, type Box, type Interactable, type Walkable } from './types';

export interface Building {
  id: string;
  side: 'n' | 's';
  x0: number;
  x1: number;
  /** 건물선에서 뒤로 물러난 거리 */
  setback: number;
  depth: number;
  floors: number;
  floorHeight: number;
  roof: 'mansard' | 'gable' | 'flat';
}
export interface Lamp {
  id: string;
  x: number;
  z: number;
  height: number;
}
export interface ShopWindow {
  building: string;
  x0: number;
  x1: number;
  sill: number;
  top: number;
  /** 진열 공간에 걸린 액자. inset 은 뒷벽에서 앞으로 나온 거리 */
  frame: { width: number; height: number; centerY: number; inset: number };
}
export interface ArtStreetLayout {
  /** half: 길 가운데에서 건물선까지(보도 포함). kerb: 그 안쪽 보도의 너비 */
  ground: { x0: number; x1: number; half: number; kerb: number };
  buildings: Building[];
  lamps: Lamp[];
  window: ShopWindow;
  /** 길을 가로질러 건 줄조명: 북쪽 건물의 xn 에서 남쪽 건물의 xs 로, 양 끝의 높이는 height */
  strings?: { xn: number; xs: number; height: number }[];
  /** 보도의 카페 테이블(가운데 자리). 의자는 x 로 양옆에 놓인다 */
  tables?: { x: number; z: number }[];
  /** 화분. kind 가 pot 이면 작은 토분, 없으면 돌 화분 */
  planters?: { x: number; z: number; kind?: string; plant?: string }[];
  /** 길에 세운 화가의 이젤. faces 는 화면이 보는 쪽(-1 = 북, 1 = 남) */
  easels?: { x: number; z: number; faces: number }[];
  /** 전시를 알리는 세움 안내판(글자 없음) */
  boards?: { x: number; z: number }[];
}
export interface ArtStreetPlan {
  layout: ArtStreetLayout;
  walkable: Walkable;
  interactables: Interactable[];
  spawn: { position: [number, number, number]; yaw: number };
}

/** 걷는 사람(반지름 0.4m)이 토막 끝에서 멈추는 자리: x0 + 0.5, x1 - 0.5 */
const END_MARGIN = 0.1;
const LAMP_SIZE = 0.4;
/** 테이블과 양옆 의자를 한 상자로 막는다: x 로 ±0.85, z 로 ±0.4 */
const TABLE_REACH = { x: 0.85, z: 0.4, height: 0.9 };
const PLANTER_SIZE = 0.6;
/** 이젤과 세움 안내판 */
const STAND_SIZE = 0.8;

/** 건물 앞면의 z */
export const frontZ = (layout: ArtStreetLayout, building: Building): number =>
  (building.side === 'n' ? -1 : 1) * (layout.ground.half + building.setback);

export function buildArtStreetPlan(layout: ArtStreetLayout = raw as ArtStreetLayout): ArtStreetPlan {
  const { ground } = layout;
  const colliders: Box[] = [];
  let reach = ground.half;
  for (const b of layout.buildings) {
    const front = frontZ(layout, b);
    const back = front + (b.side === 'n' ? -1 : 1) * b.depth;
    colliders.push(box(b.x0, 0, front, b.x1, b.floors * b.floorHeight, back));
    reach = Math.max(reach, Math.abs(back));
  }
  for (const lamp of layout.lamps) {
    const h = LAMP_SIZE / 2;
    colliders.push(box(lamp.x - h, 0, lamp.z - h, lamp.x + h, lamp.height, lamp.z + h));
  }
  for (const t of layout.tables ?? []) {
    colliders.push(box(t.x - TABLE_REACH.x, 0, t.z - TABLE_REACH.z, t.x + TABLE_REACH.x, TABLE_REACH.height, t.z + TABLE_REACH.z));
  }
  for (const p of layout.planters ?? []) {
    const h = PLANTER_SIZE / 2;
    colliders.push(box(p.x - h, 0, p.z - h, p.x + h, 1, p.z + h));
  }
  for (const one of [...(layout.easels ?? []), ...(layout.boards ?? [])]) {
    const h = STAND_SIZE / 2;
    colliders.push(box(one.x - h, 0, one.z - h, one.x + h, 1.8, one.z + h));
  }
  // 토막의 양 끝: 시험 제작이라 걸을 수 있는 곳은 여기까지다(그 너머의 난간과 광장은 배경이다).
  colliders.push(box(ground.x0 - 12, 0, -reach, ground.x0 + END_MARGIN, 30, reach), box(ground.x1 - END_MARGIN, 0, -reach, ground.x1 + 12, 30, reach));
  return {
    layout,
    walkable: { colliders, groundHeightAt: () => 0 },
    interactables: [],
    spawn: { position: [ground.x0 + 1.5, 0, 0], yaw: yawToward(1, 0) },
  };
}
