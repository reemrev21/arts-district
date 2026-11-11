import { EYE_HEIGHT } from '../player/stepPlayer';
import type { Slot } from '../world/plan';
import { yawToward, type Box, type Rect } from '../world/types';

export interface ViewSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** 다가가기를 시작하는 자리(같은 방향으로 APPROACH 만큼 뒤) */
  from: [number, number];
}

/** 다가가는 거리(m) */
export const APPROACH = 0.6;
/** 받침 앞면에서 서는 가장 가까운 거리 */
export const MIN_DISTANCE = 1.5;
export const MAX_DISTANCE = 11;

const MAX_PITCH = 0.35;
/** 유물 아래 받침 위의 얇은 판(exhibits.ts 의 PLATE) */
const PLATE = 0.04;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 다른 받침·벽·의자에서 떨어져 서는 거리(관람객 몸 반지름 PLAYER_RADIUS 0.4 보다 조금 크게) */
const CLEARANCE = 0.5;
/** 몸에 닿는 높이(stepPlayer 의 BODY_BOTTOM·BODY_TOP): 발목 아래 판이나 머리 위의 것은 길을 막지 않는다 */
const BODY_BOTTOM = 0.3;
const BODY_TOP = 1.8;

/** 앞쪽 반직선이 한 축에서 [lo, hi] 안에 있는 구간(반직선 위 거리) */
const span = (p: number, f: number, lo: number, hi: number): [number, number] => {
  if (f === 0) return p > lo && p < hi ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const [a, b] = [(lo - p) / f, (hi - p) / f];
  return [Math.min(a, b), Math.max(a, b)];
};

/** 유물 가운데에서 앞쪽(facing)으로 곧게 나가다 (사각형 + CLEARANCE)에 처음 들어가는 거리. 안 닿거나 이미 안이면 Infinity */
function enterAt(slot: Slot, x0: number, z0: number, x1: number, z1: number): number {
  const [ax, bx] = span(slot.position[0], slot.facing[0], x0 - CLEARANCE, x1 + CLEARANCE);
  const [az, bz] = span(slot.position[2], slot.facing[1], z0 - CLEARANCE, z1 + CLEARANCE);
  const enter = Math.max(ax, az);
  return enter <= Math.min(bx, bz) && enter > 0 ? enter : Infinity;
}

/**
 * 유물 앞쪽으로 곧게 나가다 처음 닿는 다른 받침까지의 거리(유물 가운데에서). 없으면 Infinity.
 * 큰 유물 여럿이 한 줄로 선 방에서 뒤쪽 유물의 관람 자리가 앞쪽 유물 안에 잡히지 않게 한다.
 */
function blockedAt(slot: Slot, others: readonly Slot[]): number {
  let nearest = Infinity;
  for (const other of others) {
    if (other.artifactId === slot.artifactId || Math.abs(other.position[1] - slot.position[1]) > 1) continue;
    const [w, d] = other.stand;
    const [hw, hd] = other.facing[0] !== 0 ? [d / 2, w / 2] : [w / 2, d / 2];
    const [ox, , oz] = other.position;
    nearest = Math.min(nearest, enterAt(slot, ox - hw, oz - hd, ox + hw, oz + hd));
  }
  return nearest;
}

/** 앞쪽으로 나가다 처음 닿는, 몸 높이에 걸리는 부딪는 것(벽·기둥·의자·받침)까지의 거리. 자기 받침처럼 이미 안에 있는 것은 넘는다 */
function collidesAt(slot: Slot, colliders: readonly Box[]): number {
  const y = slot.position[1];
  let nearest = Infinity;
  for (const one of colliders) {
    if (one.max[1] <= y + BODY_BOTTOM || one.min[1] >= y + BODY_TOP) continue;
    nearest = Math.min(nearest, enterAt(slot, one.min[0], one.min[2], one.max[0], one.max[2]));
  }
  return nearest;
}

/** 앞쪽으로 나가다 방(벽에서 CLEARANCE 안쪽)을 벗어나는 거리. 열린 문으로 옆방에 서지 않게 한다 */
function leavesAt(slot: Slot, room: Rect): number {
  // 옆 방향(facing 이 0 인 축)으로는 움직이지 않으므로 나아가는 축의 먼 쪽 벽만 본다
  const far = (p: number, f: number, lo: number, hi: number) =>
    f > 0 ? (hi - CLEARANCE - p) / f : f < 0 ? (lo + CLEARANCE - p) / f : Infinity;
  const [px, , pz] = slot.position;
  return Math.min(far(px, slot.facing[0], room[0], room[2]), far(pz, slot.facing[1], room[1], room[3]));
}

/** 불러온 모델의 실제 경계(월드 좌표). three.js Box3 의 getCenter·getSize 값 */
export interface ModelBounds {
  center: readonly [number, number, number];
  size: readonly [number, number, number];
}

export interface ViewFit {
  /** 불러온 모델의 실제 경계. 없으면(아직 불러오는 중) 받침 위 바닥 + size/2 를 가운데로 본다 */
  bounds?: ModelBounds | null;
  /** 화면 아래쪽에서 도슨트 줄이 덮는 몫(0..1). 유물 가운데를 그 위에 남은 화면의 가운데로 올려 잡는다 */
  cover?: number;
  /** 유물이 놓인 방. 관람 자리와 다가가기 시작 자리를 그 안(벽에서 CLEARANCE 안쪽)에 둔다 */
  room?: Rect | null;
  /** 박물관의 부딪는 것(벽·기둥·의자·받침). 관람 자리와 다가가기 시작 자리를 그 밖에 둔다 */
  colliders?: readonly Box[];
}

/** 도슨트 줄이 덮는 몫의 상한(잘못 잰 값으로 유물을 화면 밖으로 올리지 않게) */
const MAX_COVER = 0.5;

/**
 * fovDeg: 카메라 세로 시야각, aspect: 가로/세로, others: 같은 박물관의 다른 자리(관람 자리가 그 받침 안에 잡히지 않게),
 * fit: 실제 모델 경계와 도슨트 줄이 덮는 몫, 방과 부딪는 것(없으면 예전처럼 slot 만으로 잡는다)
 */
export function viewSpot(
  slot: Slot,
  fovDeg: number,
  aspect: number,
  others: readonly Slot[] = [],
  fit: ViewFit = {},
): ViewSpot {
  const half = Math.tan((fovDeg * Math.PI) / 360);
  const wide = half * aspect;
  const fill = slot.display === 'large' ? 0.8 : 0.5;
  const cover = clamp(fit.cover ?? 0, 0, MAX_COVER);
  const bounds = fit.bounds ?? null;
  let fitted = Math.max(slot.size / (2 * half * fill), slot.size / (2 * wide * 0.8));
  if (bounds) {
    // 실제 높이(도슨트 줄 위에 남은 화면 안에)와 보이는 폭으로 잡는다. size(가장 긴 변)로 잡은 것보다 멀리 서지는 않되,
    // 줄이 덮는 만큼 남은 화면이 낮아지므로 그 한도도 그만큼 늘린다(키 큰 모델이 줄에 잘리지 않게)
    const [sx, sy, sz] = bounds.size;
    const across = slot.facing[0] !== 0 ? sz : sx;
    fitted = Math.min(fitted / (1 - cover), Math.max(sy / (2 * half * fill * (1 - cover)), across / (2 * wide * 0.8)));
  }
  const wanted = clamp(fitted, MIN_DISTANCE, MAX_DISTANCE) + slot.stand[1] / 2;
  // 다가가기 시작 자리(APPROACH 만큼 뒤)까지 다른 받침·부딪는 것 앞에서, 방 안에서 멈춘다. 그래도 자기 받침 앞면보다는 떨어져 선다.
  const walls = fit.room ? leavesAt(slot, fit.room) : Infinity;
  const limit = Math.min(blockedAt(slot, others), collidesAt(slot, fit.colliders ?? []), walls);
  const distance = Math.max(Math.min(wanted, limit - APPROACH), slot.stand[1] / 2 + CLEARANCE);

  const [fx, fz] = slot.facing;
  const x = slot.position[0] + fx * distance;
  const z = slot.position[2] + fz * distance;
  // 실제 경계가 없으면: 유물은 받침(+판) 위에 바닥을 맞춰 놓이므로, 벽에 걸린 것도 가운데 높이는 같은 식이다
  const bottom = slot.position[1] + slot.stand[2] + (slot.display === 'large' ? 0 : PLATE);
  const center = bounds ? bounds.center[1] : bottom + slot.size / 2;
  // 앞쪽 방향으로 잰, 서는 자리에서 유물 가운데까지의 거리
  const ahead = bounds ? (x - bounds.center[0]) * fx + (z - bounds.center[2]) * fz : distance;
  // 유물 가운데가 화면 가운데가 아니라 도슨트 줄 위에 남은 화면의 가운데(NDC y = cover)에 오도록 그만큼 아래를 본다
  const lift = Math.atan(cover * half);
  const look = Math.atan2(center - (slot.position[1] + EYE_HEIGHT), Math.max(ahead, 0.1)) - lift;
  const pitch = clamp(look, -MAX_PITCH, MAX_PITCH);
  return { x, y: slot.position[1], z, yaw: yawToward(-fx, -fz), pitch, from: [x + fx * APPROACH, z + fz * APPROACH] };
}
