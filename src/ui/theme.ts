// 화면 모드(밝게·어둡게): 글자 화면의 색과 전시실의 색·조명을 함께 바꾼다.
import type { FloorNo } from '../data/types';
import { t } from '../i18n/lang';

export type Theme = 'light' | 'dark';
export const THEME_LABELS: Record<Theme, string> = t({ light: '밝게', dark: '어둡게' }, { light: 'Light', dark: 'Dark' });
/** 화면 모드를 바꾸는 버튼의 이름: '화면을 밝게' */
export const themeSwitchLabel = (theme: Theme): string => t(`화면을 ${THEME_LABELS[theme]}`, `Switch to ${theme} mode`);

const icon = (body: string) =>
  `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
/** 화면 모드 버튼의 그림: 해(밝게)와 달(어둡게) */
export const THEME_ICONS: Record<Theme, string> = {
  light: icon('<circle cx="10" cy="10" r="3.4"/><path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M4.5 15.5l1.4-1.4M14.1 5.9l1.4-1.4"/>'),
  dark: icon('<path d="M16.4 12.1A7 7 0 0 1 7.9 3.6a7 7 0 1 0 8.5 8.5z"/>'),
};

const STORAGE_KEY = 'museum.theme';

export function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // 저장소를 못 쓰면 기본값으로 시작한다.
  }
  // 고른 적이 없으면 기기 설정과 상관없이 어두운 화면으로 시작한다.
  return 'dark';
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // 저장하지 못해도 이번 방문에는 적용된다.
  }
}

export function applyPageTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export interface Palette {
  background: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunIntensity: number;
  lampIntensity: number;
  atriumIntensity: number;
  exposure: number;
  floor: number;
  /** 천장과 기둥 */
  stone: number;
  /** 걸레받이와 난간 벽 */
  trim: number;
  rail: number;
  /** 층별 벽 색조: 거의 무채색이고 온도만 조금씩 다르다 */
  walls: Record<FloorNo, number>;
  glass: number;
  bars: number;
  door: number;
  pedestal: number;
  plate: number;
  poolOpacity: number;
  /** 가리킨 전시대 테두리와 걸어갈 자리 표시 */
  accent: number;
  /** 유물 자체 발광 (텍스처 있음, 없음) */
  glow: [number, number];
  inspectBackground: number;
  inspectStand: number;
  inspectGround: number;
  inspectHemi: number;
}

export const PALETTES: Record<Theme, Palette> = {
  light: {
    background: 0xd9d6cf,
    fogDensity: 0.006,
    hemiSky: 0xffffff,
    hemiGround: 0xe8e5df,
    hemiIntensity: 1.45,
    sunIntensity: 1.0,
    lampIntensity: 26,
    atriumIntensity: 34,
    exposure: 0.9,
    floor: 0xa9a59e,
    stone: 0xe6e3dd,
    trim: 0x6c675f,
    rail: 0x4a4640,
    walls: { 1: 0xe6e2da, 2: 0xe5dfd9, 3: 0xe0e2da, 4: 0xdee1e2, 5: 0xdddee5 },
    glass: 0xf4f1ea,
    bars: 0xaaa59b,
    door: 0xefe9dc,
    pedestal: 0xf2f0eb,
    plate: 0xfaf9f6,
    poolOpacity: 0.3,
    accent: 0x1a1917,
    glow: [0.06, 0.015],
    inspectBackground: 0xdcd8d0,
    inspectStand: 0xbdb7ac,
    inspectGround: 0x9d978d,
    inspectHemi: 1.0,
  },
  dark: {
    background: 0x121110,
    fogDensity: 0.01,
    hemiSky: 0xf2ece4,
    hemiGround: 0x2c2926,
    hemiIntensity: 0.6,
    sunIntensity: 0.7,
    lampIntensity: 60,
    atriumIntensity: 70,
    exposure: 1.0,
    floor: 0x35322f,
    stone: 0x47443f,
    trim: 0x1f1e1c,
    rail: 0x262421,
    walls: { 1: 0x8a8177, 2: 0x86766d, 3: 0x787d73, 4: 0x767a7e, 5: 0x717486 },
    glass: 0x6b675f,
    bars: 0x1c1a17,
    door: 0x4a4640,
    pedestal: 0x1c1b1a,
    plate: 0x3a3835,
    poolOpacity: 0.6,
    accent: 0xe4e1da,
    glow: [0.12, 0.03],
    inspectBackground: 0x111110,
    inspectStand: 0x1c1b1a,
    inspectGround: 0x222120,
    inspectHemi: 0.9,
  },
};
