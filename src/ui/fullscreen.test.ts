// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFullscreen, isFullscreenKey } from './fullscreen';

/** jsdom 에는 전체 화면이 없어서, 켜고 끄는 것을 흉내 낸 함수를 문서에 달아 준다. */
const install = () => {
  let element: Element | null = null;
  const root = document.documentElement;
  const request = vi.fn(async () => {
    element = root;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  const exit = vi.fn(async () => {
    element = null;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: request });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element });
  return { request, exit };
};

afterEach(() => {
  for (const [owner, key] of [
    [document.documentElement, 'requestFullscreen'],
    [document, 'exitFullscreen'],
    [document, 'fullscreenEnabled'],
    [document, 'fullscreenElement'],
  ] as const) {
    delete (owner as unknown as Record<string, unknown>)[key];
  }
});

describe('전체 화면', () => {
  it('브라우저가 전체 화면을 모르면 쓸 수 없다고 하고, toggle 은 아무 일도 하지 않는다', () => {
    const onChange = vi.fn();
    const fullscreen = createFullscreen(onChange);
    expect(fullscreen.supported).toBe(false);
    fullscreen.toggle();
    expect(fullscreen.active).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('toggle 은 전체 화면을 켜고, 한 번 더 부르면 끈다', async () => {
    const { request, exit } = install();
    const onChange = vi.fn();
    const fullscreen = createFullscreen(onChange);
    expect(fullscreen.supported).toBe(true);
    fullscreen.toggle();
    await Promise.resolve();
    expect(request).toHaveBeenCalledOnce();
    expect(fullscreen.active).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);
    fullscreen.toggle();
    await Promise.resolve();
    expect(exit).toHaveBeenCalledOnce();
    expect(fullscreen.active).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('브라우저가 거절해도 오류를 내지 않는다', async () => {
    install();
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: () => Promise.reject(new Error('denied')) });
    const fullscreen = createFullscreen(() => {});
    expect(() => fullscreen.toggle()).not.toThrow();
    await Promise.resolve();
    expect(fullscreen.active).toBe(false);
  });
});

describe('전체 화면 단축키', () => {
  const key = (init: Partial<KeyboardEvent> & { target?: EventTarget | null }) =>
    ({ code: 'KeyF', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, target: document.body, ...init }) as KeyboardEvent;

  it('F 만 누르면 단축키다', () => {
    expect(isFullscreenKey(key({}))).toBe(true);
  });

  it('다른 키, 함께 누른 키, 누르고 있어서 반복된 키는 아니다', () => {
    expect(isFullscreenKey(key({ code: 'KeyG' }))).toBe(false);
    expect(isFullscreenKey(key({ ctrlKey: true }))).toBe(false);
    expect(isFullscreenKey(key({ metaKey: true }))).toBe(false);
    expect(isFullscreenKey(key({ repeat: true }))).toBe(false);
  });

  it('입력 칸에서 누른 F 는 아니다', () => {
    const input = document.createElement('input');
    document.body.append(input);
    expect(isFullscreenKey(key({ target: input }))).toBe(false);
  });
});
