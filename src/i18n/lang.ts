// 화면 언어: 한국어와 영어. 페이지를 열 때 한 번 정하고, 방문 중에는 바뀌지 않는다.
// 글자가 모듈 상수와 3D 간판(그려 둔 그림)에 들어 있어, 언어를 바꾸면 선택을 저장하고 페이지를 다시 연다.

export type Lang = 'ko' | 'en';
/** 언어를 고르는 자리에 늘어놓는 차례: 기본 언어인 영어가 먼저다 */
export const LANGS: Lang[] = ['en', 'ko'];
/** 언어를 고르는 자리에 쓰는 이름. 어느 언어 화면에서든 그 언어의 글자로 보인다 */
export const LANG_NAMES: Record<Lang, string> = { ko: '한국어', en: 'English' };
/** 자리가 좁은 곳(시작 화면)에 쓰는 짧은 표기 */
export const LANG_CODES: Record<Lang, string> = { en: 'EN', ko: 'KR' };
/** 언어를 고르는 자리의 이름. 지금 화면의 언어를 못 읽는 사람도 찾을 수 있게 두 언어로 적는다 */
export const LANG_SWITCH_LABEL = 'Language · 언어';
/** 주소에서 언어를 정하는 이름: ?lang=en */
export const LANG_PARAM = 'lang';
export const LANG_KEY = 'museum.lang';

const isLang = (value: unknown): value is Lang => value === 'ko' || value === 'en';

/** 고른 적이 없을 때의 언어. 브라우저의 언어 설정과 상관없이 영어로 연다 */
export const DEFAULT_LANG: Lang = 'en';

/** 언어를 정한다: 주소의 ?lang= → 저장한 선택 → 기본 언어(영어)의 차례 */
export function pickLang(query: string | null, saved: string | null): Lang {
  if (isLang(query)) return query;
  if (isLang(saved)) return saved;
  return DEFAULT_LANG;
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

/** 저장했으면 true. 저장소가 막혀 있어도(사생활 보호 모드 등) 던지지 않는다 */
function save(next: Lang): boolean {
  try {
    localStorage.setItem(LANG_KEY, next);
    return true;
  } catch {
    return false;
  }
}

function detect(): Lang {
  // 검증·수집 스크립트와 화면이 없는 테스트에서는 늘 한국어다(사이트의 기본 언어와 따로다).
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'ko';
  const query = new URLSearchParams(window.location.search).get(LANG_PARAM);
  const chosen = pickLang(query, readSaved());
  // 주소로 고른 언어는 다른 페이지(출처와 라이선스)에서도 이어지게 기억한다.
  if (isLang(query)) save(query);
  return chosen;
}

/** 지금 화면의 언어 */
export const lang: Lang = detect();

/** 한국어 글과 영어 글 가운데 지금 언어의 것 */
export const t = <T>(ko: T, en: T): T => (lang === 'en' ? en : ko);

/** 페이지의 언어 표시(<html lang>)를 지금 언어에 맞춘다. HTML 에는 기본 언어(영어)로 적혀 있으므로 한국어 화면이면 제목과 설명도 바꾼다 */
export function applyDocumentLang(page?: { title?: string; description?: string }): void {
  document.documentElement.lang = lang;
  if (page?.title) document.title = page.title;
  if (page?.description) document.querySelector('meta[name="description"]')?.setAttribute('content', page.description);
}

/**
 * 언어를 바꾼다: 선택을 저장하고 페이지를 다시 연다.
 * 저장하지 못하면 주소의 ?lang= 으로 넘겨, 이번 방문만이라도 그 언어로 열리게 한다.
 */
export function switchLang(next: Lang): void {
  if (next === lang) return;
  const saved = save(next);
  const url = new URL(window.location.href);
  if (saved) url.searchParams.delete(LANG_PARAM);
  else url.searchParams.set(LANG_PARAM, next);
  if (url.href === window.location.href) window.location.reload();
  else window.location.assign(url.href);
}
