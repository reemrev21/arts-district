import { describe, expect, it } from 'vitest';
import { PASSAGE, crossing, nearPassage, setGateBox, toDistrict, toStreet } from './passagePlan';
import { box } from './types';

describe('예술의 거리로 가는 통로', () => {
  it('면을 넘는 프레임에만 방향을 알린다', () => {
    expect(crossing(97.9, 98.1, 98)).toBe('east');
    expect(crossing(98.1, 97.9, 98)).toBe('west');
    expect(crossing(98.1, 98.3, 98)).toBeNull();
    expect(crossing(98, 98, 98)).toBeNull();
  });

  it('거리 좌표와 지구 좌표를 오간다', () => expect(toDistrict(...toStreet(98, 34.5))).toEqual([98, 34.5]));

  // 거리의 배치(data/artstreet-layout.json)에서 장소가 바뀌는 면은 x = −6 이다.
  it('지구의 면(x 98)은 거리의 면(x −6)과 같은 자리다', () => expect(toStreet(PASSAGE.swapX, 34.5)).toEqual([-6, 0]));

  it('입구 30m 안에서만 가깝다', () => {
    expect(nearPassage(63, 34)).toBe(true);
    expect(nearPassage(60, 34)).toBe(false);
    expect(nearPassage(0, 21)).toBe(false);
  });

  it('철문을 열면 충돌 상자가 땅 밑으로 내려가고, 닫으면 제 높이로 돌아온다', () => {
    const gate = box(97.6, 0, 32, 98, 4.5, 37);
    setGateBox(gate, true);
    expect(gate.max[1]).toBeLessThan(0);
    setGateBox(gate, false);
    expect([gate.min[1], gate.max[1]]).toEqual([0, PASSAGE.height]);
  });
});
