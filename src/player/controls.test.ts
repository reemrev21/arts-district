import { describe, expect, it } from 'vitest';
import type { Box } from '../world/types';
import { PLAYER_RADIUS, stepPlayer, type PlayerState } from './stepPlayer';

const wall: Box = { min: [-20, 0, -5], max: [20, 4, -4] };
const fresh = (): PlayerState => ({ pos: [0, 0, 0], vel: [0, 0, 0] });
const walk = (state: PlayerState, input: Partial<Parameters<typeof stepPlayer>[1]>, seconds: number, colliders: Box[], dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) stepPlayer(state, { forward: 0, right: 0, run: false, yaw: 0, ...input }, dt, colliders);
};

describe('stepPlayer', () => {
  it('앞으로 걸으면 초속 4m 로 -z 방향으로 간다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 0.5, []);
    expect(state.pos[2]).toBeCloseTo(-2, 1);
    expect(state.pos[0]).toBeCloseTo(0, 5);
  });

  it('달리면 초속 8m 다', () => {
    const state = fresh();
    walk(state, { forward: 1, run: true }, 0.5, []);
    expect(state.pos[2]).toBeCloseTo(-4, 1);
  });

  it('벽을 향해 걸어도 벽을 넘지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
    expect(state.pos[2]).toBeLessThan(-3);
  });

  it('벽에 비스듬히 부딪히면 벽을 따라 미끄러진다', () => {
    const state = fresh();
    walk(state, { forward: 1, yaw: Math.PI / 4 }, 3, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
    expect(Math.abs(state.pos[0])).toBeGreaterThan(5);
  });

  it('벽에 막혀 못 움직이면 속도는 0 이다 (제자리에서 걸음 흔들림이 생기지 않게)', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [wall]);
    expect(Math.hypot(state.vel[0], state.vel[2])).toBeLessThan(1e-6);
  });

  it('벽을 따라 미끄러질 때의 속도는 실제로 움직인 만큼이다', () => {
    const state = fresh();
    walk(state, { forward: 1, yaw: Math.PI / 4 }, 3, [wall]);
    expect(state.vel[2]).toBeCloseTo(0, 6);
    expect(Math.abs(state.vel[0])).toBeCloseTo(4 * Math.SQRT1_2, 3);
  });

  it('입력이 없으면 멈춘다', () => {
    const state: PlayerState = { pos: [1, 0, 2], vel: [3, 0, 3] };
    walk(state, {}, 0.5, [wall]);
    expect(state.pos).toEqual([1, 0, 2]);
    expect(state.vel).toEqual([0, 0, 0]);
  });

  it('한 프레임이 1초여도 벽을 통과하지 않는다', () => {
    const state = fresh();
    stepPlayer(state, { forward: 1, right: 0, run: true, yaw: 0 }, 1, [wall]);
    expect(state.pos[2]).toBeGreaterThanOrEqual(-4 + PLAYER_RADIUS - 1e-6);
  });

  it('다른 층 높이에 있는 상자에는 부딪히지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1 }, 2, [{ min: [-20, 9, -5], max: [20, 13, -4] }]);
    expect(state.pos[2]).toBeLessThan(-7);
  });

  it('대각선으로 움직여도 속도가 빨라지지 않는다', () => {
    const state = fresh();
    walk(state, { forward: 1, right: 1 }, 1, []);
    expect(Math.hypot(state.pos[0], state.pos[2])).toBeCloseTo(4, 1);
  });
});
