// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapData } from './menu';
import { MAP_HINT, MAP_NUDGE, MAP_PAD, NUDGE_MS, TRAIL_MAX, createMinimap, mapView, extendTrail, pickDestination, pointOnMap, type Trail } from './minimap';

const map: MapData = {
  bounds: [-92, -70, 92, 98],
  road: [-170, 30, 170, 39],
  plaza: [-30, -20, 30, 26],
  pool: [-6, -2, 6, 10],
  sites: [
    { id: 'atelier', rect: [-22, -66, 22, -28], round: false },
    { id: 'heritage', rect: [12, 56, 56, 96], round: false },
  ],
};

describe('pointOnMap', () => {
  const box = { left: 100, top: 20, width: 184, height: 168 };

  it('지도 상자의 왼쪽 위 모서리는 지구의 북서쪽 끝이다', () => {
    expect(pointOnMap(map.bounds, box, 100, 20)).toEqual([-92, -70]);
  });

  it('지도 상자의 크기에 맞춰 거리 좌표로 늘린다', () => {
    const half = { left: 0, top: 0, width: 92, height: 84 };
    expect(pointOnMap(map.bounds, half, 46, 42)).toEqual([0, 14]);
  });
});

describe('mapView', () => {
  it('걸어 다닐 수 있는 범위 둘레에 여백을 둔다', () => {
    expect(mapView(map)).toEqual([-92 - MAP_PAD, -70 - MAP_PAD, 92 + MAP_PAD, 98 + MAP_PAD]);
  });

  it('범위 밖으로 나간 건물 자리도 잘리지 않게 넣는다', () => {
    const drum: MapData = { ...map, sites: [{ id: 'cosmos', rect: [-83, -70.5, -41, -28], round: true }] };
    expect(mapView(drum)[1]).toBe(-70.5 - MAP_PAD);
  });
});

describe('pickDestination', () => {
  it('박물관 자리를 누르면 그 박물관이다', () => {
    expect(pickDestination(map, 30, 70)).toEqual({ kind: 'museum', id: 'heritage' });
  });

  it('박물관이 아닌 곳을 누르면 그 자리다', () => {
    expect(pickDestination(map, -20, 10)).toEqual({ kind: 'spot', x: -20, z: 10 });
  });
});

describe('extendTrail', () => {
  it('처음 자리를 길의 시작으로 남긴다', () => {
    const trail: Trail = [];
    expect(extendTrail(trail, 0, 21)).toBe(true);
    expect(trail).toEqual([[[0, 21]]]);
  });

  it('조금 움직인 것은 남기지 않는다', () => {
    const trail: Trail = [[[0, 21]]];
    expect(extendTrail(trail, 0.4, 21)).toBe(false);
    expect(trail).toEqual([[[0, 21]]]);
  });

  it('한 걸음 넘게 걸으면 길을 잇는다', () => {
    const trail: Trail = [[[0, 21]]];
    expect(extendTrail(trail, 0, 19)).toBe(true);
    expect(trail).toEqual([
      [
        [0, 21],
        [0, 19],
      ],
    ]);
  });

  it('순간이동하면 길을 끊고 새로 시작한다', () => {
    const trail: Trail = [[[0, 21]]];
    extendTrail(trail, 60, -20);
    expect(trail).toEqual([[[0, 21]], [[60, -20]]]);
  });

  it('오래된 길은 지워서 정해진 길이를 넘지 않는다', () => {
    const trail: Trail = [];
    for (let i = 0; i < TRAIL_MAX + 50; i++) extendTrail(trail, i * 2, 0);
    expect(trail.flat()).toHaveLength(TRAIL_MAX);
    expect(trail.flat().at(-1)).toEqual([(TRAIL_MAX + 49) * 2, 0]);
  });
});

describe('createMinimap', () => {
  const make = () => {
    const onMuseum = vi.fn();
    const onSpot = vi.fn();
    const minimap = createMinimap({ map, onMuseum, onSpot });
    document.body.append(minimap.element);
    const chart = minimap.element.querySelector('svg')!;
    // jsdom 은 배치를 하지 않으므로 지도가 화면에 놓인 자리를 정해 준다 (1 px = 1 m).
    const view = mapView(map);
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width: view[2] - view[0], height: view[3] - view[1] }) as DOMRect;
    const clickAt = (x: number, z: number) => chart.dispatchEvent(new MouseEvent('click', { clientX: x - view[0], clientY: z - view[1], bubbles: true }));
    const moveTo = (x: number, z: number) => chart.dispatchEvent(new MouseEvent('pointermove', { clientX: x - view[0], clientY: z - view[1] }));
    const caption = minimap.element.querySelector('.minimap-caption')!;
    const pin = minimap.element.querySelector('.minimap-pin')!;
    return { minimap, chart, onMuseum, onSpot, clickAt, moveTo, caption, pin };
  };

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('박물관을 누르면 그 박물관으로 가자고 알린다', () => {
    const { onMuseum, onSpot, clickAt } = make();
    clickAt(0, -40);
    expect(onMuseum).toHaveBeenCalledWith('atelier');
    expect(onSpot).not.toHaveBeenCalled();
  });

  it('길을 누르면 그 자리로 가자고 알린다', () => {
    const { onMuseum, onSpot, clickAt } = make();
    clickAt(-40, 34);
    expect(onSpot).toHaveBeenCalledWith(-40, 34);
    expect(onMuseum).not.toHaveBeenCalled();
  });

  it('내 표시는 지금 자리에 놓이고 보는 쪽으로 돈다', () => {
    const { minimap } = make();
    // yaw 90° 는 서쪽을 본다: 북쪽이 위인 지도에서는 시계 반대 방향으로 90° 돈다.
    minimap.update(-38, -14, Math.PI / 2);
    expect(minimap.element.querySelector('.minimap-me')!.getAttribute('transform')).toBe('translate(-38 -14) rotate(-90)');
  });

  it('걸어온 길을 선으로 그린다', () => {
    const { minimap } = make();
    minimap.update(0, 21, 0);
    minimap.update(0, 18, 0);
    minimap.update(50, 18, 0);
    expect(minimap.element.querySelector('.minimap-trail')!.getAttribute('d')).toBe('M0 21L0 18M50 18');
  });

  it('박물관 자리에는 번호가 아니라 이름을 적는다', () => {
    const { minimap } = make();
    const names = [...minimap.element.querySelectorAll('.minimap-name')].map((node) => node.textContent);
    expect(names).toEqual(['ATELIER', 'HERITAGE']);
  });

  it('박물관마다 문이 있는 쪽을 표시한다', () => {
    const onMuseum = vi.fn();
    const withDoors: MapData = { ...map, sites: map.sites.map((site) => ({ ...site, door: [0, site.rect[3]] as [number, number] })) };
    const minimap = createMinimap({ map: withDoors, onMuseum, onSpot: vi.fn() });
    expect(minimap.element.querySelectorAll('.minimap-door')).toHaveLength(2);
  });

  it('지도를 눌러 옮겨 갈 수 있다고 늘 적어 둔다', () => {
    const { caption } = make();
    expect(caption.textContent).toBe(MAP_HINT);
  });

  it('박물관에 마우스를 올리면 그 앞으로 간다고 알린다', () => {
    const { moveTo, caption, pin } = make();
    moveTo(0, -40);
    expect(caption.textContent).toBe('ATELIER 앞으로 이동');
    expect(pin.classList.contains('is-shown')).toBe(false);
  });

  it('길에 마우스를 올리면 그 자리에 갈 곳을 표시하고, 벗어나면 지운다', () => {
    const { chart, moveTo, caption, pin } = make();
    moveTo(-40, 34);
    expect(caption.textContent).toBe('이 자리로 이동');
    expect(pin.classList.contains('is-shown')).toBe(true);
    expect(pin.getAttribute('transform')).toBe('translate(-40 34)');
    chart.dispatchEvent(new MouseEvent('pointerleave'));
    expect(caption.textContent).toBe(MAP_HINT);
    expect(pin.classList.contains('is-shown')).toBe(false);
  });

  it('설 수 없는 자리에는 갈 곳을 표시하지 않는다', () => {
    const minimap = createMinimap({ map, onMuseum: vi.fn(), onSpot: vi.fn(), canStand: () => false });
    const chart = minimap.element.querySelector('svg')!;
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    chart.dispatchEvent(new MouseEvent('pointermove', { clientX: 50, clientY: 60 }));
    expect(minimap.element.querySelector('.minimap-caption')!.textContent).toBe(MAP_HINT);
    expect(minimap.element.querySelector('.minimap-pin')!.classList.contains('is-shown')).toBe(false);
  });

  it('알림을 띄우면 말풍선이 잠깐 보였다가 사라진다', () => {
    vi.useFakeTimers();
    const { minimap } = make();
    minimap.nudge();
    expect(minimap.element.classList.contains('is-nudged')).toBe(true);
    expect(minimap.element.querySelector('.minimap-nudge')!.textContent).toBe(MAP_NUDGE);
    vi.advanceTimersByTime(NUDGE_MS);
    expect(minimap.element.classList.contains('is-nudged')).toBe(false);
    vi.useRealTimers();
  });

  it('지도를 누르면 알림을 바로 거둔다', () => {
    const { minimap, clickAt } = make();
    minimap.nudge();
    clickAt(0, -40);
    expect(minimap.element.classList.contains('is-nudged')).toBe(false);
  });

  it('숨기면 보이지 않는다', () => {
    const { minimap } = make();
    minimap.setVisible(false);
    expect(minimap.element.hidden).toBe(true);
  });
});

describe('예술의 거리 표시', () => {
  const withArt: MapData = { ...map, artStreet: [52, 30, 92, 39] };
  const make = (data: MapData) => {
    document.body.innerHTML = '';
    const onMuseum = vi.fn();
    const onSpot = vi.fn();
    const onArtStreet = vi.fn();
    const minimap = createMinimap({ map: data, onMuseum, onSpot, onArtStreet });
    document.body.append(minimap.element);
    const chart = minimap.element.querySelector('svg')!;
    const view = mapView(data);
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width: view[2] - view[0], height: view[3] - view[1] }) as DOMRect;
    const at = (type: string, x: number, z: number) => chart.dispatchEvent(new MouseEvent(type, { clientX: x - view[0], clientY: z - view[1] }));
    return { minimap, onSpot, onArtStreet, at };
  };

  it('그 자리를 고르면 예술의 거리로 간다', () => {
    expect(pickDestination(withArt, 80, 34)).toEqual({ kind: 'artstreet' });
    expect(pickDestination(withArt, 40, 34)).toEqual({ kind: 'spot', x: 40, z: 34 });
    expect(pickDestination(map, 80, 34)).toEqual({ kind: 'spot', x: 80, z: 34 });
  });

  it('차도 동쪽 끝에 "예술의 거리 →" 를 적고, 누르면 예술의 거리로 가자고 알린다', () => {
    const { minimap, onSpot, onArtStreet, at } = make(withArt);
    expect(minimap.element.querySelector('.minimap-art')!.textContent).toBe('예술의 거리 →');
    at('click', 80, 34);
    expect(onArtStreet).toHaveBeenCalledTimes(1);
    expect(onSpot).not.toHaveBeenCalled();
  });

  it('마우스를 올리면 어디로 가는지 적는다', () => {
    const { minimap, at } = make(withArt);
    at('pointermove', 80, 34);
    expect(minimap.element.querySelector('.minimap-caption')!.textContent).toBe('예술의 거리로 이동');
  });

  it('표시할 자리를 주지 않으면 적지 않는다', () => {
    expect(make(map).minimap.element.querySelector('.minimap-art')).toBeNull();
  });
});
