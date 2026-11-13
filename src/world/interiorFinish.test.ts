import { describe, expect, it } from 'vitest';
import manifest from '../../data/manifest.json';
import { MUSEUMS, SALON, assignArtifacts, assignPaintings, museumOf, type AssignItem } from '../data/museums';
import { interiorFinish } from './interiorFinish';
import { CEILING, buildInteriorPlan } from './plan';

const items = manifest as unknown as { items?: AssignItem[] } | AssignItem[];
const all: AssignItem[] = Array.isArray(items) ? items : (items.items ?? []);
const plans = MUSEUMS.map((museum) => {
  const mine = all.filter((item) => museumOf(item.floor)?.id === museum.id);
  return buildInteriorPlan(museum, assignArtifacts(museum, mine));
});

describe('실내 마감 부품의 자리', () => {
  it('문짝 자리마다 문틀 토막이 셋(위와 양옆) 놓이고, 뚫린 통로에는 놓이지 않는다', () => {
    for (const plan of plans) {
      const frames = interiorFinish(plan, { beamDepth: 0 }).filter((piece) => piece.model === 'door_frame');
      const doors = plan.doors.filter((door) => door.kind !== 'portal');
      expect(frames).toHaveLength(doors.length * 3);
      for (const door of doors) {
        const head = frames.find((piece) => {
          const along = door.line === 'z' ? piece.at[0] : piece.at[2];
          const across = door.line === 'z' ? piece.at[2] : piece.at[0];
          return Math.abs(piece.at[1] - (door.y + door.height)) < 1e-6 && Math.abs(along - door.center) < 1e-6 && Math.abs(across - door.at) < 1e-6;
        });
        expect(head?.scale?.[0]).toBeCloseTo(door.width + 0.2);
        expect(head?.roll).toBeCloseTo(Math.PI);
      }
    }
  });

  it('전시 자리마다 1.1 m 앞 천장에 조명이 하나 달린다', () => {
    for (const plan of plans) {
      const heads = interiorFinish(plan, { beamDepth: 0.2 }).filter((piece) => piece.model === 'track_head');
      expect(heads).toHaveLength(plan.slots.length);
      plan.slots.forEach((slot, i) => {
        expect(Math.hypot(heads[i].at[0] - slot.position[0], heads[i].at[2] - slot.position[2])).toBeCloseTo(1.1);
        const open = plan.rooms.find((room) => room.id === slot.roomId)!.open;
        expect(heads[i].at[1]).toBeCloseTo(slot.position[1] + CEILING - (open ? 0 : 0.27));
      });
    }
  });

  it('천장 조명은 천장이 있는 로비와 홀에만, 방 안쪽 천장 높이에 놓인다', () => {
    for (const plan of plans) {
      const lights = interiorFinish(plan, { beamDepth: 0 }).filter((piece) => piece.model === 'downlight');
      const rooms = plan.rooms.filter((room) => (room.kind === 'lobby' || room.kind === 'hall') && !room.open);
      for (const room of rooms) {
        const [x0, z0, x1, z1] = room.rect;
        const mine = lights.filter(({ at }) => at[0] > x0 && at[0] < x1 && at[2] > z0 && at[2] < z1 && Math.abs(at[1] - (room.y + CEILING)) < 1e-6);
        expect(mine.length).toBeGreaterThan(0);
        for (const { at } of mine) expect(Math.min(at[0] - x0, x1 - at[0], at[2] - z0, z1 - at[2])).toBeGreaterThan(0.8);
      }
      for (const { at } of lights) {
        expect(rooms.some((room) => at[0] > room.rect[0] && at[0] < room.rect[2] && at[2] > room.rect[1] && at[2] < room.rect[3] && Math.abs(at[1] - (room.y + CEILING)) < 1e-6)).toBe(true);
      }
    }
  });

  it('빛나는 천장 판이 있는 양식에는 천장 조명을 놓지 않는다', () => {
    for (const plan of plans) expect(interiorFinish(plan, { beamDepth: 0, panels: true }).some((piece) => piece.model === 'downlight')).toBe(false);
  });

  it('천장에 보가 있으면 천장 조명은 보를 피해 칸 가운데에 놓인다', () => {
    const spacing = 3.6;
    for (const plan of plans) {
      const lights = interiorFinish(plan, { beamDepth: 0.38, beams: { spacing, cross: true } }).filter((piece) => piece.model === 'downlight');
      expect(lights.length).toBeGreaterThan(0);
      for (const { at } of lights) {
        const room = plan.rooms.find((one) => !one.open && at[0] > one.rect[0] && at[0] < one.rect[2] && at[2] > one.rect[1] && at[2] < one.rect[3] && Math.abs(at[1] - (one.y + CEILING)) < 1e-6)!;
        for (const [value, lo, hi] of [[at[0], room.rect[0], room.rect[2]], [at[2], room.rect[1], room.rect[3]]]) {
          const count = Math.max(1, Math.round((hi - lo) / spacing));
          const bay = (hi - lo) / count;
          const offset = (value - lo) / bay;
          expect(Math.abs(offset - Math.floor(offset) - 0.5)).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('받침이 있는 전시대마다 밑을 두르는 띠가 네 변에 놓인다', () => {
    for (const plan of plans) {
      const edges = interiorFinish(plan, { beamDepth: 0 }).filter((piece) => piece.model === 'plinth_edge');
      const stands = plan.slots.filter((slot) => slot.stand[2] >= 0.05);
      expect(edges).toHaveLength(stands.length * 4);
      stands.forEach((slot, i) => {
        const four = edges.slice(i * 4, i * 4 + 4);
        const [w, d] = slot.stand;
        expect(four.map((piece) => piece.scale![0]).sort()).toEqual([d + 0.028, d + 0.028, w + 0.028, w + 0.028].sort());
        for (const piece of four) {
          const reach = Math.hypot(piece.at[0] - slot.position[0], piece.at[2] - slot.position[2]);
          expect(Math.min(Math.abs(reach - w / 2), Math.abs(reach - d / 2))).toBeLessThan(1e-6);
          expect(piece.at[1]).toBeCloseTo(slot.position[1]);
        }
      });
    }
  });
});

describe('회화관의 마감', () => {
  const pictures = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].flatMap((place) => Array.from({ length: 14 }, (_, i) => ({ id: `${place}-${i}`, place })));
  const plan = buildInteriorPlan(SALON, assignPaintings(SALON, pictures));
  const pieces = interiorFinish(plan, { beamDepth: 0 });

  it('벽에 건 그림에는 전시대 밑 띠가 없다', () => {
    expect(pieces.filter((piece) => piece.model === 'plinth_edge')).toHaveLength(0);
  });

  it('그림마다 1.1 m 앞 천장에 조명이 하나 달린다', () => {
    expect(pieces.filter((piece) => piece.model === 'track_head')).toHaveLength(84);
  });
});
