import { describe, expect, it } from 'vitest';
import { isTap, steerToward } from './pointer';
import { stepPlayer, type PlayerState } from './stepPlayer';

describe('isTap', () => {
  it('거의 움직이지 않고 금방 뗀 누름은 탭이다', () => {
    expect(isTap(3, -4, 180)).toBe(true);
  });
  it('끌었으면 탭이 아니다', () => {
    expect(isTap(12, 0, 180)).toBe(false);
    expect(isTap(0, -9, 100)).toBe(false);
  });
  it('오래 누르고 있었으면 탭이 아니다', () => {
    expect(isTap(0, 0, 700)).toBe(false);
  });
});

describe('steerToward', () => {
  const walkTo = (target: [number, number], yaw: number) => {
    const state: PlayerState = { pos: [0, 0, 0], vel: [0, 0, 0] };
    for (let i = 0; i < 600; i++) {
      const input = steerToward([state.pos[0], state.pos[2]], target, yaw);
      if (!input) return { state, steps: i };
      stepPlayer(state, { ...input, run: false, yaw }, 1 / 60, []);
    }
    return { state, steps: 600 };
  };

  it('어느 쪽을 보고 있든 눌러 둔 자리로 걸어가 멈춘다', () => {
    for (const yaw of [0, 1.1, -2.4, Math.PI]) {
      const { state, steps } = walkTo([3, -4], yaw);
      expect(Math.hypot(state.pos[0] - 3, state.pos[2] + 4)).toBeLessThan(0.3);
      // 5m 를 초속 4m 로: 1.25초 안팎
      expect(steps).toBeGreaterThan(60);
      expect(steps).toBeLessThan(90);
    }
  });

  it('이미 그 자리에 있으면 null 이다', () => {
    expect(steerToward([1, 1], [1.1, 1.05], 0)).toBeNull();
  });
});
