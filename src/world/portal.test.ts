import { describe, expect, it } from 'vitest';
import { DOOR_TIME, SWAP_AT, planDoorWalk } from './portal';

/** 걸음을 잘게 따라가며 처음 조건을 만족하는 시각을 찾는다 */
const firstTime = (walk: ReturnType<typeof planDoorWalk>, test: (p: { s: number; l: number; turn: number }) => boolean) => {
  for (let t = 0; t <= walk.duration; t += 0.01) if (test(walk.at(t))) return t;
  return Infinity;
};

describe('planDoorWalk', () => {
  const cases: [string, number, number, number][] = [
    ['멀리 비스듬히', -5, 3, 1.2],
    ['문 바로 앞에서 옆을 보고', -0.5, 0.8, 2.6],
    ['문 앞 정면', -2, 0, 0],
    ['뒤돌아선 채', -3.5, -2, Math.PI],
  ];
  for (const [name, s0, l0, angle] of cases) {
    it(`${name}: 제자리에서 시작해 문 가운데를 지나 끝까지 간다`, () => {
      const walk = planDoorWalk(s0, l0, 2.45, angle);
      const start = walk.at(0);
      expect(start.s).toBeCloseTo(s0);
      expect(start.l).toBeCloseTo(l0);
      expect(start.turn).toBe(1);
      const end = walk.at(walk.duration);
      expect(end.s).toBeCloseTo(2.45);
      expect(end.l).toBeCloseTo(0);
      expect(end.turn).toBe(0);
    });
    it(`${name}: 뒤로 걷지 않는다`, () => {
      const walk = planDoorWalk(s0, l0, 2.45, angle);
      let last = -Infinity;
      for (let t = 0; t <= walk.duration; t += 0.02) {
        const { s } = walk.at(t);
        expect(s).toBeGreaterThanOrEqual(last - 1e-9);
        last = s;
      }
    });
    it(`${name}: 문턱에서 장소가 바뀔 때는 정면을 보고 문 가운데에 있다`, () => {
      const walk = planDoorWalk(s0, l0, 2.45, angle);
      const swap = firstTime(walk, (p) => p.s >= SWAP_AT);
      const at = walk.at(swap);
      expect(at.turn).toBeLessThan(0.02);
      expect(Math.abs(at.l)).toBeLessThan(0.45);
    });
    it(`${name}: 문이 거의 열린 뒤에 문턱에 닿는다`, () => {
      const walk = planDoorWalk(s0, l0, 2.45, angle);
      expect(firstTime(walk, (p) => p.s >= SWAP_AT)).toBeGreaterThanOrEqual(DOOR_TIME * 0.8 - 0.02);
    });
  }

  it('걷는 시간은 거리에 맞추되 너무 짧거나 길지 않다', () => {
    expect(planDoorWalk(-1, 0, 2.45, 0).duration).toBeGreaterThanOrEqual(1.5);
    expect(planDoorWalk(-5.2, 5, 2.45, 0).duration).toBeLessThan(5);
  });
});
