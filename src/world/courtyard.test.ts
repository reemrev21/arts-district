import { describe, expect, it } from 'vitest';
import { COURT, courtColumns, courtPieces, deckTop, gardenLayout, modules, tileY } from './courtyard';
import { FLOOR_H } from './plan';
import type { Rect } from './types';

const rect: Rect = [-9, -48, 9, -24];
const door = { line: 'z' as const, at: -24, center: 0, width: 2.4 };

describe('안마당의 뼈대', () => {
  it('칸을 고르게 나눈다', () => {
    const { centres, joints, scale } = modules(0, 10, 1.2);
    expect(centres).toHaveLength(8);
    expect(joints).toHaveLength(9);
    expect(scale).toBeCloseTo(10 / 8 / 1.2);
    expect(joints[0]).toBe(0);
    expect(joints.at(-1)).toBeCloseTo(10);
  });

  it('기둥은 네 모서리에 하나씩 서고, 문 앞은 비운다', () => {
    const columns = courtColumns(rect, [door]);
    const keys = columns.map(([x, z]) => `${x},${z}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const corner of ['-9,-48', '9,-48', '-9,-24', '9,-24']) expect(keys).toContain(corner);
    for (const [x, z] of columns) {
      if (z === door.at) expect(Math.abs(x - door.center)).toBeGreaterThan(door.width / 2 + COURT.columnR);
    }
    // 문이 기둥 자리에 걸리면 그 기둥은 서지 않는다.
    expect(courtColumns(rect, [{ ...door, center: 1.8 }])).toHaveLength(courtColumns(rect, []).length - 1);
  });

  it('난간은 위층에만 두르고, 처마는 맨 위에 한 번 두른다', () => {
    const pieces = courtPieces(rect, 2, [door]);
    const rails = pieces.filter((piece) => piece.model === 'railing');
    expect(rails.length).toBeGreaterThan(40);
    for (const rail of rails) expect(rail.at[1]).toBeCloseTo(deckTop(1));
    const eaves = pieces.filter((piece) => piece.model === 'eave_wood');
    expect(eaves).toHaveLength(pieces.filter((piece) => piece.model === 'eave_tile').length);
    for (const eave of eaves) expect(eave.at[1]).toBeGreaterThan(2 * FLOOR_H);
    expect(courtPieces(rect, 1, [door]).some((piece) => piece.model === 'railing')).toBe(false);
    // 난간 기둥은 모서리에서 겹치지 않는다.
    const posts = pieces.filter((piece) => piece.model === 'rail_post').map((piece) => piece.at.join(','));
    expect(new Set(posts).size).toBe(posts.length);
  });

  it('기와는 마당 쪽으로 내려간다', () => {
    expect(tileY(12, COURT.eaveOut)).toBeLessThan(tileY(12, 0));
    expect(tileY(12, -COURT.eaveBack)).toBeGreaterThan(tileY(12, 0));
  });
});

describe('안마당의 정원', () => {
  const garden = gardenLayout(rect);
  it('모든 것이 마당 안에 놓인다', () => {
    for (const one of [...garden.stones, ...garden.rocks, ...garden.lanterns, ...garden.shrubs, ...garden.tufts, garden.tree]) {
      expect(one.x).toBeGreaterThan(rect[0] + 0.8);
      expect(one.x).toBeLessThan(rect[2] - 0.8);
      expect(one.z).toBeGreaterThan(rect[1] + 0.8);
      expect(one.z).toBeLessThan(rect[3] - 0.8);
    }
  });
  it('디딤돌은 문 앞에서 시작해 나무를 비켜 간다', () => {
    expect(garden.stones[0].z).toBeGreaterThan(rect[3] - 2);
    for (const stone of garden.stones) expect(Math.hypot(stone.x - garden.tree.x, stone.z - garden.tree.z)).toBeGreaterThan(2);
  });
  it('풀은 디딤돌 위에 나지 않고, 돌과 석등은 의자 자리를 비운다', () => {
    for (const tuft of garden.tufts) for (const stone of garden.stones) expect(Math.hypot(stone.x - tuft.x, stone.z - tuft.z)).toBeGreaterThanOrEqual(0.75);
    // 의자: 마당 가운데에서 x ±4.5, z +5 (plan.ts)
    for (const one of [...garden.rocks, ...garden.lanterns, ...garden.shrubs]) {
      for (const bx of [-4.5, 4.5]) expect(Math.abs(one.x - bx) > 1.3 || Math.abs(one.z - -31) > 0.9).toBe(true);
    }
  });
  it('같은 마당이면 늘 같은 자리다', () => {
    expect(gardenLayout(rect)).toEqual(garden);
  });
});
