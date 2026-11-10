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
    volume: clamp(saved.volume, 0, 1, 0.5),
    sensitivity: clamp(saved.sensitivity, 0.4, 2, 1),
    invertLook: flag(saved.invertLook, false),
    autoRun: flag(saved.autoRun, false),
    bob: flag(saved.bob, true),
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
