// 데이터에 든 주소를 화면의 링크로 쓰기 전에 거치는 곳.
// 매니페스트는 빌드 때 검사하지만(validate.ts), 링크를 만드는 자리에서도 한 번 더 확인해
// javascript: 같은 주소가 클릭할 수 있는 링크가 되지 않게 한다.

/**
 * 바깥으로 나가는 링크의 주소를 다듬는다. http(s) 가 아니거나 계정 정보가 든 주소는 null 이다.
 * http 주소는 https 로 바꿔 돌려준다(이 사이트가 링크하는 곳은 모두 https 를 받는다).
 */
export function externalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  url.protocol = 'https:';
  return url.href;
}

/** 새 창으로 여는 바깥 링크에 붙이는 rel: 열린 쪽이 이 창을 건드리지 못하게 하고, 어디서 왔는지 보내지 않는다. */
export const EXTERNAL_REL = 'noopener noreferrer';

/** 호스트가 그 사이트이거나 그 아래 호스트인가 (예: 'si.edu' 에 'www.si.edu') */
export function onSite(hostname: string, sites: readonly string[]): boolean {
  return sites.some((site) => hostname === site || hostname.endsWith(`.${site}`));
}

/** 주소에 있으면 안 되는 글자: 공백·제어 문자, 꺾쇠, 큰따옴표, 역슬래시, 백틱. HTML 이나 Markdown 에 실었을 때 주소 밖으로 새지 않게 한다. */
const UNSAFE_URL_CHARS = /[\s\u0000-\u001f\u007f<>"`\\]/;

/**
 * 데이터에 적힌 주소가 링크로 실어도 되는 꼴인지 본다: https(허용하면 http 도), 계정 정보와 포트 없음, 정해 둔 사이트.
 * @param sites 허용하는 사이트(그 아래 호스트 포함). null 이면 사이트는 보지 않는다.
 * @returns 문제가 있으면 사유, 없으면 null
 */
export function linkProblem(raw: unknown, sites: readonly string[] | null, allowHttp = false): '올바른 URL 이 아닙니다' | '출처의 사이트가 아닙니다' | null {
  if (typeof raw !== 'string' || !raw || UNSAFE_URL_CHARS.test(raw)) return '올바른 URL 이 아닙니다';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return '올바른 URL 이 아닙니다';
  }
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) return '올바른 URL 이 아닙니다';
  if (url.username || url.password || url.port) return '올바른 URL 이 아닙니다';
  if (sites && !onSite(url.hostname, sites)) return '출처의 사이트가 아닙니다';
  return null;
}

/**
 * id 를 파일 이름과 주소에 그대로 써도 되는지: 영문·숫자로 시작하고 영문·숫자·_ . - 만 쓴다.
 * 폴더를 벗어나는 '..' 나 '/' 가 든 id 로 정해 둔 폴더 밖의 파일을 가리키지 못하게 한다.
 */
export function safeId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value) && !value.includes('..');
}
