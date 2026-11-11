// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { museumById, roomKey } from '../data/museums';
import { buildInteriorPlan } from '../world/plan';
import { createFloorMap, floorView, nameFits } from './floorMap';

const heritage = museumById('heritage')!;
const plan = buildInteriorPlan(heritage, new Map([[roomKey(0, 'gW'), ['a', 'b']]]));

describe('floorView', () => {
  it('평면 둘레에 여백을 두고, 아래쪽은 출구 글자만큼 더 둔다', () => {
    expect(floorView([-27, -60, 27, 0])).toEqual([-29.7, -61.5, 29.7, 4.5]);
  });

  it('좁고 긴 건물은 좌우를 넓혀 지도가 길쭉해지지 않게 한다', () => {
    const [x0, z0, x1, z1] = floorView([-11, -60, 22, 0]);
    expect((x1 - x0) / (z1 - z0)).toBeCloseTo(0.9);
    expect((x0 + x1) / 2).toBeCloseTo(5.5);
  });
});

describe('nameFits', () => {
  it('방보다 긴 이름은 적지 않는다', () => {
    expect(nameFits('로비', [-11, -16, 11, 0])).toBe(true);
    expect(nameFits('경복궁과 창덕궁', [-27, -60, -9, -16])).toBe(false);
    expect(nameFits('회랑', [-11, -60, -5, -16])).toBe(false);
  });
});

describe('createFloorMap', () => {
  const make = () => {
    const onSpot = vi.fn();
    const onFloor = vi.fn();
    const map = createFloorMap({ onSpot, onFloor });
    document.body.append(map.element);
    const chart = map.element.querySelector('svg')!;
    // jsdom 은 배치를 하지 않으므로 지도가 화면에 놓인 자리를 정해 준다 (1 px = 1 m).
    const [x0, z0, x1, z1] = floorView(plan.bounds);
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width: x1 - x0, height: z1 - z0 }) as DOMRect;
    const clickAt = (x: number, z: number) => chart.dispatchEvent(new MouseEvent('click', { clientX: x - x0, clientY: z - z0, bubbles: true }));
    const floorButtons = () => [...map.element.querySelectorAll<HTMLButtonElement>('.floormap-floors button')];
    return { map, chart, onSpot, onFloor, clickAt, floorButtons };
  };

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('거리에서는 숨고, 박물관 안에서 보인다', () => {
    const { map } = make();
    expect(map.element.hidden).toBe(true);
    map.setPlan(plan);
    expect(map.element.hidden).toBe(false);
    map.setPlan(null);
    expect(map.element.hidden).toBe(true);
  });

  it('지금 층의 방만 그린다', () => {
    const { map, chart } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 0, roomKey(0, 'lobby'));
    expect(chart.querySelectorAll('.floormap-room')).toHaveLength(plan.rooms.filter((room) => room.floor === 0).length);
    expect(chart.querySelectorAll('.floormap-room.is-court')).toHaveLength(1);
    map.update(0, -3, 0, 1, roomKey(1, 'lobby'));
    // 2층에서는 안마당이 뚫려 있어 방이 아니라 빈 자리로 그린다.
    expect(chart.querySelectorAll('.floormap-room.is-court')).toHaveLength(0);
    expect(chart.querySelectorAll('.floormap-void')).toHaveLength(1);
  });

  it('유물 자리와 엘리베이터를 표시하고, 출구는 1층에만 표시한다', () => {
    const { map, chart } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 0, null);
    expect(chart.querySelectorAll('.floormap-item')).toHaveLength(2);
    expect(chart.querySelectorAll('.floormap-lift')).toHaveLength(1);
    expect(chart.querySelectorAll('.floormap-exit')).toHaveLength(1);
    map.update(0, -3, 0, 1, null);
    expect(chart.querySelectorAll('.floormap-item')).toHaveLength(0);
    expect(chart.querySelectorAll('.floormap-exit')).toHaveLength(0);
  });

  it('지금 있는 전시실을 밝히고 이름과 유물 수를 적는다', () => {
    const { map, chart } = make();
    map.setPlan(plan);
    map.update(-18, -30, 0, 0, roomKey(0, 'gW'));
    expect(chart.querySelectorAll('.is-here')).toHaveLength(1);
    expect(map.element.querySelector('.floormap-caption-room')!.textContent).toBe('경복궁과 창덕궁 · 유물 2점');
    expect(map.element.querySelector('.floormap-floor-title')!.textContent).toBe('궁궐');
    // 방과 방 사이(문턱)에서는 앞의 표시를 그대로 둔다.
    map.update(-9, -20, 0, 0, null);
    expect(map.element.querySelector('.floormap-caption-room')!.textContent).toBe('경복궁과 창덕궁 · 유물 2점');
  });

  it('내 표시는 지금 자리에 놓이고 보는 쪽으로 돈다', () => {
    const { map, chart } = make();
    map.setPlan(plan);
    map.update(-18, -30, Math.PI / 2, 0, null);
    expect(chart.querySelector('.minimap-me')!.getAttribute('transform')).toBe('translate(-18 -30) rotate(-90)');
  });

  it('방 안을 누르면 그 자리와 방을 알린다', () => {
    const { map, onSpot, clickAt } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 0, null);
    clickAt(18, -30);
    expect(onSpot).toHaveBeenCalledWith(18, -30, roomKey(0, 'gE'));
  });

  it('건물 밖이나 뚫린 자리를 누르면 아무 일도 없다', () => {
    const { map, onSpot, clickAt } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 1, null);
    clickAt(0, -36);
    clickAt(-29, -61);
    expect(onSpot).not.toHaveBeenCalled();
  });

  it('그 박물관의 층만큼 층 버튼을 두고, 지금 층 하나에만 표시한다', () => {
    const { map, floorButtons } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 1, null);
    expect(floorButtons().map((button) => button.textContent)).toEqual(heritage.floors.map((_, index) => `${index + 1}F`));
    expect(floorButtons().filter((button) => button.getAttribute('aria-current') === 'true').map((button) => button.textContent)).toEqual(['2F']);
  });

  it('다른 층 버튼을 누르면 그 층 번호(0부터)를 알리고, 지금 층 버튼은 아무 일도 없다', () => {
    const { map, onFloor, floorButtons } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 0, null);
    floorButtons()[0].click();
    expect(onFloor).not.toHaveBeenCalled();
    floorButtons()[1].click();
    expect(onFloor).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('다른 박물관에 들어가면 평면을 새로 그린다', () => {
    const { map, chart } = make();
    map.setPlan(plan);
    map.update(0, -3, 0, 0, null);
    const atelier = buildInteriorPlan(museumById('atelier')!, new Map());
    map.setPlan(atelier);
    map.update(0, -3, 0, 0, null);
    expect(chart.getAttribute('aria-label')).toContain('ATELIER');
  });
});
