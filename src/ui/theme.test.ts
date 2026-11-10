// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PALETTES, applyPageTheme, loadTheme, saveTheme } from './theme';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('loadTheme', () => {
  it('저장해 둔 화면 모드를 돌려준다', () => {
    saveTheme('light');
    expect(loadTheme()).toBe('light');
  });

  it('저장값이 없거나 이상하면 기기 설정을 따른다', () => {
    localStorage.setItem('museum.theme', 'neon');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('light') }));
    expect(loadTheme()).toBe('light');
  });

  it('기기 설정을 알 수 없으면 어두운 화면으로 시작한다', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(loadTheme()).toBe('dark');
  });
});

describe('applyPageTheme', () => {
  it('문서에 화면 모드를 표시한다', () => {
    applyPageTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('PALETTES', () => {
  it('밝은 화면의 벽이 어두운 화면의 벽보다 밝다', () => {
    const brightness = (hex: number) => (hex >> 16) + ((hex >> 8) & 255) + (hex & 255);
    expect(brightness(PALETTES.light.walls[1])).toBeGreaterThan(brightness(PALETTES.dark.walls[1]));
    expect(brightness(PALETTES.light.background)).toBeGreaterThan(brightness(PALETTES.dark.background));
  });
});
