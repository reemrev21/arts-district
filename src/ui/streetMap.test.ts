// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { buildArtStreetPlan } from '../world/artStreetPlan';
import { inRect } from '../world/types';
import { STREET_MAP_PAD, createStreetMap, streetMapData } from './streetMap';

const data = streetMapData(buildArtStreetPlan());

describe('streetMapData', () => {
  it('이름표는 광장, 카페, 음악 골목, 회화관, 박물관 지구 ← 다섯이다', () => {
    expect(data.labels.map((one) => one.text).sort()).toEqual(['광장', '박물관 지구 ←', '음악 골목', '카페', '회화관'].sort());
  });

  it('이름표는 모두 걷는 바닥 위에 놓인다', () => {
    for (const label of data.labels) expect(data.floors.some((floor) => inRect(floor, label.x, label.z)), label.text).toBe(true);
  });

  it('걷는 바닥은 x −12 ~ 83, z −46 ~ 69 를 넘지 않는다', () => {
    for (const [x0, z0, x1, z1] of data.floors) {
      expect(x0).toBeGreaterThanOrEqual(-12);
      expect(z0).toBeGreaterThanOrEqual(-46);
      expect(x1).toBeLessThanOrEqual(83);
      expect(z1).toBeLessThanOrEqual(69);
    }
  });

  it('갤러리 셋의 문 앞을 이름과 함께 표시한다 (걷는 바닥 위)', () => {
    const plan = buildArtStreetPlan();
    expect(data.galleries.map((one) => one.name)).toEqual(plan.galleries.map((one) => one.name));
    data.galleries.forEach((one, i) => {
      expect([one.x, one.z]).toEqual([plan.galleries[i].door.stand.position[0], plan.galleries[i].door.stand.position[2]]);
      expect(data.floors.some((floor) => inRect(floor, one.x, one.z)), one.name).toBe(true);
    });
    const { element } = createStreetMap(data, { size: 248 });
    expect([...element.querySelectorAll('.streetmap-gallery title')].map((one) => one.textContent)).toEqual(data.galleries.map((one) => one.name));
  });

  it('분수는 광장 가운데에 있다', () => {
    expect(data.fountain).toEqual({ x: 71, z: 0, r: 2.4 });
  });
});

describe('createStreetMap', () => {
  const view = [
    Math.min(...[...data.floors, ...data.footprints].map((one) => one[0])) - STREET_MAP_PAD,
    Math.min(...[...data.floors, ...data.footprints].map((one) => one[1])) - STREET_MAP_PAD,
    Math.max(...[...data.floors, ...data.footprints].map((one) => one[2])) + STREET_MAP_PAD,
    Math.max(...[...data.floors, ...data.footprints].map((one) => one[3])) + STREET_MAP_PAD,
  ];

  it('바닥과 건물, 분수, 이름표를 그린다', () => {
    const { element } = createStreetMap(data, { size: 248 });
    expect(element.getAttribute('viewBox')).toBe(`${view[0]} ${view[1]} ${view[2] - view[0]} ${view[3] - view[1]}`);
    expect(element.querySelectorAll('.streetmap-floor')).toHaveLength(data.floors.length);
    expect(element.querySelectorAll('.streetmap-building')).toHaveLength(data.footprints.length);
    expect(element.querySelectorAll('.streetmap-fountain')).toHaveLength(1);
    expect([...element.querySelectorAll('.streetmap-label')].map((one) => one.textContent)).toEqual(data.labels.map((one) => one.text));
  });

  it('내 표시는 지금 자리에 놓이고 보는 쪽으로 돈다', () => {
    const map = createStreetMap(data, { size: 248 });
    map.update(20, 0.5, Math.PI / 2);
    expect(map.element.querySelector('.streetmap-me')!.getAttribute('transform')).toBe('translate(20 0.5) rotate(-90)');
  });

  it('누른 자리를 거리 좌표로 알린다', () => {
    const onSpot = vi.fn();
    const { element } = createStreetMap(data, { size: 248, onSpot });
    // 화면의 1px 을 거리의 1m 로 놓는다.
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: view[2] - view[0], height: view[3] - view[1] }) as DOMRect;
    element.dispatchEvent(new MouseEvent('click', { clientX: 30 - view[0], clientY: 1 - view[1] }));
    expect(onSpot).toHaveBeenCalledWith(30, 1);
  });
});
