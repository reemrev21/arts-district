// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { focusables, rememberFocus, trapTab } from './focusTrap';

const tab = (shiftKey = false) => new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });

let box: HTMLElement;
let outside: HTMLButtonElement;
beforeEach(() => {
  document.body.innerHTML = '<button id="outside">밖</button><div id="box"><button id="a">가</button><button id="b" hidden>숨김</button><a id="c" href="#">다</a><button id="d" disabled>꺼짐</button></div>';
  box = document.getElementById('box')!;
  outside = document.getElementById('outside') as HTMLButtonElement;
});

describe('focusables', () => {
  it('숨기거나 꺼 둔 것은 뺀다', () => {
    expect(focusables([box]).map((one) => one.id)).toEqual(['a', 'c']);
  });
  it('숨긴 상자 안의 것은 없다', () => {
    box.hidden = true;
    expect(focusables([box])).toEqual([]);
  });
});

describe('trapTab', () => {
  it('끝에서 Tab 은 처음으로, 처음에서 Shift+Tab 은 끝으로 돌린다', () => {
    document.getElementById('c')!.focus();
    const forward = tab();
    expect(trapTab(forward, [box])).toBe(true);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement!.id).toBe('a');
    expect(trapTab(tab(true), [box])).toBe(true);
    expect(document.activeElement!.id).toBe('c');
  });
  it('가운데에서도 다음 자리를 직접 정해, 숨긴 것을 건너뛴다', () => {
    document.getElementById('a')!.focus();
    const event = tab();
    expect(trapTab(event, [box])).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement!.id).toBe('c');
  });
  it('초점이 밖에 있으면 안으로 데려온다', () => {
    outside.focus();
    expect(trapTab(tab(), [box])).toBe(true);
    expect(document.activeElement!.id).toBe('a');
  });
  it('Tab 이 아닌 키는 건드리지 않는다', () => {
    expect(trapTab(new KeyboardEvent('keydown', { key: 'Enter' }), [box])).toBe(false);
  });
});

describe('rememberFocus', () => {
  it('열기 전 자리로 초점을 돌려놓는다', () => {
    outside.focus();
    const restore = rememberFocus();
    document.getElementById('a')!.focus();
    restore();
    expect(document.activeElement).toBe(outside);
  });
  it('그 사이에 숨겨졌으면 두지 않는다', () => {
    outside.focus();
    const restore = rememberFocus();
    document.getElementById('a')!.focus();
    outside.hidden = true;
    restore();
    expect(document.activeElement!.id).toBe('a');
  });
});
