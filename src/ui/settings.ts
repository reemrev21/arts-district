// 사용자가 고른 설정: 그래픽 품질, 음향, 마우스 감도, 이동. 브라우저에 저장한다.
import { QUALITIES, type Quality } from '../world/lighting';

export interface Settings {
  quality: Quality;
  /** 0–1 */
  volume: number;
  /** 둘러보기 감도 배율 (0.4–2) */
  sensitivity: number;
  invertLook: boolean;
  /** Shift 없이 달린다 */
  autoRun: boolean;
  /** 걸을 때 화면 흔들림 */
  bob: boolean;
}

const QUALITY_KEY = 'museum.quality';
const SETTINGS_KEY = 'museum.settings';
const SOUND_KEY = 'museum.sound';
/** 설정에서 음량을 0 으로 둔 채 소리를 켰을 때 돌아갈 크기 */
export const DEFAULT_VOLUME = 0.4;

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

export function loadQuality(): Quality {
  try {
    const saved = localStorage.getItem(QUALITY_KEY);
    if (saved && (QUALITIES as string[]).includes(saved)) return saved as Quality;
  } catch {
    // 저장소를 못 쓰면 기본값으로 둔다.
  }
  // 휴대전화·태블릿은 가볍게 시작한다.
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
}

/** 소리를 켜 두었는지: 상단 버튼으로 바꾼다. 음량 설정과 따로 기억해, 다시 켜면 쓰던 크기로 돌아온다 */
export function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSound(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // 저장하지 못해도 이번 방문에는 적용된다.
  }
}

export function loadSettings(): Settings {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') saved = parsed as Record<string, unknown>;
  } catch {
    // 읽지 못하면 기본값으로 둔다.
  }
  return {
    quality: loadQuality(),
    volume: clamp(saved.volume, 0, 1, DEFAULT_VOLUME),
    sensitivity: clamp(saved.sensitivity, 0.4, 2, 1),
    invertLook: flag(saved.invertLook, false),
    autoRun: flag(saved.autoRun, false),
    // 화면의 움직임을 줄이도록 해 둔 사용자는 흔들림 없이 시작한다. 설정에서 고른 값이 있으면 그것을 따른다.
    bob: flag(saved.bob, !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)),
  };
}

export function saveSettings(settings: Settings): void {
  try {
    const { quality, ...rest } = settings;
    localStorage.setItem(QUALITY_KEY, quality);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest));
  } catch {
    // 저장하지 못해도 이번 방문에는 적용된다.
  }
}
