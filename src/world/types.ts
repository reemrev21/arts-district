// 거리와 박물관 내부가 함께 쓰는 순수 자료형과 계산. three.js 에 의존하지 않는다.
//
// 좌표: +x 동쪽, +z 남쪽, y 위. 사각형(Rect)은 [x0, z0, x1, z1] 이고 x0 < x1, z0 < z1.

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}
export type Rect = [number, number, number, number];

/** 평평한 바닥 한 장 */
export interface Flat {
  rect: Rect;
  y: number;
}
/** 계단: rect 안에서 axis 방향으로 dir 쪽으로 갈수록 y0 → y1 로 오른다. 매끄러운 경사로 취급한다. */
export interface Ramp {
  rect: Rect;
  axis: 'x' | 'z';
  dir: 1 | -1;
  y0: number;
  y1: number;
}
export interface Terrain {
  flats: Flat[];
  ramps: Ramp[];
}

/** 걸어 다닐 수 있는 공간 (거리 또는 박물관 한 곳의 내부) */
export interface Walkable {
  colliders: Box[];
  /** 발 높이 y 에서 (x, z) 로 갔을 때 설 수 있는 바닥 높이 */
  groundHeightAt(x: number, z: number, y: number): number;
}

/** 걸어서 올라설 수 있는 턱 높이 */
export const STEP_UP = 0.6;

export const box = (minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): Box => ({
  min: [Math.min(minX, maxX), minY, Math.min(minZ, maxZ)],
  max: [Math.max(minX, maxX), maxY, Math.max(minZ, maxZ)],
});

export const inRect = (rect: Rect, x: number, z: number, margin = 0): boolean =>
  x >= rect[0] - margin && x <= rect[2] + margin && z >= rect[1] - margin && z <= rect[3] + margin;

export const rectsOverlap = (a: Rect, b: Rect, margin = 0): boolean =>
  a[0] < b[2] + margin && a[2] > b[0] - margin && a[1] < b[3] + margin && a[3] > b[1] - margin;

export const rectCenter = (rect: Rect): [number, number] => [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];

/** rect 에서 hole 을 뺀 나머지를 사각형들로 돌려준다 */
export function subtractRect(rect: Rect, hole: Rect): Rect[] {
  if (!rectsOverlap(rect, hole)) return [rect];
  const [x0, z0, x1, z1] = rect;
  const hx0 = Math.max(x0, hole[0]);
  const hz0 = Math.max(z0, hole[1]);
  const hx1 = Math.min(x1, hole[2]);
  const hz1 = Math.min(z1, hole[3]);
  const out: Rect[] = [];
  if (hz0 > z0) out.push([x0, z0, x1, hz0]);
  if (hz1 < z1) out.push([x0, hz1, x1, z1]);
  if (hx0 > x0) out.push([x0, hz0, hx0, hz1]);
  if (hx1 < x1) out.push([hx1, hz0, x1, hz1]);
  return out;
}

export function rampHeight(ramp: Ramp, x: number, z: number): number {
  const [x0, z0, x1, z1] = ramp.rect;
  const along = ramp.axis === 'x' ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0);
  const t = Math.min(1, Math.max(0, ramp.dir > 0 ? along : 1 - along));
  return ramp.y0 + (ramp.y1 - ramp.y0) * t;
}

/** 지금 높이에서 올라설 수 있는 가장 높은 바닥 */
export function groundHeight(terrain: Terrain, x: number, z: number, y: number, base = 0): number {
  const limit = y + STEP_UP;
  let best = base;
  for (const flat of terrain.flats) {
    if (flat.y <= limit && flat.y > best && inRect(flat.rect, x, z)) best = flat.y;
  }
  for (const ramp of terrain.ramps) {
    if (!inRect(ramp.rect, x, z)) continue;
    const height = rampHeight(ramp, x, z);
    if (height <= limit && height > best) best = height;
  }
  return best;
}

/** 결정적 난수 (같은 무늬·배치가 매번 나오게) */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 건물 기준 좌표(문이 원점, 정면이 +z)를 거리 좌표로 옮긴다. turn 은 반 바퀴 단위(0 또는 1). */
export interface Placement {
  x: number;
  z: number;
  /** true 면 정면이 북쪽(-z)을 본다 */
  flip: boolean;
}
export const placePoint = (p: Placement, x: number, z: number): [number, number] => (p.flip ? [p.x - x, p.z - z] : [p.x + x, p.z + z]);
export const placeRect = (p: Placement, r: Rect): Rect => {
  const [ax, az] = placePoint(p, r[0], r[1]);
  const [bx, bz] = placePoint(p, r[2], r[3]);
  return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
};
export const placeBox = (p: Placement, b: Box): Box => {
  const r = placeRect(p, [b.min[0], b.min[2], b.max[0], b.max[2]]);
  return { min: [r[0], b.min[1], r[1]], max: [r[2], b.max[1], r[3]] };
};
export const placeRamp = (p: Placement, ramp: Ramp): Ramp => ({
  ...ramp,
  rect: placeRect(p, ramp.rect),
  dir: (p.flip ? -ramp.dir : ramp.dir) as 1 | -1,
});

/** 가까이 가서 E 키나 클릭으로 쓰는 것 (문, 벤치, 안내판, 엘리베이터) */
export interface Interactable {
  id: string;
  kind: 'enter' | 'exit' | 'bench' | 'sign' | 'elevator' | 'picture' | 'gallery' | 'leave';
  /** 가리키는 지점 (눈높이쯤) */
  position: [number, number, number];
  /** 이 거리 안에서 쓸 수 있다 */
  radius: number;
  label: string;
  /** enter: 들어갈 박물관 */
  museum?: string;
  /** gallery: 들어갈 갤러리, leave: 나갈 갤러리 */
  gallery?: string;
  /** picture: 살펴볼 그림의 id */
  picture?: string;
  /** bench: 앉는 자리(발 위치)와 바라보는 방향 */
  seat?: { position: [number, number, number]; yaw: number };
}

/** (fx, fz) 방향을 보는 yaw. yaw 0 은 -z 를 본다. */
export const yawToward = (fx: number, fz: number): number => Math.atan2(-fx, -fz);

/** 장면의 빛과 공기: 거리(낮·해질녘)와 박물관 내부마다 다르다 */
export interface Environment {
  indoor: boolean;
  background: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunIntensity: number;
  /** 빛이 오는 쪽 (정규화하지 않아도 된다) */
  sunDir: [number, number, number];
  exposure: number;
  bloom: number;
  /** 유물을 비추는 조명의 색 */
  spot: number;
  /** 유물 조명의 세기 배율 (기본 1). 실내가 이미 밝은 관은 낮춰서 유물이 하얗게 뜨지 않게 한다 */
  spotLevel?: number;
  /** 전시대 둘레 바닥에 번지는 빛의 세기 배율 (기본 1). 바닥이 밝은 관은 낮춘다 */
  poolLevel?: number;
}
