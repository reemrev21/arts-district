import { describe, expect, it } from 'vitest';
import { pickLang } from './lang';

describe('pickLang: 언어를 정하는 차례', () => {
  it('주소의 ?lang= 이 가장 먼저다', () => {
    expect(pickLang('en', 'ko', ['ko-KR'])).toBe('en');
    expect(pickLang('ko', 'en', ['en-US'])).toBe('ko');
  });

  it('주소에 없거나 모르는 값이면 저장한 선택을 따른다', () => {
    expect(pickLang(null, 'en', ['ko-KR'])).toBe('en');
    expect(pickLang('fr', 'ko', ['en-US'])).toBe('ko');
  });

  it('저장한 선택도 없으면 브라우저 언어 가운데 먼저 나오는 한국어나 영어를 따른다', () => {
    expect(pickLang(null, null, ['ko-KR', 'en-US'])).toBe('ko');
    expect(pickLang(null, null, ['ja-JP', 'en-GB', 'ko'])).toBe('en');
    expect(pickLang(null, 'xx', ['fr-FR', 'ko_KR'])).toBe('ko');
  });

  it('브라우저 언어에 둘 다 없으면 영어, 브라우저 언어를 알 수 없으면 한국어다', () => {
    expect(pickLang(null, null, ['fr-FR', 'de'])).toBe('en');
    expect(pickLang(null, null, [])).toBe('ko');
  });

  it('언어 이름의 앞부분만 같은 다른 언어는 한국어로 보지 않는다', () => {
    expect(pickLang(null, null, ['kok-IN'])).toBe('en');
  });
});
