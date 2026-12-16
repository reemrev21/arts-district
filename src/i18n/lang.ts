// 화면 언어: 한국어와 영어. 페이지를 열 때 한 번 정하고, 방문 중에는 바뀌지 않는다.
// 글자가 모듈 상수와 3D 간판(그려 둔 그림)에 들어 있어, 언어를 바꾸면 선택을 저장하고 페이지를 다시 연다.

export type Lang = 'ko' | 'en';
export const LANGS: Lang[] = ['ko', 'en'];
/** 언어를 고르는 자리에 쓰는 이름. 어느 언어 화면에서든 그 언어의 글자로 보인다 */
export const LANG_NAMES: Record<Lang, string> = { ko: '한국어', en: 'English' };
/** 언어를 고르는 자리의 이름. 지금 화면의 언어를 못 읽는 사람도 찾을 수 있게 두 언어로 적는다 */
export const LANG_SWITCH_LABEL = '언어 · Language';
/** 주소에서 언어를 정하는 이름: ?lang=en */
export const LANG_PARAM = 'lang';
export const LANG_KEY = 'museum.lang';

const isLang = (value: unknown): value is Lang => value === 'ko' || value === 'en';

/**
 * 언어를 정한다: 주소의 ?lang= → 저장한 선택 → 브라우저가 바라는 언어의 차례.
 * 브라우저 언어는 앞에서부터 보아 한국어나 영어가 먼저 나오는 쪽을 따르고, 둘 다 없으면 영어다.
 * 바라는 언어를 알 수 없으면(브라우저가 아닌 곳) 한국어다.
 */
export function pickLang(query: string | null, saved: string | null, preferred: readonly string[]): Lang {
  if (isLang(query)) return query;
  if (isLang(saved)) return saved;
  if (preferred.length === 0) return 'ko';
  for (const one of preferred) {
    if (/^ko(?:[-_]|$)/i.test(one)) return 'ko';
    if (/^en(?:[-_]|$)/i.test(one)) return 'en';
  }
  return 'en';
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
  // 검증·수집 스크립트와 화면이 없는 테스트에서는 늘 한국어다(실행하는 기계의 언어를 따르지 않는다).
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'ko';
  const query = new URLSearchParams(window.location.search).get(LANG_PARAM);
  const preferred = navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
  const chosen = pickLang(query, readSaved(), preferred);
  // 주소로 고른 언어는 다른 페이지(출처와 라이선스)에서도 이어지게 기억한다.
  if (isLang(query)) save(query);
  return chosen;
}

/** 지금 화면의 언어 */
export const lang: Lang = detect();

/** 한국어 글과 영어 글 가운데 지금 언어의 것 */
export const t = <T>(ko: T, en: T): T => (lang === 'en' ? en : ko);

/** 페이지의 언어 표시(<html lang>)를 지금 언어에 맞춘다. 영어 화면이면 제목과 설명도 바꾼다 */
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
