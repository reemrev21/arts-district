import { describe, expect, it } from 'vitest';
import { DEFAULT_LANG, pickLang } from './lang';

describe('pickLang: 언어를 정하는 차례', () => {
  it('주소의 ?lang= 이 가장 먼저다', () => {
    expect(pickLang('en', 'ko')).toBe('en');
    expect(pickLang('ko', 'en')).toBe('ko');
  });

  it('주소에 없거나 모르는 값이면 저장한 선택을 따른다', () => {
    expect(pickLang(null, 'ko')).toBe('ko');
    expect(pickLang('fr', 'ko')).toBe('ko');
    expect(pickLang(null, 'en')).toBe('en');
  });

  it('고른 적이 없으면 브라우저 언어와 상관없이 영어로 연다', () => {
    expect(DEFAULT_LANG).toBe('en');
    expect(pickLang(null, null)).toBe('en');
    expect(pickLang(null, 'xx')).toBe('en');
    expect(pickLang('fr', null)).toBe('en');
  });
});
