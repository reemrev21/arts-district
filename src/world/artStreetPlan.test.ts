import { describe, expect, it } from 'vitest';
import { buildArtStreetPlan, frontZ } from './artStreetPlan';
import { yawToward } from './types';

const plan = buildArtStreetPlan();
const { layout } = plan;
// 걷는 사람의 반지름(0.4m)만큼 상자를 넓혀 본다 (districtPlan.test.ts 와 같은 방식).
const blocked = (x: number, z: number, y = 0) =>
  plan.walkable.colliders.some((b) => x > b.min[0] - 0.4 && x < b.max[0] + 0.4 && z > b.min[2] - 0.4 && z < b.max[2] + 0.4 && y + 1.8 > b.min[1] && y + 0.3 < b.max[1]);

describe('예술의 거리 토막의 계획', () => {
  it('출발 자리는 [1.5, 0, 0] 이고 +x 를 본다', () => {
    expect(plan.spawn.position).toEqual([1.5, 0, 0]);
    expect(plan.spawn.yaw).toBeCloseTo(yawToward(1, 0), 6);
  });

  it('출발 자리는 어떤 충돌 상자에도 들어 있지 않다', () => {
    expect(blocked(plan.spawn.position[0], plan.spawn.position[2])).toBe(false);
  });

  it('길 가운데(z=0)를 x 1 → 29 로 0.25m 씩 걸으면 어디에도 부딪히지 않는다', () => {
    for (let x = 1; x <= 29; x += 0.25) expect(blocked(x, 0), `x=${x}`).toBe(false);
  });

  it('토막 밖으로 나갈 수 없다: x 0.5 보다 앞, 29.5 보다 뒤에는 설 수 없다', () => {
    for (const z of [-3, 0, 3]) {
      expect(blocked(0.45, z), `서쪽 끝 z=${z}`).toBe(true);
      expect(blocked(29.55, z), `동쪽 끝 z=${z}`).toBe(true);
      expect(blocked(-5, z)).toBe(true);
      expect(blocked(35, z)).toBe(true);
    }
  });

  it('건물 앞면보다 안쪽으로 들어갈 수 없다', () => {
    for (const b of layout.buildings) {
      const sign = b.side === 'n' ? -1 : 1;
      expect(blocked((b.x0 + b.x1) / 2, frontZ(layout, b) + sign * 0.5), b.id).toBe(true);
    }
  });

  it('뒤로 물러난 건물 앞까지는 걸을 수 있다: n2 앞은 비어 있고, 같은 z 의 n1 앞은 막혀 있다', () => {
    expect(blocked(24, -3.6)).toBe(false);
    expect(blocked(4, -3.6)).toBe(true);
  });

  it('가로등 두 개에 충돌 상자가 있다 (한 변 0.4m)', () => {
    for (const lamp of layout.lamps) {
      const hit = plan.walkable.colliders.filter(
        (b) => Math.abs((b.min[0] + b.max[0]) / 2 - lamp.x) < 1e-6 && Math.abs((b.min[2] + b.max[2]) / 2 - lamp.z) < 1e-6 && Math.abs(b.max[0] - b.min[0] - 0.4) < 1e-6 && Math.abs(b.max[2] - b.min[2] - 0.4) < 1e-6,
      );
      expect(hit.length, lamp.id).toBe(1);
    }
  });

  it('카페 테이블과 화분 자리에는 설 수 없다', () => {
    expect(layout.tables?.length).toBeGreaterThan(0);
    expect(layout.planters?.length).toBeGreaterThan(0);
    for (const one of [...(layout.tables ?? []), ...(layout.planters ?? [])]) expect(blocked(one.x, one.z), `${one.x},${one.z}`).toBe(true);
  });

  it('길에 세운 이젤과 안내판 자리는 막혀 있다', () => {
    expect(layout.easels?.length).toBeGreaterThan(0);
    expect(layout.boards?.length).toBeGreaterThan(0);
    for (const one of [...(layout.easels ?? []), ...(layout.boards ?? [])]) expect(blocked(one.x, one.z), `${one.x},${one.z}`).toBe(true);
  });

  it('테이블 옆 의자 자리(x ± 0.6)도 막혀 있다', () => {
    for (const table of layout.tables ?? []) for (const dx of [-0.6, 0.6]) expect(blocked(table.x + dx, table.z)).toBe(true);
  });

  it('줄조명은 길을 가로지른다: 양 끝의 x 가 토막 안에 있고 높이는 4m 이상', () => {
    expect(layout.strings?.length).toBeGreaterThan(0);
    for (const one of layout.strings ?? []) {
      for (const x of [one.xn, one.xs]) expect(x > layout.ground.x0 && x < layout.ground.x1).toBe(true);
      expect(one.height).toBeGreaterThanOrEqual(4);
    }
  });

  it('땅 높이는 걸을 수 있는 어디에서나 0', () => {
    for (let x = 1; x <= 29; x += 2) for (const z of [-3, -1, 0, 1, 3]) expect(plan.walkable.groundHeightAt(x, z, 0)).toBe(0);
  });

  it('같은 쪽 건물끼리 x 범위가 겹치지 않고 0–30 을 빈틈없이 덮는다', () => {
    for (const side of ['n', 's'] as const) {
      const row = layout.buildings.filter((b) => b.side === side).sort((a, b) => a.x0 - b.x0);
      expect(row[0].x0).toBe(layout.ground.x0);
      expect(row[row.length - 1].x1).toBe(layout.ground.x1);
      for (let i = 1; i < row.length; i++) expect(row[i].x0).toBe(row[i - 1].x1);
    }
  });

  it('쇼윈도는 제 건물의 x 범위 안에 있고, 액자는 쇼윈도보다 작다', () => {
    const w = layout.window;
    const b = layout.buildings.find((one) => one.id === w.building)!;
    expect(b).toBeDefined();
    expect(w.x0).toBeGreaterThan(b.x0);
    expect(w.x1).toBeLessThan(b.x1);
    expect(w.frame.width).toBeLessThan(w.x1 - w.x0);
    expect(w.frame.height).toBeLessThan(w.top - w.sill);
    expect(w.frame.centerY - w.frame.height / 2).toBeGreaterThan(w.sill);
    expect(w.frame.centerY + w.frame.height / 2).toBeLessThan(w.top);
  });

  it('상호작용 지점은 없다 (시험 제작)', () => {
    expect(plan.interactables).toEqual([]);
  });
});
