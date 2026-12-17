import { describe, expect, it } from 'vitest';
import { MUSEUMS } from '../data/museums';
import { standAt } from '../player/stepPlayer';
import { COSMOS_DRUM, PAVE, SITES, arrival, buildDistrictPlan, titleView } from './districtPlan';
import { setGateBox } from './passagePlan';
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

  it.each([16 / 9, 3 / 2, 1, 9 / 19.5])('시작 화면에서 보는 자리(화면 비 %f)는 ATELIER 앞 광장 바닥이고 막혀 있지 않다', (aspect) => {
    const [x, y, z] = titleView(aspect).position;
    const { placement, podium } = SITES.atelier;
    expect(y).toBe(PAVE);
    expect(plan.walkable.groundHeightAt(x, z, y)).toBeCloseTo(y);
    expect(blocked(x, y, z)).toBe(false);
    // 기단 계단보다 앞(광장 쪽)이고, 문보다 오른쪽이다.
    expect(z).toBeGreaterThan(placement.z + podium.depth + podium.stairDepth);
    expect(x).toBeGreaterThan(placement.x);
  });

  it.each([16 / 9, 3 / 2, 1, 9 / 19.5])('시작 화면(화면 비 %f)에서 ATELIER 입구는 화면 오른쪽, 너비의 70~80% 쯤에 보인다', (aspect) => {
    const fov = 68;
    const view = titleView(aspect, fov);
    const [x, , z] = view.position;
    const [fx, fz] = [-Math.sin(view.yaw), -Math.cos(view.yaw)];
    const [rx, rz] = [-fz, fx];
    const [dx, dz] = [SITES.atelier.placement.x - x, SITES.atelier.placement.z - z];
    const ahead = dx * fx + dz * fz;
    expect(ahead).toBeGreaterThan(0);
    const screenX = 0.5 + (0.5 * (dx * rx + dz * rz)) / ahead / (Math.tan((fov * Math.PI) / 360) * aspect);
    expect(screenX).toBeGreaterThan(0.7);
    expect(screenX).toBeLessThan(0.8);
  });

  it('시작 화면은 건물 정면을 비스듬히 본다: 화면이 좁을수록 입구 쪽으로 더 돌아서고, 자리는 같다', () => {
    const wide = titleView(16 / 9);
    const tall = titleView(9 / 19.5);
    expect(tall.position).toEqual(wide.position);
    expect(tall.yaw).toBeLessThan(wide.yaw);
    // 정면(문을 향한 -z)을 똑바로 보지 않고, 건물을 따라 왼쪽(-x)으로 비낀다.
    const [fx, fz] = [-Math.sin(wide.yaw), -Math.cos(wide.yaw)];
    expect(fx).toBeLessThan(-0.5);
    expect(fz).toBeLessThan(0);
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

  // 눈에 보이는 건물 벽 안쪽에는 설 수 없어야 한다 (충돌 상자가 외관보다 작으면 벽을 뚫고 들어간다).
  const solid = (id: keyof typeof SITES, x: number, z: number) => standAt(plan.walkable, ...placePoint(SITES[id].placement, x, z)) === null;

  it('코스모스: 원통 벽 안으로 걸어 들어갈 수 없다', () => {
    const { x, z, r } = COSMOS_DRUM;
    for (let a = 0; a < 360; a += 0.5) {
      for (const inset of [0.02, 0.5, 1.5, 4]) {
        const rad = (a * Math.PI) / 180;
        expect(solid('cosmos', x + Math.sin(rad) * (r - inset), z + Math.cos(rad) * (r - inset)), `${a}° 안쪽 ${inset}m`).toBe(true);
      }
    }
  });

  it('아틀리에의 탑과 아카이브의 벽 아래 띠 안으로 걸어 들어갈 수 없다', () => {
    for (let x = 12.1; x < 22; x += 0.5) expect(solid('atelier', x, 1.1), `atelier ${x}`).toBe(true);
    for (let x = -24.2; x < 24.3; x += 0.5) expect(solid('archive', x, 0.25), `archive ${x}`).toBe(true);
  });

  it.each(MUSEUMS.map((museum) => museum.id))('%s: 기단 위에서 문 쪽으로 가도 바닥이 꺼지지 않는다', (id) => {
    const { podium, placement } = SITES[id];
    const top = PAVE + podium.height;
    for (let x = -podium.half + 0.5; x <= podium.half - 0.5; x += 0.5) {
      for (let d = podium.depth - 0.5; d >= -3; d -= 0.1) {
        const [px, pz] = placePoint(placement, x, d);
        if (!standAt(plan.walkable, px, pz, top)) continue;
        expect(plan.walkable.groundHeightAt(px, pz, top), `${id} x${x} z${d.toFixed(1)}`).toBe(top);
      }
    }
  });

  it('나투라: 둥근 모서리 벽 안으로는 못 들어가고, 모서리 바깥에는 보이지 않는 벽이 없다', () => {
    // 1층 단은 폭 48, 깊이 39(z -1 ~ -40), 모서리 반지름 6 이다.
    for (const [cx, cz, from] of [
      [18, -7, 0],
      [18, -34, 90],
      [-18, -34, 180],
      [-18, -7, 270],
    ]) {
      for (let a = from + 10; a <= from + 80; a += 2.5) {
        const rad = (a * Math.PI) / 180;
        const at = (r: number): [number, number] => [cx + Math.sin(rad) * r, cz + Math.cos(rad) * r];
        expect(solid('natura', ...at(5.98)), `${a}° 벽 안쪽`).toBe(true);
        // 바깥쪽은 건물 자리만 놓고 잰다 (골목의 화단이 모서리 가까이에 있다).
        const [x, z] = at(6.75);
        const gap = Math.min(...SITES.natura.footprint.map((r) => Math.hypot(x - Math.min(r[2], Math.max(r[0], x)), z - Math.min(r[3], Math.max(r[1], z)))));
        expect(gap, `${a}° 벽 바깥`).toBeGreaterThanOrEqual(0.4);
      }
    }
  });

  it('차도 동쪽 끝에서 통로 안 철문 앞까지 걸어 들어갈 수 있다', () => {
    for (const x of [90, 93, 97]) expect(standAt(plan.walkable, x, 34.5), `${x}`).not.toBeNull();
  });

  it('철문이 닫혀 있으면 면을 넘지 못하고, 통로 옆 벽은 막혀 있다', () => {
    expect(standAt(plan.walkable, 98.5, 34.5)).toBeNull();
    expect(standAt(plan.walkable, 95, 30)).toBeNull();
  });

  // 문이 열려도 지구 쪽에서는 면 바로 뒤까지만 간다(그 너머는 예술의 거리가 맡는다).
  it('철문이 열리면 면(x 98)을 넘을 수 있지만 통로 끝까지는 가지 못한다', () => {
    const open = buildDistrictPlan();
    setGateBox(open.passage.gate, true);
    expect(standAt(open.walkable, 98.2, 34.5)).not.toBeNull();
    expect(standAt(open.walkable, 100, 34.5)).toBeNull();
  });

  it('차도 서쪽 끝은 그대로 화단으로 막혀 있다', () => {
    expect(standAt(plan.walkable, -90.8, 34.5)).toBeNull();
  });
});
