import { describe, expect, it } from 'vitest';
import { POST_HALF, ems, fitSize, nearestBay, postCentres, spreadTracking } from './signs';

describe('벽 기둥의 자리', () => {
  it('문이 없으면 벽을 고르게 나눈다', () => {
    const centres = postCentres(0, 9.6, 3.2);
    expect(centres).toHaveLength(4);
    [0, 3.2, 6.4, 9.6].forEach((want, i) => expect(centres[i]).toBeCloseTo(want));
  });

  it('문 양옆에 문설주를 세우고 문 안으로는 기둥이 지나가지 않는다', () => {
    const centres = postCentres(-10, 10, 3.2, [[-1.5, 1.5]]);
    const near = (want: number) => centres.some((c) => Math.abs(c - want) < 1e-9);
    expect(near(-1.5 - POST_HALF)).toBe(true);
    expect(near(1.5 + POST_HALF)).toBe(true);
    expect(centres.filter((c) => c > -1.5 && c < 1.5)).toEqual([]);
    expect(centres[0]).toBe(-10);
    expect(centres[centres.length - 1]).toBe(10);
  });

  it('벽 밖으로 나간 문은 벽 끝에서 자른다', () => {
    const centres = postCentres(0, 6, 3, [[5, 8]]);
    expect(Math.max(...centres)).toBeLessThanOrEqual(6);
    expect(centres.filter((c) => c > 5)).toEqual([]);
  });
});

describe('기둥 사이의 칸', () => {
  it('가장 가까운 칸의 가운데와 기둥 안쪽 너비를 돌려준다', () => {
    const bay = nearestBay([0, 3.2, 6.4], 4);
    expect(bay?.centre).toBeCloseTo(4.8);
    expect(bay?.width).toBeCloseTo(3.2 - POST_HALF * 2);
  });

  it('기둥이 하나뿐이면 칸이 없다', () => {
    expect(nearestBay([1], 1)).toBeNull();
  });
});

describe('글씨 크기', () => {
  it('들어가는 글은 그대로, 넘치는 글은 한 줄에 들어가게 줄인다', () => {
    expect(fitSize('궁궐', 0.3, 2)).toBe(0.3);
    const size = fitSize('경복궁과 창덕궁', 0.32, 1.84);
    expect(size).toBeLessThan(0.32);
    expect(ems('경복궁과 창덕궁') * size).toBeLessThan(1.84);
  });

  it('글자가 적은 편액은 글자 사이를 벌린다', () => {
    expect(spreadTracking('궁궐', 0.28, 3)).toBeGreaterThan(spreadTracking('경복궁과 창덕궁', 0.28, 3));
    expect(spreadTracking('궁', 0.28, 3)).toBe(0);
  });
});
