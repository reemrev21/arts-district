import { describe, expect, it } from 'vitest';
import manifest from '../../data/manifest.json';
import { MUSEUMS, assignArtifacts, museumOf, type AssignItem } from '../data/museums';
import { FLOOR_H, buildInteriorPlan, roomAt } from './plan';
import { inRect } from './types';

const items = (manifest as unknown as { items?: AssignItem[] } | AssignItem[]);
const all: AssignItem[] = Array.isArray(items) ? items : (items.items ?? []);

const plans = MUSEUMS.map((museum) => {
  const mine = all.filter((item) => museumOf(item.floor)?.id === museum.id);
  const assignment = assignArtifacts(museum, mine);
  return { museum, mine, assignment, plan: buildInteriorPlan(museum, assignment) };
});

describe('유물 배정', () => {
  it('모든 유물이 정확히 한 전시실에 들어간다', () => {
    expect(all.length).toBeGreaterThan(0);
    const seen = new Map<string, number>();
    for (const { assignment } of plans) for (const ids of assignment.values()) for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
    expect(seen.size).toBe(all.length);
    expect([...seen.values()].every((count) => count === 1)).toBe(true);
  });
});

describe.each(plans)('$museum.name 내부 평면', ({ mine, plan }) => {
  it('경고 없이 모든 유물에 자리가 있다', () => {
    expect(plan.warnings).toEqual([]);
    expect(plan.slots.map((slot) => slot.artifactId).sort()).toEqual(mine.map((item) => item.id).sort());
  });

  it('전시 자리가 방 안에 있고 서로 겹치지 않는다', () => {
    for (const slot of plan.slots) {
      const room = plan.rooms.find((one) => one.id === slot.roomId)!;
      expect(inRect(room.rect, slot.position[0], slot.position[2])).toBe(true);
    }
    for (let i = 0; i < plan.slots.length; i++) {
      for (let j = i + 1; j < plan.slots.length; j++) {
        const [a, b] = [plan.slots[i], plan.slots[j]];
        // 벽을 사이에 두고 등을 맞댄 자리는 겹침이 아니다.
        if (a.roomId !== b.roomId) continue;
        const gap = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
        expect(gap, `${a.artifactId} / ${b.artifactId}`).toBeGreaterThan(Math.max(a.stand[0], b.stand[0]) * 0.9);
      }
    }
  });

  it('좁은 방의 대형 유물 두 점은 엇갈리게 놓여 서로 넉넉히 떨어진다', () => {
    const { plan } = plans.find(({ museum }) => museum.id === 'heritage')!;
    const pair = plan.slots.filter((slot) => slot.roomId === '1:gN');
    expect(pair).toHaveLength(2);
    const [a, b] = pair;
    expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeGreaterThan(9);
    // 받침대가 동서로도 겹치지 않아 그 사이로 지나갈 수 있다.
    expect(Math.abs(a.position[0] - b.position[0]) - (a.stand[0] + b.stand[0]) / 2).toBeGreaterThan(2);
  });

  it('안마당은 마루 쪽과 건너편 뒤뜰 마루 쪽, 두 문으로 드나든다', () => {
    const { plan } = plans.find(({ museum }) => museum.id === 'heritage')!;
    const glass = plan.doors.filter((door) => door.kind === 'glass');
    expect(glass.map((door) => [door.floor, door.at, door.center, door.rooms])).toEqual([
      [0, -24, 0, ['0:court', '0:hall']],
      [0, -48, 0, ['0:gN', '0:court']],
    ]);
    // 문 자리에는 벽도 가구도 서 있지 않아 걸어서 지나갈 수 있다.
    for (const door of glass) {
      for (const dz of [-1, -0.5, 0, 0.5, 1]) {
        const [x, y, z] = [door.center, 0.9, door.at + dz];
        const hit = plan.colliders.some((one) => x > one.min[0] - 0.3 && x < one.max[0] + 0.3 && y > one.min[1] && y < one.max[1] && z > one.min[2] && z < one.max[2]);
        expect(hit, `z=${z}`).toBe(false);
      }
    }
  });

  it('계단으로 모든 층에 오를 수 있다', () => {
    expect(plan.stairs.length).toBe(plan.floors - 1);
    for (const run of plan.stairs) {
      const x = (run.rect[0] + run.rect[2]) / 2;
      let y = run.y0;
      const steps = 200;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const z = run.dir < 0 ? run.rect[3] + (run.rect[1] - run.rect[3]) * t : run.rect[1] + (run.rect[3] - run.rect[1]) * t;
        y = plan.walkable.groundHeightAt(x, z, y);
      }
      expect(y).toBeCloseTo(run.y1, 3);
    }
  });

  it('층마다 엘리베이터 앞과 로비가 있다', () => {
    expect(plan.stops.length).toBe(plan.floors);
    for (const stop of plan.stops) {
      expect(roomAt(plan, stop.position[0], stop.position[2], stop.position[1])?.slot).toBe('lobby');
      expect(stop.position[1]).toBe(stop.floor * FLOOR_H);
    }
  });

  it('문 앞과 시작 지점이 막혀 있지 않다', () => {
    const blocked = (x: number, y: number, z: number) =>
      plan.colliders.some((b) => x > b.min[0] - 0.4 && x < b.max[0] + 0.4 && z > b.min[2] - 0.4 && z < b.max[2] + 0.4 && y + 1.8 > b.min[1] && y + 0.3 < b.max[1]);
    expect(blocked(plan.spawn.position[0], 0, plan.spawn.position[2])).toBe(false);
    for (const stop of plan.stops) expect(blocked(stop.position[0], stop.position[1], stop.position[2]), `stop ${stop.floor}`).toBe(false);
    for (const door of plan.doors) {
      for (const off of [-1.2, 0, 1.2]) {
        const [x, z] = door.line === 'z' ? [door.center, door.at + off] : [door.at + off, door.center];
        expect(blocked(x, door.y, z), `${door.rooms.join('→')} @${off}`).toBe(false);
      }
    }
  });
});
