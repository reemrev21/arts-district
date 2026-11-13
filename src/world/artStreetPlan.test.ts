import { describe, expect, it } from 'vitest';
import { buildArtStreetPlan, frontOf } from './artStreetPlan';
import { inRect, rectsOverlap, yawToward } from './types';

const plan = buildArtStreetPlan();
const { layout } = plan;
// 걷는 사람의 반지름(0.4m)만큼 상자를 넓혀 본다 (districtPlan.test.ts 와 같은 방식).
const blocked = (x: number, z: number, y = 0) =>
  plan.walkable.colliders.some((b) => x > b.min[0] - 0.4 && x < b.max[0] + 0.4 && z > b.min[2] - 0.4 && z < b.max[2] + 0.4 && y + 1.8 > b.min[1] && y + 0.3 < b.max[1]);
const free = (x: number, z: number) => !blocked(x, z);
const building = (id: string) => layout.buildings.find((one) => one.id === id)!;
const street = (id: string) => layout.streets.find((one) => one.id === id)!;

describe('예술의 거리의 계획', () => {
  it('출발 자리는 통로의 면 바로 동쪽이고 +x 를 본다', () => {
    expect(plan.spawn.position).toEqual([layout.passage.swapX + 0.5, 0, 0]);
    expect(plan.spawn.yaw).toBeCloseTo(yawToward(1, 0), 6);
    expect(free(plan.spawn.position[0], plan.spawn.position[2])).toBe(true);
  });

  it('안내 바로 오면 큰길 들머리 [2, 0, 0] 에 선다', () => {
    expect(plan.arrival.position).toEqual([2, 0, 0]);
    expect(plan.arrival.yaw).toBeCloseTo(yawToward(1, 0), 6);
    expect(free(2, 0)).toBe(true);
  });

  it('통로에서 미술관 앞마당과 골목 끝까지 걸어갈 수 있다', () => {
    for (const [x, z] of [[-5, 0], [15, 0], [45, 0], [66, 6], [71, 30], [71, 62], [71, -25], [71, -41]]) expect(free(x, z), `${x},${z}`).toBe(true);
  });

  it('길을 따라 0.25m 씩 걸으면 어디에도 부딪히지 않는다', () => {
    for (let x = -11; x <= 66; x += 0.25) expect(free(x, 0), `x=${x}`).toBe(true);
    for (let z = 4; z <= 68; z += 0.25) expect(free(71, z), `z=${z}`).toBe(true);
    for (let z = -4; z >= -42; z -= 0.25) expect(free(71, z), `z=${z}`).toBe(true);
    // 분수는 둘레로 돌아간다.
    for (let x = 62; x <= 80; x += 0.25) expect(free(x, 4.5), `분수 남쪽 x=${x}`).toBe(true);
    for (let z = -4.5; z <= 4.5; z += 0.25) expect(free(66, z), `분수 서쪽 z=${z}`).toBe(true);
  });

  it('건물 속, 분수, 길 밖에는 설 수 없다', () => {
    for (const [x, z] of [[15, 8], [71, 0], [45, -9], [90, 30], [71, -50], [-13, 0], [71, 72]]) expect(free(x, z), `${x},${z}`).toBe(false);
  });

  it('통로의 벽을 지나갈 수 없다', () => {
    for (const x of [-11, -6, -1]) for (const z of [-3, 3]) expect(free(x, z), `${x},${z}`).toBe(false);
  });

  it('건물 앞면보다 안쪽으로 들어갈 수 없다', () => {
    for (const b of layout.buildings) {
      const { a, b: end, out } = frontOf(layout, b);
      expect(free((a[0] + end[0]) / 2 - out[0] * 0.5, (a[1] + end[1]) / 2 - out[1] * 0.5), b.id).toBe(false);
    }
  });

  it('뒤로 물러난 건물 앞까지는 걸을 수 있다: n4 앞은 비어 있고, 같은 z 의 n1 앞은 막혀 있다', () => {
    expect(free(24, -3.6)).toBe(true);
    expect(free(4, -3.6)).toBe(false);
  });

  it('8.1 의 건물은 제자리에 있다', () => {
    expect(frontOf(layout, building('n2'))).toEqual({ a: [7.5, -4], b: [13.5, -4], out: [0, 1] });
    expect(frontOf(layout, building('s4'))).toEqual({ a: [21.5, 3.6], b: [30, 3.6], out: [0, -1] });
  });

  it('길이 꺾여도 앞면은 길 쪽을 본다', () => {
    // 큰길 B(남쪽으로 뻗음)의 왼쪽은 동쪽, 골목(북쪽으로 뻗음)의 왼쪽은 서쪽이다.
    const east = layout.buildings.find((one) => one.street === 'main-b' && one.side === 'l')!;
    expect(frontOf(layout, east).out).toEqual([-1, 0]);
    expect(frontOf(layout, east).a[0]).toBeCloseTo(71 + 4 + east.setback, 6);
    const west = layout.buildings.find((one) => one.street === 'alley' && one.side === 'l')!;
    expect(frontOf(layout, west).out).toEqual([1, 0]);
    expect(frontOf(layout, west).a[0]).toBeCloseTo(71 - 1.75 - west.setback, 6);
    const museum = layout.buildings.find((one) => one.role === 'museum')!;
    expect(frontOf(layout, museum)).toEqual({ a: [57, 69], b: [85, 69], out: [0, -1] });
    const cafe = layout.buildings.find((one) => one.role === 'cafe')!;
    expect(frontOf(layout, cafe)).toEqual({ a: [82, -11], b: [82, 3], out: [-1, 0] });
  });

  it('큰길은 폭 7~9m, 길이 110~140m, 골목은 폭 3~4m, 길이 30~40m', () => {
    const [a, b, alley] = [street('main-a'), street('main-b'), street('alley')];
    for (const one of [a, b]) {
      expect(one.half * 2).toBeGreaterThanOrEqual(7);
      expect(one.half * 2).toBeLessThanOrEqual(9);
    }
    // 큰길: 큰길 A, 광장을 가로질러 큰길 B 까지.
    const [, z0, , z1] = layout.square.rect;
    const length = a.length + (z1 - z0) / 2 + (z1 - z0) / 2 + b.length;
    expect(length).toBeGreaterThanOrEqual(110);
    expect(length).toBeLessThanOrEqual(140);
    expect(alley.half * 2).toBeGreaterThanOrEqual(3);
    expect(alley.half * 2).toBeLessThanOrEqual(4);
    expect(alley.length).toBeGreaterThanOrEqual(30);
    expect(alley.length).toBeLessThanOrEqual(40);
  });

  it('건물이 서로 겹치지 않는다', () => {
    expect(plan.footprints).toHaveLength(layout.buildings.length);
    plan.footprints.forEach((one, i) => {
      for (let j = i + 1; j < plan.footprints.length; j++) expect(rectsOverlap(one, plan.footprints[j], -0.01), `${layout.buildings[i].id} / ${layout.buildings[j].id}`).toBe(false);
    });
  });

  it('건물은 걷는 바닥(통로·길·광장·앞마당)을 차지하지 않는다', () => {
    const core = [
      [layout.passage.x0, -layout.passage.half, layout.passage.x1, layout.passage.half],
      layout.square.rect,
      layout.forecourt,
      ...layout.streets.map((one) => {
        const end = [one.origin[0] + one.dir[0] * one.length, one.origin[1] + one.dir[1] * one.length];
        const side = [Math.abs(one.dir[1]) * one.half, Math.abs(one.dir[0]) * one.half];
        return [Math.min(one.origin[0], end[0]) - side[0], Math.min(one.origin[1], end[1]) - side[1], Math.max(one.origin[0], end[0]) + side[0], Math.max(one.origin[1], end[1]) + side[1]];
      }),
    ] as [number, number, number, number][];
    plan.footprints.forEach((one, i) => {
      for (const floor of core) expect(rectsOverlap(one, floor, -0.01), `${layout.buildings[i].id}`).toBe(false);
    });
  });

  it('같은 길 같은 쪽의 건물은 빈틈없이 이어진다', () => {
    for (const one of layout.streets) {
      for (const side of ['l', 'r'] as const) {
        const row = layout.buildings.filter((b) => b.street === one.id && b.side === side).sort((p, q) => p.s0 - q.s0);
        expect(row.length, `${one.id} ${side}`).toBeGreaterThanOrEqual(3);
        expect(row[row.length - 1].s1, `${one.id} ${side}`).toBe(one.length);
        for (let i = 1; i < row.length; i++) expect(row[i].s0, row[i].id).toBe(row[i - 1].s1);
      }
    }
  });

  it('이웃한 건물은 높이와 벽 색이 다르다', () => {
    for (const one of layout.streets) {
      for (const side of ['l', 'r'] as const) {
        const row = layout.buildings.filter((b) => b.street === one.id && b.side === side).sort((p, q) => p.s0 - q.s0);
        for (let i = 1; i < row.length; i++) {
          expect(row[i].floors * row[i].floorHeight, row[i].id).not.toBe(row[i - 1].floors * row[i - 1].floorHeight);
          expect(row[i].wall, row[i].id).not.toBe(row[i - 1].wall);
        }
      }
    }
  });

  it('건물마다 구역이 정해져 있고, 구역은 넷이다', () => {
    expect(new Set(layout.buildings.map((one) => one.zone))).toEqual(new Set(['a1', 'a2', 'sq', 'b']));
    for (const id of ['n1', 'n2', 'n3', 'n4', 's1', 's2', 's3', 's4']) expect(building(id).zone, id).toBe('a1');
  });

  it('카페, 미술관, 갤러리 셋, 통로의 문이 있다', () => {
    const roles = layout.buildings.map((one) => one.role).filter(Boolean);
    expect(roles.filter((one) => one === 'cafe')).toHaveLength(1);
    expect(roles.filter((one) => one === 'museum')).toHaveLength(1);
    expect(roles.filter((one) => one === 'gallery')).toHaveLength(3);
    expect(roles.filter((one) => one === 'gate')).toHaveLength(2);
    expect(layout.windows.map((one) => building(one.building).role)).toEqual(['gallery', 'gallery', 'gallery']);
  });

  it('카페 테라스의 의자 네 곳에 앉을 수 있고 서쪽을 본다', () => {
    const seats = plan.interactables.filter((one) => one.kind === 'bench');
    expect(seats).toHaveLength(4);
    for (const seat of seats) {
      expect(seat.seat!.yaw).toBeCloseTo(yawToward(-1, 0));
      expect(inRect([77.5, -9, 81.5, 1], seat.seat!.position[0], seat.seat!.position[2])).toBe(true);
    }
    expect(new Set(seats.map((one) => one.id)).size).toBe(4);
  });

  it('가로등마다 충돌 상자가 있다 (한 변 0.4m)', () => {
    expect(layout.lamps.length).toBeGreaterThanOrEqual(8);
    expect(new Set(layout.lamps.map((one) => one.id)).size).toBe(layout.lamps.length);
    for (const lamp of layout.lamps) {
      const hit = plan.walkable.colliders.filter(
        (b) => Math.abs((b.min[0] + b.max[0]) / 2 - lamp.x) < 1e-6 && Math.abs((b.min[2] + b.max[2]) / 2 - lamp.z) < 1e-6 && Math.abs(b.max[0] - b.min[0] - 0.4) < 1e-6 && Math.abs(b.max[2] - b.min[2] - 0.4) < 1e-6,
      );
      expect(hit.length, lamp.id).toBe(1);
    }
  });

  it('탁자, 화분, 이젤, 안내판, 나무, 악기 자리에는 설 수 없다', () => {
    for (const list of [layout.tables, layout.planters, layout.easels, layout.boards, layout.trees]) {
      expect(list.length).toBeGreaterThan(0);
      for (const one of list) expect(free(one.x, one.z), `${one.x},${one.z}`).toBe(false);
    }
    expect(free(layout.music.x, layout.music.z)).toBe(false);
  });

  it('자전거, 광고 기둥, 꽃수레, 미술관 기둥 자리에는 설 수 없고, 모두 걷는 바닥 위에 있다', () => {
    const on = (x: number, z: number) => plan.floors.some((rect) => inRect(rect, x, z));
    const { bicycle, posterColumn, flowerCart } = layout.extras;
    const spots = [bicycle, posterColumn, flowerCart, ...layout.portico.columns.map((x) => ({ x, z: layout.portico.z }))];
    expect(spots).toHaveLength(7);
    for (const one of spots) {
      expect(free(one.x, one.z), `${one.x},${one.z}`).toBe(false);
      expect(on(one.x, one.z), `${one.x},${one.z}`).toBe(true);
    }
  });

  it('미술관의 문 앞(가운데 기둥 사이)까지 걸어 들어갈 수 있다', () => {
    expect(free(71, layout.portico.z)).toBe(true);
    expect(free(71, 68)).toBe(true);
  });

  it('큰길 B 에도 줄조명이 걸려 있다', () => {
    expect(layout.strings.filter((one) => one.street === 'main-b').length).toBeGreaterThanOrEqual(4);
  });

  it('탁자 옆 의자 자리(x ± 0.6)도 막혀 있다', () => {
    for (const table of layout.tables) for (const dx of [-0.6, 0.6]) expect(free(table.x + dx, table.z)).toBe(false);
  });

  it('길에 놓은 것은 모두 걷는 바닥 위에 있다', () => {
    const on = (x: number, z: number) => plan.floors.some((rect) => inRect(rect, x, z));
    for (const list of [layout.lamps, layout.tables, layout.planters, layout.easels, layout.boards, layout.trees, layout.seats, [layout.music]]) {
      for (const one of list) expect(on(one.x, one.z), `${one.x},${one.z}`).toBe(true);
    }
  });

  it('이젤은 여섯: 8.1 의 하나와 길·광장의 다섯', () => {
    expect(layout.easels.map((one) => [one.x, one.z])).toEqual([[19.2, 3.55], [40, -2.4], [52, 2.4], [65, -6], [76, 6], [73.6, 30]]);
  });

  it('줄조명은 제 길을 가로지른다: 양 끝이 길 안에 있고 높이는 4m 이상', () => {
    expect(layout.strings.length).toBeGreaterThan(0);
    for (const one of layout.strings) {
      const { length } = street(one.street);
      for (const s of [one.l, one.r]) expect(s > 0 && s < length, `${one.street} ${s}`).toBe(true);
      expect(one.height).toBeGreaterThanOrEqual(4);
    }
  });

  it('덩굴은 제 건물의 범위 안에서 자란다', () => {
    for (const one of layout.climbers) {
      const b = building(one.building);
      expect(b, one.building).toBeDefined();
      expect(one.s).toBeGreaterThanOrEqual(b.s0);
      expect(one.s).toBeLessThanOrEqual(b.s1);
    }
  });

  it('쇼윈도는 제 건물의 범위 안에 있고, 액자는 쇼윈도보다 작다', () => {
    expect(layout.windows).toHaveLength(3);
    for (const w of layout.windows) {
      const b = building(w.building);
      expect(w.s0).toBeGreaterThan(b.s0);
      expect(w.s1).toBeLessThan(b.s1);
      expect(w.frame.width).toBeLessThan(w.s1 - w.s0);
      expect(w.frame.height).toBeLessThan(w.top - w.sill);
      expect(w.frame.centerY - w.frame.height / 2).toBeGreaterThan(w.sill);
      expect(w.frame.centerY + w.frame.height / 2).toBeLessThan(w.top);
    }
    expect(layout.windows[0]).toMatchObject({ building: 'n3', s0: 17.4, s1: 20.6 });
  });

  it('표지의 글자는 "준비 중"과 미술관 이름뿐이다', () => {
    expect(new Set(layout.signs.map((one) => one.text))).toEqual(new Set(['준비 중', '06 SALON · 회화관']));
    expect(layout.signs.filter((one) => one.text === '06 SALON · 회화관')).toHaveLength(1);
  });

  it('글자 판은 표지마다 하나씩, 바탕판 바로 앞에서 표지가 보는 쪽을 본다', () => {
    expect(plan.signBoards).toHaveLength(layout.signs.length);
    plan.signBoards.forEach((board, i) => {
      const sign = layout.signs[i];
      expect(board.text).toBe(sign.text);
      // 바탕판의 앞면은 표지 자리에서 6mm 뒤다. 글자는 그 2mm 앞에 뜬다.
      expect(board.position[0]).toBeCloseTo(sign.x - sign.face[0] * 0.004, 6);
      expect(board.position[1]).toBe(sign.y);
      expect(board.position[2]).toBeCloseTo(sign.z - sign.face[1] * 0.004, 6);
      // 판의 앞(+z)을 yaw 만큼 돌리면 표지가 보는 쪽이다.
      expect(Math.sin(board.yaw)).toBeCloseTo(sign.face[0], 6);
      expect(Math.cos(board.yaw)).toBeCloseTo(sign.face[1], 6);
    });
  });

  it('글자 판의 크기는 미술관 이름이 3.6 × 0.56m, "준비 중"이 0.9 × 0.34m', () => {
    for (const board of plan.signBoards) {
      expect([board.width, board.height]).toEqual(board.text === '준비 중' ? [0.9, 0.34] : [3.6, 0.56]);
    }
  });

  it('땅 높이는 어디에서나 0', () => {
    for (const [x, z] of [[-5, 0], [15, 0], [66, 6], [71, 30], [71, -41]]) expect(plan.walkable.groundHeightAt(x, z, 0)).toBe(0);
  });

  it('지도에 그릴 걷는 바닥은 통로·큰길 A·광장·큰길 B·앞마당·골목 여섯 장이다', () => {
    expect(plan.floors).toHaveLength(6);
    for (const [x, z] of [[-5, 0], [15, 0], [66, 6], [71, 30], [71, 62], [71, -41]]) expect(plan.floors.some((rect) => inRect(rect, x, z)), `${x},${z}`).toBe(true);
  });
});
