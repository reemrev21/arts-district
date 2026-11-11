// 1인칭 이동의 순수 계산: 입력 → 수평 이동, 충돌 상자에 막히면 벽을 따라 미끄러진다.
import type { Box, Walkable } from '../world/types';

export type Vec3 = [number, number, number];
export interface PlayerState {
  /** 발 위치 */
  pos: Vec3;
  vel: Vec3;
}
export interface PlayerInput {
  /** -1..1 (앞 +) */
  forward: number;
  /** -1..1 (오른쪽 +) */
  right: number;
  run: boolean;
  /** 라디안. 0 이면 -z 를 본다 (three.js 카메라와 같음) */
  yaw: number;
}

export const EYE_HEIGHT = 1.7;
export const WALK_SPEED = 4;
export const RUN_SPEED = 8;
export const PLAYER_RADIUS = 0.4;
const BODY_BOTTOM = 0.3;
const BODY_TOP = 1.8;
const MAX_SUBSTEP = 0.15;

function blocked(x: number, y: number, z: number, colliders: Box[]): boolean {
  for (const box of colliders) {
    if (box.max[1] <= y + BODY_BOTTOM || box.min[1] >= y + BODY_TOP) continue;
    const dx = x - Math.min(box.max[0], Math.max(box.min[0], x));
    const dz = z - Math.min(box.max[2], Math.max(box.min[2], z));
    if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS) return true;
  }
  return false;
}

/** state 를 dt 초만큼 진행시킨다. 높이(y)는 바꾸지 않는다. */
export function stepPlayer(state: PlayerState, input: PlayerInput, dt: number, colliders: Box[]): void {
  const length = Math.hypot(input.forward, input.right);
  if (length < 1e-6 || dt <= 0) {
    state.vel = [0, 0, 0];
    return;
  }
  const speed = input.run ? RUN_SPEED : WALK_SPEED;
  const forward = input.forward / Math.max(1, length);
  const right = input.right / Math.max(1, length);
  const sin = Math.sin(input.yaw);
  const cos = Math.cos(input.yaw);
  const vx = (-sin * forward + cos * right) * speed;
  const vz = (-cos * forward - sin * right) * speed;
  const steps = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / MAX_SUBSTEP));
  const stepX = (vx * dt) / steps;
  const stepZ = (vz * dt) / steps;
  const [fromX, y, fromZ] = state.pos;
  for (let i = 0; i < steps; i++) {
    // 축을 나눠 움직여서, 한 축이 막혀도 다른 축으로는 미끄러지게 한다.
    if (!blocked(state.pos[0] + stepX, y, state.pos[2], colliders)) state.pos[0] += stepX;
    if (!blocked(state.pos[0], y, state.pos[2] + stepZ, colliders)) state.pos[2] += stepZ;
  }
  // 속도는 가려던 만큼이 아니라 실제로 움직인 만큼이다. 벽에 막히면 0 이라서 제자리에서 걸음 흔들림이 생기지 않는다.
  state.vel = [(state.pos[0] - fromX) / dt, 0, (state.pos[2] - fromZ) / dt];
}

/** (x, z) 에 설 수 있으면 그 발 위치를, 무언가에 막힌 자리면 null 을 돌려준다 (지도에서 고른 자리로 옮길 때 쓴다). level 은 서려는 층의 바닥 높이 */
export function standAt(walkable: Walkable, x: number, z: number, level = 0): Vec3 | null {
  const y = walkable.groundHeightAt(x, z, level);
  return blocked(x, y, z, walkable.colliders) ? null : [x, y, z];
}
