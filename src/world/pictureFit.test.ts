import { describe, expect, it } from 'vitest';
import { fitInside, mountWidth } from './pictureFit';

describe('fitInside', () => {
  it('가로로 긴 그림은 폭에 맞춘다', () => {
    const fit = fitInside(2, { width: 1, height: 1 });
    expect(fit.width).toBeCloseTo(1);
    expect(fit.height).toBeCloseTo(0.5);
  });
  it('세로로 긴 그림은 높이에 맞춘다', () => {
    const fit = fitInside(0.5, { width: 1, height: 1 });
    expect(fit.width).toBeCloseTo(0.5);
    expect(fit.height).toBeCloseTo(1);
  });
  it('가장자리(margin)를 네 변에 남긴다', () => {
    const fit = fitInside(1, { width: 1.2, height: 0.8 }, 0.05);
    expect(fit.height).toBeCloseTo(0.7);
    expect(fit.width).toBeCloseTo(0.7);
  });
  it('비율을 바꾸지 않는다(자르거나 늘이지 않는다)', () => {
    for (const aspect of [0.4, 0.75, 1, 1.33, 2.5]) {
      const fit = fitInside(aspect, { width: 0.58, height: 0.76 }, 0.02);
      expect(fit.width / fit.height).toBeCloseTo(aspect);
      expect(fit.width).toBeLessThanOrEqual(0.54 + 1e-9);
      expect(fit.height).toBeLessThanOrEqual(0.72 + 1e-9);
    }
  });
  it('비율이나 자리가 쓸 수 없는 값이면 크기 0 을 돌려준다', () => {
    expect(fitInside(0, { width: 1, height: 1 })).toEqual({ width: 0, height: 0 });
    expect(fitInside(Number.NaN, { width: 1, height: 1 })).toEqual({ width: 0, height: 0 });
    expect(fitInside(1, { width: 0.1, height: 1 }, 0.05)).toEqual({ width: 0, height: 0 });
  });
});

describe('mountWidth: 바탕 화폭의 폭', () => {
  it('세로 자리에 가로 그림을 걸면 그림이 높이를 채우도록 화폭을 넓힌다', () => {
    const width = mountWidth(1.25, { width: 0.58, height: 0.76 }, 0.95, 0.025);
    expect(width).toBeCloseTo(0.71 * 1.25 + 0.05);
    const fit = fitInside(1.25, { width, height: 0.76 }, 0.025);
    expect(fit.height).toBeCloseTo(0.71);
  });
  it('가장 넓은 폭을 넘지 않는다', () => {
    expect(mountWidth(2.4, { width: 0.58, height: 0.76 }, 0.95, 0.025)).toBeCloseTo(0.95);
  });
  it('구운 습작을 덮어야 하므로 자리의 폭보다 좁아지지 않는다', () => {
    expect(mountWidth(0.5, { width: 0.58, height: 0.76 }, 0.95, 0.025)).toBeCloseTo(0.58);
    expect(mountWidth(Number.NaN, { width: 0.58, height: 0.76 }, 0.95, 0.025)).toBeCloseTo(0.58);
  });
  it('넓힐 수 없는 자리(액자)는 그대로다', () => {
    expect(mountWidth(1.6, { width: 0.82, height: 1.12 }, 0.82, 0.025)).toBeCloseTo(0.82);
  });
});
