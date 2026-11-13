// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { CREDITS_URL, DISCLAIMER } from './credits';
import { createStart } from './start';

const counts = { heritage: 28, atelier: 35, archive: 31, natura: 99, cosmos: 11, salon: 84 };
const open = (over: Partial<Parameters<typeof createStart>[0]> = {}) => {
  createStart({ counts, webgl: true, onEnter: () => {}, ...over }).show();
  return document.querySelector('.start') as HTMLElement;
};

afterEach(() => document.body.replaceChildren());

describe('시작 화면', () => {
  it('공식 서비스가 아니라는 안내 문구를 그대로 싣는다', () => {
    const root = open();
    expect(root.querySelector('.start-disclaimer')?.textContent).toBe(DISCLAIMER);
  });

  it('두 출처의 이름과 이용조건, 출처 사이트 링크를 보여 준다', () => {
    const root = open();
    const legal = root.querySelector('.start-legal') as HTMLElement;
    expect(legal.textContent).toContain('스미스소니언 협회');
    expect(legal.textContent).toContain('CC0');
    expect(legal.textContent).toContain('국가유산청');
    expect(legal.textContent).toContain('공공누리 제1유형(출처표시)');
    const hrefs = [...legal.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(
      expect.arrayContaining(['https://www.si.edu/openaccess', 'https://www.data.go.kr', 'https://www.kogl.or.kr/info/license.do']),
    );
    // 바깥 사이트로 나가는 링크만 해당한다 (출처와 라이선스 페이지는 같은 사이트 안이다).
    const outbound = [...legal.querySelectorAll('a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    expect(outbound).toHaveLength(4);
    for (const a of outbound) expect(a.rel).toContain('noopener');
  });

  it('출처와 라이선스 페이지로 가는 링크를 둔다', () => {
    const link = open().querySelector('.start-credits') as HTMLAnchorElement;
    expect(link.textContent).toBe('출처와 라이선스');
    expect(link.getAttribute('href')).toBe(CREDITS_URL);
  });

  it('여섯 박물관과 수를 보여 주고, 소개 글의 합계는 3D 유물만 센다', () => {
    const root = open();
    const rows = [...root.querySelectorAll('.directory li')];
    expect(rows).toHaveLength(6);
    expect(rows[0].querySelector('.directory-count')?.textContent).toBe('28점');
    expect(rows[5].querySelector('.directory-name')?.textContent).toBe('SALON');
    expect(rows[5].querySelector('.directory-count')?.textContent).toBe('그림 84점');
    expect(root.querySelector('.start-lead')?.textContent).toContain('3D 유물 204점');
  });

  it('WebGL 이 없으면 입장 버튼 대신 안내를 보이고, 출처는 그대로 둔다', () => {
    const root = open({ webgl: false });
    expect(root.querySelector('.primary')).toBeNull();
    expect(root.querySelector('.start-fallback')).not.toBeNull();
    expect(root.querySelector('.start-disclaimer')?.textContent).toBe(DISCLAIMER);
    expect(root.querySelector('.start-credits')?.getAttribute('href')).toBe(CREDITS_URL);
  });
});
