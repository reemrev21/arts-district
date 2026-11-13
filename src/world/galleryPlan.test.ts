import { describe, expect, it } from 'vitest';
import { standAt } from '../player/stepPlayer';
import { buildArtStreetPlan } from './artStreetPlan';
import { buildGalleryRooms, roomAt, WALL_SLOT } from './galleryPlan';
import { inRect, rectsOverlap } from './types';

const plan = buildArtStreetPlan();
const { layout } = plan;
const rooms = buildGalleryRooms(layout);

describe('buildGalleryRooms', () => {
  it('갤러리는 셋이고 그림 목록의 자리 이름(g1·g2·g3)과 같다', () => {
    expect(rooms.map((one) => one.id)).toEqual(['g1', 'g2', 'g3']);
    expect(new Set(rooms.map((one) => one.name)).size).toBe(3);
  });
  it('갤러리는 role 이 gallery 인 건물에 하나씩 있다', () => {
    const galleries = layout.buildings.filter((one) => one.role === 'gallery').map((one) => one.id);
    expect(layout.galleries.map((one) => one.building).sort()).toEqual([...galleries].sort());
  });
  it('방은 거리의 걷는 바닥에서 멀리 떨어져 있고 서로 겹치지 않는다', () => {
    for (const room of rooms) {
      for (const floor of plan.floors) expect(rectsOverlap(room.rect, floor, 60)).toBe(false);
      for (const other of rooms) if (other !== room) expect(rectsOverlap(room.rect, other.rect, 10)).toBe(false);
    }
  });
  it('방마다 벽 자리가 열 개이고, 모두 방 안의 벽에 붙어 방 안쪽을 본다', () => {
    for (const room of rooms) {
      expect(room.slots).toHaveLength(10);
      expect(new Set(room.slots.map((one) => one.id)).size).toBe(10);
      for (const slot of room.slots) {
        const [x, y, z] = slot.position;
        expect(inRect(room.rect, x, z)).toBe(true);
        // 벽에서 5cm 안쪽
        const toWall = Math.min(x - room.rect[0], room.rect[2] - x, z - room.rect[1], room.rect[3] - z);
        expect(toWall).toBeLessThan(0.05);
        // 보는 쪽으로 1m 가면 방 안이다
        expect(inRect(room.rect, x + slot.face[0], z + slot.face[1], -0.5)).toBe(true);
        expect(y + slot.height / 2).toBeLessThan(room.height - 0.5);
        expect(y - slot.height / 2).toBeGreaterThan(0.8);
        expect([slot.width, slot.height]).toEqual([WALL_SLOT.width, WALL_SLOT.height]);
      }
    }
  });
  it('같은 벽의 자리는 서로 겹치지 않는다', () => {
    for (const room of rooms)
      for (const a of room.slots)
        for (const b of room.slots) {
          if (a === b || a.face[0] !== b.face[0] || a.face[1] !== b.face[1]) continue;
          expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeGreaterThanOrEqual(WALL_SLOT.width + 0.4);
        }
  });
  it('구석에서 만나는 두 벽의 자리도 서로 닿지 않는다', () => {
    for (const room of rooms)
      for (const slot of room.slots) {
        const along = slot.face[0] ? [room.rect[1], room.rect[3], slot.position[2]] : [room.rect[0], room.rect[2], slot.position[0]];
        expect(Math.min(along[2] - along[0], along[1] - along[2])).toBeGreaterThanOrEqual(WALL_SLOT.width / 2 + 0.4);
      }
  });
  it('들어와 서는 자리는 방 안이고 막혀 있지 않으며, 나가는 문이 손 닿는 곳에 있다', () => {
    for (const room of rooms) {
      const [x, , z] = room.entry.position;
      expect(inRect(room.rect, x, z, -0.5)).toBe(true);
      expect(standAt(plan.walkable, x, z)).not.toBeNull();
      expect(Math.hypot(room.exit.position[0] - x, room.exit.position[2] - z)).toBeLessThan(room.exit.radius);
    }
  });
  it('문 앞에 나와 서는 자리는 거리의 걷는 바닥이고 막혀 있지 않다', () => {
    for (const room of rooms) {
      const [x, , z] = room.door.stand.position;
      expect(plan.floors.some((floor) => inRect(floor, x, z))).toBe(true);
      expect(standAt(plan.walkable, x, z)).not.toBeNull();
      expect(Math.hypot(room.door.position[0] - x, room.door.position[2] - z)).toBeLessThan(room.door.radius);
    }
  });
  it('방은 벽으로 둘러막혀 걸어서 나갈 수 없다', () => {
    for (const room of rooms) {
      const [x0, z0, x1, z1] = room.rect;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      for (const [x, z] of [[x0 - 0.25, cz], [x1 + 0.25, cz], [cx, z0 - 0.25], [cx, z1 + 0.25], [x0 - 0.2, z0 - 0.2], [x1 + 0.2, z1 + 0.2]])
        expect(standAt(plan.walkable, x, z)).toBeNull();
    }
  });
});

describe('roomAt', () => {
  it('방 안에 있으면 그 방을, 거리에 있으면 null 을 돌려준다', () => {
    for (const room of rooms) expect(roomAt(rooms, room.entry.position[0], room.entry.position[2])).toBe(room);
    expect(roomAt(rooms, plan.arrival.position[0], plan.arrival.position[2])).toBeNull();
    for (const room of rooms) expect(roomAt(rooms, room.door.stand.position[0], room.door.stand.position[2])).toBeNull();
  });
});

describe('거리 계획 안의 갤러리', () => {
  it('문마다 "‹이름› 들어가기", 방마다 "거리로 나가기"와 긴 의자, 벽 자리가 있다', () => {
    expect(plan.galleries.map((one) => one.id)).toEqual(['g1', 'g2', 'g3']);
    for (const room of plan.galleries) {
      const enter = plan.interactables.find((one) => one.kind === 'gallery' && one.gallery === room.id);
      expect(enter?.label).toBe(`${room.name} 들어가기`);
      expect(plan.interactables.filter((one) => one.kind === 'leave' && one.gallery === room.id).map((one) => one.label)).toEqual(['거리로 나가기']);
      expect(plan.interactables.some((one) => one.kind === 'bench' && inRect(room.rect, one.position[0], one.position[2]))).toBe(true);
    }
  });
  it('갤러리의 표지에는 그 갤러리의 이름을 쓴다', () => {
    for (const one of layout.galleries) expect(layout.signs[one.sign].text).toBe(one.name);
  });
});
