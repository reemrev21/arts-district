import { describe, expect, it } from 'vitest';
import { towerBoxes, towerStyle } from './towers';

describe('towerStyle', () => {
  it('건물의 tone 으로 네 가지 외벽 가운데 하나를 고른다', () => {
    expect(towerStyle(0)).toBe(0);
    expect(towerStyle(0.26)).toBe(1);
    expect(towerStyle(0.99)).toBe(3);
  });
  it('tone 이 1 이면 처음으로 돌아간다', () => expect(towerStyle(1)).toBe(0));
});

describe('towerBoxes', () => {
  const boxes = towerBoxes([10, 20, 30, 50], 40);
  it('건물 하나는 상자 여섯 개를 넘지 않는다', () => expect(boxes.length).toBeLessThanOrEqual(6));
  it('몸통은 땅에서 건물 높이까지 선다', () => {
    expect(boxes[0]).toEqual({ part: 'wall', box: [10, 0, 20, 30, 40, 50] });
  });
  it('옥상 난간은 높이 0.9 m, 두께 0.3 m 로 지붕 둘레를 돈다', () => {
    const parapet = boxes.filter((b) => b.part === 'trim' && b.box[1] === 40);
    expect(parapet).toHaveLength(4);
    for (const { box } of parapet) {
      expect(box[4]).toBeCloseTo(40.9);
      expect(Math.min(box[3] - box[0], box[5] - box[2])).toBeCloseTo(0.3);
    }
  });
  it('아랫단은 높이 4.5 m 로 벽에서 0.15 m 나온다', () => {
    const base = boxes.find((b) => b.part === 'trim' && b.box[1] === 0)!;
    expect(base.box).toEqual([9.85, 0, 19.85, 30.15, 4.5, 50.15]);
  });
  it('아랫단보다 낮은 건물에는 아랫단을 두르지 않는다', () => {
    expect(towerBoxes([0, 0, 10, 10], 4).some((b) => b.part === 'trim' && b.box[1] === 0)).toBe(false);
  });
});
