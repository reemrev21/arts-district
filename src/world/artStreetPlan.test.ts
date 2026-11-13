import { describe, expect, it } from 'vitest';
import { assignPictures, buildArtStreetPlan, frontOf, pictureSlots } from './artStreetPlan';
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
    // 갤러리 방의 긴 의자는 따로 센다
    const seats = plan.interactables.filter((one) => one.kind === 'bench' && !one.id.startsWith('artstreet-gallery-seat-'));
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

  it('표지의 글자는 갤러리 셋의 가상 이름과 "입구", 미술관 이름뿐이다 ("준비 중"은 없다)', () => {
    const names = layout.galleries.map((one) => one.name);
    expect(names).toEqual(['들녘 화랑', '식탁 화랑', '물결 화랑']);
    expect(new Set(layout.signs.map((one) => one.text))).toEqual(new Set([...names, '입구', '06 SALON · 회화관']));
    expect(layout.signs.filter((one) => one.text === '06 SALON · 회화관')).toHaveLength(1);
  });

  it('미술관 문: 기둥 사이 가운데에서 "06 SALON 들어가기"로 회화관에 들어간다', () => {
    const door = plan.interactables.filter((one) => one.kind === 'enter');
    expect(door).toHaveLength(1);
    expect(door[0]).toMatchObject({ id: 'artstreet-museum', museum: 'salon', label: '06 SALON 들어가기' });
    const [x, , z] = door[0].position;
    const [x0, , x1, z1] = layout.forecourt;
    expect(x).toBeCloseTo((layout.portico.columns[1] + layout.portico.columns[2]) / 2, 5);
    expect(x).toBeGreaterThan(x0);
    expect(x).toBeLessThan(x1);
    // 문은 앞마당의 남쪽 끝(건물 앞면)에 있다.
    expect(z1 - z).toBeLessThan(1);
    expect(z1 - z).toBeGreaterThan(0);
  });

  it('미술관 앞에 서는 자리는 앞마당 안이고 막힌 곳이 아니며, 나올 때는 문을 등진다', () => {
    const { front } = plan.museum;
    const [x0, z0, x1, z1] = layout.forecourt;
    const [x, , z] = front.position;
    expect(x).toBeGreaterThan(x0);
    expect(x).toBeLessThan(x1);
    expect(z).toBeGreaterThan(z0);
    expect(z).toBeLessThan(z1);
    expect(plan.walkable.colliders.some((c) => x > c.min[0] - 0.4 && x < c.max[0] + 0.4 && z > c.min[2] - 0.4 && z < c.max[2] + 0.4)).toBe(false);
    // 문은 남쪽(+z)에 있으므로 나와서는 북쪽(-z)을 본다: yaw 0.
    expect(front.yaw).toBeCloseTo(0, 5);
    const doorAt = plan.interactables.find((one) => one.kind === 'enter')!.position;
    expect(Math.hypot(doorAt[0] - x, doorAt[2] - z)).toBeGreaterThan(plan.interactables.find((one) => one.kind === 'enter')!.radius);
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

  it('글자 판의 크기는 미술관 이름이 3.6 × 0.56m, 나머지는 0.9 × 0.34m', () => {
    for (const board of plan.signBoards) {
      expect([board.width, board.height]).toEqual(board.text === '06 SALON · 회화관' ? [3.6, 0.56] : [0.9, 0.34]);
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

describe('pictureSlots: 그림을 거는 자리', () => {
  const slots = pictureSlots(buildArtStreetPlan().layout);
  const slot = (id: string) => slots.find((one) => one.id === id)!;

  it('쇼윈도 셋과 이젤 여섯, 모두 아홉 자리다', () => {
    expect(slots.filter((one) => one.kind === 'window')).toHaveLength(3);
    expect(slots.filter((one) => one.kind === 'easel')).toHaveLength(6);
    expect(new Set(slots.map((one) => one.id)).size).toBe(9);
  });
  it('쇼윈도의 그림 면은 구운 액자의 습작 바로 앞, 액자 테두리 안쪽 크기다', () => {
    const n3 = slot('window-n3');
    expect(n3.position[0]).toBeCloseTo(19);
    expect(n3.position[1]).toBeCloseTo(1.6);
    expect(n3.position[2]).toBeCloseTo(-3.7 - 0.7 + 0.027);
    expect(n3.face).toEqual([0, 1]);
    expect(n3.width).toBeCloseTo(1.02);
    expect(n3.height).toBeCloseTo(0.72);
    const br2 = slot('window-br2');
    expect(br2.position[0]).toBeCloseTo(67 - 0.7 + 0.027);
    expect(br2.position[2]).toBeCloseTo(31);
    expect(br2.face).toEqual([1, 0]);
    expect(br2.width).toBeCloseTo(0.82);
    expect(br2.height).toBeCloseTo(1.12);
  });
  it('이젤의 그림 면은 화폭의 습작 바로 앞이다', () => {
    const east = slot('easel-3');
    expect(east.position[0]).toBeCloseTo(65 + 0.037);
    expect(east.position[1]).toBeCloseTo(1.15);
    expect(east.position[2]).toBeCloseTo(-6);
    expect(east.width).toBeCloseTo(0.58);
    expect(east.height).toBeCloseTo(0.76);
    // 이젤의 화폭은 가로 그림에 맞춰 넓힐 수 있다. 액자는 넓히지 못한다.
    expect(east.widest).toBeCloseTo(0.95);
    expect(slot('window-n3').widest).toBeCloseTo(1.02);
    const north = slot('easel-0');
    expect(north.position[2]).toBeCloseTo(3.55 - 0.037);
  });
  it('보는 자리는 그림 앞쪽 길 위이고 걸어서 닿는다', () => {
    const plan = buildArtStreetPlan();
    for (const one of slots) {
      const [x, , z] = one.reach;
      const ahead = (x - one.position[0]) * one.face[0] + (z - one.position[2]) * one.face[1];
      expect(ahead, one.id).toBeGreaterThan(0);
      expect(plan.floors.some((rect) => inRect(rect, x, z, one.radius)), one.id).toBe(true);
    }
  });
});

describe('assignPictures: 자리에 그림 나누기', () => {
  const slots = pictureSlots(buildArtStreetPlan().layout);
  const picture = (id: string, w: number, h: number) => ({ id, pixels: [w, h] as [number, number] });

  it('자리마다 그림을 하나씩, 같은 그림을 두 번 걸지 않는다', () => {
    const pictures = Array.from({ length: 9 }, (_, i) => picture(`p${i}`, 1000 + i * 100, 1000));
    const hung = assignPictures(slots, pictures);
    expect(hung).toHaveLength(9);
    expect(new Set(hung.map((one) => one.picture.id)).size).toBe(9);
    expect(new Set(hung.map((one) => one.slot.id)).size).toBe(9);
  });
  it('세로 그림은 세로 자리에, 가로 그림은 가로 자리에 먼저 간다', () => {
    const hung = assignPictures(slots, [picture('wide', 2000, 1200), picture('tall', 1000, 1400)]);
    const at = (id: string) => hung.find((one) => one.picture.id === id)!.slot;
    expect(at('wide').width).toBeGreaterThan(at('wide').height);
    expect(at('tall').height).toBeGreaterThan(at('tall').width);
  });
  it('세로 액자에는 가장 덜 넓적한 그림이 간다', () => {
    const pictures = [1.25, 1.57, 1.26, 1.24, 1.68, 1.33, 1.58, 1.3, 1.51].map((aspect, i) => picture(`p${i}`, 2048, Math.round(2048 / aspect)));
    const hung = assignPictures(slots, pictures);
    expect(hung.find((one) => one.slot.id === 'window-br2')!.picture.id).toBe('p3');
  });
  it('그림이 모자라면 남는 자리는 비워 두고, 남는 그림은 걸지 않는다', () => {
    expect(assignPictures(slots, [picture('a', 10, 10)])).toHaveLength(1);
    expect(assignPictures(slots.slice(0, 2), [picture('a', 10, 10), picture('b', 10, 10), picture('c', 10, 10)])).toHaveLength(2);
    expect(assignPictures(slots, [])).toEqual([]);
  });
  it('같은 입력이면 늘 같은 결과다', () => {
    const pictures = Array.from({ length: 9 }, (_, i) => picture(`p${i}`, 900 + ((i * 370) % 800), 1000));
    expect(assignPictures(slots, pictures)).toEqual(assignPictures(slots, [...pictures].reverse()));
  });
});
