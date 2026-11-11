// 도슨트 설정(처음 안내를 봤는지, 말하기 속도)을 이 브라우저에 저장한다.
export type Rate = 1 | 1.25 | 1.5;
export const RATES: Rate[] = [1, 1.25, 1.5];
export interface DocentPrefs {
  invited: boolean;
  rate: Rate;
}

const KEY = 'museum.docent';
const DEFAULTS: DocentPrefs = { invited: false, rate: 1 };

/** 저장값을 읽는다. 없거나 깨졌거나 저장소가 막혀 있으면 기본값 */
export function loadDocentPrefs(): DocentPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return { ...DEFAULTS };
    const { invited, rate } = data as { invited?: unknown; rate?: unknown };
    return {
      invited: invited === true,
      rate: RATES.find((one) => one === rate) ?? DEFAULTS.rate,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** 저장소가 막혀 있어도(사생활 보호 모드 등) 던지지 않는다 */
export function saveDocentPrefs(prefs: DocentPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 저장하지 못해도 이번 방문에서는 그대로 쓸 수 있다.
  }
}

/** 1 → 1.25 → 1.5 → 1 */
export function nextRate(rate: Rate): Rate {
  return RATES[(RATES.indexOf(rate) + 1) % RATES.length];
}
