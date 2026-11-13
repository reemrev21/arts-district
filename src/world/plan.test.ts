import { describe, expect, it } from 'vitest';
import manifest from '../../data/manifest.json';
import { MUSEUMS, SALON, assignArtifacts, assignPaintings, museumOf, type AssignItem } from '../data/museums';
import { FLOOR_H, WALL_T, buildInteriorPlan, hungBounds, hungSlots, roomAt } from './plan';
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

describe('다른 박물관의 평면은 회화관을 더해도 그대로다', () => {
  const before: Record<string, [number, number, number, number]> = {
    heritage: [28, 59, 115, -7724.97],
    atelier: [35, 61, 109, -6318.57],
    archive: [31, 74, 121, -7994.69],
    natura: [99, 114, 238, -26484.86],
    cosmos: [11, 37, 65, -2223.06],
  };
  it.each(plans)('$museum.name', ({ museum, plan }) => {
    const sum = plan.slots.reduce((s, o) => s + o.position[0] * 3 + o.position[2] * 7 + o.position[1], 0);
    expect([plan.slots.length, plan.furniture.length, plan.colliders.length, Number(sum.toFixed(2))]).toEqual(before[museum.id]);
  });
});

describe('회화관(SALON) 내부 평면', () => {
  const places = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
  const pictures = places.flatMap((place) => Array.from({ length: 14 }, (_, i) => ({ id: `${place}-${i}`, place })));
  const plan = buildInteriorPlan(SALON, assignPaintings(SALON, pictures));
  const hungRooms = plan.rooms.filter((room) => room.display === 'hung');
  const hung = plan.slots.filter((slot) => slot.display === 'hung');

  it('그림 방은 여섯이고 경고 없이 14점씩 모두 걸린다', () => {
    expect(plan.warnings).toEqual([]);
    expect(hungRooms).toHaveLength(6);
    expect(plan.slots).toHaveLength(84);
    for (const room of hungRooms) expect(hung.filter((slot) => slot.roomId === room.id).map((slot) => slot.artifactId)).toEqual(room.artifactIds);
  });

  it('자리는 방 안의 벽에 붙고 방 안쪽을 본다', () => {
    for (const slot of hung) {
      const room = plan.rooms.find((one) => one.id === slot.roomId)!;
      const [x, , z] = slot.position;
      expect(inRect(room.rect, x, z)).toBe(true);
      const [fx, fz] = slot.facing;
      const toWall = fx > 0 ? x - room.rect[0] : fx < 0 ? room.rect[2] - x : fz > 0 ? z - room.rect[1] : room.rect[3] - z;
      expect(toWall).toBeCloseTo(WALL_T / 2 + 0.04, 5);
      expect(slot.position[1]).toBe(room.y);
      expect(slot.stand).toEqual([2.0, 0, 1.5]);
    }
  });

  it('문 구간과 겹치지 않고, 같은 벽의 자리는 2.4m 넘게 떨어진다', () => {
    for (const slot of hung) {
      const along = slot.facing[0] !== 0 ? slot.position[2] : slot.position[0];
      const line = slot.facing[0] !== 0 ? 'x' : 'z';
      const at = (line === 'x' ? slot.position[0] : slot.position[2]) - (line === 'x' ? slot.facing[0] : slot.facing[1]) * (WALL_T / 2 + 0.04);
      for (const door of plan.doors.filter((one) => one.rooms.includes(slot.roomId) && one.line === line && Math.abs(one.at - at) < 0.01)) {
        expect(Math.abs(door.center - along), `${slot.artifactId}`).toBeGreaterThan(door.width / 2 + 1.0);
      }
      for (const other of hung) {
        if (other === slot || other.roomId !== slot.roomId || other.facing[0] !== slot.facing[0] || other.facing[1] !== slot.facing[1]) continue;
        expect(Math.hypot(other.position[0] - slot.position[0], other.position[2] - slot.position[2])).toBeGreaterThanOrEqual(2.4);
      }
    }
  });

  it('그림 자리는 걸음을 막지 않고, 방마다 긴 의자가 둘 있다', () => {
    for (const slot of hung) {
      const [x, y, z] = [slot.position[0] + slot.facing[0] * 0.6, slot.position[1], slot.position[2] + slot.facing[1] * 0.6];
      const hit = plan.colliders.some((one) => x > one.min[0] && x < one.max[0] && z > one.min[2] && z < one.max[2] && y + 1 > one.min[1] && y + 1 < one.max[1]);
      expect(hit, slot.artifactId).toBe(false);
    }
    for (const room of hungRooms) expect(plan.furniture.filter((one) => one.kind === 'bench' && one.roomId === room.id)).toHaveLength(2);
  });

  it('벽 글씨의 넷째 줄은 그림 수다', () => {
    const graphics = plan.furniture.filter((one) => one.kind === 'graphic');
    expect(graphics).toHaveLength(6);
    for (const one of graphics) expect(one.text?.[3]).toBe('그림 14점');
  });

  it('그림이 없으면 자리 없이 빈 방이다', () => {
    const empty = buildInteriorPlan(SALON, assignPaintings(SALON, []));
    expect(empty.slots).toEqual([]);
    expect(empty.warnings).toEqual([]);
    expect(empty.rooms.filter((room) => room.display === 'hung')).toHaveLength(6);
  });

  it('2층까지 계단과 엘리베이터가 있다', () => {
    expect(plan.floors).toBe(2);
    expect(plan.stairs).toHaveLength(1);
    expect(plan.stops).toHaveLength(2);
  });

  it('hungBounds 는 벽에 건 그림의 가운데와 크기를 낸다 (폭은 벽을 따라 놓인다)', () => {
    for (const slot of hung) {
      const bounds = hungBounds(slot)!;
      expect(bounds.center[0]).toBeCloseTo(slot.position[0], 5);
      expect(bounds.center[1]).toBeCloseTo(slot.position[1] + 1.65, 5);
      expect(bounds.center[2]).toBeCloseTo(slot.position[2], 5);
      expect(bounds.size[1]).toBe(1.5);
      const [across, deep] = slot.facing[0] !== 0 ? [bounds.size[2], bounds.size[0]] : [bounds.size[0], bounds.size[2]];
      expect(across).toBe(2.0);
      expect(deep).toBeLessThan(0.2);
    }
  });
  it('hungBounds 는 받침대에 놓는 자리에는 null 이다', () => {
    const stood = plans[0].plan.slots[0];
    expect(hungBounds(stood)).toBeNull();
  });

  it('hungSlots 는 그림마다 벽 자리 하나를 낸다', () => {
    const slots = hungSlots(plan);
    expect(slots.map((one) => one.id)).toEqual(hung.map((slot) => slot.artifactId));
    for (const [index, one] of slots.entries()) {
      const slot = hung[index];
      expect(one.kind).toBe('wall');
      expect(one.face).toEqual(slot.facing);
      expect(one.position[1]).toBeCloseTo(slot.position[1] + 1.65, 5);
      expect([one.width, one.height, one.widest]).toEqual([2.0, 1.5, 2.0]);
      expect(one.reach[0]).toBeCloseTo(slot.position[0] + slot.facing[0] * 1.5, 5);
      expect(one.reach[2]).toBeCloseTo(slot.position[2] + slot.facing[1] * 1.5, 5);
      expect(one.radius).toBe(1.9);
      expect(one.yaw).toBeCloseTo(Math.atan2(slot.facing[0], slot.facing[1]), 5);
    }
  });
});
