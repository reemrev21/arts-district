// 페이지 주소: 시작 화면은 / , 거리에 들어서 있으면 /district 이다.
// /district 로 열면 시작 화면 없이 바로 거리에 선다. 거리 안에서 언어를 바꾸면 페이지를 다시 여는데,
// 그때 서 있던 곳과 자리를 잠깐 적어 두었다가 다시 연 뒤 그 자리로 돌아온다.

/** 거리에 들어서 있을 때의 주소 */
export const DISTRICT_PATH = '/district';
const RESUME_KEY = 'museum.resume';
/** 적어 둔 자리를 믿는 시간: 다시 여는 데 이보다 오래 걸렸으면 처음 자리에서 시작한다 */
const RESUME_TTL_MS = 60_000;

/** 그 주소가 거리인지 (끝의 / 는 보지 않는다) */
export const isDistrictPath = (pathname: string): boolean => pathname.replace(/\/+$/, '') === DISTRICT_PATH;

/** 서 있던 곳: 박물관 지구의 거리, 예술의 거리, 또는 그 박물관(회화관 포함)의 id */
export interface Resume {
  place: string;
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** 저장해 둔 글을 읽는다. 모양이 다르거나 오래됐으면 null */
export function parseResume(raw: string | null, now: number): Resume | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { place, position, yaw, pitch, at } = data as Record<string, unknown>;
  if (typeof place !== 'string' || !place) return null;
  if (!Array.isArray(position) || position.length !== 3 || !position.every(finite)) return null;
  if (!finite(yaw) || !finite(pitch) || !finite(at)) return null;
  if (now - at < 0 || now - at > RESUME_TTL_MS) return null;
  return { place, position: position as [number, number, number], yaw, pitch };
}

/** 다시 열기 직전에 자리를 적는다. 이 탭에서만 쓰이고, 저장소를 못 쓰면 처음 자리에서 시작한다 */
export function saveResume(resume: Resume): void {
  try {
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ ...resume, at: Date.now() }));
  } catch {
    // 저장하지 못하면 거리의 처음 자리에서 다시 시작한다.
  }
}

/** 적어 둔 자리를 꺼내고 지운다(한 번만 쓴다) */
export function takeResume(): Resume | null {
  try {
    const raw = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    return parseResume(raw, Date.now());
  } catch {
    return null;
  }
}
