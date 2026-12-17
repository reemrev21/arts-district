// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { DISTRICT_PATH, isDistrictPath, parseResume, saveResume, takeResume } from './route';

describe('isDistrictPath: 거리 주소인지', () => {
  it('/district 와 끝에 / 를 붙인 것은 거리다', () => {
    expect(DISTRICT_PATH).toBe('/district');
    expect(isDistrictPath('/district')).toBe(true);
    expect(isDistrictPath('/district/')).toBe(true);
  });

  it('시작 화면과 다른 주소는 거리가 아니다', () => {
    expect(isDistrictPath('/')).toBe(false);
    expect(isDistrictPath('')).toBe(false);
    expect(isDistrictPath('/credits/')).toBe(false);
    expect(isDistrictPath('/districts')).toBe(false);
    expect(isDistrictPath('/district/x')).toBe(false);
  });
});

describe('parseResume: 다시 연 뒤 돌아갈 자리', () => {
  const now = 1_000_000;
  const good = { place: 'natura', position: [1, 2, 3], yaw: 0.5, pitch: -0.1, at: now - 5_000 };

  it('모양이 맞고 오래되지 않았으면 읽는다', () => {
    expect(parseResume(JSON.stringify(good), now)).toEqual({ place: 'natura', position: [1, 2, 3], yaw: 0.5, pitch: -0.1 });
  });

  it('1분이 지났거나 시각이 앞서 있으면 버린다', () => {
    expect(parseResume(JSON.stringify({ ...good, at: now - 61_000 }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...good, at: now + 1 }), now)).toBeNull();
  });

  it('비었거나 깨졌거나 모양이 다르면 버린다', () => {
    expect(parseResume(null, now)).toBeNull();
    expect(parseResume('{', now)).toBeNull();
    expect(parseResume('null', now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...good, place: '' }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...good, position: [1, 2] }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...good, position: [1, 2, 'x'] }), now)).toBeNull();
    expect(parseResume(JSON.stringify({ ...good, yaw: null }), now)).toBeNull();
  });
});

describe('saveResume / takeResume', () => {
  beforeEach(() => sessionStorage.clear());

  it('적어 둔 자리는 한 번만 꺼낸다', () => {
    saveResume({ place: 'artstreet', position: [4, 0, -2], yaw: 1, pitch: 0 });
    expect(takeResume()).toEqual({ place: 'artstreet', position: [4, 0, -2], yaw: 1, pitch: 0 });
    expect(takeResume()).toBeNull();
  });
});
