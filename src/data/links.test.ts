import { describe, expect, it } from 'vitest';
import { externalUrl, onSite } from './links';

describe('externalUrl', () => {
  it('https 주소는 그대로 돌려준다', () => {
    expect(externalUrl('https://www.si.edu/openaccess')).toBe('https://www.si.edu/openaccess');
    expect(externalUrl('https://n2t.net/ark:/65665/ng49ca746a5-1ec6')).toBe('https://n2t.net/ark:/65665/ng49ca746a5-1ec6');
  });

  it('http 주소는 https 로 바꾼다', () => {
    expect(externalUrl('http://n2t.net/ark:/65665/ys7e9eeb878')).toBe('https://n2t.net/ark:/65665/ys7e9eeb878');
  });

  it.each([
    ['javascript 주소', 'javascript:alert(1)'],
    ['대소문자를 섞은 javascript 주소', 'JaVaScRiPt:alert(1)'],
    ['앞에 공백을 둔 javascript 주소', '  javascript:alert(1)'],
    ['data 주소', 'data:text/html,<script>alert(1)</script>'],
    ['vbscript 주소', 'vbscript:msgbox(1)'],
    ['file 주소', 'file:///etc/passwd'],
    ['blob 주소', 'blob:https://example.org/1'],
    ['계정 정보로 꾸민 주소', 'https://www.si.edu@evil.test/'],
    ['상대 경로', '/credits/'],
    ['빈 글', ''],
    ['주소가 아닌 글', 'not a url'],
  ])('%s 는 링크로 쓰지 않는다', (_label, raw) => {
    expect(externalUrl(raw)).toBeNull();
  });

  it('글이 아닌 값은 null', () => {
    expect(externalUrl(undefined)).toBeNull();
    expect(externalUrl(null)).toBeNull();
    expect(externalUrl({ toString: () => 'https://www.si.edu/' })).toBeNull();
  });
});

describe('onSite', () => {
  it('그 사이트와 그 아래 호스트만 참', () => {
    expect(onSite('si.edu', ['si.edu'])).toBe(true);
    expect(onSite('3d-api.si.edu', ['si.edu'])).toBe(true);
    expect(onSite('evilsi.edu', ['si.edu'])).toBe(false);
    expect(onSite('si.edu.evil.test', ['si.edu'])).toBe(false);
  });
});
