import { describe, expect, it } from 'vitest';
import { fitTransform } from './fitTransform';

const size = (box: { min: number[]; max: number[] }, scale: number) => Math.max(...box.max.map((value, axis) => (value - box.min[axis]) * scale));

describe('fitTransform', () => {
  it('2mm 짜리 모델을 1.6m 로 키운다', () => {
    const box = { min: [0, 0, 0] as [number, number, number], max: [0.002, 0.001, 0.0005] as [number, number, number] };
    expect(size(box, fitTransform(box, 1.6).scale)).toBeCloseTo(1.6, 6);
  });

  it('40m 짜리 모델을 1.6m 로 줄인다', () => {
    const box = { min: [-20, 0, -5] as [number, number, number], max: [20, 12, 5] as [number, number, number] };
    expect(size(box, fitTransform(box, 1.6).scale)).toBeCloseTo(1.6, 6);
  });

  it('원점에서 벗어난 모델의 바닥 중심을 원점으로 옮긴다', () => {
    const box = { min: [10, 5, -30] as [number, number, number], max: [14, 7, -28] as [number, number, number] };
    const { scale, offset } = fitTransform(box, 1.6);
    const center = [(10 + 14) / 2, 5, (-30 + -28) / 2];
    center.forEach((value, axis) => expect(value * scale + offset[axis]).toBeCloseTo(0, 6));
  });

  it('크기가 0 이거나 값이 깨진 상자는 배율 1 로 둔다', () => {
    expect(fitTransform({ min: [1, 1, 1], max: [1, 1, 1] }, 1.6).scale).toBe(1);
    const broken = fitTransform({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }, 1.6);
    expect(broken.scale).toBe(1);
    expect(broken.offset).toEqual([0, 0, 0]);
  });
});
