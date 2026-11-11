import { describe, expect, it } from 'vitest';
import { PAVE, buildDistrictPlan } from '../world/districtPlan';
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
});
