import { describe, expect, it } from 'vitest';
import { museumById } from '../data/museums';
import { PAVE, buildDistrictPlan } from '../world/districtPlan';
import { FLOOR_H, buildInteriorPlan } from '../world/plan';
import { standAt } from './stepPlayer';

const { walkable } = buildDistrictPlan();

describe('standAt', () => {
  it('광장 바닥에는 보도 높이로 설 수 있다', () => {
    expect(standAt(walkable, -20, 10)).toEqual([-20, PAVE, 10]);
  });

  it('차도에는 차도 높이로 선다', () => {
    expect(standAt(walkable, -40, 34)).toEqual([-40, 0, 34]);
  });

  it('못 안에는 설 수 없다', () => {
    expect(standAt(walkable, 0, 4)).toBeNull();
  });

  it('건물 벽 속에는 설 수 없다', () => {
    expect(standAt(walkable, 0, -40)).toBeNull();
  });

  it('층 높이를 주면 그 층 바닥에 선다', () => {
    const plan = buildInteriorPlan(museumById('heritage')!, new Map());
    expect(standAt(plan.walkable, 18, -30, FLOOR_H)).toEqual([18, FLOOR_H, -30]);
    // 2층에서 뚫린 안마당 자리는 바닥이 없어 아래층 높이가 나온다.
    expect(standAt(plan.walkable, 4, -30, FLOOR_H)?.[1]).toBe(0);
  });
});
