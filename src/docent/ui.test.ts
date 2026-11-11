// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExhibitInfo } from '../data/catalog';
import type { TourState } from './tour';
import { CREDITS_URL } from '../ui/credits';
import { UNOFFICIAL_LABEL, UNOFFICIAL_NOTE, createDocentUi } from './ui';

const info = {
  title: 'Nefertiti Bust',
  titleKo: '네페르티티 흉상',
  attribution: 'Smithsonian Institution, CC0',
  sourceUrl: 'https://example.org/object/1',
} as ExhibitInfo;
const state = (patch: Partial<TourState> = {}): TourState => ({
  phase: 'speaking', step: 3, line: 0, text: '이 흉상은 오래전에 만들어졌습니다.', artifactId: 'a1', stopNumber: 3, stopCount: 8, ...patch,
});
const made: { hideInvite(): void }[] = [];
const make = () => {
  const handlers = {
    onJoin: vi.fn(), onSolo: vi.fn(), onToggle: vi.fn(), onPrev: vi.fn(), onNext: vi.fn(),
    onRate: vi.fn(), onInspect: vi.fn(), onEnd: vi.fn(), onSource: vi.fn(),
  };
  const ui = createDocentUi(handlers);
  document.body.append(ui.root);
  made.push(ui);
  return { ui, ...handlers };
};
const q = (s: string) => document.querySelector<HTMLElement>(s);
const visible = (s: string) => {
  const node = q(s);
  return !!node && !node.hidden && !node.closest('[hidden]');
};

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  for (const ui of made.splice(0)) ui.hideInvite();
});

describe('처음 안내', () => {
  it('처음 안내에 유물 수와 분, 비공식 해설 문구가 보인다', () => {
    const { ui } = make();
    ui.showInvite(8, 4);
    const dialog = q('.docent-invite')!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.textContent).toContain('유물 8점');
    expect(dialog.textContent).toContain('약 4분');
    expect(dialog.textContent).toContain(UNOFFICIAL_NOTE);
    expect(ui.inviteOpen).toBe(true);
    ui.hideInvite();
    expect(ui.inviteOpen).toBe(false);
  });

  it('함께 보기와 혼자 보기가 각 핸들러를 부르고, Esc 는 혼자 보기다', () => {
    const { ui, onJoin, onSolo } = make();
    ui.showInvite(8, 4);
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.docent-invite button')];
    expect(document.activeElement).toBe(buttons[0]);
    buttons.find((b) => b.textContent === '함께 보기')!.click();
    expect(onJoin).toHaveBeenCalledTimes(1);
    buttons.find((b) => b.textContent === '혼자 보기')!.click();
    expect(onSolo).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onSolo).toHaveBeenCalledTimes(2);
  });
});

describe('처음 안내의 키 처리', () => {
  it('Tab 은 안내 안의 두 버튼 사이를 돈다', () => {
    const { ui } = make();
    ui.showInvite(8, 4);
    const [join, solo] = [...document.querySelectorAll<HTMLButtonElement>('.docent-invite button')];
    join.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(solo);
    solo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(join);
    join.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(solo);
  });

  it('초점이 안내 밖(뒤 배경을 눌러 body 등)으로 나가도 Tab 은 안내 안의 버튼으로 돌아온다', () => {
    const { ui } = make();
    const behind = document.createElement('button');
    document.body.append(behind);
    ui.showInvite(8, 4);
    const [join, solo] = [...document.querySelectorAll<HTMLButtonElement>('.docent-invite button')];
    (document.activeElement as HTMLElement).blur();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.body.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(join);
    behind.focus();
    behind.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(solo);
  });

  it('안내를 닫으면 열기 전에 초점이 있던 곳으로 돌려놓는다', () => {
    const { ui } = make();
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    ui.showInvite(8, 4);
    expect(document.activeElement).not.toBe(opener);
    ui.hideInvite();
    expect(document.activeElement).toBe(opener);
    // 닫힌 뒤의 Tab 은 막지 않는다
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    opener.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
  });

  it('닫은 뒤의 Esc 는 아무것도 하지 않고, 열려 있을 때는 다른 Esc 처리로 번지지 않는다', () => {
    const { ui, onSolo } = make();
    const other = vi.fn();
    document.addEventListener('keydown', other);
    ui.showInvite(8, 4);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onSolo).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    ui.hideInvite();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onSolo).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', other);
  });
});

describe('도슨트 줄', () => {
  it('해설 중에는 자막, 유물 이름, 출처 문구가 보이고 출처는 sourceUrl 로 가는 새 탭 링크다', () => {
    const { ui } = make();
    ui.render(state(), info, 1);
    expect(q('.docent-caption')!.textContent).toBe('이 흉상은 오래전에 만들어졌습니다.');
    expect(q('.docent-caption')!.getAttribute('aria-live')).toBe('polite');
    expect(q('.docent-bar')!.textContent).toContain('네페르티티 흉상');
    const link = q('.docent-source') as HTMLAnchorElement;
    expect(link.textContent).toBe(info.attribution);
    expect(link.getAttribute('href')).toBe(info.sourceUrl);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('출처 문구 옆에 "소장 기관의 공식 해설이 아님" 표시가 늘 붙고, 출처와 라이선스 페이지로 이어진다', () => {
    const { ui, onSource } = make();
    const cases = [
      [{}, info],
      [{ phase: 'moving' as const, text: '' }, info],
      [{ step: 0, artifactId: null }, null],
    ] as const;
    for (const [patch, exhibit] of cases) {
      ui.render(state(patch), exhibit, 1);
      expect(visible('.docent-unofficial')).toBe(true);
      expect(q('.docent-unofficial')!.textContent).toBe(UNOFFICIAL_LABEL);
      if (exhibit) expect(visible('.docent-source')).toBe(true);
    }
    expect(UNOFFICIAL_LABEL).toContain('공식 해설');
    expect(UNOFFICIAL_LABEL).toContain('간추');
    // 출처 문구 바로 뒤에 놓인다(같은 칸 안)
    ui.render(state(), info, 1);
    expect(q('.docent-source')!.nextElementSibling).toBe(q('.docent-unofficial'));
    const label = q('.docent-unofficial') as HTMLAnchorElement;
    expect(label.getAttribute('href')).toBe(CREDITS_URL);
    expect(label.target).toBe('_blank');
    expect(label.title).toBe(UNOFFICIAL_NOTE);
    label.addEventListener('click', (e) => e.preventDefault());
    label.click();
    expect(onSource).toHaveBeenCalledTimes(1);
  });

  it('목소리로 읽는 동안에는 자막을 화면 낭독기에 다시 알리지 않고, 자막으로만 진행할 때는 알린다', () => {
    const { ui } = make();
    ui.render(state(), info, 1, false, true);
    expect(q('.docent-caption')!.getAttribute('aria-live')).toBe('off');
    ui.render(state(), info, 1, false, false);
    expect(q('.docent-caption')!.getAttribute('aria-live')).toBe('polite');
  });

  it('좁은 화면에서 자막이 비어 있는 이동 중에도, 자막이 찬 줄의 높이로 덮는 몫을 잰다', () => {
    const { ui } = make();
    ui.render(state({ phase: 'moving', text: '' }), info, 1);
    const bar = q('.docent-bar')!;
    const caption = q('.docent-caption')!;
    const height = window.innerHeight;
    // 자막이 차면 줄이 60px 높아진다고 본다
    bar.getBoundingClientRect = () => ({ top: height - 120 - (caption.textContent ? 60 : 0) }) as DOMRect;
    expect(ui.cover()).toBeCloseTo(180 / height, 9);
    expect(caption.textContent).toBe('');
    ui.render(state(), info, 1);
    expect(ui.cover()).toBeCloseTo(180 / height, 9);
    expect(caption.textContent).toBe('이 흉상은 오래전에 만들어졌습니다.');
  });

  it('출처 링크를 누르면 onSource 를 부른다', () => {
    const { ui, onSource } = make();
    ui.render(state(), info, 1);
    q('.docent-source')!.addEventListener('click', (e) => e.preventDefault());
    q('.docent-source')!.click();
    expect(onSource).toHaveBeenCalledTimes(1);
  });

  it('그 유물로 이동하는 중에도 출처 문구는 줄에 남아 있다', () => {
    const { ui } = make();
    ui.render(state({ phase: 'moving', text: '' }), info, 1);
    expect(visible('.docent-bar')).toBe(true);
    expect(q('.docent-source')!.textContent).toBe(info.attribution);
  });

  it('원문 제목이 다르면 함께 보인다', () => {
    const { ui } = make();
    ui.render(state(), info, 1);
    expect(q('.docent-original')!.textContent).toBe('Nefertiti Bust');
    ui.render(state(), { ...info, titleKo: info.title }, 1);
    expect(q('.docent-original')).toBeNull();
  });

  it('순서가 "3 / 8" 로 보인다', () => {
    const { ui } = make();
    ui.render(state(), info, 1);
    expect(q('.docent-count')!.textContent).toBe('3 / 8');
  });

  it('여는 말에서는 출처와 살펴보기 버튼이 없다', () => {
    const { ui } = make();
    ui.render(state({ step: 0, artifactId: null, stopNumber: 1 }), null, 1);
    expect(q('.docent-name')!.textContent).toBe('도슨트');
    expect(q('.docent-source')).toBeNull();
    expect(q('.docent-inspect')).toBeNull();
    ui.render(state(), info, 1);
    expect(q('.docent-source')).not.toBeNull();
    expect(q('.docent-inspect')).not.toBeNull();
  });
});

describe('멈춤 띠', () => {
  it('멈추면 줄 대신 띠가 보이고 "도슨트가 기다리고 있습니다 · 3 / 8" 이라고 적힌다', () => {
    const { ui, onToggle, onEnd } = make();
    ui.render(state({ phase: 'paused' }), info, 1);
    expect(visible('.docent-bar')).toBe(false);
    expect(visible('.docent-chip')).toBe(true);
    expect(q('.docent-chip')!.textContent).toContain('도슨트가 기다리고 있습니다 · 3 / 8');
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.docent-chip button')];
    buttons.find((b) => b.textContent === '이어서 보기')!.click();
    buttons.find((b) => b.textContent === '끝내기')!.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('버튼', () => {
  it('버튼 여섯 개가 각 핸들러를 부른다', () => {
    const { ui, onToggle, onPrev, onNext, onRate, onInspect, onEnd } = make();
    ui.render(state(), info, 1);
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.docent-bar button')];
    expect(buttons).toHaveLength(6);
    for (const b of buttons) expect(b.type).toBe('button');
    q('.docent-prev')!.click();
    q('.docent-toggle')!.click();
    q('.docent-next')!.click();
    q('.docent-rate')!.click();
    q('.docent-inspect')!.click();
    q('.docent-end')!.click();
    for (const fn of [onPrev, onToggle, onNext, onRate, onInspect, onEnd]) expect(fn).toHaveBeenCalledTimes(1);
  });

  it('속도 버튼에 지금 속도가 적힌다', () => {
    const { ui } = make();
    ui.render(state(), info, 1.25);
    expect(q('.docent-rate')!.textContent).toBe('1.25×');
    ui.render(state(), info, 1);
    expect(q('.docent-rate')!.textContent).toBe('1×');
  });

  it('누른 뒤 초점이 남지 않는다', () => {
    const { ui } = make();
    ui.render(state(), info, 1);
    const next = q('.docent-next') as HTMLButtonElement;
    next.focus();
    next.click();
    expect(document.activeElement).not.toBe(next);
  });
});

describe('숨김', () => {
  it('idle, done, null, hidden 이면 아무것도 보이지 않는다', () => {
    const { ui } = make();
    ui.render(state(), info, 1);
    expect(visible('.docent-bar')).toBe(true);
    for (const args of [
      [state({ phase: 'idle' }), info],
      [state({ phase: 'done' }), info],
      [null, null],
    ] as const) {
      ui.render(args[0], args[1], 1);
      expect(visible('.docent-bar')).toBe(false);
      expect(visible('.docent-chip')).toBe(false);
      ui.render(state(), info, 1);
    }
    ui.render(state(), info, 1, true);
    expect(visible('.docent-bar')).toBe(false);
    ui.render(state({ phase: 'paused' }), info, 1, true);
    expect(visible('.docent-chip')).toBe(false);
  });
});

describe('알림', () => {
  it('알림은 4초 뒤 사라진다', () => {
    vi.useFakeTimers();
    const { ui } = make();
    ui.render(state(), info, 1);
    ui.notice('목소리가 없어 자막만 보여 드립니다');
    expect(q('.docent-notice')!.textContent).toBe('목소리가 없어 자막만 보여 드립니다');
    expect(q('.docent-notice')!.hidden).toBe(false);
    vi.advanceTimersByTime(4100);
    expect(q('.docent-notice')!.hidden).toBe(true);
  });
});
