import { describe, expect, it } from 'vitest';
import { exitTarget, roomsToKeep } from './salonFlow';

describe('roomsToKeep', () => {
  it('지금 방과 바로 앞 방만 남긴다 (지금 방이 먼저)', () => {
    expect(roomsToKeep('0:gW', '0:gE')).toEqual(['0:gE', '0:gW']);
  });
  it('처음 들어선 방은 그 방만 남긴다', () => {
    expect(roomsToKeep(null, '0:gW')).toEqual(['0:gW']);
  });
  it('같은 방에 다시 들어서면 한 번만 적는다', () => {
    expect(roomsToKeep('0:gW', '0:gW')).toEqual(['0:gW']);
  });
  it('방을 떠나 갈 곳이 없으면 앞 방만 남긴다', () => {
    expect(roomsToKeep('0:gW', null)).toEqual(['0:gW']);
    expect(roomsToKeep(null, null)).toEqual([]);
  });
});

describe('exitTarget', () => {
  it('거리를 받아 두었으면 앞마당의 문 앞으로 나간다', () => {
    expect(exitTarget(true)).toBe('forecourt');
  });
  it('거리를 받지 못했으면 박물관 지구의 통로 입구 앞으로 나간다', () => {
    expect(exitTarget(false)).toBe('passage');
  });
});
