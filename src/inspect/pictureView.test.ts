import { describe, expect, it } from 'vitest';
import { clampPan, fitZoom, maxZoom, zoomAt } from './pictureView';

const picture = { w: 2000, h: 1000 };
const view = { w: 1000, h: 800 };

describe('fitZoom', () => {
  it('그림 전체가 보이는 가장 큰 배율이다(여백을 뺀 자리에 맞춘다)', () => {
    expect(fitZoom(picture, view)).toBeCloseTo(0.5);
    expect(fitZoom({ w: 1000, h: 2000 }, view)).toBeCloseTo(0.4);
    // 여백은 가로·세로에서 각각 100 을 뺀다: (1000 - 100) / 2000
    expect(fitZoom(picture, view, 100)).toBeCloseTo(0.45);
  });

  it('자리가 없거나 그림 크기가 0 이어도 양수를 낸다', () => {
    expect(fitZoom(picture, { w: 0, h: 0 })).toBeGreaterThan(0);
    expect(fitZoom({ w: 0, h: 0 }, view)).toBeGreaterThan(0);
  });
});

describe('maxZoom', () => {
  it('받은 그림의 한 픽셀이 화면 두 픽셀이 될 때까지다', () => {
    expect(maxZoom(picture, 2000, 0.5)).toBe(2);
    // 더 큰 그림(4k)을 받으면 그만큼 더 확대할 수 있다
    expect(maxZoom(picture, 3000, 0.5)).toBe(3);
  });

  it('맞춤 배율보다 작아지지 않는다', () => {
    expect(maxZoom({ w: 100, h: 100 }, 100, 5)).toBe(5);
  });
});

describe('clampPan', () => {
  it('그림이 보이는 자리보다 작은 방향은 가운데에 둔다', () => {
    expect(clampPan({ zoom: 0.4, x: 300, y: -200 }, picture, view)).toEqual({ zoom: 0.4, x: 0, y: 0 });
  });

  it('그림이 더 크면 가장자리가 자리 안쪽으로 들어오지 않을 만큼만 옮긴다', () => {
    // 2000px 너비로 보이면 좌우로 500 씩, 높이는 1000 이라 위아래 100 씩
    expect(clampPan({ zoom: 1, x: 900, y: -900 }, picture, view)).toEqual({ zoom: 1, x: 500, y: -100 });
    expect(clampPan({ zoom: 1, x: -120, y: 40 }, picture, view)).toEqual({ zoom: 1, x: -120, y: 40 });
  });
});

describe('zoomAt', () => {
  const limits = { min: 0.5, max: 2 };

  it('가리킨 점 아래의 그림 자리가 그대로 있도록 확대한다', () => {
    const before = { zoom: 1, x: 0, y: 0 };
    const at = { x: 200, y: 50 };
    const after = zoomAt(before, 2, at, picture, view, limits);
    expect(after.zoom).toBe(2);
    // 그림 위의 같은 점: (at - pan) / zoom
    expect((at.x - after.x) / after.zoom).toBeCloseTo((at.x - before.x) / before.zoom);
    expect((at.y - after.y) / after.zoom).toBeCloseTo((at.y - before.y) / before.zoom);
  });

  it('최대·최소 배율을 넘지 않는다', () => {
    expect(zoomAt({ zoom: 1.5, x: 0, y: 0 }, 4, { x: 0, y: 0 }, picture, view, limits).zoom).toBe(2);
    expect(zoomAt({ zoom: 1, x: 0, y: 0 }, 0.1, { x: 0, y: 0 }, picture, view, limits).zoom).toBe(0.5);
  });

  it('축소해서 그림이 자리보다 작아지면 가운데로 돌아온다', () => {
    expect(zoomAt({ zoom: 1, x: 400, y: 80 }, 0.5, { x: 300, y: 0 }, picture, view, limits)).toEqual({ zoom: 0.5, x: 0, y: 0 });
  });

  it('숫자가 아닌 배율은 무시한다', () => {
    const state = { zoom: 1, x: 10, y: 0 };
    expect(zoomAt(state, Number.NaN, { x: 0, y: 0 }, picture, view, limits)).toEqual(state);
    expect(zoomAt(state, 0, { x: 0, y: 0 }, picture, view, limits)).toEqual(state);
  });
});
