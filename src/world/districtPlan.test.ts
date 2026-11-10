import { describe, expect, it } from 'vitest';
import { MUSEUMS } from '../data/museums';
import { PAVE, SITES, arrival, buildDistrictPlan } from './districtPlan';
import { placePoint, rectsOverlap, placeRect } from './types';

const plan = buildDistrictPlan();
const blocked = (x: number, y: number, z: number) =>
  plan.colliders.some((b) => x > b.min[0] - 0.4 && x < b.max[0] + 0.4 && z > b.min[2] - 0.4 && z < b.max[2] + 0.4 && y + 1.8 > b.min[1] && y + 0.3 < b.max[1]);

describe('박물관 거리', () => {
  it('박물관 다섯 곳이 서로 겹치지 않는다', () => {
    expect(plan.sites.length).toBe(5);
    const rects = plan.sites.map((site) => placeRect(site.placement, [-24, -40, 24, 0]));
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(rectsOverlap(rects[i], rects[j])).toBe(false);
  });

  it('시작 지점이 막혀 있지 않다', () => {
    expect(blocked(plan.spawn.position[0], PAVE, plan.spawn.position[2])).toBe(false);
  });

  it.each(MUSEUMS.map((museum) => museum.id))('%s: 길에서 계단을 올라 문 앞까지 걸어갈 수 있다', (id) => {
    const site = SITES[id];
    const { podium, placement } = site;
    let y = PAVE;
    for (let d = podium.depth + podium.stairDepth + 3; d >= 1; d -= 0.1) {
      const [x, z] = placePoint(placement, 0, d);
      y = plan.walkable.groundHeightAt(x, z, y);
      expect(blocked(x, y, z), `${id} @${d.toFixed(1)}`).toBe(false);
    }
    expect(y).toBeCloseTo(PAVE + podium.height, 5);
    const stop = arrival(id);
    expect(blocked(stop.position[0], stop.position[1], stop.position[2])).toBe(false);
    expect(plan.interactables.some((one) => one.kind === 'enter' && one.museum === id)).toBe(true);
  });

  it('의자와 안내판 앞이 비어 있다', () => {
    for (const one of plan.interactables) {
      if (!one.seat) continue;
      const [x, y, z] = one.seat.position;
      const ahead = [x - Math.sin(one.seat.yaw) * 1.2, z - Math.cos(one.seat.yaw) * 1.2];
      expect(blocked(ahead[0], y, ahead[1]), one.id).toBe(false);
    }
  });
});
