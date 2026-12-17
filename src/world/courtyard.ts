// 안마당(위층까지 뚫린 마당)을 두르는 나무 뼈대와 정원의 자리를 평면에서 셈한다.
// 두 층을 꿰는 기둥, 위층의 툇마루와 난간, 맨 위의 처마가 "한 마당을 두 층이 함께 둘러싼다"는 것을 보여 준다.
// 부품은 scripts/blender/interior_kit.py 가 만든다. 아래 치수는 그 스크립트의 값과 같아야 한다.
import { FLOOR_H } from './plan';
import { seeded, type Rect } from './types';

type Line = 'x' | 'z';

export const COURT = {
  /** 처마·난간 토막의 길이 */
  module: 1.2,
  /** 기둥 사이의 거리 (가까운 값으로 고르게 나눈다) */
  bay: 3.6,
  columnR: 0.19,
  /** 주춧돌의 높이 */
  baseH: 0.34,
  /** 위층 툇마루가 마당으로 나온 길이 */
  deck: 0.6,
  /** 난간이 툇마루 끝에서 물러난 거리 */
  railInset: 0.06,
  eaveSlope: 0.35,
  eaveOut: 1.2,
  eaveBack: 2.6,
  eaveTile: 0.25,
} as const;

export interface CourtSide {
  line: Line;
  at: number;
  from: number;
  to: number;
  /** 벽 선에서 마당 쪽으로 가는 방향 */
  into: 1 | -1;
  /** 토막의 +z 가 마당을 보게 하는 회전 */
  yaw: number;
}

export function courtSides([x0, z0, x1, z1]: Rect): CourtSide[] {
  return [
    { line: 'z', at: z0, from: x0, to: x1, into: 1, yaw: 0 },
    { line: 'z', at: z1, from: x0, to: x1, into: -1, yaw: Math.PI },
    { line: 'x', at: x0, from: z0, to: z1, into: 1, yaw: Math.PI / 2 },
    { line: 'x', at: x1, from: z0, to: z1, into: -1, yaw: -Math.PI / 2 },
  ];
}

/** 변을 따라 along, 벽 선에서 마당 쪽으로 out 만큼 간 자리 (x, z) */
export const sidePoint = (side: CourtSide, along: number, out: number): [number, number] =>
  side.line === 'z' ? [along, side.at + side.into * out] : [side.at + side.into * out, along];

/** lo..hi 를 module 에 가까운 길이로 고르게 나눈 칸의 가운데와, 토막을 늘일 배율 */
export function modules(lo: number, hi: number, module: number = COURT.module): { centres: number[]; scale: number; joints: number[] } {
  const count = Math.max(1, Math.round((hi - lo) / module));
  const step = (hi - lo) / count;
  return {
    centres: Array.from({ length: count }, (_, i) => lo + step * (i + 0.5)),
    joints: Array.from({ length: count + 1 }, (_, i) => lo + step * i),
    scale: step / module,
  };
}

interface Opening {
  line: Line;
  at: number;
  center: number;
  width: number;
}

/** 벽 선 위에 서는 기둥의 자리. 모서리마다 하나씩 서고, 문 자리는 비운다. */
export function courtColumns(rect: Rect, doors: Opening[]): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (const side of courtSides(rect)) {
    for (const along of modules(side.from, side.to, COURT.bay).joints) {
      const blocked = doors.some((door) => door.line === side.line && Math.abs(door.at - side.at) < 0.01 && Math.abs(along - door.center) < door.width / 2 + 0.3);
      if (blocked) continue;
      const [x, z] = sidePoint(side, along, 0);
      const key = `${x.toFixed(3)},${z.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([x, z]);
    }
  }
  return out;
}

export interface CourtPiece {
  model: 'eave_wood' | 'eave_tile' | 'railing' | 'rail_post' | 'column_base' | 'stone_lantern' | 'rock_a' | 'rock_b' | 'step_stone_a' | 'step_stone_b';
  tone: 'timber' | 'stone' | 'tile';
  at: [number, number, number];
  scale?: [number, number, number];
  yaw?: number;
}

/** 처마 토막의 원점 높이: 맨 위 도리(top) 바로 위 */
export const eaveY = (top: number) => top + 0.02;
/** 벽 선에서 마당 쪽으로 out 만큼 간 자리의 기와 바닥 높이 (out 이 음수면 용마루 쪽) */
export function tileY(top: number, out: number): number {
  const c = Math.cos(Math.atan(COURT.eaveSlope));
  return eaveY(top) + COURT.eaveTile / c - out * COURT.eaveSlope;
}

/** 마당을 두르는 Blender 부품: 주춧돌, 위층마다의 난간, 맨 위의 처마 */
export function courtPieces(rect: Rect, floors: number, doors: Opening[]): CourtPiece[] {
  const pieces: CourtPiece[] = [];
  const top = floors * FLOOR_H;
  for (const [x, z] of courtColumns(rect, doors)) pieces.push({ model: 'column_base', tone: 'stone', at: [x, 0, z] });

  const rail = COURT.deck - COURT.railInset;
  const posts = new Set<string>();
  for (const side of courtSides(rect)) {
    const eave = modules(side.from + COURT.eaveOut, side.to - COURT.eaveOut);
    for (const along of eave.centres) {
      const [x, z] = sidePoint(side, along, 0);
      pieces.push(
        { model: 'eave_wood', tone: 'timber', at: [x, eaveY(top), z], scale: [eave.scale, 1, 1], yaw: side.yaw },
        { model: 'eave_tile', tone: 'tile', at: [x, eaveY(top), z], scale: [eave.scale, 1, 1], yaw: side.yaw },
      );
    }
    for (let floor = 1; floor < floors; floor++) {
      const y = deckTop(floor);
      const run = modules(side.from + rail, side.to - rail);
      for (const along of run.centres) {
        const [x, z] = sidePoint(side, along, rail);
        pieces.push({ model: 'railing', tone: 'timber', at: [x, y, z], scale: [run.scale, 1, 1], yaw: side.yaw });
      }
      for (const along of run.joints) {
        const [x, z] = sidePoint(side, along, rail);
        const key = `${floor}:${x.toFixed(3)},${z.toFixed(3)}`;
        if (posts.has(key)) continue;
        posts.add(key);
        pieces.push({ model: 'rail_post', tone: 'timber', at: [x, y, z] });
      }
    }
  }
  return pieces;
}

/** 위층 툇마루의 윗면 높이 (방 바닥보다 조금 낮다) */
export const deckTop = (floor: number) => floor * FLOOR_H - 0.03;

export interface Spot {
  x: number;
  z: number;
  /** 크기 배율 */
  s: number;
  yaw: number;
}
export interface Garden {
  tree: Spot;
  /** 디딤돌: 문에서 나무를 돌아 뒤쪽까지 */
  stones: (Spot & { model: 'step_stone_a' | 'step_stone_b' })[];
  rocks: (Spot & { model: 'rock_a' | 'rock_b' })[];
  lanterns: Spot[];
  /** 이끼 둔덕 (s 는 반지름) */
  mounds: Spot[];
  shrubs: Spot[];
  tufts: Spot[];
}

/** 정원의 자리. 문은 남쪽 변(z1)과 북쪽 변(z0) 가운데에 마주 보고 있고, 나무는 마당 가운데에 선다. */
export function gardenLayout([x0, z0, x1, z1]: Rect): Garden {
  const rand = seeded(1392);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const stones: Garden['stones'] = [];
  const step = (x: number, z: number) =>
    stones.push({ x: x + (rand() - 0.5) * 0.16, z: z + (rand() - 0.5) * 0.12, s: 0.9 + rand() * 0.25, yaw: rand() * Math.PI * 2, model: stones.length % 2 ? 'step_stone_b' : 'step_stone_a' });
  // 남쪽 문에서 나무 앞까지 곧게, 나무를 동쪽으로 돌아, 북쪽 문 앞까지
  const ring = 3.1;
  for (let z = z1 - 1.5; z > cz + ring + 0.4; z -= 1.15) step(cx + Math.sin(z * 1.3) * 0.22, z);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 - (i / 8) * Math.PI;
    step(cx + Math.cos(a) * ring, cz + Math.sin(a) * ring);
  }
  for (let z = cz - ring - 1.15; z > z0 + 1.4; z -= 1.15) step(cx + Math.sin(z * 1.3) * 0.22, z);

  const mounds: Spot[] = [
    { x: cx - 4.7, z: cz - 3.6, s: 2.7, yaw: 0 },
    { x: cx + 4.6, z: cz - 6.8, s: 2.2, yaw: 0 },
    { x: cx + 5.7, z: cz + 8.4, s: 1.6, yaw: 0 },
    { x: cx - 4.2, z: cz - 8.8, s: 1.5, yaw: 0 },
    { x: cx - 0.2, z: cz, s: 1.9, yaw: 0 },
  ];
  const rocks: Garden['rocks'] = [
    { x: cx - 6.6, z: cz + 2.4, s: 0.85, yaw: 0.4, model: 'rock_a' },
    { x: cx - 5.7, z: cz + 3.1, s: 0.45, yaw: 2.1, model: 'rock_b' },
    { x: cx + 5.6, z: cz - 5.3, s: 1.05, yaw: 1.2, model: 'rock_b' },
    { x: cx + 4.5, z: cz - 4.7, s: 0.5, yaw: 3.0, model: 'rock_a' },
    { x: cx + 6.2, z: cz - 6.5, s: 0.4, yaw: 5.0, model: 'rock_a' },
    { x: cx - 3.4, z: cz - 9.4, s: 0.6, yaw: 4.2, model: 'rock_b' },
    { x: cx - 5.4, z: cz - 3.0, s: 0.55, yaw: 0.9, model: 'rock_a' },
  ];
  const lanterns: Spot[] = [
    { x: cx - 5.2, z: cz + 7.6, s: 1, yaw: 0 },
    { x: cx + 5.6, z: cz - 9.2, s: 0.9, yaw: 0 },
  ];
  const shrubs: Spot[] = [
    { x: cx - 6.4, z: cz - 4.6, s: 0.9, yaw: 0.3 },
    { x: cx + 6.9, z: cz + 6.8, s: 1.05, yaw: 1.7 },
    { x: cx + 5.4, z: cz - 8.0, s: 0.8, yaw: 2.9 },
    { x: cx - 5.6, z: cz - 9.6, s: 0.95, yaw: 4.4 },
    { x: cx - 6.5, z: cz + 4.6, s: 0.75, yaw: 5.3 },
  ];
  // 풀 포기: 둔덕과 돌, 나무 밑동의 둘레. 디딤돌 위에는 놓지 않는다.
  const tufts: Spot[] = [];
  const tuft = (x: number, z: number) => {
    if (stones.some((one) => Math.hypot(one.x - x, one.z - z) < 0.75)) return;
    if (x < x0 + 1.1 || x > x1 - 1.1 || z < z0 + 1.1 || z > z1 - 1.1) return;
    tufts.push({ x, z, s: 0.6 + rand() * 0.7, yaw: rand() * Math.PI * 2 });
  };
  for (const mound of mounds) {
    const count = Math.round(mound.s * 9);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = mound.s * (0.55 + rand() * 0.55);
      tuft(mound.x + Math.cos(a) * r, mound.z + Math.sin(a) * r);
    }
  }
  for (const one of [...rocks, ...lanterns]) {
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2;
      const r = one.s * 0.9 + 0.2 + rand() * 0.3;
      tuft(one.x + Math.cos(a) * r, one.z + Math.sin(a) * r);
    }
  }
  // 나무 모델(tree_garden)은 실제 크기로 만들어져 있어 키우지 않는다.
  return { tree: { x: cx, z: cz, s: 1, yaw: 0.7 }, stones, rocks, lanterns, mounds, shrubs, tufts };
}
