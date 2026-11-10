import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FloorNo } from '../data/types';
import { ATRIUM, FLOOR_HEIGHT, FOOTPRINT, arrivalPoint, buildLayout, groundHeightAt, roomsNear } from './layout';

const make = (counts: number[]) => {
  const items: { id: string; floor: FloorNo; room: string }[] = [];
  counts.forEach((count, index) => {
    for (let i = 0; i < count; i++) {
      items.push({ id: `f${index + 1}-${i}`, floor: (index + 1) as FloorNo, room: `room-${index + 1}-${i % 3}` });
    }
  });
  return items;
};

afterEach(() => vi.restoreAllMocks());

describe('buildLayout', () => {
  const items = make([0, 65, 41, 120, 13]);
  const layout = buildLayout(items);
  const slots = layout.rooms.flatMap((room) => room.slots.map((slot) => ({ slot, room })));

  it('모든 유물이 정확히 한 자리에 놓인다', () => {
    expect(slots.map(({ slot }) => slot.artifactId).sort()).toEqual(items.map((item) => item.id).sort());
  });

  it('어떤 두 전시대도 3.9m 이내에 있지 않다', () => {
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const [a, b] = [slots[i].slot.position, slots[j].slot.position];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThanOrEqual(3.9);
      }
    }
  });

  it('전시대는 자기 전시실 안, 아트리움 밖, 건물 안에 있다', () => {
    for (const { slot, room } of slots) {
      const [x, y, z] = slot.position;
      expect(slot.roomId).toBe(room.id);
      expect(x).toBeGreaterThanOrEqual(room.bounds.min[0]);
      expect(x).toBeLessThanOrEqual(room.bounds.max[0]);
      expect(z).toBeGreaterThanOrEqual(room.bounds.min[2]);
      expect(z).toBeLessThanOrEqual(room.bounds.max[2]);
      expect(y).toBe((room.floor - 1) * FLOOR_HEIGHT);
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThan(ATRIUM / 2);
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(FOOTPRINT / 2 - 3);
    }
  });

  it('유물이 없는 층에도 전시실 4개가 있다', () => {
    const first = layout.rooms.filter((room) => room.floor === 1);
    expect(first).toHaveLength(4);
    expect(first.every((room) => room.slots.length === 0)).toBe(true);
    expect(layout.rooms).toHaveLength(20);
  });

  it('같은 room 키의 유물은 한 전시실에 모인다', () => {
    const small = buildLayout(make([0, 12, 0, 0, 0]));
    const byKey = new Map<string, Set<string>>();
    for (const room of small.rooms) {
      for (const slot of room.slots) {
        const key = `room-2-${Number(slot.artifactId.split('-')[1]) % 3}`;
        if (!byKey.has(key)) byKey.set(key, new Set());
        byKey.get(key)!.add(room.id);
      }
    }
    for (const rooms of byKey.values()) expect(rooms.size).toBe(1);
  });

  it('전시실 이름표에는 그 전시실의 room 키가 들어 있다', () => {
    for (const room of layout.rooms) {
      if (!room.slots.length) continue;
      const item = items.find((candidate) => candidate.id === room.slots[0].artifactId)!;
      expect(room.label).toContain(item.room);
    }
  });

  it('한 층 정원을 넘으면 넘친 유물을 경고하고 나머지만 배치한다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const crowded = buildLayout(make([0, 400, 0, 0, 0]));
    const placed = crowded.rooms.flatMap((room) => room.slots);
    expect(placed.length).toBeGreaterThan(100);
    expect(placed.length).toBeLessThan(400);
    expect(new Set(placed.map((slot) => slot.artifactId)).size).toBe(placed.length);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0].join(' '))).toMatch(/f2-\d+/);
  });

  it('유물이 하나도 없어도 건물은 만들어진다', () => {
    const empty = buildLayout([]);
    expect(empty.rooms).toHaveLength(20);
    expect(empty.colliders.length).toBeGreaterThan(10);
  });

  it('전시대마다 충돌 상자가 있다', () => {
    const one = buildLayout(make([1, 0, 0, 0, 0]));
    const [x, , z] = one.rooms.flatMap((room) => room.slots)[0].position;
    expect(one.colliders.some((box) => box.min[0] < x && box.max[0] > x && box.min[2] < z && box.max[2] > z && box.min[1] <= 0.5)).toBe(true);
  });
});

describe('groundHeightAt', () => {
  it('1층 계단 중간은 1층과 2층 사이 높이다', () => {
    const height = groundHeightAt(0, -10.5, 4.5);
    expect(height).toBeGreaterThan(0);
    expect(height).toBeLessThan(FLOOR_HEIGHT);
  });

  it('2층 전시실 안에서는 2층 바닥 높이다', () => {
    expect(groundHeightAt(0, -24, 9.5)).toBe(9);
  });

  it('1층에 서 있으면 위층 바닥으로 올라가지 않는다', () => {
    expect(groundHeightAt(0, -24, 0)).toBe(0);
  });

  it('위층 아트리움 한가운데는 뚫려 있어 1층 바닥이다', () => {
    expect(groundHeightAt(0, 0, 9.5)).toBe(0);
  });

  it('계단 끝은 위층 바닥과 이어진다', () => {
    expect(groundHeightAt(9, -10.5, 9)).toBe(9);
    expect(groundHeightAt(10.5, -10.5, 9)).toBe(9);
    expect(groundHeightAt(-9, -10.5, 0)).toBe(0);
  });

  it('2층에서 3층으로 가는 계단은 남쪽에 있다', () => {
    const height = groundHeightAt(0, 10.5, 13.5);
    expect(height).toBeGreaterThan(9);
    expect(height).toBeLessThan(18);
  });

  it('꼭대기 층 위로는 계단이 없다', () => {
    expect(groundHeightAt(0, -10.5, 40)).toBe(36);
    expect(groundHeightAt(0, 10.5, 40)).toBeLessThanOrEqual(36);
  });
});

describe('roomsNear', () => {
  const layout = buildLayout(make([4, 4, 4, 4, 4]));

  it('플레이어가 있는 층의 가까운 전시실만 돌려준다', () => {
    const near = roomsNear(layout, [0, 9, -24], 10);
    expect(near.length).toBeGreaterThan(0);
    for (const id of near) expect(layout.rooms.find((room) => room.id === id)!.floor).toBe(2);
    expect(near).toContain(layout.rooms.find((room) => room.floor === 2 && room.bounds.min[2] < -30)!.id);
  });

  it('멀리 있는 전시실은 빼놓는다', () => {
    const near = roomsNear(layout, [0, 0, -30], 5);
    const south = layout.rooms.find((room) => room.floor === 1 && room.bounds.max[2] > 30)!;
    expect(near).not.toContain(south.id);
  });
});

describe('arrivalPoint', () => {
  const layout = buildLayout(
    Array.from({ length: 200 }, (_, index) => ({ id: `a${index}`, floor: ((index % 5) + 1) as 1 | 2 | 3 | 4 | 5, room: 'r' })),
  );
  it.each([1, 2, 3, 4, 5] as const)('%i층 도착 자리는 그 층 바닥 위이고 벽·전시대와 겹치지 않는다', (floor) => {
    const { position, yaw } = arrivalPoint(floor);
    const [x, y, z] = position;
    expect(y).toBe((floor - 1) * FLOOR_HEIGHT);
    expect(groundHeightAt(x, z, y)).toBe(y);
    expect(Number.isFinite(yaw)).toBe(true);
    const margin = 0.6;
    const hit = layout.colliders.find(
      (box) => box.max[1] > y + 0.3 && box.min[1] < y + 1.8 && x > box.min[0] - margin && x < box.max[0] + margin && z > box.min[2] - margin && z < box.max[2] + margin,
    );
    expect(hit).toBeUndefined();
  });
});
