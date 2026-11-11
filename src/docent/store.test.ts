// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDocentPrefs, nextRate, saveDocentPrefs } from './store';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('도슨트 저장값', () => {
  it('저장한 것이 없으면 기본값이다', () => {
    expect(loadDocentPrefs()).toEqual({ invited: false, rate: 1 });
  });

  it('저장하고 다시 읽는다', () => {
    saveDocentPrefs({ invited: true, rate: 1.25 });
    expect(localStorage.getItem('museum.docent')).not.toBeNull();
    expect(loadDocentPrefs()).toEqual({ invited: true, rate: 1.25 });
  });

  it('깨진 값이나 모르는 속도는 기본값으로 읽는다', () => {
    localStorage.setItem('museum.docent', '{"rate":3}');
    expect(loadDocentPrefs()).toEqual({ invited: false, rate: 1 });
    localStorage.setItem('museum.docent', 'x');
    expect(loadDocentPrefs()).toEqual({ invited: false, rate: 1 });
    localStorage.setItem('museum.docent', '{"invited":true,"rate":1.5}');
    expect(loadDocentPrefs()).toEqual({ invited: true, rate: 1.5 });
  });

  it('localStorage 가 막혀 있어도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadDocentPrefs()).toEqual({ invited: false, rate: 1 });
    expect(() => saveDocentPrefs({ invited: true, rate: 1.5 })).not.toThrow();
  });

  it('nextRate 는 1 → 1.25 → 1.5 → 1 로 돈다', () => {
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(1.5);
    expect(nextRate(1.5)).toBe(1);
  });
});
