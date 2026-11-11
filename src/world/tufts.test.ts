import { describe, expect, it } from 'vitest';
import { MAX_TUFTS, tuftSpots } from './tufts';
import type { Rect } from './types';

const rand = () => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

describe('tuftSpots', () => {
  const lawn: Rect = [0, 0, 20, 10];

  it('잔디밭 가장자리 안쪽 0.3–1.2 m 띠에만 뿌린다', () => {
    const spots = tuftSpots([lawn], [], rand());
    expect(spots.length).toBeGreaterThan(20);
    for (const { x, z } of spots) {
      const edge = Math.min(x - lawn[0], lawn[2] - x, z - lawn[1], lawn[3] - z);
      expect(edge).toBeGreaterThanOrEqual(0.3 - 1e-9);
      expect(edge).toBeLessThanOrEqual(1.2 + 1e-9);
    }
  });

  it('나무 밑동 둘레에도 뿌린다', () => {
    const spots = tuftSpots([], [{ x: 5, z: 5 }], rand());
    expect(spots.length).toBeGreaterThan(3);
    for (const { x, z } of spots) expect(Math.hypot(x - 5, z - 5)).toBeLessThanOrEqual(0.9);
  });

  it('띠를 둘 수 없는 좁은 잔디밭은 건너뛴다', () => {
    expect(tuftSpots([[0, 0, 0.5, 30]], [], rand())).toEqual([]);
  });

  it('잔디밭이 아무리 넓어도 2,500 포기를 넘지 않는다', () => {
    const huge: Rect[] = Array.from({ length: 40 }, (_, i) => [i * 300, 0, i * 300 + 200, 200] as Rect);
    expect(MAX_TUFTS).toBe(2500);
    expect(tuftSpots(huge, [], rand()).length).toBeLessThanOrEqual(MAX_TUFTS);
  });

  it('같은 난수면 같은 자리에 뿌린다', () => {
    expect(tuftSpots([lawn], [{ x: 3, z: 3 }], rand())).toEqual(tuftSpots([lawn], [{ x: 3, z: 3 }], rand()));
  });
});
