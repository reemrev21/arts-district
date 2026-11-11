import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { SECTION, detailMatrix, frameEdges, sectionRun } from './facadeDetails';

describe('sectionRun', () => {
  it('변의 길이를 부품 길이에 가장 가까운 개수로 나눠 빈틈없이 잇는다', () => {
    const run = sectionRun(-24, 0, 24, 0);
    expect(run).toHaveLength(43);
    expect(run[0].x).toBeCloseTo(-24 + 48 / 43 / 2);
    expect(run[42].x).toBeCloseTo(24 - 48 / 43 / 2);
    expect(run[0].stretch).toBeCloseTo(48 / 43 / SECTION);
    for (const piece of run) expect(piece.z).toBeCloseTo(0);
  });
  it('+x 로 가는 변은 +z 를 본다 (돌리지 않는다)', () => expect(sectionRun(0, 0, 5, 0)[0].yaw).toBeCloseTo(0));
  it('-z 로 가는 변은 +x 를 본다', () => expect(sectionRun(24, 0, 24, -40)[0].yaw).toBeCloseTo(Math.PI / 2));
  it('부품보다 짧은 변에도 하나는 놓는다', () => {
    const run = sectionRun(0, 0, 0.3, 0);
    expect(run).toHaveLength(1);
    expect(run[0].stretch).toBeCloseTo(0.3 / SECTION);
  });
});

describe('detailMatrix', () => {
  const apply = (detail: Parameters<typeof detailMatrix>[0], p: [number, number, number]) => {
    const v = new Vector3(...p).applyMatrix4(detailMatrix(detail));
    return [v.x, v.y, v.z].map((n) => Math.round(n * 1000) / 1000 + 0);
  };
  const base = { model: 'm', material: null as never };

  it('늘린 다음 z 축으로 굴리고, 그다음 y 축으로 돌려 자리에 놓는다', () => {
    expect(apply({ ...base, at: [10, 20, 30], scale: [2, 1, 1], roll: Math.PI / 2 }, [1, 0, 0])).toEqual([10, 22, 30]);
    expect(apply({ ...base, at: [0, 0, 0], yaw: Math.PI / 2 }, [0, 0, 1])).toEqual([1, 0, 0]);
    expect(apply({ ...base, at: [0, 0, 0], roll: Math.PI / 2, yaw: Math.PI / 2 }, [1, 0, 0])).toEqual([0, 1, 0]);
  });
});

describe('frameEdges', () => {
  it('창 네 변에 토막을 하나씩 놓고, 판이 창 바깥쪽에 오도록 굴린다', () => {
    const edges = frameEdges(0, 1, 4, 3, 0.5);
    expect(edges).toEqual([
      { at: [2, 1, 0.5], scale: [4.09, 1, 1], roll: 0 },
      { at: [2, 3, 0.5], scale: [4.09, 1, 1], roll: Math.PI },
      { at: [0, 2, 0.5], scale: [2, 1, 1], roll: -Math.PI / 2 },
      { at: [4, 2, 0.5], scale: [2, 1, 1], roll: Math.PI / 2 },
    ]);
  });
});
