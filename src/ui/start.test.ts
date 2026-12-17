// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANG_NAMES } from '../i18n/lang';
import { CONTACT_EMAIL } from '../site';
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

  it('출처와 라이선스 페이지로 가는 링크를 출처 곁에 둔다', () => {
    const link = open().querySelector('.start-legal .start-credits') as HTMLAnchorElement;
    expect(link.textContent).toBe('출처와 라이선스');
    expect(link.getAttribute('href')).toBe(CREDITS_URL);
  });

  it('협업 및 문의를 받는 메일 주소를 적고, 누르면 메일을 쓴다', () => {
    const contact = open().querySelector('.start-legal .start-contact') as HTMLElement;
    expect(contact.textContent).toBe(`협업 및 문의${CONTACT_EMAIL}`);
    expect(CONTACT_EMAIL).toBe('reemrev21@gmail.com');
    expect(contact.querySelector('a')?.getAttribute('href')).toBe(`mailto:${CONTACT_EMAIL}`);
  });

  it('여섯 박물관을 번호와 이름으로 늘어놓고, 수는 가리켰을 때의 글에 적는다', () => {
    const root = open();
    const rows = [...root.querySelectorAll('.directory li')];
    expect(rows.map((row) => row.textContent)).toEqual(['01Heritage', '02Atelier', '03Archive', '04Natura', '05Cosmos', '06Salon']);
    expect(rows[0].querySelector('.directory-item')?.getAttribute('title')).toContain('유물 28점');
    expect(rows[5].querySelector('.directory-name')?.textContent).toBe('Salon');
    expect(rows[5].querySelector('.directory-item')?.getAttribute('title')).toContain('그림 84점');
  });

  it('합계는 3D 유물과 그림을 따로 센다', () => {
    expect(open().querySelector('.start-tally')?.textContent).toBe('3D 유물 204점 · 그림 84점');
  });

  it('입장은 채운 버튼이 아니라 글 한 줄이고, 누르면 들어간다', () => {
    const onEnter = vi.fn();
    const root = open({ onEnter });
    expect(root.querySelector('.primary')).toBeNull();
    const enter = root.querySelector('button.start-enter') as HTMLButtonElement;
    expect(enter.textContent).toBe('거리로 들어가기');
    expect(document.activeElement).toBe(enter);
    enter.click();
    expect(onEnter).toHaveBeenCalledOnce();
  });

  it('안내에서 박물관을 누르면 그 박물관으로 간다', () => {
    const onVisit = vi.fn();
    const root = open({ onVisit });
    (root.querySelector('.directory li:nth-child(4) button') as HTMLButtonElement).click();
    expect(onVisit).toHaveBeenCalledWith('natura');
    // 갈 곳을 받지 않았으면 안내는 누를 수 없는 글자다.
    document.body.replaceChildren();
    expect(open().querySelector('.directory button')).toBeNull();
  });

  it('언어는 짧게 EN / KR 로 영어를 먼저 적고, 언어 이름은 낭독기가 읽는 글로 남긴다', () => {
    const buttons = [...open().querySelectorAll('.start-lang button')];
    expect(buttons.map((button) => button.textContent)).toEqual(['EN', 'KR']);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([LANG_NAMES.en, LANG_NAMES.ko]);
    // 이 시험은 한국어 화면이다: 지금 언어인 KR 에 표시가 붙는다.
    expect(buttons.map((button) => button.getAttribute('aria-current'))).toEqual([null, 'true']);
  });

  it('WebGL 이 없으면 입장 글 대신 안내를 보이고, 출처는 그대로 둔다', () => {
    const root = open({ webgl: false, onVisit: () => {} });
    expect(root.querySelector('.start-enter')).toBeNull();
    expect(root.querySelector('.directory button')).toBeNull();
    expect(root.querySelector('.start-fallback')).not.toBeNull();
    expect(root.querySelectorAll('.directory li')).toHaveLength(6);
    expect(root.querySelector('.start-disclaimer')?.textContent).toBe(DISCLAIMER);
    expect(root.querySelector('.start-credits')?.getAttribute('href')).toBe(CREDITS_URL);
    expect(root.querySelectorAll('.start-legal a[href^="http"]')).toHaveLength(4);
  });
});
