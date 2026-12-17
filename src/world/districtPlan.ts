// 박물관 거리의 배치: 건물 자리, 길, 광장, 나무·가로등·의자, 충돌과 높낮이를 순수 계산으로 정한다.
import { MUSEUMS, type DistrictId } from '../data/museums';
import { t } from '../i18n/lang';
import { enterLabel, SIT_LABEL } from '../i18n/words';
import { PASSAGE } from './passagePlan';
import {
  box,
  groundHeight,
  placeBox,
  placePoint,
  placeRamp,
  placeRect,
  seeded,
  subtractRect,
  yawToward,
  type Box,
  type Flat,
  type Interactable,
  type Placement,
  type Ramp,
  type Rect,
  type Terrain,
  type Walkable,
} from './types';

/** 보도와 광장의 높이 (차도는 0) */
export const PAVE = 0.15;
/** 걸어 다닐 수 있는 범위 */
export const BOUNDS: Rect = [-92, -70, 92, 98];
/** 눈에 보이는 땅의 끝 */
export const REACH = 170;
export const ROAD: Rect = [-REACH, 30, REACH, 39];
export const PLAZA: Rect = [-30, -20, 30, 26];
export const POOL: Rect = [-6, -2, 6, 10];

export interface Podium {
  half: number;
  depth: number;
  height: number;
  stairHalf: number;
  stairDepth: number;
  /** 건물 앞면이 문보다 물러나 있을 때 기단이 뒤로 이어지는 z (기본 0). 건물과 기단 사이에 틈이 생기지 않게 한다 */
  back?: number;
}
export interface Site {
  id: DistrictId;
  placement: Placement;
  podium: Podium;
  /** 건물이 차지하는 자리 (건물 기준 좌표: 문이 원점, 앞이 +z) */
  footprint: Rect[];
  /** 기둥: x, z, 반지름 */
  pillars: [number, number, number][];
}

/**
 * 원을 덮는 사각형들. 꼭짓점이 원 위에 놓이는 사각형을 각도마다 겹친다.
 * 이웃한 꼭짓점 사이는 계단처럼 패여서 원보다 r × (각도 간격) / 2 쯤 얕다 (반지름 21, 45장이면 0.37m).
 * 그래서 막으려는 벽보다 그만큼 큰 반지름으로 만들어야 벽 안으로 걸어 들어가지 못한다.
 */
const disc = (cx: number, cz: number, r: number, count = 45): Rect[] => {
  const out: Rect[] = [];
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * (Math.PI / 2);
    const hx = r * Math.cos(a);
    const hz = r * Math.sin(a);
    out.push([cx - hx, cz - hz, cx + hx, cz + hz]);
  }
  return out;
};

export const COSMOS_DRUM = { x: 0, z: -21.5, r: 21 };
export const SITES: Record<DistrictId, Site> = {
  cosmos: {
    id: 'cosmos',
    placement: { x: -62, z: -28, flip: false },
    podium: { half: 7, depth: 3.6, height: 0.45, stairHalf: 7, stairDepth: 1.5 },
    // 원통 벽을 빈틈없이 덮도록 0.4m 크게 잡는다. 둘레의 금속 날개(반지름 +0.65) 안쪽이다.
    footprint: [...disc(COSMOS_DRUM.x, COSMOS_DRUM.z, COSMOS_DRUM.r + 0.4), [-6.5, -4, 6.5, 0.3]],
    pillars: [],
  },
  atelier: {
    id: 'atelier',
    placement: { x: 0, z: -28, flip: false },
    podium: { half: 11, depth: 4.6, height: 0.3, stairHalf: 11, stairDepth: 1 },
    // 오른쪽 탑은 앞으로 1.2m 나와 있다.
    footprint: [
      [-22, -38, 22, 0],
      [12, -14, 22, 1.2],
    ],
    pillars: [],
  },
  natura: {
    id: 'natura',
    placement: { x: 62, z: -28, flip: false },
    podium: { half: 8, depth: 4.4, height: 0.6, stairHalf: 5, stairDepth: 1.9, back: -1 },
    // 1층 단은 모서리가 반지름 6으로 둥글다. 네모로 막으면 모서리 바깥에 보이지 않는 벽이 생기므로
    // 십자 모양 두 장에 모서리마다 원을 더한다 (원은 벽을 빈틈없이 덮도록 0.25m 크게 잡는다).
    // 마지막 두 장은 정면의 나무 살이다.
    footprint: [
      [-24, -34, 24, -7],
      [-18, -40, 18, -1],
      ...[-18, 18].flatMap((x) => [-7, -34].flatMap((z) => disc(x, z, 6.25, 20))),
      [-17.5, -1, -5.4, -0.55],
      [5.4, -1, 17.5, -0.55],
    ],
    pillars: [
      [-5.6, 3.2, 0.22],
      [5.6, 3.2, 0.22],
    ],
  },
  archive: {
    id: 'archive',
    placement: { x: -34, z: 56, flip: true },
    podium: { half: 18, depth: 6, height: 1.5, stairHalf: 8, stairDepth: 4.2 },
    // 벽 아래 띠(0.3m)까지 막는다.
    footprint: [[-24.3, -40.3, 24.3, 0.3]],
    pillars: [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5].map((x): [number, number, number] => [x, 4.4, 0.8]),
  },
  heritage: {
    id: 'heritage',
    placement: { x: 34, z: 56, flip: true },
    podium: { half: 20, depth: 5, height: 1, stairHalf: 5, stairDepth: 2.8 },
    footprint: [[-22, -40, 22, 0]],
    pillars: [-19.2, -15, -9, -3, 3, 9, 15, 19.2].map((x): [number, number, number] => [x, 1.5, 0.3]),
  },
};

/** 기단 가장자리의 낮은 담 (건물 기준 좌표) */
export function parapets(podium: Podium): Rect[] {
  const { half, depth, stairHalf, stairDepth, back = 0 } = podium;
  const t = 0.5;
  const out: Rect[] = [
    [-half - t, back, -half, depth],
    [half, back, half + t, depth],
    [-stairHalf - t, depth, -stairHalf, depth + stairDepth],
    [stairHalf, depth, stairHalf + t, depth + stairDepth],
  ];
  if (half - stairHalf > t) out.push([-half - t, depth, -stairHalf - t, depth + t], [stairHalf + t, depth, half + t, depth + t]);
  return out;
}

export interface Tree {
  x: number;
  z: number;
  scale: number;
  kind: 'round' | 'tall' | 'pine';
}
export interface Seat {
  x: number;
  z: number;
  face: [number, number];
}
export interface Zone {
  rect: Rect;
  surface: 'plaza' | 'pavers' | 'asphalt' | 'grass' | 'water';
  y: number;
}
export interface Tower {
  rect: Rect;
  height: number;
  tone: number;
}
export interface DistrictPlan {
  sites: Site[];
  zones: Zone[];
  lawns: Rect[];
  planters: Rect[];
  trees: Tree[];
  lamps: [number, number][];
  benches: Seat[];
  /** 지도 안내판: 자리와 보는 방향 */
  signs: Seat[];
  /** 박물관 이름 기둥 */
  totems: { id: DistrictId; x: number; z: number; face: [number, number] }[];
  crossings: number[];
  towers: Tower[];
  colliders: Box[];
  terrain: Terrain;
  interactables: Interactable[];
  /** 예술의 거리로 가는 통로. gate 는 닫힌 철문의 충돌 상자(colliders 에도 들어 있다) */
  passage: { gate: Box };
  spawn: { position: [number, number, number]; yaw: number };
  walkable: Walkable;
}

/** 박물관 문 앞 (나왔을 때 서는 자리) */
export function arrival(id: DistrictId): { position: [number, number, number]; yaw: number } {
  const site = SITES[id];
  const [x, z] = placePoint(site.placement, 0, 2.4);
  return { position: [x, PAVE + site.podium.height, z], yaw: yawToward(0, site.placement.flip ? -1 : 1) };
}
/**
 * 시작 화면에서 거리를 내다보는 자리: HERITAGE 관 처마 밑에 서서, 가까운 기둥 하나를 왼쪽에 두고 거리를 비스듬히 본다.
 * 어두운 기둥과 처마가 화면 왼쪽을 채워 제목과 입장 글이 놓일 자리가 된다. 들어가면 이 자리에서 걷기 시작한다.
 * 화면이 좁으면(세로 화면) 기둥이 화면 밖으로 밀려나므로, 기둥이 왼쪽 가장자리에 남을 만큼 그쪽으로 더 돌아선다.
 * aspect 는 화면의 가로세로 비, fov 는 카메라의 세로 화각(도).
 */
export function titleView(aspect = 16 / 9, fov = 68): { position: [number, number, number]; yaw: number; pitch: number } {
  const site = SITES.heritage;
  // 문 왼쪽 둘째 기둥에서 옆으로 두 걸음, 기둥 줄보다 조금 안쪽.
  const [px, pz, radius] = site.pillars[3];
  const [x, z] = placePoint(site.placement, px - 2.16, pz - 0.43);
  const [pillarX, pillarZ] = placePoint(site.placement, px, pz);
  // 기둥의 오른쪽 가장자리가 보이는 방향 (yaw 는 왼쪽으로 돌수록 커진다).
  const edge = yawToward(pillarX - x, pillarZ - z) - Math.asin(radius / Math.hypot(pillarX - x, pillarZ - z));
  // 그 가장자리가 화면 너비의 1/4 쯤보다 왼쪽으로 나가지 않게 한다.
  const reach = Math.atan(0.48 * Math.tan((fov * Math.PI) / 360) * aspect);
  return { position: [x, PAVE + site.podium.height, z], yaw: Math.max(0.85, edge - reach), pitch: 0.06 };
}
/** 박물관 문 (거리 좌표) */
export function doorOf(id: DistrictId): { position: [number, number, number]; inward: [number, number] } {
  const site = SITES[id];
  return { position: [site.placement.x, PAVE + site.podium.height, site.placement.z], inward: [0, site.placement.flip ? 1 : -1] };
}

export function buildDistrictPlan(): DistrictPlan {
  const sites = MUSEUMS.map((museum) => SITES[museum.id]);
  const colliders: Box[] = [];
  const flats: Flat[] = [];
  const ramps: Ramp[] = [];
  const interactables: Interactable[] = [];
  const zones: Zone[] = [];
  const trees: Tree[] = [];
  const lamps: [number, number][] = [];
  const benches: Seat[] = [];
  const planters: Rect[] = [];
  const totems: DistrictPlan['totems'] = [];
  const rand = seeded(20261110);
  const [bx0, bz0, bx1, bz1] = BOUNDS;

  // 땅: 차도는 낮고, 나머지는 보도 높이
  const north: Rect = [-REACH, -REACH, REACH, ROAD[1]];
  const south: Rect = [-REACH, ROAD[3], REACH, REACH];
  flats.push({ rect: north, y: PAVE }, { rect: south, y: PAVE });
  const lawns: Rect[] = [
    [-88, -12, -65, 22],
    [-59, -12, -34, 22],
    [34, -12, 59, 22],
    [65, -12, 88, 22],
    [-90, 46, -61, 96],
    [61, 46, 90, 96],
  ];
  let paved: Rect[] = [north, south];
  for (const hole of [...lawns, PLAZA]) paved = paved.flatMap((rect) => subtractRect(rect, hole));
  for (const rect of paved) zones.push({ rect, surface: 'pavers', y: PAVE });
  for (const rect of lawns) zones.push({ rect, surface: 'grass', y: PAVE });
  for (const rect of subtractRect(PLAZA, POOL)) zones.push({ rect, surface: 'plaza', y: PAVE });
  zones.push({ rect: POOL, surface: 'water', y: PAVE + 0.22 });
  zones.push({ rect: ROAD, surface: 'asphalt', y: 0 });

  // 경계
  colliders.push(box(bx0 - 2, 0, bz0 - 2, bx0, 30, bz1 + 2), box(bx0, 0, bz0 - 2, bx1, 30, bz0), box(bx0, 0, bz1, bx1, 30, bz1 + 2));
  // 동쪽 경계는 통로 자리에서 끊긴다. 통로 양옆은 입구 건물의 벽이다.
  const gap = PASSAGE;
  colliders.push(box(bx1, 0, bz0 - 2, bx1 + 2, 30, gap.building[1]), box(bx1, 0, gap.building[3], bx1 + 2, 30, bz1 + 2));
  colliders.push(box(gap.x0, 0, gap.building[1], gap.x1, 30, gap.z0), box(gap.x0, 0, gap.z1, gap.x1, 30, gap.building[3]));
  // 닫힌 철문은 면 바로 앞에 선다. 문이 열려도 지구에서는 면을 조금 지난 데까지만 걷는다(그 너머는 예술의 거리).
  const gate = box(gap.swapX - 0.4, 0, gap.z0, gap.swapX, gap.height, gap.z1);
  colliders.push(gate, box(gap.swapX + 0.75, 0, gap.z0, gap.x1, 30, gap.z1));
  // 광장의 얕은 못
  colliders.push(box(POOL[0], 0, POOL[1], POOL[2], PAVE + 0.5, POOL[3]));

  // 박물관
  for (const site of sites) {
    const { placement, podium } = site;
    const museum = MUSEUMS.find((one) => one.id === site.id)!;
    for (const rect of site.footprint) colliders.push(placeBox(placement, box(rect[0], 0, rect[1], rect[2], 40, rect[3])));
    for (const [x, z, r] of site.pillars) colliders.push(placeBox(placement, box(x - r, 0, z - r, x + r, 14, z + r)));
    const top = PAVE + podium.height;
    flats.push({ rect: placeRect(placement, [-podium.half, podium.back ?? 0, podium.half, podium.depth]), y: top });
    ramps.push(placeRamp(placement, { rect: [-podium.stairHalf, podium.depth, podium.stairHalf, podium.depth + podium.stairDepth], axis: 'z', dir: -1, y0: PAVE, y1: top }));
    for (const rect of parapets(podium)) colliders.push(placeBox(placement, box(rect[0], 0, rect[1], rect[2], top + 0.5, rect[3])));
    const [dx, dz] = placePoint(placement, 0, 0.8);
    interactables.push({ id: `enter-${site.id}`, kind: 'enter', position: [dx, top + 1.4, dz], radius: 5.2, label: enterLabel(`${museum.no} ${museum.name} · ${museum.title}`), museum: site.id });
    const [tx, tz] = placePoint(placement, podium.stairHalf + 3, podium.depth + podium.stairDepth + 1.6);
    totems.push({ id: site.id, x: tx, z: tz, face: [0, placement.flip ? -1 : 1] });
    colliders.push(box(tx - 0.6, 0, tz - 0.25, tx + 0.6, 4, tz + 0.25));
  }

  // 나무
  const doorXs = { north: [-62, 0, 62], south: [-34, 34] };
  const clearOf = (x: number, list: number[], gap: number) => list.every((one) => Math.abs(one - x) >= gap);
  for (let x = -84; x <= 84; x += 12) if (Math.abs(x) > 3) trees.push({ x, z: 28, scale: 0.95 + rand() * 0.25, kind: 'round' });
  for (let x = -90; x <= 90; x += 12) if (clearOf(x, doorXs.south, 6) && Math.abs(x) > 3) trees.push({ x, z: 41, scale: 0.95 + rand() * 0.25, kind: 'round' });
  for (let x = -84; x <= 84; x += 9) if (Math.abs(x) > 34 && clearOf(x, doorXs.north, 9.5)) trees.push({ x, z: -15.5, scale: 1 + rand() * 0.2, kind: 'tall' });
  for (const lawn of lawns) {
    const count = lawn[3] - lawn[1] > 40 ? 9 : 5;
    for (let i = 0; i < count; i++) {
      const x = lawn[0] + 3 + rand() * (lawn[2] - lawn[0] - 6);
      const z = lawn[1] + 3 + rand() * (lawn[3] - lawn[1] - 6);
      if (trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 6)) continue;
      trees.push({ x, z, scale: 0.9 + rand() * 0.5, kind: rand() < 0.35 ? 'pine' : 'round' });
    }
  }
  // 광장의 화단과 나무
  for (const [x, z] of [
    [-21, -11],
    [21, -11],
    [-21, 17],
    [21, 17],
  ]) {
    planters.push([x - 2.4, z - 2.4, x + 2.4, z + 2.4]);
    trees.push({ x, z, scale: 1.25, kind: 'round' });
  }
  // 골목의 화단
  for (const x of [-36.6, -25.4, 25.4, 36.6]) for (const z of [-36, -50, -64]) planters.push([x - 0.9, z - 2.2, x + 0.9, z + 2.2]);
  for (const x of [-8.6, 8.6]) for (const z of [64, 78, 92]) planters.push([x - 0.9, z - 2.2, x + 0.9, z + 2.2]);
  // 거리 서쪽 끝의 화단 (차도는 여기서 보행자 구역으로 끝난다). 동쪽 끝은 예술의 거리로 가는 통로다.
  for (const x of [bx0 + 1.2]) for (const z of [31.6, 34.5, 37.4]) planters.push([x - 0.9, z - 1.1, x + 0.9, z + 1.1]);
  for (const rect of planters) colliders.push(box(rect[0], 0, rect[1], rect[2], PAVE + 0.75, rect[3]));
  for (const tree of trees) colliders.push(box(tree.x - 0.3, 0, tree.z - 0.3, tree.x + 0.3, 6, tree.z + 0.3));

  // 가로등
  for (let x = -88; x <= 88; x += 16) lamps.push([x, 26.9]);
  for (let x = -80; x <= 80; x += 16) if (clearOf(x, doorXs.south, 5)) lamps.push([x, 42.1]);
  for (let x = -84; x <= 84; x += 14) if (clearOf(x, doorXs.north, 9.5) && Math.abs(x) > 31) lamps.push([x, -19]);
  lamps.push([-28.6, -18.6], [28.6, -18.6], [-28.6, 24.6], [28.6, 24.6], [-31, -44], [-31, -60], [31, -44], [31, -60], [0, 68], [0, 86], [-76, 58], [76, 58], [-76, 84], [76, 84]);
  for (const [x, z] of lamps) colliders.push(box(x - 0.14, 0, z - 0.14, x + 0.14, 5, z + 0.14));

  // 의자
  benches.push(
    { x: -3.4, z: POOL[1] - 2.2, face: [0, 1] },
    { x: 3.4, z: POOL[1] - 2.2, face: [0, 1] },
    { x: -3.4, z: POOL[3] + 2.2, face: [0, -1] },
    { x: 3.4, z: POOL[3] + 2.2, face: [0, -1] },
    { x: POOL[0] - 2.2, z: 4, face: [1, 0] },
    { x: POOL[2] + 2.2, z: 4, face: [-1, 0] },
    { x: -21, z: -7.4, face: [0, 1] },
    { x: 21, z: -7.4, face: [0, 1] },
    { x: -21, z: 13.4, face: [0, -1] },
    { x: 21, z: 13.4, face: [0, -1] },
  );
  for (const x of [-72, -48, 48, 72]) benches.push({ x, z: 24.4, face: [0, -1] });
  for (const x of [-46.5, 46.5]) benches.push({ x, z: -13.4, face: [0, -1] });
  for (const x of [-60, -18, 18, 60]) benches.push({ x, z: 44.4, face: [0, -1] });
  for (const z of [-42, -56]) benches.push({ x: -26.6, z, face: [-1, 0] }, { x: 26.6, z, face: [1, 0] });
  benches.forEach((bench, index) => {
    const longX = bench.face[0] === 0;
    const [hx, hz] = longX ? [1, 0.3] : [0.3, 1];
    colliders.push(box(bench.x - hx, 0, bench.z - hz, bench.x + hx, PAVE + 0.5, bench.z + hz));
    interactables.push({
      id: `street-bench-${index}`,
      kind: 'bench',
      position: [bench.x, PAVE + 0.6, bench.z],
      radius: 2.6,
      label: SIT_LABEL,
      seat: { position: [bench.x + bench.face[0] * 0.1, PAVE, bench.z + bench.face[1] * 0.1], yaw: yawToward(bench.face[0], bench.face[1]) },
    });
  });

  // 지도 안내판
  const signs: Seat[] = [
    { x: 6.5, z: 14.5, face: [0, 1] },
    { x: -55, z: -9, face: [0, 1] },
    { x: 55, z: -9, face: [0, 1] },
    { x: 0, z: 45.5, face: [0, -1] },
  ];
  signs.forEach((sign, index) => {
    colliders.push(box(sign.x - 0.9, 0, sign.z - 0.2, sign.x + 0.9, 2.4, sign.z + 0.2));
    interactables.push({ id: `map-${index}`, kind: 'sign', position: [sign.x, PAVE + 1.5, sign.z + sign.face[1] * 0.4], radius: 3.4, label: t('지구 지도 보기', 'View the district map') });
  });

  // 둘레를 막는 주변 건물
  const towers: Tower[] = [];
  const row = (x0: number, x1: number, z0: number, z1: number, alongX: boolean, low: number, high: number) => {
    let at = alongX ? x0 : z0;
    const end = alongX ? x1 : z1;
    while (at < end - 6) {
      const size = Math.min(end - at, 14 + rand() * 16);
      const inset = rand() * 3;
      towers.push({
        rect: alongX ? [at, z0 + inset, at + size - 1.2, z1] : [x0, at, x1 - inset, at + size - 1.2],
        height: low + rand() * (high - low),
        tone: rand(),
      });
      at += size;
    }
  };
  row(-REACH, REACH, -104, -73, true, 20, 46);
  row(-REACH, REACH, 101, 132, true, 18, 40);
  row(-REACH + 20, -96, -72, 24, false, 14, 30);
  row(96, REACH - 20, -72, 24, false, 14, 30);
  row(-REACH + 20, -96, 45, 100, false, 14, 30);
  row(96, REACH - 20, 45, 100, false, 14, 30);

  const terrain: Terrain = { flats, ramps };
  return {
    sites,
    zones,
    lawns,
    planters,
    trees,
    lamps,
    benches,
    signs,
    totems,
    crossings: [-34, 0, 34],
    towers,
    colliders,
    terrain,
    interactables,
    passage: { gate },
    spawn: { position: [0, PAVE, 21], yaw: 0 },
    walkable: { colliders, groundHeightAt: (x, z, y) => groundHeight(terrain, x, z, y) },
  };
}
